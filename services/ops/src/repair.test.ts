import {
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vitest";
import { database } from "../test/d1";
import type { Env } from "./env.ts";
import {
	again,
	consider,
	DAILY_FIRES,
	end,
	LINES,
	propose,
	start,
} from "./repair.ts";
import { RULES } from "./gate.ts";
import {
	begin,
	byId,
	byKey,
	claim,
	claimed,
	allowMerges,
	hold,
	release,
	turn,
} from "./repairs.ts";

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

let e: Env;
let sent: { to: string; subject: string; text: string }[];
let fires: string[];
let comments: string[];
let routine: "ok" | "refuses";
let pr: Record<string, unknown>;
let repairId = "";
/** What the ops Worker wrote to GitHub's git store and pull requests. */
let written: { path: string; body: Record<string, unknown> }[];
let store: "ok" | "refuses";

/** What the ops Worker may write to GitHub of its own: the string values of LINES. */
const sentences = () =>
	(Object.values(LINES) as unknown[]).filter(
		(line): line is string => typeof line === "string",
	);
/** One of those, or a line that names a pull request or an issue (and only a number). */
const said = (body: string) =>
	sentences().includes(body) ||
	[
		[/^A repair is proposed in #(\d+)\./, LINES.proposed],
		[/^Pull request #(\d+) was merged by the repair rules/, LINES.merged],
		[/^Pull request #(\d+) was merged by a person/, LINES.merged_by_hand],
		[
			/^Pull request #(\d+) was merged by the repair rules, but not into main/,
			LINES.merged_elsewhere,
		],
		[/^Pull request #(\d+) was closed/, LINES.closed],
	].some(([pattern, line]) => {
		const number = (pattern as RegExp).exec(body)?.[1];
		return (
			number !== undefined &&
			(line as (n: number) => string)(Number(number)) === body
		);
	}) ||
	RULES.some(
		(rule) => body === LINES.waiting(Number(/#(\d+)/.exec(body)?.[1]), rule),
	);

beforeEach(async () => {
	sent = [];
	fires = [];
	comments = [];
	routine = "ok";
	pr = {};
	written = [];
	store = "ok";
	e = {
		DB: database(),
		FROM_ADDRESS: "library@example.org",
		ALERTS_EMAIL: "operator@example.org",
		EMAIL: {
			send: async (mail: { to: string; subject: string; text: string }) => {
				sent.push(mail);
			},
		},
		GITHUB_REPOSITORY: "example/library",
		GITHUB_APP_ID: "12",
		GITHUB_INSTALLATION: "34",
		GITHUB_APP_KEY: privateKey,
		ROUTINE_ID: "trig_1",
		ROUTINE_TOKEN: "the-routines-token",
	} as unknown as Env;
	await turn(e, true);
	await allowMerges(e, true);
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string, init: RequestInit) => {
			if (url.endsWith("/access_tokens"))
				return Response.json({ token: "a pass" });
			if (url.includes("/git/") || url.endsWith("/pulls")) {
				const path = url.slice(url.indexOf("/library/") + 8);
				if (init.method === "GET")
					return Response.json({ object: { sha: "base" }, tree: { sha: "t" } });
				if (store === "refuses") return Response.json({}, { status: 403 });
				written.push({ path, body: JSON.parse(String(init.body)) });
				return Response.json({ sha: "made", number: 31 }, { status: 201 });
			}
			if (url.includes("/pulls/")) {
				const one = {
					open: true,
					ours: true,
					branch: "claude/fix-it",
					body: `Repair ${repairId}`,
					openedAt: 150,
					...pr,
				};
				return Response.json({
					state: one.open ? "open" : "closed",
					head: {
						ref: one.branch,
						repo: { full_name: one.ours ? "example/library" : "fork/library" },
					},
					body: one.body,
					created_at: new Date(Number(one.openedAt) * 1000).toISOString(),
				});
			}
			if (url.includes("/issues/"))
				return (
					comments.push(JSON.parse(String(init.body)).body),
					Response.json({}, { status: 201 })
				);
			fires.push(JSON.parse(String(init.body)).text);
			return routine === "ok"
				? Response.json({ claude_code_session_id: "session_1" })
				: Response.json({}, { status: 500 });
		}),
	);
});
afterEach(() => vi.unstubAllGlobals());

const given = (extra: Partial<Parameters<typeof start>[1]> = {}) => ({
	issue: 7,
	key: "k1",
	fresh: true,
	alert: "a1",
	...extra,
});

describe("starting a repair", () => {
	it("fires once for a new issue, and says so on it", async () => {
		expect(await start(e, given(), 100)).toBe("fired");
		const row = (await byKey(e, "k1"))!;
		expect(row).toMatchObject({
			state: "fired",
			session: "session_1",
			issue: 7,
		});
		expect(fires).toEqual([`Alert a1. Issue #7. Repair ${row.id}.`]);
		expect(comments).toEqual([LINES.fired]);
	});
	it("fires nothing while the loop is off", async () => {
		await turn(e, false);
		expect(await start(e, given(), 100)).toBe("nothing");
		expect(await byKey(e, "k1")).toBeNull();
		expect(fires).toHaveLength(0);
		expect(comments).toHaveLength(0);
	});
	it("fires nothing where no routine is set up", async () => {
		expect(await start({ ...e, ROUTINE_ID: "" } as Env, given(), 100)).toBe(
			"nothing",
		);
		expect(await byKey(e, "k1")).toBeNull();
		expect(comments).toHaveLength(0);
	});
	it("fires nothing for the same alert a second time", async () => {
		expect(await start(e, given(), 100)).toBe("fired");
		expect(await start(e, given({ fresh: false }), 101)).toBe("nothing");
		expect(fires).toHaveLength(1);
		expect(comments).toEqual([LINES.fired]);
	});
	it("fires nothing for a repeat when it has no row", async () => {
		expect(await start(e, given({ fresh: false }), 100)).toBe("nothing");
		expect(await byKey(e, "k1")).toBeNull();
		expect(fires).toHaveLength(0);
	});
	it("starts one session when two alerts arrive together", async () => {
		await Promise.all([
			start(e, given({ alert: "a1" }), 100),
			start(e, given({ alert: "a2" }), 100),
		]);
		expect(fires).toHaveLength(1);
	});
	it("keeps the issue and says a person is needed when the routine refuses", async () => {
		routine = "refuses";
		expect(await start(e, given(), 100)).toBe("not_fired");
		expect(await byKey(e, "k1")).toMatchObject({
			state: "stopped",
			reason: "not_fired",
		});
		expect(comments).toEqual([LINES.not_fired]);
		expect(fires).toHaveLength(1);
		expect(sent).toEqual([
			{
				to: "operator@example.org",
				from: expect.anything(),
				subject: "A repair could not be started: a person is needed",
				text: expect.stringContaining("#7"),
			},
		]);
	});
	it("tries nothing a second time for a failure repaired before", async () => {
		await start(e, given(), 100);
		comments.length = 0;
		fires.length = 0;
		expect(await start(e, given({ issue: 9, alert: "a2" }), 1000)).toBe(
			"before",
		);
		expect(fires).toHaveLength(0);
		expect(comments).toEqual([LINES.before]);
		expect(sent).toEqual([
			{
				to: "operator@example.org",
				from: expect.anything(),
				subject: "A failure that a repair was tried for has come again",
				text: expect.stringContaining("#9"),
			},
		]);
		expect(sent[0]?.text).not.toContain("a2");
	});
	it("still starts the repair when the line cannot be written", async () => {
		const ask = globalThis.fetch;
		vi.stubGlobal(
			"fetch",
			vi.fn(async (url: string, init: RequestInit) =>
				url.includes("/issues/")
					? Response.json({}, { status: 403 })
					: ask(url, init),
			),
		);
		expect(await start(e, given(), 100)).toBe("fired");
		expect((await byKey(e, "k1"))!.state).toBe("fired");
	});
	it("fires nothing for a sixth failure in a day, and says so on its issue and to the operator", async () => {
		for (let n = 1; n <= DAILY_FIRES; n++)
			expect(await start(e, given({ key: `k${n}`, issue: n }), 100 + n)).toBe(
				"fired",
			);
		comments.length = 0;
		sent.length = 0;
		fires.length = 0;
		expect(
			await start(e, given({ key: "k9", issue: 9, alert: "a9" }), 500),
		).toBe("too_many");
		expect(await byKey(e, "k9")).toBeNull();
		expect(fires).toHaveLength(0);
		expect(comments).toEqual([LINES.too_many]);
		expect(sent).toEqual([
			{
				to: "operator@example.org",
				from: expect.anything(),
				subject: "Repairs are paused for a day: a person is needed",
				text: expect.stringContaining("#9"),
			},
		]);
		expect(sent[0]?.text).not.toContain("a9");
	});
	it("fires once, and says too many once, when two failures arrive at the last place together", async () => {
		for (let n = 1; n < DAILY_FIRES; n++)
			await start(e, given({ key: `k${n}`, issue: n }), 100 + n);
		fires.length = 0;
		const both = await Promise.all([
			start(e, given({ key: "k8", issue: 8, alert: "a8" }), 500),
			start(e, given({ key: "k9", issue: 9, alert: "a9" }), 500),
		]);
		expect(both.sort()).toEqual(["fired", "too_many"]);
		expect(fires).toHaveLength(1);
		expect(
			(await e.DB.prepare("SELECT COUNT(*) AS n FROM repairs").first<{
				n: number;
			}>())!.n,
		).toBe(DAILY_FIRES);
	});
	it("starts again once the day has passed", async () => {
		for (let n = 1; n <= DAILY_FIRES; n++)
			await start(e, given({ key: `k${n}`, issue: n }), 100);
		fires.length = 0;
		expect(await start(e, given({ key: "k9", issue: 9 }), 100 + 86_399)).toBe(
			"too_many",
		);
		expect(await start(e, given({ key: "k9", issue: 9 }), 100 + 86_400)).toBe(
			"fired",
		);
		expect(fires).toHaveLength(1);
	});
	it("writes nothing to GitHub but its own sentences", async () => {
		await start(e, given({ key: "k1", alert: "name-of-an-alert" }), 100);
		routine = "refuses";
		await start(e, given({ key: "k2", alert: "name-of-an-alert" }), 100);
		await start(e, given({ key: "k1", issue: 9 }), 1000);
		routine = "ok";
		for (let n = 3; n <= DAILY_FIRES + 1; n++)
			await start(e, given({ key: `k${n}`, alert: "name-of-an-alert" }), 100);
		await start(e, given({ key: "k99", alert: "name-of-an-alert" }), 100);
		expect(comments.at(-1)).toBe(LINES.too_many);
		expect(comments.length).toBeGreaterThan(5);
		for (const body of comments) expect(said(body)).toBe(true);
	});
});

describe("starting a repair: what it tells apart", () => {
	it("says nothing for an alert that lost to another a moment before", async () => {
		await start(e, given(), 100);
		comments.length = 0;
		sent.length = 0;
		expect(await start(e, given({ issue: 9, alert: "a2" }), 399)).toBe(
			"nothing",
		);
		expect(comments).toHaveLength(0);
		expect(sent).toHaveLength(0);
		expect(fires).toHaveLength(1);
	});
	it("does not call a session that is running not fired when it cannot be written down", async () => {
		const real = e.DB;
		e = {
			...e,
			DB: {
				prepare: (sql: string) => {
					if (sql.startsWith("UPDATE repairs")) throw new Error("D1 is down");
					return real.prepare(sql);
				},
			} as unknown as D1Database,
		} as Env;
		expect(await start(e, given(), 100)).toBe("fired");
		expect(fires).toHaveLength(1);
		expect(comments).toEqual([LINES.fired]);
		expect(comments).not.toContain(LINES.not_fired);
	});
});

describe("ending a repair", () => {
	const fired = async () => {
		await start(e, given(), 100);
		comments.length = 0;
		repairId = (await byKey(e, "k1"))!.id;
		return repairId;
	};
	it("takes a pull request that is the repair's own", async () => {
		const id = await fired();
		expect(await end(e, { id, ending: "pull_request", pull: 12 }, 200)).toEqual(
			{ state: "proposed" },
		);
		expect(await byId(e, id)).toMatchObject({ state: "proposed", pull: 12 });
		expect(comments).toEqual([LINES.proposed(12)]);
	});
	it("adds the session's account of why, in its own comment, after the line", async () => {
		const id = await fired();
		await end(
			e,
			{ id, ending: "nothing_to_fix", note: "The job ran late, once." },
			200,
		);
		expect(comments).toEqual([
			LINES.nothing_to_fix,
			LINES.account("The job ran late, once."),
		]);
	});
	it("refuses an account that is not text, is empty, too long or would close an issue, and ends nothing", async () => {
		const id = await fired();
		for (const note of [7, "", "  ", "x".repeat(1001)])
			await expect(
				end(e, { id, ending: "person_needed", note }, 200),
			).rejects.toThrow("Give the account in plain words");
		await expect(
			end(e, { id, ending: "person_needed", note: "Fixes #7" }, 200),
		).rejects.toThrow("Do not close an issue: a person does.");
		expect((await byId(e, id))!.state).toBe("fired");
		expect(comments).toHaveLength(0);
		expect(sent).toHaveLength(0);
	});
	it("takes no account with a pull request: its words are the pull request's", async () => {
		const id = await fired();
		await end(e, { id, ending: "pull_request", pull: 12, note: "Why." }, 200);
		expect(comments).toEqual([LINES.proposed(12)]);
	});
	it.each([
		["from a fork", { ours: false }],
		["on a branch that is not claude/…", { branch: "fix/x" }],
		["opened before the repair was fired", { openedAt: 99 }],
		["without the repair's id", { body: "A fix." }],
		["already closed", { open: false }],
	])("refuses a pull request %s", async (_name, change) => {
		const id = await fired();
		pr = change;
		await expect(
			end(e, { id, ending: "pull_request", pull: 12 }, 200),
		).rejects.toThrow();
		expect((await byId(e, id))!.state).toBe("fired");
		expect(comments).toHaveLength(0);
	});
	it("refuses a pull number that is not a positive whole number", async () => {
		const id = await fired();
		for (const pull of [undefined, 0, -1, 1.5, Number.NaN])
			await expect(
				end(
					e,
					{
						id,
						ending: "pull_request",
						...(pull === undefined ? {} : { pull }),
					},
					200,
				),
			).rejects.toThrow();
		expect((await byId(e, id))!.state).toBe("fired");
	});
	it("refuses a pull request another repair has", async () => {
		const id = await fired();
		await begin(e, { key: "k2", issue: 8, alert: "a2" }, 100);
		const other = (await byKey(e, "k2"))!;
		await e.DB.prepare("UPDATE repairs SET pull = 12 WHERE id = ?")
			.bind(other.id)
			.run();
		await expect(
			end(e, { id, ending: "pull_request", pull: 12 }, 200),
		).rejects.toThrow();
		expect((await byId(e, id))!.state).toBe("fired");
	});
	it("takes a pull request for one repair only, whichever names it second", async () => {
		const first = await fired();
		await start(e, given({ key: "k2", issue: 8, alert: "a2" }), 100);
		const second = (await byKey(e, "k2"))!.id;
		expect(
			await end(e, { id: first, ending: "pull_request", pull: 12 }, 200),
		).toEqual({ state: "proposed" });
		comments.length = 0;
		repairId = second;
		await expect(
			end(e, { id: second, ending: "pull_request", pull: 12 }, 201),
		).rejects.toThrow("That pull request is not this repair's.");
		expect((await byId(e, second))!.state).toBe("fired");
		expect((await byId(e, second))!.pull).toBeNull();
		expect(comments).toHaveLength(0);
	});
	it("stops where it is while the switch is off: nothing is moved, said or sent", async () => {
		const id = await fired();
		await turn(e, false);
		for (const ending of [
			"pull_request",
			"nothing_to_fix",
			"person_needed",
		] as const)
			await expect(end(e, { id, ending, pull: 12 }, 200)).rejects.toThrow(
				"Repairs are off.",
			);
		expect(await byId(e, id)).toMatchObject({ state: "fired", pull: null });
		expect(comments).toHaveLength(0);
		expect(sent).toHaveLength(0);
	});
	it("takes the ending of a repair the owner started by hand, though the switch is off", async () => {
		await turn(e, false);
		await again(e, given(), 100);
		comments.length = 0;
		const id = (await byKey(e, "k1"))!.id;
		repairId = id;
		expect(await end(e, { id, ending: "pull_request", pull: 12 }, 200)).toEqual(
			{ state: "proposed" },
		);
		// Nothing is left on the row that would keep the rules from it later.
		expect(await byId(e, id)).toMatchObject({
			state: "proposed",
			pull: 12,
			reason: null,
		});
		expect(comments).toEqual([LINES.proposed(12)]);
	});
	it("takes a by-hand repair's other endings while the switch is off", async () => {
		await turn(e, false);
		await again(e, given(), 100);
		comments.length = 0;
		const id = (await byKey(e, "k1"))!.id;
		expect(await end(e, { id, ending: "nothing_to_fix" }, 200)).toEqual({
			state: "stopped",
		});
		expect(await byId(e, id)).toMatchObject({
			state: "stopped",
			reason: "nothing_to_fix",
		});
		expect(comments).toEqual([LINES.nothing_to_fix]);
	});
	// A session that never says how it ended: the repair does not stay
	// started for ever.
	it("stops a repair whose session said nothing for six hours, and says so once", async () => {
		await start(e, given(), 100);
		const row = (await byKey(e, "k1"))!;
		comments.length = 0;
		sent.length = 0;
		const late = 100 + 6 * 3600 + 1;
		expect(await consider(e, row, late)).toBe("stopped");
		expect(await byId(e, row.id)).toMatchObject({
			state: "stopped",
			reason: "no_report",
		});
		expect(comments).toEqual([LINES.no_report]);
		expect(sent).toHaveLength(1);
		expect(sent[0]!.text).not.toContain("k1");
		// Once: the row has moved.
		expect(await consider(e, (await byId(e, row.id))!, late + 1)).toBe("left");
		expect(comments).toHaveLength(1);
		// A report that comes after is refused like any that has ended.
		await expect(
			end(e, { id: row.id, ending: "nothing_to_fix" }, late + 2),
		).rejects.toThrow("not waiting for an ending");
	});
	it("leaves a repair whose session still has time", async () => {
		await start(e, given(), 100);
		const row = (await byKey(e, "k1"))!;
		comments.length = 0;
		expect(await consider(e, row, 100 + 6 * 3600)).toBe("left");
		expect(await byId(e, row.id)).toMatchObject({ state: "fired" });
		expect(comments).toHaveLength(0);
	});
	it("stops a silent repair the owner started by hand, though the switches are off", async () => {
		await turn(e, false);
		await allowMerges(e, false);
		await again(e, given(), 100);
		const row = (await byKey(e, "k1"))!;
		comments.length = 0;
		expect(await consider(e, row, 100 + 6 * 3600 + 1)).toBe("stopped");
		expect(comments).toEqual([LINES.no_report]);
	});
	it("refuses an id it does not know, and one that has ended, in the same words", async () => {
		const id = await fired();
		const unknown = await end(
			e,
			{ id: "not-an-id", ending: "nothing_to_fix" },
			200,
		).catch((error: Error) => error.message);
		await end(e, { id, ending: "nothing_to_fix" }, 200);
		const ended = await end(e, { id, ending: "nothing_to_fix" }, 201).catch(
			(error: Error) => error.message,
		);
		expect(unknown).toEqual(expect.any(String));
		expect(ended).toBe(unknown);
		expect(comments).toEqual([LINES.nothing_to_fix]);
	});
	it("stops, and tells the operator, when a person is needed", async () => {
		const id = await fired();
		expect(await end(e, { id, ending: "person_needed" }, 200)).toEqual({
			state: "stopped",
		});
		expect(await byId(e, id)).toMatchObject({
			state: "stopped",
			reason: "person_needed",
		});
		expect(comments).toEqual([LINES.person_needed]);
		expect(sent).toHaveLength(1);
		expect(sent[0]).toMatchObject({
			to: "operator@example.org",
			subject: "A repair stopped: a person is needed",
		});
	});
	it("stops quietly when there is nothing to fix", async () => {
		const id = await fired();
		await end(e, { id, ending: "nothing_to_fix" }, 200);
		expect(await byId(e, id)).toMatchObject({
			state: "stopped",
			reason: "nothing_to_fix",
		});
		expect(comments).toEqual([LINES.nothing_to_fix]);
		expect(sent).toHaveLength(0);
	});
	it("says the GitHub App may not read pull requests when GitHub refuses", async () => {
		const id = await fired();
		const ask = globalThis.fetch;
		vi.stubGlobal(
			"fetch",
			vi.fn(async (url: string, init: RequestInit) =>
				url.includes("/pulls/")
					? Response.json({}, { status: 403 })
					: ask(url, init),
			),
		);
		await expect(
			end(e, { id, ending: "pull_request", pull: 12 }, 200),
		).rejects.toThrow("The GitHub App may not read pull requests.");
	});
});

describe("a session proposes through the ops Worker", () => {
	const fired = async () => {
		await start(e, given(), 100);
		comments.length = 0;
		repairId = (await byKey(e, "k1"))!.id;
		return repairId;
	};
	const change = (extra: Record<string, unknown> = {}) => ({
		title: "A loan that is cancelled frees its copy",
		body: "The copy stayed held.",
		files: [{ path: "services/core/src/loans.ts", content: "export {};\n" }],
		...extra,
	});
	it("opens the pull request as the app, on the repair's own branch, and records it", async () => {
		const id = await fired();
		expect(await propose(e, { id, ...change() }, 200)).toEqual({
			state: "proposed",
			pull: 31,
		});
		expect(await byId(e, id)).toMatchObject({ state: "proposed", pull: 31 });
		expect(comments).toEqual([LINES.proposed(31)]);
		const branch = written.find((one) => one.path === "/git/refs")!.body.ref;
		// The whole id: a part of one could be another repair's too.
		expect(branch).toBe(`refs/heads/claude/repair-${id}`);
		expect(written.at(-1)).toEqual({
			path: "/pulls",
			body: {
				title: "A loan that is cancelled frees its copy",
				body: `Repair ${id}\n\nIssue #7\n\nThe copy stayed held.`,
				head: String(branch).replace("refs/heads/", ""),
				base: "main",
			},
		});
	});
	it("writes nothing to GitHub for a change that may not be proposed", async () => {
		const id = await fired();
		await expect(
			propose(
				e,
				{
					id,
					...change({
						files: [{ path: ".github/workflows/ci.yml", content: "x" }],
					}),
				},
				200,
			),
		).rejects.toThrow("That path may not be proposed.");
		expect(written).toHaveLength(0);
		expect((await byId(e, id))!.state).toBe("fired");
		expect(comments).toHaveLength(0);
	});
	it("refuses a repair it does not know, and one that has ended, alike, and writes nothing", async () => {
		const id = await fired();
		await end(e, { id, ending: "nothing_to_fix" }, 150);
		comments.length = 0;
		for (const unknown of [id, "no-such-repair"])
			await expect(
				propose(e, { id: unknown, ...change() }, 200),
			).rejects.toThrow("That repair is not waiting for an ending.");
		expect(written).toHaveLength(0);
		expect(comments).toHaveLength(0);
	});
	it("proposes once: a second call is refused", async () => {
		const id = await fired();
		await propose(e, { id, ...change() }, 200);
		written.length = 0;
		await expect(propose(e, { id, ...change() }, 210)).rejects.toThrow(
			"That repair is not waiting for an ending.",
		);
		expect(written).toHaveLength(0);
	});
	it("writes to GitHub for one call only when two come at once", async () => {
		const id = await fired();
		const both = await Promise.allSettled([
			propose(e, { id, ...change() }, 200),
			propose(e, { id, ...change() }, 200),
		]);
		expect(both.map((one) => one.status).sort()).toEqual([
			"fulfilled",
			"rejected",
		]);
		expect(written.filter((one) => one.path === "/pulls")).toHaveLength(1);
		expect(written.filter((one) => one.path === "/git/refs")).toHaveLength(1);
		expect(comments).toEqual([LINES.proposed(31)]);
		// Nothing of the hold is left: the rules can claim the row.
		expect((await byId(e, id))!.reason).toBeNull();
		expect(await claim(e, id)).toBe("set");
	});
	it("takes no ending while a proposal is being written", async () => {
		const id = await fired();
		expect(await hold(e, id)).toBeTruthy();
		await expect(end(e, { id, ending: "nothing_to_fix" }, 200)).rejects.toThrow(
			"That repair is not waiting for an ending.",
		);
		await expect(propose(e, { id, ...change() }, 200)).rejects.toThrow(
			"That repair is not waiting for an ending.",
		);
		expect(written).toHaveLength(0);
	});
	it("keeps a repair the owner started by hand theirs when GitHub refuses", async () => {
		await fired();
		await turn(e, false);
		await again(e, { issue: 7, key: "k1", alert: "a1" }, 300);
		const id = (await byKey(e, "k1"))!.id;
		store = "refuses";
		await expect(propose(e, { id, ...change() }, 400)).rejects.toThrow(
			"The GitHub App may not write to the repository.",
		);
		expect(await end(e, { id, ending: "person_needed" }, 410)).toEqual({
			state: "stopped",
		});
	});
	it("refuses a note that names someone", async () => {
		const id = await fired();
		await expect(
			end(e, { id, ending: "person_needed", note: "Ask @someone." }, 200),
		).rejects.toThrow("Plain words only");
		expect((await byId(e, id))!.state).toBe("fired");
	});
	it("leaves the repair started when GitHub refuses, so that the session can end another way", async () => {
		const id = await fired();
		store = "refuses";
		await expect(propose(e, { id, ...change() }, 200)).rejects.toThrow(
			"The GitHub App may not write to the repository.",
		);
		expect((await byId(e, id))!.state).toBe("fired");
		expect(comments).toHaveLength(0);
		expect(await end(e, { id, ending: "person_needed" }, 210)).toEqual({
			state: "stopped",
		});
	});
	it("is refused while repairs are off, but not for a repair the owner started by hand", async () => {
		const id = await fired();
		await turn(e, false);
		await expect(propose(e, { id, ...change() }, 200)).rejects.toThrow(
			"Repairs are off.",
		);
		expect(written).toHaveLength(0);
		await again(e, { issue: 7, key: "k1", alert: "a1" }, 300);
		const byHand = (await byKey(e, "k1"))!.id;
		comments.length = 0;
		expect(await propose(e, { id: byHand, ...change() }, 400)).toEqual({
			state: "proposed",
			pull: 31,
		});
	});
});

describe("the gate acts", () => {
	let pulls: Record<string, unknown>;
	let merges: { sha: string }[];
	let mergeAnswer: () => Response | Promise<Response>;
	let onMerge: (() => Promise<void>) | null;
	const good = () => ({
		state: "open",
		draft: false,
		merged: false,
		merge_commit_sha: null,
		changed_files: 2,
		head: {
			sha: "abc",
			ref: "claude/fix-it",
			repo: { full_name: "example/library" },
		},
		base: { ref: "main", repo: { full_name: "example/library" } },
	});
	const proposedRepair = async () => {
		await start(e, given(), 100);
		const row = (await byKey(e, "k1"))!;
		await e.DB.prepare(
			"UPDATE repairs SET state = 'proposed', pull = 12 WHERE id = ?",
		)
			.bind(row.id)
			.run();
		comments.length = 0;
		sent.length = 0;
		return (await byId(e, row.id))!;
	};
	beforeEach(() => {
		pulls = good();
		merges = [];
		onMerge = null;
		mergeAnswer = () => Response.json({ sha: "merge-sha" });
		const base = globalThis.fetch;
		vi.stubGlobal(
			"fetch",
			vi.fn(async (url: string, init: RequestInit) => {
				const path = new URL(url).pathname;
				if (init?.method === "PUT" && path.endsWith("/pulls/12/merge")) {
					merges.push(JSON.parse(String(init.body)));
					const hook = onMerge;
					onMerge = null;
					await hook?.();
					return await mergeAnswer();
				}
				if (path.endsWith("/pulls/12")) return Response.json(pulls);
				if (path.endsWith("/pulls/12/files"))
					return Response.json([
						{
							filename: "services/core/src/a.ts",
							status: "modified",
							additions: 3,
							deletions: 1,
							patch: "@@\n-const a = 1;\n+const a = 2;",
						},
						{
							filename: "services/core/src/a.test.ts",
							status: "modified",
							additions: 5,
							deletions: 0,
							patch: "@@\n+expect(a).toBe(2);",
						},
					]);
				if (path.endsWith("/check-runs"))
					return Response.json({
						total_count: 1,
						check_runs: [
							{
								name: "check",
								status: "completed",
								conclusion: "success",
								app: { slug: "github-actions" },
							},
						],
					});
				if (path.endsWith("/statuses"))
					return Response.json([
						{
							context: "review/verdict",
							state: "success",
							creator: { login: "github-actions[bot]" },
							target_url: "https://github.com/example/library/actions/runs/99",
						},
					]);
				if (path.endsWith("/actions/runs/99"))
					return Response.json({
						path: ".github/workflows/review.yml",
						head_sha: "abc",
						event: "pull_request",
						head_branch: "claude/fix-it",
					});
				if (path.endsWith("/issues/7"))
					return Response.json({ state: "open", labels: [] });
				return base(url, init);
			}),
		);
	});

	it("merges a pull request that passes, says so once, and tells the operator", async () => {
		const row = await proposedRepair();
		expect(await consider(e, row, 300)).toBe("merged");
		expect(merges).toEqual([
			expect.objectContaining({ sha: "abc", merge_method: "squash" }),
		]);
		expect(await byId(e, row.id)).toMatchObject({
			state: "merged",
			merged_sha: "merge-sha",
		});
		expect(comments).toEqual([LINES.merged(12)]);
		expect(sent).toHaveLength(1);
		expect(sent[0]!.to).toBe("operator@example.org");
	});
	it("waits for a person, naming the rule", async () => {
		const row = await proposedRepair();
		pulls = { ...good(), draft: true };
		expect(await consider(e, row, 300)).toBe("waiting");
		expect(await byId(e, row.id)).toMatchObject({
			state: "waiting",
			reason: "pull_request",
		});
		expect(comments).toEqual([LINES.waiting(12, "pull_request")]);
		expect(merges).toHaveLength(0);
	});
	it("records a pull request the owner merged", async () => {
		const row = await proposedRepair();
		pulls = {
			...good(),
			state: "closed",
			merged: true,
			merge_commit_sha: "by-hand",
		};
		expect(await consider(e, row, 300)).toBe("merged");
		expect(await byId(e, row.id)).toMatchObject({
			state: "merged",
			merged_sha: "by-hand",
		});
		expect(comments).toEqual([LINES.merged_by_hand(12)]);
		expect(merges).toHaveLength(0);
		expect(sent).toHaveLength(0);
	});
	it("stops a repair whose pull request was closed", async () => {
		const row = await proposedRepair();
		pulls = { ...good(), state: "closed" };
		expect(await consider(e, row, 300)).toBe("stopped");
		expect(await byId(e, row.id)).toMatchObject({
			state: "stopped",
			reason: "closed",
		});
		expect(comments).toEqual([LINES.closed(12)]);
	});
	it("leaves the row proposed, and says nothing, when GitHub says not yet", async () => {
		const row = await proposedRepair();
		mergeAnswer = () => Response.json({}, { status: 409 });
		expect(await consider(e, row, 300)).toBe("not_yet");
		expect((await byId(e, row.id))!.state).toBe("proposed");
		expect(comments).toHaveLength(0);
		expect(sent).toHaveLength(0);
	});
	it("leaves a repair that is not proposed", async () => {
		const row = await proposedRepair();
		expect(await consider(e, { ...row, state: "waiting" }, 300)).toBe("left");
		expect(await consider(e, { ...row, pull: null }, 300)).toBe("left");
		expect(merges).toHaveLength(0);
	});
	it("merges once and says so once when two deliveries arrive together", async () => {
		const row = await proposedRepair();
		let first = true;
		mergeAnswer = () => {
			// GitHub merges the first; the second finds it already merged (405).
			const mine = first;
			first = false;
			return mine
				? Response.json({ sha: "merge-sha" })
				: Response.json({}, { status: 405 });
		};
		const both = await Promise.all([
			consider(e, row, 300),
			consider(e, row, 300),
		]);
		expect(both.filter((one) => one === "merged")).toHaveLength(1);
		expect(comments).toEqual([LINES.merged(12)]);
		expect(sent).toHaveLength(1);
	});
	it("writes nothing when the row moved while GitHub merged", async () => {
		const row = await proposedRepair();
		mergeAnswer = async () => {
			await e.DB.prepare("UPDATE repairs SET state = 'stopped' WHERE id = ?")
				.bind(row.id)
				.run();
			return Response.json({ sha: "merge-sha" });
		};
		expect(await consider(e, row, 300)).toBe("left");
		expect(comments).toHaveLength(0);
		expect(sent).toHaveLength(0);
	});
	it("says merged by the rules, once, when a second delivery reads the merge before the first records it", async () => {
		const row = await proposedRepair();
		onMerge = async () => {
			pulls = {
				...good(),
				state: "closed",
				merged: true,
				merge_commit_sha: "merge-sha",
			};
			expect(await consider(e, row, 300)).toBe("merged");
		};
		expect(await consider(e, row, 300)).toBe("left");
		expect(comments).toEqual([LINES.merged(12)]);
		expect(sent).toHaveLength(1);
		expect(await byId(e, row.id)).toMatchObject({
			state: "merged",
			merged_sha: "merge-sha",
		});
	});
	it("still says merged by the rules when the claim is there and the merge was not recorded", async () => {
		const row = await proposedRepair();
		await e.DB.prepare("UPDATE repairs SET reason = 'merging' WHERE id = ?")
			.bind(row.id)
			.run();
		pulls = {
			...good(),
			state: "closed",
			merged: true,
			merge_commit_sha: "merge-sha",
		};
		expect(await consider(e, row, 300)).toBe("merged");
		expect(comments).toEqual([LINES.merged(12)]);
		expect(sent).toHaveLength(1);
	});
	it("says nothing of the staging library for a merge by the rules that did not go into main", async () => {
		const row = await proposedRepair();
		await e.DB.prepare("UPDATE repairs SET reason = 'merging' WHERE id = ?")
			.bind(row.id)
			.run();
		pulls = {
			...good(),
			state: "closed",
			merged: true,
			merge_commit_sha: "merge-sha",
			base: { ref: "release", repo: { full_name: "example/library" } },
		};
		expect(await consider(e, row, 300)).toBe("merged");
		expect(comments).toEqual([LINES.merged_elsewhere(12)]);
		expect(comments[0]).not.toContain("staging");
		expect(sent).toHaveLength(1);
		expect(sent[0]!.text).not.toContain("staging");
	});
	it("clears the claim when GitHub says not yet", async () => {
		const row = await proposedRepair();
		mergeAnswer = () => Response.json({}, { status: 409 });
		expect(await consider(e, row, 300)).toBe("not_yet");
		expect((await byId(e, row.id))!.reason).toBeNull();
		pulls = {
			...good(),
			state: "closed",
			merged: true,
			merge_commit_sha: "by-hand",
		};
		expect(await consider(e, (await byId(e, row.id))!, 300)).toBe("merged");
		expect(comments).toEqual([LINES.merged_by_hand(12)]);
		expect(sent).toHaveLength(0);
	});
	it("keeps the claim when a call that joined it is told not yet", async () => {
		const row = await proposedRepair();
		onMerge = async () => {
			mergeAnswer = () => Response.json({}, { status: 405 });
			expect(await consider(e, row, 300)).toBe("not_yet");
			expect(claimed((await byId(e, row.id))!)).toBe(true);
			mergeAnswer = () => Response.json({ sha: "merge-sha" });
		};
		expect(await consider(e, row, 300)).toBe("merged");
		expect(comments).toEqual([LINES.merged(12)]);
		expect(sent).toHaveLength(1);
	});
	it("leaves the pull request to a person while merging is off, and asks GitHub nothing", async () => {
		const row = await proposedRepair();
		await allowMerges(e, false);
		vi.mocked(fetch).mockClear();
		expect(await consider(e, row, 300)).toBe("waiting");
		// One call: the line on the issue. No fact is read.
		expect(
			vi
				.mocked(fetch)
				.mock.calls.filter(
					([url]) => !/access_tokens|\/comments/.test(String(url)),
				),
		).toHaveLength(0);
		expect(await byId(e, row.id)).toMatchObject({
			state: "waiting",
			reason: "off",
		});
		expect(comments).toEqual([LINES.waiting(12, "off")]);
		// Said once: the row has moved, so a second look leaves it.
		expect(await consider(e, (await byId(e, row.id))!, 301)).toBe("left");
		expect(comments).toHaveLength(1);
	});
	// A repair that waits for a person is still looked at: only its pull
	// request, and only whether it is open.
	const waitingRepair = async () => {
		const row = await proposedRepair();
		await allowMerges(e, false);
		expect(await consider(e, row, 300)).toBe("waiting");
		comments.length = 0;
		sent.length = 0;
		vi.mocked(fetch).mockClear();
		return (await byId(e, row.id))!;
	};
	const asked = () =>
		vi
			.mocked(fetch)
			.mock.calls.map(([url]) => new URL(String(url)).pathname)
			.filter((path) => !/access_tokens|\/comments/.test(path));
	it("records a waiting repair's pull request that a person merged", async () => {
		const row = await waitingRepair();
		pulls = {
			...good(),
			state: "closed",
			merged: true,
			merge_commit_sha: "by-hand",
		};
		expect(await consider(e, row, 400)).toBe("merged");
		expect(await byId(e, row.id)).toMatchObject({
			state: "merged",
			merged_sha: "by-hand",
		});
		expect(comments).toEqual([LINES.merged_by_hand(12)]);
		// The pull request alone was read: no file, no check, no status.
		expect(asked().every((path) => path.endsWith("/pulls/12"))).toBe(true);
		// Once: the row has moved.
		expect(await consider(e, (await byId(e, row.id))!, 401)).toBe("left");
		expect(comments).toHaveLength(1);
	});
	it("records a waiting repair's pull request that was closed unmerged", async () => {
		const row = await waitingRepair();
		pulls = { ...good(), state: "closed" };
		expect(await consider(e, row, 400)).toBe("stopped");
		expect(await byId(e, row.id)).toMatchObject({
			state: "stopped",
			reason: "closed",
		});
		expect(comments).toEqual([LINES.closed(12)]);
	});
	it("leaves a waiting repair whose pull request is still open, and says nothing", async () => {
		const row = await waitingRepair();
		expect(await consider(e, row, 400)).toBe("left");
		expect(await byId(e, row.id)).toMatchObject({
			state: "waiting",
			reason: "off",
		});
		expect(comments).toHaveLength(0);
		expect(merges).toHaveLength(0);
	});
	it("never merges a waiting repair, though merging is turned on later", async () => {
		const row = await waitingRepair();
		await allowMerges(e, true);
		expect(await consider(e, row, 400)).toBe("left");
		expect(merges).toHaveLength(0);
	});
	it("asks nothing about a waiting repair while both switches are off", async () => {
		const row = await waitingRepair();
		await turn(e, false);
		expect(await consider(e, row, 400)).toBe("left");
		expect(fetch).not.toHaveBeenCalled();
	});
	it("merges by the rules while merging is on, though no new repair starts", async () => {
		const row = await proposedRepair();
		await turn(e, false);
		expect(await consider(e, row, 300)).toBe("merged");
		expect(comments).toEqual([LINES.merged(12)]);
	});
	it("does nothing at all while both switches are off", async () => {
		const row = await proposedRepair();
		await turn(e, false);
		await allowMerges(e, false);
		vi.mocked(fetch).mockClear();
		expect(await consider(e, row, 300)).toBe("left");
		expect(fetch).not.toHaveBeenCalled();
		expect(await byId(e, row.id)).toMatchObject({
			state: "proposed",
			reason: null,
		});
		expect(comments).toHaveLength(0);
		expect(sent).toHaveLength(0);
	});
	it("throws, and leaves the row proposed, when GitHub fails on the facts", async () => {
		const row = await proposedRepair();
		const ask = globalThis.fetch;
		vi.stubGlobal(
			"fetch",
			vi.fn(async (url: string, init: RequestInit) =>
				new URL(url).pathname.endsWith("/pulls/12")
					? Response.json({}, { status: 500 })
					: ask(url, init),
			),
		);
		await expect(consider(e, row, 300)).rejects.toThrow();
		expect((await byId(e, row.id))!.state).toBe("proposed");
		expect(comments).toHaveLength(0);
	});
	it("throws, and leaves the row proposed, when GitHub fails on the merge", async () => {
		const row = await proposedRepair();
		mergeAnswer = () => Response.json({}, { status: 500 });
		await expect(consider(e, row, 300)).rejects.toThrow();
		expect((await byId(e, row.id))!.state).toBe("proposed");
		expect(comments).toHaveLength(0);
		expect(sent).toHaveLength(0);
	});
});

describe("the lines of the gate", () => {
	it("is a constant sentence whatever the rule", () => {
		for (const rule of RULES) {
			const line = LINES.waiting(12, rule);
			expect(line).toMatch(/^[A-Za-z0-9 #.,:`_'-]+$/);
			expect(line.toLowerCase()).not.toContain("our-street");
		}
		for (const line of [
			LINES.merged_by_hand(12),
			LINES.closed(12),
			LINES.merged_elsewhere(12),
		])
			expect(line).toMatch(/^[A-Za-z0-9 #.,:`_'-]+$/);
		expect(LINES.merged(12)).toMatch(/^[A-Za-z0-9 #.,:;`_'-]+$/);
	});
});

describe("the claim on a repair", () => {
	const proposedRow = async () => {
		const row = (await begin(e, { key: "k1", issue: 7, alert: "a1" }, 100))!;
		await e.DB.prepare(
			"UPDATE repairs SET state = 'proposed', pull = 12 WHERE id = ?",
		)
			.bind(row.id)
			.run();
		return row.id;
	};
	it("is set once, joined after, and released by whoever asks", async () => {
		const id = await proposedRow();
		expect(await claim(e, id)).toBe("set");
		expect(claimed((await byId(e, id))!)).toBe(true);
		expect(await claim(e, id)).toBe("joined");
		await release(e, id);
		expect(claimed((await byId(e, id))!)).toBe(false);
	});
	it("is refused for a row that is not proposed or is marked for another reason", async () => {
		const id = await proposedRow();
		await e.DB.prepare("UPDATE repairs SET reason = 'size' WHERE id = ?")
			.bind(id)
			.run();
		expect(await claim(e, id)).toBe(false);
		await release(e, id);
		expect((await byId(e, id))!.reason).toBe("size");
		await e.DB.prepare("UPDATE repairs SET state = 'waiting' WHERE id = ?")
			.bind(id)
			.run();
		expect(await claim(e, id)).toBe(false);
	});
});
