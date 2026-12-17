#!/usr/bin/env node
// The name of the release these files are: the commit's day (UTC) and its
// short name, as in 2026.12.14-eef5221. The same commit has the same name on
// every library, whenever and wherever it is deployed. Usage:
//
//   node scripts/release.mjs
//
// A deploy stamps it into the web Worker, which says it in every answer's
// Server-Timing header (apps/web/lib/server-timing.ts). Files that differ
// from their commit end in -changed; a copy that is not a clone
// (scripts/update-code.mjs) is "unversioned".
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

export function release(cwd = root) {
	const git = (...args) => {
		const result = spawnSync("git", args, {
			cwd,
			encoding: "utf8",
			// The commit's day in UTC, whatever this computer's zone.
			env: { ...process.env, TZ: "UTC" },
		});
		return result.status === 0 ? result.stdout.trim() : null;
	};
	// Only a folder that is itself the top of a clone has a commit of its own:
	// a copy kept inside some other repository is not that repository's commit.
	const top = git("rev-parse", "--show-toplevel");
	if (top === null || realpathSync(top) !== realpathSync(cwd))
		return "unversioned";
	const name = git(
		"log",
		"-1",
		"--abbrev=7",
		"--date=format-local:%Y.%m.%d",
		"--format=%cd-%h",
	);
	if (!name || !/^[\w.-]+$/.test(name)) return "unversioned";
	const changed = git("status", "--porcelain", "--untracked-files=no");
	return changed ? `${name}-changed` : name;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href)
	console.log(release());
