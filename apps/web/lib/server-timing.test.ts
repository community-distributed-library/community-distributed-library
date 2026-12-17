import { describe, expect, it } from "vitest";
import { serverTiming, withServerTiming } from "./server-timing.ts";

const ctx = {
	waitUntil() {},
	passThroughOnException() {},
} as unknown as ExecutionContext;

/** A clock that answers each time it is asked with the next of these. */
const clock = (...times: number[]) => {
	let asked = 0;
	return () => times[Math.min(asked++, times.length - 1)]!;
};

describe("serverTiming", () => {
	it("names the Worker, its time and its release", () => {
		expect(serverTiming(247, "2026.12.14-eef5221")).toBe(
			'Worker; dur=247; desc="2026.12.14-eef5221"',
		);
	});

	it("rounds the time to a whole millisecond, never below zero", () => {
		expect(serverTiming(12.6, "dev")).toBe('Worker; dur=13; desc="dev"');
		expect(serverTiming(-3, "dev")).toBe('Worker; dur=0; desc="dev"');
	});

	it("keeps out of the release anything that could end the quotes", () => {
		expect(serverTiming(1, 'a"; evil=1\r\nx: y')).toBe(
			'Worker; dur=1; desc="aevil1xy"',
		);
	});
});

describe("withServerTiming", () => {
	it("adds the header to what the app answers", async () => {
		const app = { fetch: () => new Response("page", { status: 200 }) };
		const response = await withServerTiming(
			app,
			"2026.12.14-eef5221",
			clock(1000, 1247),
		).fetch(new Request("https://library.test/"), {}, ctx);

		expect(response.headers.get("server-timing")).toBe(
			'Worker; dur=247; desc="2026.12.14-eef5221"',
		);
		expect(await response.text()).toBe("page");
	});

	it("keeps the status, the other headers and a timing the app wrote", async () => {
		const app = {
			fetch: () =>
				new Response(null, {
					status: 404,
					headers: { "x-cdl-cache": "memory", "server-timing": "db; dur=5" },
				}),
		};
		const response = await withServerTiming(app, "dev", clock(0, 9)).fetch(
			new Request("https://library.test/nope"),
			{},
			ctx,
		);

		expect(response.status).toBe(404);
		expect(response.headers.get("x-cdl-cache")).toBe("memory");
		expect(response.headers.get("server-timing")).toBe(
			'db; dur=5, Worker; dur=9; desc="dev"',
		);
	});

	it("answers with a copy when the app's headers cannot be changed", async () => {
		// What `fetch` and the edge's cache hand back.
		const fixed = Response.redirect("https://library.test/sign-in", 302);
		const response = await withServerTiming(
			{ fetch: () => fixed },
			"dev",
			clock(0, 3),
		).fetch(new Request("https://library.test/me"), {}, ctx);

		expect(response.status).toBe(302);
		expect(response.headers.get("location")).toBe(
			"https://library.test/sign-in",
		);
		expect(response.headers.get("server-timing")).toBe(
			'Worker; dur=3; desc="dev"',
		);
	});

	it("lets the app's failure through untouched", async () => {
		const app = {
			fetch: () => {
				throw new Error("core is away");
			},
		};
		await expect(
			withServerTiming(app, "dev").fetch(
				new Request("https://library.test/"),
				{},
				ctx,
			),
		).rejects.toThrow("core is away");
	});
});
