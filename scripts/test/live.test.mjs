// .github/scripts/live.sh, with a `gh` that answers from files and writes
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

/**
 * Runs live.sh with a stand-in `gh` first on the PATH. `answers` maps a
 * piece of the path asked for to what the API would answer; a path with no
 * answer fails, as a 404 does. Returns what was printed and every call made.
 */
function live(args, answers = {}) {
	const dir = mkdtempSync(join(tmpdir(), "live-"));
	const calls = join(dir, "calls.jsonl");
	writeFileSync(join(dir, "answers.json"), JSON.stringify(answers));
	const gh = join(dir, "gh");
	writeFileSync(
		gh,
		`#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
const input = args.includes("--input") ? fs.readFileSync(0, "utf8") : "";
fs.appendFileSync(${JSON.stringify(calls)}, JSON.stringify({ args, input }) + "\\n");
const answers = JSON.parse(fs.readFileSync(${JSON.stringify(join(dir, "answers.json"))}, "utf8"));
const path = args[1];
const hit = Object.keys(answers).find((key) => path.includes(key));
if (!hit) process.exit(1);
// The real gh applies --jq; here each answer is already what --jq gives.
process.stdout.write(answers[hit]);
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
	test("get prints the newest record of the target", () => {
		const { out, calls } = live(["get", "staging"], {
			"deployments?environment=released-staging": "feed01\n",
		});
		assert.equal(out, "feed01");
		assert.equal(calls.length, 1);
		assert.match(
			calls[0].args[1],
			/^repos\/example\/library\/deployments\?environment=released-staging&per_page=1$/,
		);
	});

	test("get reads the old tag when there is no record yet", () => {
		const { out, calls } = live(["get", "production"], {
			"deployments?environment=released-production": "",
			"git/ref/tags/deployed/production": "0ld7a9\n",
		});
		assert.equal(out, "0ld7a9");
		assert.equal(calls.length, 2);
	});

	test("get prints nothing, and does not fail, when nothing is recorded", () => {
		const { out, status } = live(["get", "staging"], {
			"deployments?environment=released-staging": "",
		});
		assert.equal(status, 0);
		assert.equal(out, "");
	});

	test("set records the commit as a deployment that succeeded", () => {
		const { status, calls } = live(["set", "production"], {
			"deployments/77/statuses": "",
			deployments: "77\n",
		});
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
		const { status } = live(["set", "staging"], {});
		assert.notEqual(status, 0);
	});
});
