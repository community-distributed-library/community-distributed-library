// .github/scripts/rollback.sh and release-failed.sh, in a repository made
// for the test, with stand-ins for `gh` and `npm` first on the PATH: going
// back is what happens when a release has already failed, so it is tried
// here and not there.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const scripts = fileURLToPath(
	new URL("../../.github/scripts/", import.meta.url),
);

/**
 * A repository with two releases: the one that was live, and a later one
 * that adds `files`. It is its own origin. `probe` is how the earlier
 * release's probe ends.
 */
function releases(files, { probe = 0 } = {}) {
	const dir = mkdtempSync(join(tmpdir(), "rollback-"));
	const git = (...args) =>
		execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
	const write = (path, text) => {
		mkdirSync(dirname(join(dir, path)), { recursive: true });
		writeFileSync(join(dir, path), text);
	};
	git("init", "-q", "-b", "main");
	git("config", "user.email", "tester@example.org");
	git("config", "user.name", "A Tester");
	git("config", "uploadpack.allowAnySHA1InWant", "true");
	git("remote", "add", "origin", dir);
	write("scripts/probe.mjs", `process.exit(${probe});\n`);
	git("add", "-A");
	git("commit", "-q", "-m", "The release that was live");
	const earlier = git("rev-parse", "HEAD");
	for (const file of files) write(file, "changed\n");
	git("add", "-A");
	git("commit", "-q", "-m", "The release that failed");
	return { dir, earlier, failed: git("rev-parse", "HEAD") };
}

/**
 * Runs a script there. `live` is what `gh` answers when asked what is live
 * (a commit, "" for nothing recorded, null for "cannot be asked"); `npm`
 * is how every npm command ends. Returns the outcome and what was run.
 */
function run(script, args, { dir, failed }, { live = "", npm = 0 } = {}) {
	const bin = mkdtempSync(join(tmpdir(), "bin-"));
	const calls = join(bin, "calls.jsonl");
	const stub = (name, body) => {
		writeFileSync(
			join(bin, name),
			`#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(calls)}, JSON.stringify([${JSON.stringify(name)}, ...args]) + "\\n");
${body}
`,
		);
		chmodSync(join(bin, name), 0o755);
	};
	stub(
		"gh",
		live === null
			? `console.error("gh: Resource not accessible by integration (HTTP 403)"); process.exit(1);`
			: `const path = args[1] ?? "";
if (args[0] === "issue" && args[1] === "list") process.stdout.write(process.env.OPEN_ISSUE ?? "");
else if (path.includes("/statuses")) process.stdout.write("success\\n");
else if (path.includes("/deployments?")) process.stdout.write(${JSON.stringify(live ? `1 ${live}\n` : "")});
else if (path.includes("/git/ref/")) { console.error("gh: Not Found (HTTP 404)"); process.exit(1); }`,
	);
	stub("npm", `process.exit(${npm});`);
	const output = join(bin, "output");
	writeFileSync(output, "");
	const result = spawnSync("bash", [join(scripts, script), ...args], {
		cwd: dir,
		encoding: "utf8",
		env: {
			...process.env,
			PATH: `${bin}:${process.env.PATH}`,
			GITHUB_REPOSITORY: "example/library",
			GITHUB_SERVER_URL: "https://github.example",
			GITHUB_RUN_ID: "42",
			GITHUB_OUTPUT: output,
			RUNNER_TEMP: bin,
			SHA: failed,
			STAGING: "our-street",
			STAGING_HOST: "our-street.example.org",
			OPEN_ISSUE: "",
		},
	});
	return {
		status: result.status,
		outcome: readFileSync(output, "utf8").trim(),
		calls: existsSync(calls)
			? readFileSync(calls, "utf8")
					.trim()
					.split("\n")
					.map((line) => JSON.parse(line))
			: [],
	};
}

const ran = (calls, name) =>
	calls
		.filter((call) => call[0] === name)
		.map((call) => call.slice(1).join(" "));

describe("rollback.sh", () => {
	test("puts the earlier release back, the way a release is deployed", () => {
		const repo = releases(["apps/web/page.tsx"]);
		const { outcome, calls } = run("rollback.sh", ["production"], repo, {
			live: repo.earlier,
		});
		assert.equal(outcome, "outcome=back");
		assert.deepEqual(ran(calls, "npm"), [
			"ci",
			"run types",
			"run deploy -- shared",
			"run deploy -- all",
		]);
	});

	test("puts back the staging library alone, for staging", () => {
		const repo = releases(["apps/web/page.tsx"]);
		const { outcome, calls } = run("rollback.sh", ["staging"], repo, {
			live: repo.earlier,
		});
		assert.equal(outcome, "outcome=back");
		assert.equal(ran(calls, "npm").at(-1), "run deploy -- our-street");
	});

	test("does not go back over a change to a database", () => {
		// Far down a long list of files: the whole of it is read.
		const many = Array.from({ length: 400 }, (_, n) => `docs/page-${n}.md`);
		const repo = releases([...many, "services/core/migrations/0099_more.sql"]);
		const { outcome, calls } = run("rollback.sh", ["production"], repo, {
			live: repo.earlier,
		});
		assert.equal(outcome, "outcome=migration");
		assert.deepEqual(ran(calls, "npm"), []);
	});

	test("does not go back when what changed cannot be read", () => {
		const repo = releases(["apps/web/page.tsx"]);
		const { outcome, calls } = run("rollback.sh", ["production"], repo, {
			live: "0".repeat(40),
		});
		assert.equal(outcome, "outcome=migration");
		assert.deepEqual(ran(calls, "npm"), []);
	});

	test("has nothing to go back to before a first release, or when it is the same one", () => {
		const repo = releases(["apps/web/page.tsx"]);
		assert.equal(
			run("rollback.sh", ["production"], repo).outcome,
			"outcome=nothing",
		);
		assert.equal(
			run("rollback.sh", ["production"], repo, { live: repo.failed }).outcome,
			"outcome=nothing",
		);
	});

	test("puts nothing back when what was live cannot be asked for", () => {
		const repo = releases(["apps/web/page.tsx"]);
		const { outcome, calls } = run("rollback.sh", ["production"], repo, {
			live: null,
		});
		// No outcome: the issue says that it is not known why.
		assert.equal(outcome, "");
		assert.deepEqual(ran(calls, "npm"), []);
	});

	test("says so when the earlier release cannot be deployed, or does not answer", () => {
		const repo = releases(["apps/web/page.tsx"]);
		assert.equal(
			run("rollback.sh", ["production"], repo, { live: repo.earlier, npm: 1 })
				.outcome,
			"outcome=failed",
		);
	});
});

describe("release-failed.sh", () => {
	const repo = { dir: tmpdir(), failed: "abc123" };
	const said = (outcome) => {
		const { status, calls } = run(
			"release-failed.sh",
			["production", outcome],
			repo,
		);
		assert.equal(status, 0);
		const create = calls.find(
			(call) => call[1] === "issue" && call[2] === "create",
		);
		return create[create.indexOf("--body") + 1];
	};

	test("opens an issue that says what happened, by outcome", () => {
		assert.match(said("back"), /deployed again, and it answers/);
		assert.match(said("failed"), /Urgent.*does not answer/);
		assert.match(said("migration"), /Urgent.*changes a database/);
		assert.match(said("nothing"), /Urgent.*no earlier release/);
	});

	test("does not guess when the going back itself broke", () => {
		assert.match(said(""), /Urgent.*not known why/);
		assert.doesNotMatch(said(""), /no earlier release/);
	});

	test("names the commit and the run, and nothing of a library", () => {
		const body = said("back");
		assert.match(body, /abc123/);
		assert.match(
			body,
			/https:\/\/github\.example\/example\/library\/actions\/runs\/42/,
		);
		assert.doesNotMatch(body, /our-street/);
	});
});
