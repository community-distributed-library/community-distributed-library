/**
 * What a repair session hands the ops Worker to propose: a title, an account
 * and whole files. The session holds no GitHub credential; the ops Worker
 * makes the branch and the pull request as its GitHub App. This file is the
 * fence in front of that: what is refused here never reaches GitHub.
 */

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
 * A path inside the repository, and not one of GitHub's or git's: workflows
 * change only through the owner. The App has no right to change a workflow
 * either, so GitHub refuses one too.
 */
function allowed(path: unknown): path is string {
	if (typeof path !== "string" || path === "" || path.length > 200)
		return false;
	// Control characters and a backslash have no place in a path here.
	if (/[\u0000-\u001f\u007f\\]/.test(path)) return false;
	const steps = path.split("/");
	if (steps.some((step) => step === "" || step === "." || step === ".."))
		return false;
	return !/^\.(github|git)$/i.test(steps[0] ?? "");
}

/** GitHub closes an issue for these words; a person closes a repair's issue. */
export const CLOSES = /\b(close[sd]?|fix(e[sd])?|resolve[sd]?)\s+#\d+/i;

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
	if (CLOSES.test(title) || CLOSES.test(body))
		throw new Error("Do not close an issue: a person does.");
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
