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
import { DAILY_FIRES, end, LINES, start } from "./repair.ts";
import { begin, byId, byKey, turn } from "./repairs.ts";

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

/** What the ops Worker may write to GitHub of its own: the string values of LINES. */
const sentences = () =>
	(Object.values(LINES) as unknown[]).filter(
		(line): line is string => typeof line === "string",
	);
/** One of those, or the line that names a pull request (and only a number). */
const said = (body: string) =>
	sentences().includes(body) ||
	body ===
		LINES.proposed(Number(/^A repair is proposed in #(\d+)\./.exec(body)?.[1]));

beforeEach(async () => {
	sent = [];
	fires = [];
	comments = [];
	routine = "ok";
	pr = {};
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
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string, init: RequestInit) => {
			if (url.endsWith("/access_tokens"))
				return Response.json({ token: "a pass" });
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
