/**
 * What a repair session hands the ops Worker to propose: a title, an account
 * and whole files. The session holds no GitHub credential; the ops Worker
 * makes the branch and the pull request as its GitHub App. This file is the
 * fence in front of that: what is refused here never reaches GitHub.
 */

import { placed } from "./gate.ts";

export const MAX_FILES = 20;
/** All the files' text together, in bytes (UTF-8). */
export const MAX_BYTES = 500_000;

export interface Proposal {
	title: string;
	body: string;
	/** A file's whole new text, or null to delete it. */
	files: { path: string; content: string | null }[];
}

const NO_PATH = "That path may not be proposed.";

/**
 * A path of code in a place a repair works in (`placed`, the gate's own
 * rule, so the two cannot drift apart). The session is taken to be in a
 * stranger's hands, and its pull request runs in CI and is read by a second
 * session: so no package file, no settings, no script, no dot folder, no
 * document, nothing of GitHub's or git's, and not the ops Worker. The App has
 * no right to change a workflow either, so GitHub refuses one too.
 */
function allowed(path: unknown): path is string {
	if (typeof path !== "string" || path === "" || path.length > 200)
		return false;
	// Control characters have no place in a path here.
	if (/[\u0000-\u001f\u007f]/.test(path)) return false;
	return placed(path);
}

/** GitHub closes an issue for these words; a person closes a repair's issue. */
const CLOSES =
	/\b(close[sd]?|fix(e[sd])?|resolve[sd]?)\b[\s:]*(#\d+|gh-\d+|[\w.-]+\/[\w.-]+#\d+|https?:\/\/\S+\/(issues|pull)\/\d+)/i;
/** A name GitHub would tell, or words that stop the checks of a commit. */
const TELLS =
	/@\w|\[(skip ci|ci skip|no ci|skip actions|actions skip)\]|^skip-checks:/im;
/** A line git reads as a trailer that names somebody. */
const TRAILER = /^[\w-]+:\s.*<[^>\n]*>\s*$/m;

/**
 * The session's own words, before they go anywhere public: a title, an
 * account, a note. Throws when they would do more than say something.
 */
export function plain(text: string): void {
	if (CLOSES.test(text))
		throw new Error("Do not close an issue: a person does.");
	if (TELLS.test(text) || TRAILER.test(text))
		throw new Error(
			'Plain words only: no "@", no "[skip ci]" or the like, and no line such as "Co-authored-by: …".',
		);
}

/** The proposal, checked. Throws, in words the session can act on. */
export function proposal(given: {
	title?: unknown;
	body?: unknown;
	files?: unknown;
}): Proposal {
	const { title, body, files } = given;
	if (
		typeof title !== "string" ||
		title.trim() === "" ||
		title.length > 120 ||
		/[\r\n]/.test(title)
	)
		throw new Error("Give a title: one line, 120 letters at most.");
	if (typeof body !== "string" || body.length > 4000)
		throw new Error(
			"Give an account of the fault and the fix: 4000 letters at most.",
		);
	plain(title);
	plain(body);
	if (!Array.isArray(files) || files.length === 0)
		throw new Error("Give the files that change.");
	if (files.length > MAX_FILES) throw new Error(`At most ${MAX_FILES} files.`);
	const seen = new Set<string>();
	let bytes = 0;
	const checked = files.map((file: unknown) => {
		const { path, content } = (file ?? {}) as {
			path?: unknown;
			content?: unknown;
		};
		if (!allowed(path)) throw new Error(NO_PATH);
		if (content !== null && typeof content !== "string")
			throw new Error("A file is its whole text, or null to delete it.");
		if (seen.has(path)) throw new Error("A path is named once.");
		seen.add(path);
		if (content !== null) bytes += new TextEncoder().encode(content).length;
		if (bytes > MAX_BYTES) throw new Error("Too much text.");
		return { path, content };
	});
	return { title: title.trim(), body, files: checked };
}
