import { beforeEach, describe, expect, it, vi } from "vitest";
import { database } from "../test/d1";
import type { Env } from "./env.ts";
import { hook, pass } from "./hook.ts";
import { begin, move } from "./repairs.ts";
import { consider } from "./repair.ts";

vi.mock("./repair.ts", () => ({ consider: vi.fn(async () => "left") }));

const SECRET = "a secret made like github-webhook-dot-key";

async function sign(body: string, secret = SECRET) {
	const key = await crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["sign"],
	);
	const mac = new Uint8Array(
		await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)),
	);
	return `sha256=${[...mac].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

let e: Env;
const considered = vi.mocked(consider);

/** A repair with a pull request, in the state asked. */
async function repair(key: string, pull: number, state = "proposed") {
	const row = (await begin(e, { key, issue: pull + 100, alert: key }, 1))!;
	await move(e, row.id, ["fired"], "proposed", { pull, session: "s" }, 2);
	if (state !== "proposed")
		await e.DB.prepare("UPDATE repairs SET state = ? WHERE id = ?")
			.bind(state, row.id)
			.run();
	return row.id;
}

async function send(
	event: string | null,
	payload: unknown,
	options: { signature?: string | null; body?: string; delivery?: string } = {},
) {
	const body = options.body ?? JSON.stringify(payload);
	const headers: Record<string, string> = {};
	if (event) headers["x-github-event"] = event;
	headers["x-github-delivery"] = options.delivery ?? "d-1";
	const signature =
		options.signature === undefined ? await sign(body) : options.signature;
	if (signature) headers["x-hub-signature-256"] = signature;
	return hook(
		new Request("https://ops.test/github", { method: "POST", headers, body }),
		e,
		500,
	);
}

beforeEach(() => {
	considered.mockReset();
	considered.mockResolvedValue("left");
	e = { DB: database(), GITHUB_WEBHOOK_SECRET: SECRET } as unknown as Env;
});

const pulls = () => considered.mock.calls.map((call) => call[1].pull);

describe("the GitHub webhook", () => {
	it("considers the repair of a pull request that changed", async () => {
		await repair("k1", 12);
		await repair("k2", 13);
		const answer = await send("pull_request", {
			action: "synchronize",
			pull_request: { number: 12 },
		});
		expect(answer.status).toBe(204);
		expect(pulls()).toEqual([12]);
		expect(considered.mock.calls[0]![2]).toBe(500);
	});
	it("considers the repairs of the pull requests a check names", async () => {
		await repair("k1", 12);
		await repair("k2", 13);
		await repair("k3", 14);
		for (const [event, payload] of [
			["check_suite", { check_suite: { pull_requests: [{ number: 12 }] } }],
			["check_run", { check_run: { pull_requests: [{ number: 13 }] } }],
		] as const) {
			considered.mockClear();
			expect((await send(event, payload)).status).toBe(204);
			expect(pulls()).toEqual([event === "check_suite" ? 12 : 13]);
		}
	});
	it("considers every proposed repair for a status, or a check with no pull request", async () => {
		await repair("k1", 12);
		await repair("k2", 13);
		await repair("k3", 14, "waiting");
		for (const [event, payload] of [
			["status", { sha: "abc" }],
			["check_suite", { check_suite: { pull_requests: [] } }],
			["check_run", { check_run: {} }],
		] as const) {
			considered.mockClear();
			expect((await send(event, payload)).status).toBe(204);
			expect(pulls()).toEqual([12, 13]);
		}
	});
	it("does nothing for a pull request that no repair made", async () => {
		await repair("k1", 12);
		expect(
			(await send("pull_request", { pull_request: { number: 99 } })).status,
		).toBe(204);
		expect(considered).not.toHaveBeenCalled();
	});
	it("passes nothing of the payload on to the gate", async () => {
		await repair("k1", 12);
		await send("pull_request", {
			pull_request: { number: 12, merged: true, state: "closed", head: "x" },
			sha: "evil",
		});
		expect(considered.mock.calls[0]).toHaveLength(3);
		expect(JSON.stringify(considered.mock.calls[0])).not.toContain("evil");
	});
	it("answers 204 to an event it does not know, without reading the database", async () => {
		const prepare = vi.spyOn(e.DB, "prepare");
		expect((await send("ping", { zen: "hi" })).status).toBe(204);
		expect((await send(null, {})).status).toBe(204);
		expect(prepare).not.toHaveBeenCalled();
	});
	it("refuses a bad signature, a missing one and no secret, and reads nothing", async () => {
		await repair("k1", 12);
		const payload = { pull_request: { number: 12 } };
		const prepare = vi.spyOn(e.DB, "prepare");
		expect(
			(await send("pull_request", payload, { signature: await sign("x") }))
				.status,
		).toBe(401);
		expect(
			(await send("pull_request", payload, { signature: "sha256=zz" })).status,
		).toBe(401);
		expect(
			(await send("pull_request", payload, { signature: "nonsense" })).status,
		).toBe(401);
		expect(
			(await send("pull_request", payload, { signature: null })).status,
		).toBe(401);
		e = { ...e, GITHUB_WEBHOOK_SECRET: undefined } as unknown as Env;
		expect((await send("pull_request", payload)).status).toBe(401);
		e = { ...e, GITHUB_WEBHOOK_SECRET: "" } as Env;
		expect((await send("pull_request", payload)).status).toBe(401);
		expect(prepare).not.toHaveBeenCalled();
		expect(considered).not.toHaveBeenCalled();
	});
	it("does not parse a body whose signature fails", async () => {
		const parse = vi.spyOn(JSON, "parse");
		await send("pull_request", null, {
			body: "{",
			signature: await sign("{", "another secret"),
		});
		expect(parse).not.toHaveBeenCalled();
		parse.mockRestore();
	});
	it("answers 400 when the signed body is not JSON", async () => {
		expect(
			(await send("pull_request", null, { body: "{ not json" })).status,
		).toBe(400);
		expect((await send("pull_request", null, { body: "[1]" })).status).toBe(
			400,
		);
	});
	it("refuses a body over 1 MiB with 413 before verifying", async () => {
		const body = "x".repeat(1024 * 1024 + 1);
		const verify = vi.spyOn(crypto.subtle, "verify");
		expect(
			(await send("pull_request", null, { body, signature: await sign(body) }))
				.status,
		).toBe(413);
		expect(verify).not.toHaveBeenCalled();
		verify.mockRestore();
	});
	it("stops reading a body with no content-length at the cap", async () => {
		let sent = 0;
		const chunk = new Uint8Array(64 * 1024);
		const stream = new ReadableStream<Uint8Array>({
			pull(controller) {
				sent += chunk.length;
				controller.enqueue(chunk);
				if (sent >= 2 * 1024 * 1024) controller.close();
			},
		});
		const verify = vi.spyOn(crypto.subtle, "verify");
		const answer = await hook(
			new Request("https://ops.test/github", {
				method: "POST",
				headers: {
					"x-github-event": "ping",
					"x-hub-signature-256": await sign("x"),
				},
				body: stream,
				duplex: "half",
			} as RequestInit),
			e,
			500,
		);
		expect(answer.status).toBe(413);
		expect(sent).toBeLessThan(2 * 1024 * 1024);
		expect(verify).not.toHaveBeenCalled();
		verify.mockRestore();
	});
	it("ignores a content-length that is not a number", async () => {
		await repair("k1", 12);
		const body = JSON.stringify({ pull_request: { number: 12 } });
		const answer = await hook(
			new Request("https://ops.test/github", {
				method: "POST",
				headers: {
					"content-length": "abc",
					"x-github-event": "pull_request",
					"x-hub-signature-256": await sign(body),
				},
				body,
			}),
			e,
			500,
		);
		expect(answer.status).toBe(204);
		expect(pulls()).toEqual([12]);
	});
	it("answers 500 and logs when the gate throws", async () => {
		await repair("k1", 12);
		considered.mockRejectedValueOnce(new Error("GitHub is down"));
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		const answer = await send(
			"pull_request",
			{ pull_request: { number: 12 } },
			{ delivery: "d-9" },
		);
		expect(answer.status).toBe(500);
		const logged = JSON.stringify(log.mock.calls);
		expect(logged).toContain("repair.hook_failed");
		expect(logged).toContain("d-9");
		log.mockRestore();
	});
	it("merges once when the same delivery comes twice", async () => {
		await repair("k1", 12);
		// The second finds the row no longer proposed: the gate leaves it.
		considered.mockImplementation(async (env, row) => {
			const moved = await move(env, row.id, ["proposed"], "merged", {}, 3);
			return moved ? "merged" : "left";
		});
		const payload = { pull_request: { number: 12 } };
		await send("pull_request", payload);
		await send("pull_request", payload);
		expect(considered).toHaveBeenCalledTimes(2);
		expect(
			await Promise.all(considered.mock.results.map((one) => one.value)),
		).toEqual(["merged", "left"]);
	});
});

describe("the pass on the schedule", () => {
	it("considers every proposed repair, and one failing does not stop the others", async () => {
		await repair("k1", 12);
		await repair("k2", 13);
		await repair("k3", 14);
		considered.mockImplementation(async (_env, row) => {
			if (row.pull === 12) throw new Error("GitHub is down");
			return "left";
		});
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		const done = await pass(e, 600);
		expect(done).toEqual({ considered: 3, failed: 1 });
		expect(pulls()).toEqual([12, 13, 14]);
		const logged = JSON.stringify(log.mock.calls);
		expect(logged).toContain("repair.pass_failed");
		log.mockRestore();
	});

	it("fails, so the job is recorded as failed, when every repair it considered failed", async () => {
		await repair("k1", 12);
		await repair("k2", 13);
		considered.mockRejectedValue(new Error("GitHub is down"));
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		await expect(pass(e, 600)).rejects.toThrow("2 of 2");
		log.mockRestore();
	});

	it("looks again at a repair that waits for a person, and at none that ended", async () => {
		await repair("k1", 12);
		await repair("k2", 13, "waiting");
		await repair("k3", 14, "merged");
		await repair("k4", 15, "stopped");
		expect(await pass(e, 600)).toEqual({ considered: 2, failed: 0 });
		expect(pulls()).toEqual([12, 13]);
	});

	it("looks at a repair whose session has said nothing for six hours, and at none still in time", async () => {
		const now = 100_000;
		await begin(e, { key: "old", issue: 1, alert: "old" }, now - 6 * 3600 - 1);
		await begin(e, { key: "new", issue: 2, alert: "new" }, now - 6 * 3600 + 1);
		expect(await pass(e, now)).toEqual({ considered: 1, failed: 0 });
		expect(considered.mock.calls.map((call) => call[1].key)).toEqual(["old"]);
	});

	it("does not fail when there was nothing to consider", async () => {
		expect(await pass(e, 600)).toEqual({ considered: 0, failed: 0 });
	});
});
