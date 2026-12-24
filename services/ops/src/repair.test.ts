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
import { LINES, start } from "./repair.ts";
import { byKey, turn } from "./repairs.ts";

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

/** What the ops Worker may write to GitHub of its own: the string values of LINES. */
const sentences = () =>
	(Object.values(LINES) as unknown[]).filter(
		(line): line is string => typeof line === "string",
	);

beforeEach(async () => {
	sent = [];
	fires = [];
	comments = [];
	routine = "ok";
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
	});
	it("tries nothing a second time for a failure repaired before", async () => {
		await start(e, given(), 100);
		comments.length = 0;
		fires.length = 0;
		expect(await start(e, given({ issue: 9, alert: "a2" }), 200)).toBe(
			"before",
		);
		expect(fires).toHaveLength(0);
		expect(comments).toEqual([LINES.before]);
		expect(sent).toEqual([
			{
				to: "operator@example.org",
				from: expect.anything(),
				subject: "A failure that was repaired has come again",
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
	it("writes nothing to GitHub but its own sentences", async () => {
		await start(e, given({ key: "k1", alert: "name-of-an-alert" }), 100);
		routine = "refuses";
		await start(e, given({ key: "k2", alert: "name-of-an-alert" }), 100);
		await start(e, given({ key: "k1", issue: 9 }), 200);
		expect(comments).toHaveLength(3);
		for (const body of comments) expect(sentences()).toContain(body);
	});
});
