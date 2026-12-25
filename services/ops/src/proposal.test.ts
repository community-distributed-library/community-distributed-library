import { describe, expect, it } from "vitest";
import { MAX_BYTES, MAX_FILES, proposal } from "./proposal.ts";

const one = (extra: Record<string, unknown> = {}) => ({
	title: "A loan that is cancelled frees its copy",
	body: "The copy stayed held. It is freed with the loan now.",
	files: [{ path: "services/core/src/loans.ts", content: "export {};\n" }],
	...extra,
});

describe("what a session may propose", () => {
	it("takes a title, an account and whole files, and a file to delete", () => {
		expect(
			proposal(
				one({
					files: [
						{ path: "services/core/src/loans.ts", content: "export {};\n" },
						{ path: "services/core/src/old.ts", content: null },
					],
				}),
			),
		).toEqual({
			title: "A loan that is cancelled frees its copy",
			body: "The copy stayed held. It is freed with the loan now.",
			files: [
				{ path: "services/core/src/loans.ts", content: "export {};\n" },
				{ path: "services/core/src/old.ts", content: null },
			],
		});
	});

	it.each([
		["a workflow", ".github/workflows/deploy.yml"],
		["anything else of GitHub's", ".github/review.md"],
		["GitHub's folder in other letters", ".GitHub/workflows/x.yml"],
		["git's own folder", ".git/config"],
		["a path from the root", "/etc/passwd"],
		["a path that climbs out", "services/../../x.ts"],
		["a path that climbs out at its end", "services/.."],
		["a path with a dot step", "./services/x.ts"],
		["a path with an empty step", "services//x.ts"],
		["a path that ends in a slash", "services/"],
		["a path with a backslash", "services\\x.ts"],
		["a path with a control character", "services/x\n.ts"],
		["an empty path", ""],
		["a path that is too long", `a/${"b".repeat(300)}.ts`],
	])("refuses %s", (_name, path) => {
		expect(() => proposal(one({ files: [{ path, content: "x" }] }))).toThrow(
			"That path may not be proposed.",
		);
	});

	it("refuses a path that is not text, and a content that is neither text nor null", () => {
		expect(() => proposal(one({ files: [{ path: 7, content: "x" }] }))).toThrow(
			"That path may not be proposed.",
		);
		expect(() =>
			proposal(one({ files: [{ path: "a.ts", content: 7 }] })),
		).toThrow("A file is its whole text, or null to delete it.");
		expect(() => proposal(one({ files: [{ path: "a.ts" }] }))).toThrow(
			"A file is its whole text, or null to delete it.",
		);
	});

	it("refuses one path named twice", () => {
		expect(() =>
			proposal(
				one({
					files: [
						{ path: "a.ts", content: "x" },
						{ path: "a.ts", content: null },
					],
				}),
			),
		).toThrow("A path is named once.");
	});

	it("refuses no files, more files than the most, and more text than the most", () => {
		for (const files of [undefined, "a.ts", [], [null]])
			expect(() => proposal(one({ files }))).toThrow();
		const many = Array.from({ length: MAX_FILES + 1 }, (_, index) => ({
			path: `a/${index}.ts`,
			content: "x",
		}));
		expect(() => proposal(one({ files: many }))).toThrow(
			`At most ${MAX_FILES} files.`,
		);
		expect(proposal(one({ files: many.slice(1) })).files).toHaveLength(
			MAX_FILES,
		);
		// Counted in bytes, not in letters.
		expect(() =>
			proposal(
				one({
					files: [{ path: "a.ts", content: "é".repeat(MAX_BYTES / 2 + 1) }],
				}),
			),
		).toThrow("Too much text.");
		expect(
			proposal(
				one({ files: [{ path: "a.ts", content: "x".repeat(MAX_BYTES) }] }),
			).files,
		).toHaveLength(1);
	});

	it("refuses a title that is missing, too long or more than one line, and an account that is too long", () => {
		for (const title of [undefined, "", "   ", "x".repeat(121), "a\nb", 7])
			expect(() => proposal(one({ title }))).toThrow(
				"Give a title: one line, 120 letters at most.",
			);
		for (const body of [undefined, 7, "x".repeat(4001)])
			expect(() => proposal(one({ body }))).toThrow(
				"Give an account of the fault and the fix: 4000 letters at most.",
			);
	});

	it("refuses words that would close an issue", () => {
		for (const words of ["Closes #7", "fixes #7.", "This Resolves #12"])
			expect(() => proposal(one({ body: words }))).toThrow(
				"Do not close an issue: a person does.",
			);
		expect(() => proposal(one({ title: "Fixes #7" }))).toThrow(
			"Do not close an issue: a person does.",
		);
	});
});
