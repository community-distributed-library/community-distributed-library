#!/usr/bin/env node
// Bring a copy of the code that was downloaded, not cloned with git, up to
// the latest version. Usage:
//
//   node scripts/update-code.mjs --dry-run   # say what would change; change nothing
//   node scripts/update-code.mjs             # change it
//   node scripts/update-code.mjs --from <folder>   # take the code from a folder instead
//
// A git clone updates with `git pull`; this refuses to run in one. It
// downloads the latest code from GitHub into a temporary folder and copies
// it over this one, except what is the operator's own: libraries.json, .keys/
// and every .env file are never read, written or removed, nor is
// node_modules. A file the code no longer has is removed only if an earlier
// update put it here (the list in .cdl-files), so nothing the operator made
// is touched. Needs nothing installed: it runs before `npm i`.
import { spawnSync } from "node:child_process";
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	rmSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, normalize, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const TARBALL =
	"https://github.com/community-distributed-library/community-distributed-library/archive/refs/heads/main.tar.gz";
/** The list of files the last update put here, to know what the code dropped. */
export const LIST = ".cdl-files";

/** The operator's own: never copied over, never removed. Paths use "/". */
export function isProtected(path) {
	const [top, ...rest] = path.split("/");
	return (
		top === "libraries.json" ||
		top === ".keys" ||
		top === ".git" ||
		top === LIST ||
		(rest.length === 0 && /^\.env/.test(top)) ||
		path.split("/").includes("node_modules")
	);
}

/** True when the folder holds this project's code. */
export function looksLikeTheCode(dir) {
	return (
		existsSync(join(dir, "scripts", "libraries.mjs")) &&
		existsSync(join(dir, "libraries.example.json")) &&
		existsSync(join(dir, "package.json"))
	);
}

/** Every file under a folder, as "/"-separated paths, leaving out protected ones. */
export function filesIn(dir, prefix = "") {
	const found = [];
	for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
		const path = prefix ? `${prefix}/${entry.name}` : entry.name;
		if (isProtected(path)) continue;
		if (entry.isDirectory()) found.push(...filesIn(dir, path));
		else if (entry.isFile()) found.push(path);
	}
	return found.sort();
}

/** A path from the list that stays inside the folder it names a file in. */
function safe(path) {
	return (
		typeof path === "string" &&
		path.length > 0 &&
		!isAbsolute(path) &&
		!normalize(path)
			.split(sep)
			.some((part) => part === "..") &&
		!isProtected(path)
	);
}

/**
 * What an update from `from` would do to `root`: files to add, to change and
 * to remove. With `dryRun` false, it does it and writes the new list.
 */
export function update({ root, from, dryRun = true }) {
	if (!looksLikeTheCode(from))
		throw new Error(`${from} does not hold this project's code`);
	const incoming = filesIn(from);
	const added = [];
	const changed = [];
	for (const path of incoming) {
		const here = join(root, path);
		if (!existsSync(here)) added.push(path);
		else if (!readFileSync(here).equals(readFileSync(join(from, path))))
			changed.push(path);
	}
	const listPath = join(root, LIST);
	const before = existsSync(listPath)
		? readFileSync(listPath, "utf8").split("\n").filter(safe)
		: null;
	const keep = new Set(incoming);
	const removed = (before ?? []).filter(
		(path) => !keep.has(path) && existsSync(join(root, path)),
	);

	if (!dryRun) {
		for (const path of [...added, ...changed]) {
			const target = join(root, path);
			mkdirSync(dirname(target), { recursive: true });
			copyFileSync(join(from, path), target);
		}
		for (const path of removed) unlinkSync(join(root, path));
		writeFileSync(listPath, incoming.join("\n") + "\n");
	}
	return { added, changed, removed, firstUpdate: before === null };
}

/** Download the latest code into a new temporary folder; returns both folders. */
async function download() {
	const work = mkdtempSync(join(tmpdir(), "cdl-update-"));
	try {
		const reply = await fetch(TARBALL, {
			signal: AbortSignal.timeout(120_000),
		});
		if (!reply.ok) throw new Error(`GitHub answered ${reply.status}`);
		const archive = join(work, "code.tar.gz");
		writeFileSync(archive, Buffer.from(await reply.arrayBuffer()));
		const code = join(work, "code");
		mkdirSync(code);
		const tar = spawnSync(
			"tar",
			["-xzf", archive, "-C", code, "--strip-components=1"],
			{ stdio: ["ignore", "ignore", "inherit"] },
		);
		if (tar.status !== 0) throw new Error("Could not unpack the download");
		return { work, code };
	} catch (error) {
		rmSync(work, { recursive: true, force: true });
		throw error;
	}
}

async function main() {
	const args = process.argv.slice(2);
	const dryRun = args.includes("--dry-run");
	const at = args.indexOf("--from");
	const root = fileURLToPath(new URL("..", import.meta.url));

	if (existsSync(join(root, ".git"))) {
		console.error(
			"This folder is a git clone: update it with `git pull` instead.",
		);
		process.exit(2);
	}
	if (!looksLikeTheCode(root)) {
		console.error(`${root} does not look like the project's folder.`);
		process.exit(2);
	}

	let work = null;
	let from;
	if (at >= 0) {
		from = args[at + 1];
		if (!from) {
			console.error("--from needs a folder");
			process.exit(2);
		}
	} else {
		console.log("Downloading the latest code from GitHub…");
		({ work, code: from } = await download());
	}
	// Only the folder made above is ever removed, and only that one.
	const clean = () => {
		if (work) rmSync(work, { recursive: true, force: true });
	};
	process.on("SIGINT", () => {
		clean();
		process.exit(130);
	});

	try {
		const { added, changed, removed, firstUpdate } = update({
			root,
			from,
			dryRun,
		});
		for (const path of added) console.log(`+ ${path}`);
		for (const path of changed) console.log(`~ ${path}`);
		for (const path of removed) console.log(`- ${path}`);
		const verb = dryRun ? "Would add" : "Added";
		console.log(
			`\n${verb} ${added.length}, ${dryRun ? "change" : "changed"} ${changed.length}, ${dryRun ? "remove" : "removed"} ${removed.length} files.` +
				" libraries.json, .keys/, .env and node_modules are left as they are.",
		);
		if (firstUpdate)
			console.log(
				"First update here: files the code has dropped since you downloaded it stay until the next one.",
			);
		if (dryRun) console.log("Nothing was changed (--dry-run).");
		else if (added.length || changed.length || removed.length)
			console.log("Now run `npm i`.");
	} finally {
		clean();
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
	main().catch((error) => {
		console.error(`✗ ${error.message}`);
		process.exit(1);
	});
