import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { as, COPY_A, DANA, NOA, SAM } from "../test/api.ts";
import { CHECKS } from "./checks.ts";

const DAY = 86_400;
const now = () => Math.floor(Date.now() / 1000);
const dayOf = (at: number) => new Date(at * 1000).toISOString().slice(0, 10);
const setRole = (member: string, role: string) =>
	env.DB.prepare(
		"UPDATE memberships SET role = ? WHERE member_id = ? AND community_id = ?",
	)
		.bind(role, member, FINCH)
		.run();
const FINCH = "01J0COMMUNITY0000000FINCH";
const booked = CHECKS.find((check) => check.name === "handoff_while_away")!;

/** Dana's copy, asked for by Sam and accepted: a pick-up to arrange. */
async function accepted(): Promise<string> {
	const asked = await as(SAM).post("/v1/loans", { copyId: COPY_A });
	expect(asked.status).toBe(201);
	expect(
		(await as(DANA).post(`/v1/loans/${asked.body.id}/accept`)).status,
	).toBe(204);
	return asked.body.id;
}

/**
 * Away is a period, from a day until a day. It freezes nothing: the member's
 * things stay listed and can be asked for; what it takes away is the days.
 * Nobody is offered, or may book, a handover on a day either of them is away.
 */
describe("an away period", () => {
	it("starts today unless a day is given, and is read back whole", async () => {
		const until = now() + 7 * DAY;
		expect((await as(DANA).patch("/v1/me", { awayUntil: until })).status).toBe(
			204,
		);
		const me = (await as(DANA).get("/v1/me")).body;
		expect(me.awayUntil).toBe(until);
		expect(me.awayFrom).toBeLessThanOrEqual(now());

		// Set ahead of time: not away yet, and it says from when.
		const from = now() + 3 * DAY;
		await as(DANA).patch("/v1/me", { awayFrom: from, awayUntil: until });
		const ahead = (await as(DANA).get("/v1/me")).body;
		expect([ahead.awayFrom, ahead.awayUntil]).toEqual([from, until]);
		// One period at a time: the new one took the old one's place.
		const rows = await env.DB.prepare(
			"SELECT count(*) AS n FROM away_periods WHERE member_id = ?",
		)
			.bind(DANA)
			.first<{ n: number }>();
		expect(rows?.n).toBe(1);

		await as(DANA).patch("/v1/me", { awayUntil: null });
		const back = (await as(DANA).get("/v1/me")).body;
		expect([back.awayFrom, back.awayUntil]).toEqual([null, null]);
	});

	it("refuses one that ends before it starts", async () => {
		const refused = await as(DANA).patch("/v1/me", {
			awayFrom: now() + 5 * DAY,
			awayUntil: now() + 2 * DAY,
		});
		expect(refused.status).toBe(422);
	});

	it("leaves the member's things to be asked for, and says when they are away", async () => {
		const until = now() + 7 * DAY;
		await as(DANA).patch("/v1/me", { awayUntil: until });
		const page = (await as(SAM).get("/v1/browse?limit=240")).body;
		const copy = page.results
			.flatMap((listing: any) => listing.copies)
			.find((one: any) => one.id === COPY_A);
		expect(copy.available).toBe(true);
		expect(copy.ownerAway).toBe(true);
		expect(copy.ownerBackOn).toBe(until);
		expect((await as(SAM).post("/v1/loans", { copyId: COPY_A })).status).toBe(
			201,
		);
	});

	it("is told ahead of time too: away from a day that has not come", async () => {
		const from = now() + 3 * DAY;
		const until = now() + 9 * DAY;
		await as(DANA).patch("/v1/me", { awayFrom: from, awayUntil: until });
		const page = (await as(SAM).get("/v1/browse?limit=240")).body;
		const copy = page.results
			.flatMap((listing: any) => listing.copies)
			.find((one: any) => one.id === COPY_A);
		expect(copy.ownerAway).toBe(false);
		expect([copy.ownerAwayFrom, copy.ownerBackOn]).toEqual([from, until]);
	});

	it("takes its days out of the times to meet, and moves on to the days after", async () => {
		const loan = await accepted();
		const before = (await as(SAM).get(`/v1/loans/${loan}/slots`)).body;
		expect(before.days).toHaveLength(14);
		expect(before.away).toEqual([]);

		// The owner goes away for the next five days.
		const until = now() + 5 * DAY;
		await as(DANA).patch("/v1/me", { awayUntil: until });
		const during = (await as(SAM).get(`/v1/loans/${loan}/slots`)).body;
		// Still two weeks of days to choose from, none of them an away day.
		expect(during.days).toHaveLength(14);
		for (let offset = 1; offset <= 4; offset += 1)
			expect(during.days).not.toContain(dayOf(now() + offset * DAY));
		expect(during.days[0] > dayOf(until - DAY)).toBe(true);
		expect(during.away).toEqual([
			expect.objectContaining({ until, mine: false }),
		]);
		expect(
			during.options.every((option: any) => during.days.includes(option.day)),
		).toBe(true);

		// Either person's: the borrower away counts the same.
		await as(DANA).patch("/v1/me", { awayUntil: null });
		await as(SAM).patch("/v1/me", { awayUntil: until });
		const mine = (await as(SAM).get(`/v1/loans/${loan}/slots`)).body;
		expect(mine.days).not.toContain(dayOf(now() + 2 * DAY));
		expect(mine.away).toEqual([expect.objectContaining({ mine: true })]);
	});

	it("cannot have a handover booked inside it, by either person", async () => {
		const loan = await accepted();
		await as(DANA).patch("/v1/me", { awayUntil: now() + 5 * DAY });
		const inside = { day: dayOf(now() + 2 * DAY), period: "evening" };
		for (const who of [SAM, DANA]) {
			const refused = await as(who).post(
				`/v1/loans/${loan}/handoff/propose`,
				inside,
			);
			expect(refused.status).toBe(409);
			expect(refused.body.title).toBe("Away");
		}
		const after = await as(SAM).post(`/v1/loans/${loan}/handoff/propose`, {
			day: dayOf(now() + 8 * DAY),
			period: "evening",
		});
		expect(after.status).toBe(201);
	});

	it("is forgotten once it has been and gone", async () => {
		await env.DB.prepare(
			`INSERT INTO away_periods (id, member_id, from_day, until_day, created_at)
			 VALUES ('AWAYPAST000000000000000001', ?, ?, ?, ?)`,
		)
			.bind(DANA, now() - 9 * DAY, now() - DAY, now() - 9 * DAY)
			.run();
		const me = (await as(DANA).get("/v1/me")).body;
		expect([me.awayFrom, me.awayUntil]).toEqual([null, null]);
	});

	it("goes out with the member's data", async () => {
		await as(NOA).patch("/v1/me", { awayUntil: now() + 3 * DAY });
		await setRole(DANA, "admin");
		const data = (await as(DANA).post(`/v1/admin/members/${NOA}/export`)).body;
		expect(data.awayPeriods).toHaveLength(1);
		await setRole(DANA, "moderator");
		await as(NOA).patch("/v1/me", { awayUntil: null });
	});

	describe("for moderators", () => {
		it("says when the moderators are all away, and still takes the message", async () => {
			const until = now() + 4 * DAY;
			expect(
				(await as(SAM).get("/v1/me/reports")).body.moderatorsBackOn,
			).toBeNull();
			await as(DANA).patch("/v1/me", { awayUntil: until });
			expect((await as(SAM).get("/v1/me/reports")).body.moderatorsBackOn).toBe(
				until,
			);
			expect(
				(await as(SAM).post("/v1/reports", { body: "Anyone there?" })).status,
			).toBe(201);
		});

		it("never counts an admin as away: away is about their loans", async () => {
			await setRole(DANA, "admin");
			await as(DANA).patch("/v1/me", { awayUntil: now() + 4 * DAY });
			expect(
				(await as(SAM).get("/v1/me/reports")).body.moderatorsBackOn,
			).toBeNull();
			await setRole(DANA, "moderator");
		});
	});
});

describe("the check handoff_while_away", () => {
	it("counts a handover put forward for a day already said to be away, and no other", async () => {
		const loan = await accepted();
		const day = dayOf(now() + 3 * DAY);
		await as(SAM).post(`/v1/loans/${loan}/handoff/propose`, {
			day,
			period: "evening",
		});
		// Going away after a time was set is the member's own choice.
		await as(DANA).patch("/v1/me", { awayUntil: now() + 6 * DAY });
		expect(await booked.count(env, now())).toBe(0);
		// One that got past core, written after the period was: counted.
		await env.DB.prepare("UPDATE handoffs SET created_at = ? WHERE loan_id = ?")
			.bind(now() + 60, loan)
			.run();
		expect(await booked.count(env, now())).toBe(1);
		await as(DANA).patch("/v1/me", { awayUntil: null });
		expect(await booked.count(env, now())).toBe(0);
	});
});
