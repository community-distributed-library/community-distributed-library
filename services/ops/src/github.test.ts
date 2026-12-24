import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Env } from "./env.ts";
import { comment, part, ticket, ticketBody } from "./github.ts";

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
