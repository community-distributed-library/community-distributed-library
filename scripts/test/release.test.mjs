import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { release } from "../release.mjs";

const made = [];
after(() => {
	for (const dir of made) rmSync(dir, { recursive: true, force: true });
});

function folder() {
	const dir = mkdtempSync(join(tmpdir(), "cdl-release-test-"));
	made.push(dir);
	return dir;
}

/** A repository with one commit, made at the given moment. */
function repository(date) {
	const dir = folder();
	const git = (...args) => {
		const result = spawnSync("git", args, {
			cwd: dir,
			encoding: "utf8",
			env: {
				...process.env,
				GIT_AUTHOR_DATE: date,
				GIT_COMMITTER_DATE: date,
				GIT_CONFIG_GLOBAL: "/dev/null",
				GIT_CONFIG_SYSTEM: "/dev/null",
			},
		});
		assert.equal(result.status, 0, result.stderr);
		return result.stdout.trim();
	};
	git("init", "--quiet");
	writeFileSync(join(dir, "page.txt"), "one\n");
	git("add", ".");
	git(
		"-c",
		"user.name=Test",
		"-c",
		"user.email=test@example.org",
		"commit",
		"--quiet",
		"-m",
		"One",
	);
	return { dir, sha: git("rev-parse", "HEAD") };
}

describe("release", () => {
	test("is the commit's day and its short name", () => {
		const { dir, sha } = repository("2026-12-14T10:30:00Z");
		assert.equal(release(dir), `2026.12.14-${sha.slice(0, 7)}`);
	});

	test("takes the day in UTC, wherever the commit or the deploy was made", () => {
		// 23:30 in New York on the 14th is the 15th in UTC.
		const { dir, sha } = repository("2026-12-14T23:30:00-05:00");
		const before = process.env.TZ;
		process.env.TZ = "Asia/Tokyo";
		try {
			assert.equal(release(dir), `2026.12.15-${sha.slice(0, 7)}`);
		} finally {
			if (before === undefined) delete process.env.TZ;
			else process.env.TZ = before;
		}
	});

	test("says so when the files are not what the commit holds", () => {
		const { dir, sha } = repository("2026-12-14T10:30:00Z");
		writeFileSync(join(dir, "page.txt"), "two\n");
		assert.equal(release(dir), `2026.12.14-${sha.slice(0, 7)}-changed`);
	});

	test("is unversioned for a copy that is not a clone", () => {
		assert.equal(release(folder()), "unversioned");
	});

	test("holds nothing a header's quotes could not", () => {
		const { dir } = repository("2026-12-14T10:30:00Z");
		assert.match(release(dir), /^[\w.-]+$/);
	});
});
