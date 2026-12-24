import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "./env.ts";
import { fire } from "./routine.ts";

const env = (extra: Partial<Env> = {}) =>
	({
		ROUTINE_ID: "trig_1",
		ROUTINE_TOKEN: "the-routines-token",
		...extra,
	}) as unknown as Env;

let calls: {
	url: string;
	method: string;
	authorization: string;
	version: string;
	body: string;
	signal: boolean;
}[];

function answerWith(status: number) {
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string, init: RequestInit) => {
			const headers = init.headers as Record<string, string>;
			calls.push({
				url,
				method: String(init.method),
				authorization: headers.authorization ?? "",
				version: headers["anthropic-version"] ?? "",
				body: String(init.body ?? ""),
				signal: init.signal instanceof AbortSignal,
			});
			return status === 200
				? Response.json({ claude_code_session_id: "session_1" })
				: Response.json({ type: "error" }, { status });
		}),
	);
}

beforeEach(() => {
	calls = [];
	answerWith(200);
});
afterEach(() => vi.unstubAllGlobals());

describe("firing the routine", () => {
	it("starts nothing where no routine is set up", async () => {
		expect(await fire(env({ ROUTINE_ID: "" }), "x")).toBeNull();
		expect(await fire(env({ ROUTINE_TOKEN: "" }), "x")).toBeNull();
		expect(calls).toHaveLength(0);
	});
	it("asks once, with the routine's own token, and gives the session", async () => {
		expect(await fire(env(), "Alert a1. Issue #7. Repair r1.")).toBe(
			"session_1",
		);
		expect(calls).toEqual([
			expect.objectContaining({
				url: "https://api.anthropic.com/v1/claude_code/routines/trig_1/fire",
				method: "POST",
				authorization: "Bearer the-routines-token",
				version: "2026-10-21",
				signal: true,
				body: JSON.stringify({ text: "Alert a1. Issue #7. Repair r1." }),
			}),
		]);
	});
	it("does not ask twice when it is refused", async () => {
		answerWith(500);
		await expect(fire(env(), "x")).rejects.toThrow("The routine answered 500");
		expect(calls).toHaveLength(1);
	});
	it("throws when no session comes back", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => Response.json({})),
		);
		await expect(fire(env(), "x")).rejects.toThrow("no session");
	});
});
