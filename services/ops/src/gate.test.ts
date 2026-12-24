import { describe, expect, it } from "vitest";
import type { Facts } from "./github.ts";
import {
	ACCESS,
	MAX_FILES,
	MAX_LINES,
	RULES,
	SIGN_IN_AND_ACCESS_FILES,
	judge,
} from "./gate.ts";

type File = Facts["files"][number];

const file = (name: string, extra: Partial<File> = {}): File => ({
	name,
	previous: null,
	status: "modified",
	additions: 1,
	deletions: 1,
	patch: "@@ -1 +1 @@\n-const a = 1;\n+const a = 2;",
	...extra,
});

/** A pull request every rule lets through. */
function passing(): Facts {
	return {
		number: 7,
		open: true,
		draft: false,
		ours: true,
		branch: "claude/fix-the-thing",
		head: "abc123",
		merged: false,
		mergeSha: null,
		files: [
			file("services/core/src/shelf.ts"),
			file("services/core/src/shelf.test.ts"),
		],
		filesComplete: true,
		checks: [
			{
				name: "check",
				app: "github-actions",
				status: "completed",
				conclusion: "success",
			},
		],
		checksComplete: true,
		statuses: [
			{
				context: "review/verdict",
				state: "success",
				creator: "github-actions[bot]",
			},
		],
		issue: { open: true, labels: [] },
	};
}

const wait = (rule: string) => ({ decision: "wait", rule });

/** One failing case per rule: a change to `passing()` and the rule it breaks. */
const cases: [string, (facts: Facts) => void, unknown][] = [
	["off", () => {}, wait("off")],
	["issue closed", (f) => void (f.issue.open = false), wait("issue")],
	["hold label", (f) => void (f.issue.labels = ["hold"]), wait("hold")],
	["closed pull request", (f) => void (f.open = false), wait("pull_request")],
	["draft", (f) => void (f.draft = true), wait("pull_request")],
	["not ours", (f) => void (f.ours = false), wait("pull_request")],
	["not a claude branch", (f) => void (f.branch = "fix"), wait("pull_request")],
	[
		"branch only contains claude/",
		(f) => void (f.branch = "x/claude/fix"),
		wait("pull_request"),
	],
	[
		"files not all listed",
		(f) => void (f.filesComplete = false),
		wait("pull_request"),
	],
	[
		"checks not all listed",
		(f) => void (f.checksComplete = false),
		wait("checks"),
	],
	[
		"a file outside the roots",
		(f) => void f.files.push(file("README.md")),
		wait("paths"),
	],
	[
		"no test",
		(f) => void (f.files = [file("services/core/src/shelf.ts")]),
		wait("test"),
	],
	[
		"a test only removed",
		(f) => void (f.files[1]!.status = "removed"),
		wait("test"),
	],
	[
		"a test only renamed",
		(f) => void (f.files[1]!.status = "renamed"),
		wait("test"),
	],
	[
		"too many files",
		(f) => {
			for (let i = 0; i < MAX_FILES - 1; i++)
				f.files.push(file(`services/core/src/more${i}.ts`));
		},
		wait("size"),
	],
	[
		"too many lines",
		(f) => void (f.files[0]!.additions = MAX_LINES),
		wait("size"),
	],
	[
		"a file without a patch",
		(f) => void (f.files[0]!.patch = null),
		wait("access"),
	],
	[
		"a removed guard",
		(f) =>
			void (f.files[0]!.patch =
				"@@ -1 +0,0 @@\n-if (!member) return new Response(null, { status: 401 });"),
		wait("access"),
	],
	[
		"a removed line in a different spelling",
		(f) => void (f.files[0]!.patch = "@@ -1 +0,0 @@\n-const isAdmin = true;"),
		wait("access"),
	],
	[
		"an added call out",
		(f) =>
			void (f.files[0]!.patch =
				'@@ -0,0 +1 @@\n+await fetch("https://example.org/x");'),
		wait("hosts"),
	],
	[
		"an added address",
		(f) => void (f.files[0]!.patch = "@@ -0,0 +1 @@\n+const u = 'http://a.b';"),
		wait("hosts"),
	],
	[
		"an added workers.dev",
		(f) => void (f.files[0]!.patch = "@@ -0,0 +1 @@\n+x.workers.dev"),
		wait("hosts"),
	],
	[
		"an added socket",
		(f) => void (f.files[0]!.patch = "@@ -0,0 +1 @@\n+new WebSocket(x)"),
		wait("hosts"),
	],
	[
		"an added connect",
		(f) => void (f.files[0]!.patch = "@@ -0,0 +1 @@\n+connect(x)"),
		wait("hosts"),
	],
	[
		"a check failed",
		(f) => void (f.checks[0]!.conclusion = "failure"),
		wait("checks"),
	],
	[
		"a failed check of another app",
		(f) =>
			void f.checks.push({
				name: "x",
				app: "other",
				status: "completed",
				conclusion: "failure",
			}),
		wait("checks"),
	],
	[
		"a review that says no",
		(f) => void (f.statuses[0]!.state = "failure"),
		wait("review"),
	],
];

describe("judge", () => {
	it("merges a pull request every rule lets through", () => {
		expect(judge(passing(), true)).toEqual({ decision: "merge" });
	});

	it.each(cases)("%s", (name, change, expected) => {
		const facts = passing();
		change(facts);
		expect(judge(facts, name !== "off")).toEqual(expected);
	});

	it("names only rules from the list, in a form a sentence can carry", () => {
		const named = new Set<string>();
		for (const [name, change] of cases) {
			const facts = passing();
			change(facts);
			const verdict = judge(facts, name !== "off");
			if (verdict.decision === "wait") named.add(verdict.rule);
		}
		expect([...named].sort()).toEqual([...RULES].sort());
		for (const rule of RULES) expect(rule).toMatch(/^[a-z_]+$/);
	});

	it("says not yet while a check runs", () => {
		const facts = passing();
		facts.checks[0]!.status = "in_progress";
		facts.checks[0]!.conclusion = null;
		expect(judge(facts, true)).toEqual({ decision: "not_yet" });
	});

	it("says not yet when no check named check has run", () => {
		const facts = passing();
		facts.checks[0]!.name = "lint";
		expect(judge(facts, true)).toEqual({ decision: "not_yet" });
	});

	it("does not count a check named check from another app", () => {
		const facts = passing();
		facts.checks[0]!.app = "some-other-app";
		expect(judge(facts, true)).toEqual({ decision: "not_yet" });
	});

	it("lets skipped and neutral checks of GitHub Actions pass", () => {
		const facts = passing();
		for (const conclusion of ["skipped", "neutral"])
			facts.checks.push({
				name: "extra",
				app: "github-actions",
				status: "completed",
				conclusion,
			});
		expect(judge(facts, true)).toEqual({ decision: "merge" });
	});

	it("ignores another app's check that did not fail", () => {
		const facts = passing();
		facts.checks.push({
			name: "x",
			app: "other",
			status: "in_progress",
			conclusion: null,
		});
		expect(judge(facts, true)).toEqual({ decision: "merge" });
	});

	it("says not yet while the review is pending or missing", () => {
		const pending = passing();
		pending.statuses[0]!.state = "pending";
		expect(judge(pending, true)).toEqual({ decision: "not_yet" });
		const none = passing();
		none.statuses = [];
		expect(judge(none, true)).toEqual({ decision: "not_yet" });
	});

	it("counts a verdict by anyone but GitHub Actions as absent", () => {
		const facts = passing();
		facts.statuses = [
			{ context: "review/verdict", state: "success", creator: "our-owner" },
		];
		expect(judge(facts, true)).toEqual({ decision: "not_yet" });
	});

	it("reads the newest verdict of GitHub Actions, past one from someone else", () => {
		const facts = passing();
		facts.statuses = [
			{ context: "review/verdict", state: "success", creator: "our-owner" },
			{
				context: "review/verdict",
				state: "failure",
				creator: "github-actions[bot]",
			},
			{
				context: "review/verdict",
				state: "success",
				creator: "github-actions[bot]",
			},
		];
		expect(judge(facts, true)).toEqual(wait("review"));
	});

	it("tells a pull request that can never merge before it waits for checks", () => {
		const facts = passing();
		facts.checks = [];
		facts.files.push(file("README.md"));
		expect(judge(facts, true)).toEqual(wait("paths"));
	});

	it("merges at exactly the file and line limits, and waits one past", () => {
		const at = passing();
		for (let i = 0; i < MAX_FILES - 2; i++)
			at.files.push(
				file(`services/core/src/more${i}.ts`, { additions: 0, deletions: 0 }),
			);
		at.files[0]!.additions = MAX_LINES - 1;
		at.files[0]!.deletions = 0;
		at.files[1]!.additions = 1;
		at.files[1]!.deletions = 0;
		expect(at.files).toHaveLength(MAX_FILES);
		expect(judge(at, true)).toEqual({ decision: "merge" });

		const lines = structuredClone(at);
		lines.files[1]!.additions = 2;
		expect(judge(lines, true)).toEqual(wait("size"));

		const files = structuredClone(at);
		files.files.push(
			file("services/core/src/one-more.ts", { additions: 0, deletions: 0 }),
		);
		expect(judge(files, true)).toEqual(wait("size"));
	});

	it("counts deletions as changed lines too", () => {
		const facts = passing();
		facts.files[0]!.additions = 0;
		facts.files[0]!.deletions = MAX_LINES + 1;
		expect(judge(facts, true)).toEqual(wait("size"));
	});

	it("accepts the three allowed roots", () => {
		for (const name of [
			"services/convo/src/a.ts",
			"apps/web/app/shelf/page.tsx",
			"packages/tools/src/a.ts",
		]) {
			const facts = passing();
			facts.files[0] = file(name);
			expect(judge(facts, true)).toEqual({ decision: "merge" });
		}
	});

	it("counts a test under e2e as a test, and reads no access rule into it", () => {
		const facts = passing();
		facts.files = [
			file("services/core/src/shelf.ts"),
			file("apps/web/e2e/shelf.ts", {
				patch:
					'@@ -1 +1 @@\n-const role = "admin";\n+await fetch("https://example.org/x");',
			}),
		];
		expect(judge(facts, true)).toEqual({ decision: "merge" });
	});

	it("reads a source file for its access rule even when a test goes with it", () => {
		const facts = passing();
		facts.files[0]!.patch = "@@ -1 +1 @@\n-const token = 1;\n+const a = 1;";
		expect(judge(facts, true)).toEqual(wait("access"));
	});

	it("reads every line that starts with a sign as a change, headers included", () => {
		const facts = passing();
		facts.files[0]!.patch = "@@ -1 +1 @@\n--- admin only\n+const a = 2;";
		expect(judge(facts, true)).toEqual(wait("access"));
		facts.files[0]!.patch = "@@ -0,0 +1 @@\n+++ https://example.org";
		expect(judge(facts, true)).toEqual(wait("hosts"));
	});

	it.each([
		"member.id",
		"viewer",
		"borrower",
		"lender",
		"the place",
		"private",
		"visible",
		"hidden",
		"scopes",
	])("waits on a removed line that holds %s", (word) => {
		const facts = passing();
		facts.files[0]!.patch = `@@ -1 +0,0 @@\n-const x = ${word};`;
		expect(judge(facts, true)).toEqual(wait("access"));
	});

	it.each([
		"return;",
		"\t\treturn x;",
		"if (false) go();",
		"if (true) go();",
		"const a = b || true;",
		"const a = b && false;",
	])("waits on an added line that short-circuits: %s", (line) => {
		const facts = passing();
		facts.files[0]!.patch = `@@ -0,0 +1 @@\n+${line}`;
		expect(judge(facts, true)).toEqual(wait("access"));
	});

	it("does not read an added line for the access rule, nor a removed one for hosts", () => {
		const facts = passing();
		facts.files[0]!.patch =
			'@@ -1 +1 @@\n-const u = "https://example.org";\n+const role = "x";';
		expect(judge(facts, true)).toEqual({ decision: "merge" });
	});

	it("has an access pattern that ignores case", () => {
		expect(ACCESS.test("Unauthorized")).toBe(true);
		expect(ACCESS.test("return 403;")).toBe(true);
		expect(ACCESS.test("const a = 4030;")).toBe(false);
	});
});

describe("paths", () => {
	const forbidden = [
		"services/ops/src/gate.ts",
		"services/core/src/migrations/0001.ts",
		"packages/contracts/src/migrations/x.ts",
		"apps/web/migrations/x.ts",
		".github/workflows/deploy.yml",
		"scripts/ops.mjs",
		"apps/web/scripts/x.ts",
		"docs/runbooks/README.md",
		"apps/web/docs/x.md",
		".claude/skills/x.md",
		"AGENTS.md",
		"CLAUDE.md",
		"apps/web/AGENTS.md",
		"package.json",
		"apps/web/package.json",
		"packages/tools/src/package.json",
		"package-lock.json",
		"apps/web/package-lock.json",
		"apps/web/wrangler.jsonc",
		"apps/web/wrangler.our-street.json",
		"services/core/src/checks.ts",
		"packages/contracts/src/checks.ts",
		"packages/languages/src/en/web.ts",
		"packages/design/src/tokens.ts",
		"services/core/src/../../ops/src/gate.ts",
		"/services/core/src/shelf.ts",
		"services/core/src//shelf.ts",
		"services/core/src/./shelf.ts",
		"services\\core\\src\\shelf.ts",
		"Services/Ops/src/gate.ts",
		"apps/Web/App/Admin/Guard.ts",
		"services/core/shelf.ts",
		"services/core/src",
		"packages/tools/shelf.ts",
		"apps/webby/x.ts",
		...SIGN_IN_AND_ACCESS_FILES.map((entry) =>
			entry.endsWith("/") ? `${entry}guard.ts` : entry,
		),
	];

	it.each(forbidden)("waits on %s", (name) => {
		for (const make of [
			() => file(name),
			() => file("services/core/src/shelf.ts", { previous: name }),
			() => file(name, { previous: "services/core/src/shelf.ts" }),
		]) {
			const facts = passing();
			facts.files.push(make());
			expect(judge(facts, true)).toEqual(wait("paths"));
		}
	});

	it("lists every access file under an allowed root, with no repeat", () => {
		expect(new Set(SIGN_IN_AND_ACCESS_FILES).size).toBe(
			SIGN_IN_AND_ACCESS_FILES.length,
		);
		for (const name of SIGN_IN_AND_ACCESS_FILES)
			expect(name).toMatch(
				/^(services\/[^/]+\/src\/|apps\/web\/|packages\/[^/]+\/src\/)/,
			);
	});

	it("keeps the sign-in and access files of the code it names", () => {
		for (const name of [
			"services/core/src/auth.ts",
			"services/core/src/sessions.ts",
			"services/mcp/src/consent.ts",
			"apps/web/proxy.ts",
			"apps/web/lib/session.ts",
			"apps/web/lib/markdown.ts",
			"apps/web/app/admin/",
		])
			expect(SIGN_IN_AND_ACCESS_FILES).toContain(name);
	});
});

describe("a change that touches access without a word the pattern knows", () => {
	it("waits on access when the only change removes a guard", () => {
		const facts = passing();
		facts.files[0] = file("apps/web/app/shelf/page.tsx", {
			additions: 0,
			deletions: 1,
			patch:
				"@@ -1 +0,0 @@\n-if (!member) return new Response(null, { status: 401 });",
		});
		expect(judge(facts, true)).toEqual(wait("access"));
	});

	it("waits on hosts when the only change adds a call out", () => {
		const facts = passing();
		facts.files[0] = file("apps/web/app/shelf/page.tsx", {
			additions: 1,
			deletions: 0,
			patch: '@@ -0,0 +1 @@\n+await fetch("https://example.org/x");',
		});
		expect(judge(facts, true)).toEqual(wait("hosts"));
	});
});
