// .github/scripts/live.sh, with a `gh` that answers from a list and writes
// down what it was asked: the record of what is live is the last step of a
// release, and a wrong field there would first be seen in production.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdtempSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(
	new URL("../../.github/scripts/live.sh", import.meta.url),
);

const NOT_FOUND = { fails: "gh: Not Found (HTTP 404)" };
const REFUSED = {
	fails: "gh: Resource not accessible by integration (HTTP 403)",
};

/**
 * Runs live.sh with a stand-in `gh` first on the PATH. `answers` is a list
 * of [piece of the path asked for, answer], tried in order: the answer is
 * what the API would print after --jq, or `{ fails }` for an error. A path
 * with no answer is a 404. Returns what was printed and every call made.
 */
function live(args, answers = []) {
	const dir = mkdtempSync(join(tmpdir(), "live-"));
	const calls = join(dir, "calls.jsonl");
	const file = join(dir, "answers.json");
	writeFileSync(file, JSON.stringify(answers));
	const gh = join(dir, "gh");
	writeFileSync(
		gh,
		`#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
const input = args.includes("--input") ? fs.readFileSync(0, "utf8") : "";
fs.appendFileSync(${JSON.stringify(calls)}, JSON.stringify({ args, input }) + "\\n");
const answers = JSON.parse(fs.readFileSync(${JSON.stringify(file)}, "utf8"));
const hit = answers.find(([piece]) => args[1].includes(piece));
const answer = hit ? hit[1] : ${JSON.stringify(NOT_FOUND)};
if (typeof answer === "string") process.stdout.write(answer);
else {
	console.error(answer.fails);
	process.exit(1);
}
`,
	);
	chmodSync(gh, 0o755);
	const result = spawnSync("bash", [script, ...args], {
		encoding: "utf8",
		env: {
			...process.env,
			PATH: `${dir}:${process.env.PATH}`,
			GITHUB_REPOSITORY: "example/library",
			SHA: "abc123",
		},
	});
	return {
		status: result.status,
		out: result.stdout.trim(),
		calls: existsSync(calls)
			? readFileSync(calls, "utf8")
					.trim()
					.split("\n")
					.map((line) => JSON.parse(line))
			: [],
	};
}

describe("live.sh", () => {
	test("get prints the newest record that was marked a success", () => {
		const { out, status, calls } = live(
			["get", "staging"],
			[
				["deployments?environment=released-staging", "9 feed09\n8 feed08\n"],
				["deployments/9/statuses", "success\n"],
			],
		);
		assert.equal(status, 0);
		assert.equal(out, "feed09");
		assert.equal(
			calls[0].args[1],
			"repos/example/library/deployments?environment=released-staging&per_page=100",
		);
		// The tag is not asked for when there is a record.
		assert.equal(calls.length, 2);
	});

	test("get passes over a record that was made and never marked", () => {
		const { out } = live(
			["get", "production"],
			[
				["deployments?environment=released-production", "9 feed09\n8 feed08\n"],
				["deployments/9/statuses", ""],
				["deployments/8/statuses", "success\n"],
			],
		);
		assert.equal(out, "feed08");
	});

	test("get reads the old tag when there is no record yet", () => {
		const { out, status } = live(
			["get", "production"],
			[
				["deployments?environment=released-production", ""],
				["git/ref/tags/deployed/production", "0ld7a9\n"],
			],
		);
		assert.equal(status, 0);
		assert.equal(out, "0ld7a9");
	});

	test("get prints nothing, and does not fail, when nothing is recorded", () => {
		const { out, status } = live(
			["get", "staging"],
			[["deployments?environment=released-staging", ""]],
		);
		assert.equal(status, 0);
		assert.equal(out, "");
	});

	test("get fails when the records cannot be asked for", () => {
		const { out, status } = live(
			["get", "staging"],
			[["deployments?environment=released-staging", REFUSED]],
		);
		assert.notEqual(status, 0);
		assert.equal(out, "");
	});

	test("get fails when the tag cannot be asked for, other than its not being there", () => {
		const { out, status } = live(
			["get", "staging"],
			[
				["deployments?environment=released-staging", ""],
				["git/ref/tags/deployed/staging", REFUSED],
			],
		);
		assert.notEqual(status, 0);
		assert.equal(out, "");
	});

	test("set records the commit as a deployment that succeeded", () => {
		const { status, calls } = live(
			["set", "production"],
			[
				["deployments/77/statuses", ""],
				["deployments", "77\n"],
			],
		);
		assert.equal(status, 0);
		assert.equal(calls.length, 2);
		assert.equal(calls[0].args[1], "repos/example/library/deployments");
		assert.deepEqual(JSON.parse(calls[0].input), {
			ref: "abc123",
			environment: "released-production",
			auto_merge: false,
			required_contexts: [],
			description: "Deployed, and it answers",
		});
		assert.equal(
			calls[1].args[1],
			"repos/example/library/deployments/77/statuses",
		);
		assert.ok(calls[1].args.includes("state=success"));
	});

	test("set fails when the deployment cannot be made", () => {
		const { status } = live(["set", "staging"], [["deployments", REFUSED]]);
		assert.notEqual(status, 0);
	});
});
