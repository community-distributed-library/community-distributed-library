import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { as, NOA } from "../test/api.ts";

const steps = async () => (await as(NOA).get("/v1/me")).body.firstSteps;
const at = () => Math.floor(Date.now() / 1000);

/**
 * What the card above the shelves suggests to a member who is new: turn
 * notifications on, and put the library on the home screen. Noa has no
 * device registered.
 */
describe("a member's first steps", () => {
	it("lists both for a member with no device registered", async () => {
		expect(await steps()).toEqual(["notifications", "install"]);
	});

	it("drops notifications once a device of theirs has them", async () => {
		await env.DB.prepare(
			`INSERT INTO push_subscriptions (id, member_id, endpoint, p256dh, auth, created_at)
			 VALUES ('PUSHFIRSTSTEPS000000000001', ?, 'https://push.example.org/first', 'key', 'auth', ?)`,
		)
			.bind(NOA, at())
			.run();
		// Whether the library is on a home screen only the device can say.
		expect(await steps()).toEqual(["install"]);
	});

	it("lists none once the member has dismissed the card, for good", async () => {
		expect(
			(await as(NOA).patch("/v1/me", { firstStepsClosed: true })).status,
		).toBe(204);
		expect(await steps()).toEqual([]);
		// Another change to the profile does not bring it back.
		await as(NOA).patch("/v1/me", { suggestShelf: false });
		expect(await steps()).toEqual([]);
		// The site never asks, but the card can be opened again.
		await as(NOA).patch("/v1/me", { firstStepsClosed: false });
		expect(await steps()).toEqual(["notifications", "install"]);
		await as(NOA).patch("/v1/me", { suggestShelf: true });
	});
});
