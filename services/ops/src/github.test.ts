import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Env } from "./env.ts";
import {
	comment,
	facts,
	merge,
	open,
	part,
	ticket,
	ticketBody,
} from "./github.ts";

/** An app's key, made for the tests: PKCS#8 in PEM, as scripts/ops.mjs sets it. */
let privateKey = "";
beforeAll(async () => {
	const pair = (await crypto.subtle.generateKey(
		{
			name: "RSASSA-PKCS1-v1_5",
			modulusLength: 2048,
			publicExponent: new Uint8Array([1, 0, 1]),
			hash: "SHA-256",
		},
		true,
		["sign", "verify"],
	)) as CryptoKeyPair;
	const der = (await crypto.subtle.exportKey(
		"pkcs8",
		pair.privateKey,
	)) as ArrayBuffer;
	privateKey = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...new Uint8Array(der)))}\n-----END PRIVATE KEY-----\n`;
});

/** A database that remembers one ticket. */
function db(known: number | null = null) {
	const kept: unknown[][] = [];
	return {
		kept,
		prepare: (sql: string) => {
			let values: unknown[] = [];
			const self = {
				bind: (...given: unknown[]) => ((values = given), self),
				first: async () => (known === null ? null : { issue: known }),
				run: async () => (kept.push([sql, ...values]), {}),
			};
			return self;
		},
	};
}

const env = (database: ReturnType<typeof db>, extra: Partial<Env> = {}) =>
	({
		DB: database,
		GITHUB_REPOSITORY: "example/library",
		GITHUB_APP_ID: "12",
		GITHUB_INSTALLATION: "34",
		GITHUB_APP_KEY: privateKey,
		...extra,
	}) as unknown as Env;

const alert = {
	id: "0a1b",
	name: "job.missed backup (our-street-core)",
	text: "Real-Time Issue 'job.missed backup' detected in our-street-core. - Issue ID: 1",
};

/** GitHub, answering from a list; returns every call made. */
function github(state: "open" | "closed" = "open") {
	const calls: { method: string; url: string; body: string }[] = [];
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string, init: RequestInit) => {
			calls.push({
				method: String(init.method),
				url,
				body: String(init.body ?? ""),
			});
			if (url.endsWith("/access_tokens"))
				return Response.json({ token: "a pass" });
			if (init.method === "GET") return Response.json({ state });
			return Response.json({ number: 7 }, { status: 201 });
		}),
	);
	return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("an issue for a failure", () => {
	it("names the part that failed, and never the library", () => {
		expect(part(alert.name)).toBe("core");
		expect(part("TypeError: x (cdl-metadata)")).toBe("metadata");
		expect(part("CDL: our-street: a Worker is failing")).toBeNull();
		const body = ticketBody(alert);
		expect(body).toContain("docs/runbooks/job-missed.md");
		expect(body).toContain("0a1b");
		expect(body).not.toContain("our-street");
		expect(body).not.toContain("backup");
	});

	it("is opened once, signed in as the app, and remembered", async () => {
		const calls = github();
		const database = db();
		expect(await ticket(env(database), alert, 1000)).toEqual({
			issue: 7,
			key: expect.stringMatching(/^[0-9a-f]{16}$/),
			fresh: true,
		});
		expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
			"POST https://api.github.com/app/installations/34/access_tokens",
			"POST https://api.github.com/repos/example/library/issues",
		]);
		const sent = JSON.parse(calls[1]?.body ?? "{}");
		expect(sent.title).toBe("A Worker is failing (core)");
		expect(sent.labels).toEqual(["alert"]);
		expect(JSON.stringify(sent)).not.toContain("our-street");
		expect(database.kept[0]?.slice(2)).toEqual([7, 1000]);
	});

	it("is added to while it is open, when the failure comes again", async () => {
		const calls = github("open");
		const database = db(7);
		expect(await ticket(env(database), alert, 1000)).toMatchObject({
			issue: 7,
			fresh: false,
		});
		expect(calls.map((call) => `${call.method} ${call.url}`).slice(1)).toEqual([
			"GET https://api.github.com/repos/example/library/issues/7",
			"POST https://api.github.com/repos/example/library/issues/7/comments",
		]);
		expect(calls[2]?.body).not.toContain("our-street");
		expect(database.kept).toHaveLength(0);
	});

	it("is opened anew when the one before was closed", async () => {
		const calls = github("closed");
		const database = db(3);
		expect(await ticket(env(database), alert, 1000)).toMatchObject({
			issue: 7,
			fresh: true,
		});
		expect(calls.at(-1)?.url).toBe(
			"https://api.github.com/repos/example/library/issues",
		);
		expect(database.kept).toHaveLength(1);
	});

	it("takes a line on an issue, signed in as the app", async () => {
		const calls = github();
		await comment(env(db()), 7, "A line.", 1000);
		expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
			"POST https://api.github.com/app/installations/34/access_tokens",
			"POST https://api.github.com/repos/example/library/issues/7/comments",
		]);
		expect(JSON.parse(calls[1]?.body ?? "{}")).toEqual({ body: "A line." });
	});

	it("says nothing where no app is set up", async () => {
		const calls = github();
		await comment(env(db(), { GITHUB_APP_KEY: "" }), 7, "A line.");
		expect(calls).toHaveLength(0);
	});

	it("is not opened where no app is set up", async () => {
		const calls = github();
		expect(await ticket(env(db(), { GITHUB_APP_KEY: "" }), alert)).toBeNull();
		expect(calls).toHaveLength(0);
	});
});

/** GitHub, answering each path from a table; returns every call made. */
function answering(
	table: Record<string, unknown | (() => Response)>,
): { method: string; url: string; body: string }[] {
	const calls: { method: string; url: string; body: string }[] = [];
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string, init: RequestInit) => {
			calls.push({
				method: String(init.method),
				url,
				body: String(init.body ?? ""),
			});
			if (url.endsWith("/access_tokens"))
				return Response.json({ token: "a pass" });
			const path = url.replace(
				"https://api.github.com/repos/example/library",
				"",
			);
			const found = table[path];
			if (found === undefined) return Response.json({}, { status: 404 });
			return typeof found === "function"
				? (found as () => Response)()
				: Response.json(found);
		}),
	);
	return calls;
}

const file = (name: string, extra: Record<string, unknown> = {}) => ({
	filename: name,
	status: "modified",
	additions: 2,
	deletions: 1,
	patch: "@@ -1 +1 @@",
	...extra,
});

const pullAnswer = (extra: Record<string, unknown> = {}) => ({
	state: "open",
	draft: false,
	merged: false,
	merge_commit_sha: "not-merged",
	changed_files: 2,
	head: {
		ref: "fix/core",
		sha: "abc123",
		repo: { full_name: "example/library" },
	},
	base: { ref: "main", repo: { full_name: "example/library" } },
	...extra,
});

const settled = {
	"/issues/7": {
		state: "open",
		labels: [{ name: "alert" }, { name: "claude" }],
	},
	"/commits/abc123/check-runs?per_page=100": {
		total_count: 1,
		check_runs: [
			{
				name: "check",
				app: { slug: "github-actions" },
				status: "completed",
				conclusion: "success",
			},
		],
	},
	"/commits/abc123/statuses?per_page=100": [
		{
			context: "review/verdict",
			state: "success",
			description: "Nothing found.",
			creator: { login: "github-actions[bot]" },
			target_url: "https://github.com/example/library/actions/runs/99",
		},
	],
	"/actions/runs/99": {
		path: ".github/workflows/review.yml",
		head_sha: "abc123",
		event: "pull_request",
		head_branch: "fix/core",
	},
};

describe("the facts of a pull request", () => {
	it("maps what GitHub says, signed in as the app", async () => {
		const calls = answering({
			"/pulls/5": pullAnswer(),
			"/pulls/5/files?per_page=100&page=1": [
				file("services/core/src/a.ts"),
				file("services/core/src/b.ts", {
					status: "renamed",
					previous_filename: "services/core/src/old.ts",
					patch: undefined,
				}),
			],
			...settled,
		});
		expect(await facts(env(db()), 5, 7, 1000)).toEqual({
			number: 5,
			open: true,
			draft: false,
			ours: true,
			branch: "fix/core",
			base: "main",
			fork: false,
			head: "abc123",
			merged: false,
			mergeSha: null,
			files: [
				{
					name: "services/core/src/a.ts",
					previous: null,
					status: "modified",
					additions: 2,
					deletions: 1,
					patch: "@@ -1 +1 @@",
				},
				{
					name: "services/core/src/b.ts",
					previous: "services/core/src/old.ts",
					status: "renamed",
					additions: 2,
					deletions: 1,
					patch: null,
				},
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
					description: "Nothing found.",
					creator: "github-actions[bot]",
				},
			],
			verdictRun: {
				path: ".github/workflows/review.yml",
				head: "abc123",
				event: "pull_request",
				branch: "fix/core",
			},
			moved: false,
			issue: { open: true, labels: ["alert", "claude"] },
		});
		expect(calls[0]?.url).toBe(
			"https://api.github.com/app/installations/34/access_tokens",
		);
		expect(calls.slice(1).every((call) => call.method === "GET")).toBe(true);
	});

	it("is not ours when the head is in another repository, and gives the merge commit once merged", async () => {
		answering({
			"/pulls/5": pullAnswer({
				state: "closed",
				draft: true,
				merged: true,
				merge_commit_sha: "def456",
				head: { ref: "x", sha: "abc123", repo: { full_name: "someone/else" } },
			}),
			"/pulls/5/files?per_page=100&page=1": [file("a.ts")],
			...settled,
			"/issues/7": { state: "closed", labels: [] },
		});
		expect(await facts(env(db()), 5, 7, 1000)).toMatchObject({
			open: false,
			draft: true,
			ours: false,
			fork: true,
			merged: true,
			mergeSha: "def456",
			issue: { open: false, labels: [] },
		});
	});

	it("reads three pages of files at most, and says when that was not all", async () => {
		const page = (n: number) =>
			Array.from({ length: 100 }, (_, i) => file(`f${n}-${i}.ts`));
		const calls = answering({
			"/pulls/5": pullAnswer({ changed_files: 301 }),
			"/pulls/5/files?per_page=100&page=1": page(1),
			"/pulls/5/files?per_page=100&page=2": page(2),
			"/pulls/5/files?per_page=100&page=3": page(3),
			"/pulls/5/files?per_page=100&page=4": page(4),
			...settled,
		});
		const found = await facts(env(db()), 5, 7, 1000);
		expect(found.files).toHaveLength(300);
		expect(found.filesComplete).toBe(false);
		expect(calls.some((call) => call.url.includes("page=4"))).toBe(false);
	});

	it("stops paging at a short page", async () => {
		const calls = answering({
			"/pulls/5": pullAnswer({ changed_files: 101 }),
			"/pulls/5/files?per_page=100&page=1": Array.from(
				{ length: 100 },
				(_, i) => file(`f${i}.ts`),
			),
			"/pulls/5/files?per_page=100&page=2": [file("last.ts")],
			...settled,
		});
		const found = await facts(env(db()), 5, 7, 1000);
		expect(found.files).toHaveLength(101);
		expect(found.filesComplete).toBe(true);
		expect(calls.some((call) => call.url.includes("page=3"))).toBe(false);
	});
});

describe("a head that moves while it is read", () => {
	it("is read again last, and says it moved when the head is not the first one", async () => {
		let reads = 0;
		const calls = answering({
			"/pulls/5": () => {
				reads += 1;
				return Response.json(
					reads === 1
						? pullAnswer()
						: pullAnswer({
								head: {
									ref: "fix/core",
									sha: "def456",
									repo: { full_name: "example/library" },
								},
							}),
				);
			},
			"/pulls/5/files?per_page=100&page=1": [file("a.ts"), file("b.ts")],
			...settled,
		});
		const found = await facts(env(db()), 5, 7, 1000);
		expect(found.moved).toBe(true);
		expect(found.head).toBe("abc123");
		expect(calls.at(-1)?.url).toBe(
			"https://api.github.com/repos/example/library/pulls/5",
		);
	});
});

describe("the run behind the verdict", () => {
	const reading = (
		statuses: Record<string, unknown>[],
		runs: Record<string, unknown> = {},
	) =>
		answering({
			"/pulls/5": pullAnswer(),
			"/pulls/5/files?per_page=100&page=1": [file("a.ts"), file("b.ts")],
			...settled,
			"/commits/abc123/statuses?per_page=100": statuses,
			...runs,
		});
	const verdict = (extra: Record<string, unknown> = {}) => ({
		context: "review/verdict",
		state: "success",
		creator: { login: "github-actions[bot]" },
		...extra,
	});

	it("is read from the newest verdict of GitHub Actions, past one from someone else", async () => {
		const calls = reading(
			[
				verdict({
					creator: { login: "our-owner" },
					target_url: "https://github.com/example/library/actions/runs/1",
				}),
				verdict({
					target_url:
						"https://github.com/example/library/actions/runs/99/job/3",
				}),
			],
			{ "/actions/runs/1": { path: "x" } },
		);
		expect((await facts(env(db()), 5, 7, 1000)).verdictRun?.path).toBe(
			".github/workflows/review.yml",
		);
		expect(calls.some((call) => call.url.endsWith("/actions/runs/1"))).toBe(
			false,
		);
	});

	it("is none when the verdict links no run, and nothing more is asked", async () => {
		for (const target_url of [
			undefined,
			"https://example.org/x",
			"https://github.com/example/library/actions/runs/x99",
		]) {
			const calls = reading([verdict({ target_url })]);
			expect((await facts(env(db()), 5, 7, 1000)).verdictRun).toBeNull();
			expect(calls.some((call) => call.url.includes("/actions/runs/"))).toBe(
				false,
			);
		}
	});

	it("is none when GitHub has no such run", async () => {
		reading([
			verdict({
				target_url: "https://github.com/example/library/actions/runs/404",
			}),
		]);
		expect((await facts(env(db()), 5, 7, 1000)).verdictRun).toBeNull();
	});
});

describe("how many checks were read", () => {
	const run = (i: number) => ({
		name: `check-${i}`,
		app: { slug: "github-actions" },
		status: "completed",
		conclusion: "success",
	});
	const reading = (total: number | undefined, read: number) =>
		answering({
			"/pulls/5": pullAnswer(),
			"/pulls/5/files?per_page=100&page=1": [file("a.ts"), file("b.ts")],
			...settled,
			"/commits/abc123/check-runs?per_page=100": {
				...(total === undefined ? {} : { total_count: total }),
				check_runs: Array.from({ length: read }, (_, i) => run(i)),
			},
		});

	it("is incomplete when GitHub has more than it listed", async () => {
		reading(101, 100);
		expect((await facts(env(db()), 5, 7, 1000)).checksComplete).toBe(false);
	});

	it("is incomplete when GitHub did not say how many", async () => {
		reading(undefined, 1);
		expect((await facts(env(db()), 5, 7, 1000)).checksComplete).toBe(false);
	});

	it("is complete when the count matches", async () => {
		reading(100, 100);
		expect((await facts(env(db()), 5, 7, 1000)).checksComplete).toBe(true);
	});
});

describe("a pull request with parts missing reads as the safe side", () => {
	const answers = (
		pulled: Record<string, unknown>,
		run: Record<string, unknown>,
		status: Record<string, unknown>,
	) =>
		answering({
			"/pulls/5": pulled,
			"/pulls/5/files?per_page=100&page=1": [file("a.ts"), file("b.ts")],
			...settled,
			"/commits/abc123/check-runs?per_page=100": {
				total_count: 1,
				check_runs: [run],
			},
			"/commits/abc123/statuses?per_page=100": [status],
		});
	const bare = { name: "check", status: "completed", conclusion: "success" };

	it("gives no app to a check run without one", async () => {
		answers(pullAnswer(), bare, { context: "c", state: "success" });
		expect((await facts(env(db()), 5, 7, 1000)).checks[0]?.app).toBe("");
	});

	it("gives no creator to a status without one", async () => {
		answers(pullAnswer(), bare, { context: "c", state: "success" });
		expect((await facts(env(db()), 5, 7, 1000)).statuses[0]?.creator).toBe("");
	});

	it("is not complete when GitHub did not say how many files changed", async () => {
		const { changed_files: _, ...pulled } = pullAnswer();
		answers(pulled, bare, { context: "c", state: "success" });
		expect((await facts(env(db()), 5, 7, 1000)).filesComplete).toBe(false);
	});

	it("is not ours, and is a fork, when the head repository is gone", async () => {
		answers(
			pullAnswer({ head: { ref: "x", sha: "abc123", repo: null } }),
			bare,
			{ context: "c", state: "success" },
		);
		const found = await facts(env(db()), 5, 7, 1000);
		expect(found.ours).toBe(false);
		expect(found.fork).toBe(true);
	});

	it("gives no base, and a fork, when GitHub names no base", async () => {
		const { base: _, ...pulled } = pullAnswer();
		answers(pulled, bare, { context: "c", state: "success" });
		const found = await facts(env(db()), 5, 7, 1000);
		expect(found.base).toBe("");
		expect(found.fork).toBe(true);
	});
});

describe("an answer that cannot be trusted", () => {
	it("throws when GitHub's answer to a read is not JSON", async () => {
		answering({
			"/pulls/5": pullAnswer(),
			"/pulls/5/files?per_page=100&page=1": [file("a.ts"), file("b.ts")],
			...settled,
			"/issues/7": () => new Response("<html>", { status: 200 }),
		});
		await expect(facts(env(db()), 5, 7, 1000)).rejects.toThrow();
	});

	it("throws when the installation's pass has no token", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => Response.json({})),
		);
		await expect(facts(env(db()), 5, 7, 1000)).rejects.toThrow(
			"GitHub gave no token",
		);
	});

	it("throws when the installation's pass is empty", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => Response.json({ token: "" })),
		);
		await expect(merge(env(db()), 5, "abc123", 1000)).rejects.toThrow(
			"GitHub gave no token",
		);
	});
});

describe("merging a pull request", () => {
	const merging = (answer: () => Response) =>
		answering({ "/pulls/5/merge": answer });

	it("squashes, naming the head it was judged on", async () => {
		const calls = merging(() => Response.json({ merged: true, sha: "def456" }));
		expect(await merge(env(db()), 5, "abc123", 1000)).toEqual({
			merged: true,
			sha: "def456",
		});
		expect(calls[1]?.method).toBe("PUT");
		expect(calls[1]?.body).toBe('{"merge_method":"squash","sha":"abc123"}');
	});

	it.each([405, 409])(
		"is not an error when GitHub answers %i",
		async (status) => {
			merging(() => Response.json({ message: "no" }, { status }));
			expect(await merge(env(db()), 5, "abc123", 1000)).toEqual({
				merged: false,
				status,
			});
		},
	);

	it("throws on anything else", async () => {
		merging(() => Response.json({}, { status: 500 }));
		await expect(merge(env(db()), 5, "abc123", 1000)).rejects.toThrow(
			"GitHub answered 500",
		);
	});
});

describe("opening a pull request for a session", () => {
	/** GitHub's git store, answering each step; `taken` says the branch is there already. */
	function store(taken = false) {
		const calls: { method: string; path: string; body: unknown }[] = [];
		vi.stubGlobal(
			"fetch",
			vi.fn(async (url: string, init: RequestInit) => {
				if (url.endsWith("/access_tokens"))
					return Response.json({ token: "a pass" });
				const path = url.replace(
					"https://api.github.com/repos/example/library",
					"",
				);
				const method = String(init.method);
				calls.push({
					method,
					path,
					body: init.body ? JSON.parse(String(init.body)) : undefined,
				});
				if (path === "/git/ref/heads/main")
					return Response.json({ object: { sha: "base" } });
				if (path === "/git/commits/base")
					return Response.json({ tree: { sha: "base-tree" } });
				if (path === "/git/trees")
					return Response.json({ sha: "new-tree" }, { status: 201 });
				if (path === "/git/commits")
					return Response.json({ sha: "new-commit" }, { status: 201 });
				if (path === "/git/refs")
					return taken
						? Response.json({}, { status: 422 })
						: Response.json({}, { status: 201 });
				if (path === "/git/refs/heads/claude/repair-ab12")
					return Response.json({});
				if (path === "/pulls")
					return Response.json({ number: 31 }, { status: 201 });
				return Response.json({}, { status: 404 });
			}),
		);
		return calls;
	}
	const change = {
		branch: "claude/repair-ab12",
		title: "A loan that is cancelled frees its copy",
		body: "Repair ab12\n\nIssue #7\n\nThe copy stayed held.",
		files: [
			{ path: "services/core/src/loans.ts", content: "export {};\n" },
			{ path: "services/core/src/old.ts", content: null },
		],
	};

	it("makes one commit on main's head, a branch and the pull request", async () => {
		const calls = store();
		expect(await open(env(db()), change, 1000)).toBe(31);
		expect(calls.map((call) => `${call.method} ${call.path}`)).toEqual([
			"GET /git/ref/heads/main",
			"GET /git/commits/base",
			"POST /git/trees",
			"POST /git/commits",
			"POST /git/refs",
			"POST /pulls",
		]);
		expect(calls[2]?.body).toEqual({
			base_tree: "base-tree",
			tree: [
				{
					path: "services/core/src/loans.ts",
					mode: "100644",
					type: "blob",
					content: "export {};\n",
				},
				{
					path: "services/core/src/old.ts",
					mode: "100644",
					type: "blob",
					sha: null,
				},
			],
		});
		expect(calls[3]?.body).toEqual({
			message: change.title,
			tree: "new-tree",
			parents: ["base"],
		});
		expect(calls[4]?.body).toEqual({
			ref: "refs/heads/claude/repair-ab12",
			sha: "new-commit",
		});
		expect(calls[5]?.body).toEqual({
			title: change.title,
			body: change.body,
			head: "claude/repair-ab12",
			base: "main",
		});
	});

	it("moves the branch when an earlier try left it behind", async () => {
		const calls = store(true);
		expect(await open(env(db()), change, 1000)).toBe(31);
		expect(calls.slice(4).map((call) => `${call.method} ${call.path}`)).toEqual(
			[
				"POST /git/refs",
				"PATCH /git/refs/heads/claude/repair-ab12",
				"POST /pulls",
			],
		);
		expect(calls[5]?.body).toEqual({ sha: "new-commit", force: true });
	});

	it("makes no branch but one of claude/", async () => {
		const calls = store();
		for (const branch of ["main", "claude/", "fix/x", "refs/heads/claude/x"])
			await expect(
				open(env(db()), { ...change, branch }, 1000),
			).rejects.toThrow("Not a branch for a repair.");
		expect(calls).toHaveLength(0);
	});

	it("says so when the app may not write", async () => {
		store();
		vi.stubGlobal(
			"fetch",
			vi.fn(async (url: string) =>
				url.endsWith("/access_tokens")
					? Response.json({ token: "a pass" })
					: url.endsWith("/git/trees")
						? Response.json({}, { status: 403 })
						: url.endsWith("/git/ref/heads/main")
							? Response.json({ object: { sha: "base" } })
							: Response.json({ tree: { sha: "base-tree" } }),
			),
		);
		await expect(open(env(db()), change, 1000)).rejects.toThrow(
			"The GitHub App may not write to the repository.",
		);
	});

	it("throws where no app is set up", async () => {
		await expect(
			open(env(db(), { GITHUB_APP_ID: "" }), change, 1000),
		).rejects.toThrow("No GitHub App is set up.");
	});
});
