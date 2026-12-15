import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { as, NOA } from "../test/api.ts";

const steps = async () => (await as(NOA).get("/v1/me")).body.firstSteps;
const at = () => Math.floor(Date.now() / 1000);

/**
 * The first things a new member might do, for the card above the shelves:
 * each is listed until it is done, and none once the member says "Not now".
 * Noa has listed nothing, invited nobody and has no device registered.
 */
describe("a member's first steps", () => {
	it("lists all three for a member who has done none", async () => {
		expect(await steps()).toEqual(["add", "invite", "notifications"]);
	});

	it("drops each one when it is done", async () => {
		const added = await as(NOA).post("/v1/copies", {
			manual: { title: "A First Book", authors: ["A Writer"] },
		});
		expect(added.status).toBe(201);
		expect(await steps()).toEqual(["invite", "notifications"]);

		await env.DB.prepare(
			`INSERT INTO invites (id, community_id, created_by, token_hash, expires_at, created_at)
			 SELECT 'INVITEFIRSTSTEPS0000000001', community_id, member_id, 'hash-first-steps', ?, ?
			   FROM memberships WHERE member_id = ?`,
		)
			.bind(at() + 86_400, at(), NOA)
			.run();
		expect(await steps()).toEqual(["notifications"]);

		await env.DB.prepare(
			`INSERT INTO push_subscriptions (id, member_id, endpoint, p256dh, auth, created_at)
			 VALUES ('PUSHFIRSTSTEPS000000000001', ?, 'https://push.example.org/first', 'key', 'auth', ?)`,
		)
			.bind(NOA, at())
			.run();
		expect(await steps()).toEqual([]);
	});

	it("leaves inviting out where the library keeps it to moderators", async () => {
		await env.DB.prepare(
			"UPDATE communities SET member_invites_open = 0",
		).run();
		try {
			expect(await steps()).toEqual(["add", "notifications"]);
		} finally {
			await env.DB.prepare(
				"UPDATE communities SET member_invites_open = 5",
			).run();
		}
	});

	it("lists none once the member has closed the card, for good", async () => {
		expect(
			(await as(NOA).patch("/v1/me", { firstStepsClosed: true })).status,
		).toBe(204);
		expect(await steps()).toEqual([]);
		// Another change to the profile does not bring it back.
		await as(NOA).patch("/v1/me", { suggestShelf: false });
		expect(await steps()).toEqual([]);
		// The site never asks, but the card can be opened again.
		await as(NOA).patch("/v1/me", { firstStepsClosed: false });
		expect(await steps()).toEqual(["add", "invite", "notifications"]);
		await as(NOA).patch("/v1/me", { suggestShelf: true });
	});
});
