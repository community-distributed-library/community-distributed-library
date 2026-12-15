import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { as, DANA, NOA, SAM, WORK } from "../test/api.ts";
import { CHECKS } from "./checks.ts";

const DAY = 86_400;
const role = (member: string, to: string) =>
	env.DB.prepare("UPDATE memberships SET role = ? WHERE member_id = ?")
		.bind(to, member)
		.run();
const unanswered = CHECKS.find((check) => check.name === "reports_unanswered")!;
const now = () => Math.floor(Date.now() / 1000);

/**
 * Writing to the moderators without a loan: a question, or something wrong
 * with an item. It is a report like any other, with no loan and nobody it is
 * about; Dana moderates here, Sam and Noa are members.
 */
describe("writing to the moderators without a loan", () => {
	it("takes a member's question, and shows it to them and to the moderators", async () => {
		const sent = await as(SAM).post("/v1/reports", { body: "How do I leave?" });
		expect(sent.status).toBe(201);

		const mine = (await as(SAM).get("/v1/me/reports")).body;
		expect(mine.reports).toEqual([
			expect.objectContaining({
				id: sent.body.id,
				kind: "other",
				body: "How do I leave?",
				status: "open",
				item: null,
				replies: [],
			}),
		]);
		// Nobody else's: Noa wrote nothing.
		expect((await as(NOA).get("/v1/me/reports")).body.reports).toEqual([]);

		const listed = (await as(DANA).get("/v1/admin/reports")).body.reports;
		expect(listed).toEqual([
			expect.objectContaining({
				id: sent.body.id,
				loan: null,
				subject: null,
				item: null,
				reporter: { id: SAM, displayName: "Sam" },
			}),
		]);
	});

	it("names the item it is about, as a whole and nobody's copy", async () => {
		const sent = await as(SAM).post("/v1/reports", {
			body: "The cover is of another book",
			workId: WORK,
		});
		expect(sent.status).toBe(201);
		const [mine] = (await as(SAM).get("/v1/me/reports")).body.reports;
		expect(mine.item).toEqual({ id: WORK, title: "Oz" });
		const [listed] = (await as(DANA).get("/v1/admin/reports")).body.reports;
		expect(listed.item).toEqual({ id: WORK, title: "Oz" });
		expect(listed.subject).toBeNull();
		const row = await env.DB.prepare(
			"SELECT subject_member, loan_id, work_id FROM reports WHERE id = ?",
		)
			.bind(sent.body.id)
			.first();
		expect(row).toEqual({ subject_member: null, loan_id: null, work_id: WORK });
	});

	it("refuses nothing to say, and an item this library does not have", async () => {
		expect((await as(SAM).post("/v1/reports", { body: "  " })).status).toBe(
			422,
		);
		expect(
			(
				await as(SAM).post("/v1/reports", {
					body: "Hello",
					workId: "01J0NXSVCHWXRK000000000000",
				})
			).status,
		).toBe(404);
	});

	it("takes five in a day from one member, and not a sixth", async () => {
		for (let n = 0; n < 5; n++)
			expect(
				(await as(NOA).post("/v1/reports", { body: `Question ${n}` })).status,
			).toBe(201);
		expect(
			(await as(NOA).post("/v1/reports", { body: "One too many" })).status,
		).toBe(429);
		// Somebody else's day is their own.
		expect((await as(SAM).post("/v1/reports", { body: "Mine" })).status).toBe(
			201,
		);
	});

	it("carries the answer back unsigned, and the member's reply, and the outcome", async () => {
		const { id } = (await as(SAM).post("/v1/reports", { body: "A question" }))
			.body;
		expect(
			(await as(DANA).post(`/v1/admin/reports/${id}/replies`, { body: "Yes" }))
				.status,
		).toBe(204);
		expect(
			(await as(SAM).post(`/v1/reports/${id}/replies`, { body: "Thanks" }))
				.status,
		).toBe(204);
		const [mine] = (await as(SAM).get("/v1/me/reports")).body.reports;
		expect(
			mine.replies.map((reply: any) => [
				reply.fromModerators,
				reply.authorName,
				reply.body,
			]),
		).toEqual([
			[true, null, "Yes"],
			[false, "Sam", "Thanks"],
		]);
		expect(
			(
				await as(DANA).post(`/v1/admin/reports/${id}/resolve`, {
					resolution: "Answered",
				})
			).status,
		).toBe(204);
		const [closed] = (await as(SAM).get("/v1/me/reports")).body.reports;
		expect([closed.status, closed.resolution]).toEqual([
			"resolved",
			"Answered",
		]);
	});

	it("opens to a moderator with no conversation to read", async () => {
		const { id } = (
			await as(SAM).post("/v1/reports", { body: "About Oz", workId: WORK })
		).body;
		const page = await as(DANA).get(`/v1/admin/reports/${id}/thread`);
		expect(page.status).toBe(200);
		expect(page.body.loanId).toBeNull();
		expect(page.body.messages).toEqual([]);
		expect(page.body.participants).toEqual({});
		expect(page.body.report.item).toEqual({ id: WORK, title: "Oz" });
		expect(page.body.reports.map((one: any) => one.id)).toEqual([id]);
		expect((await as(SAM).get(`/v1/admin/reports/${id}/thread`)).status).toBe(
			403,
		);
	});

	it("leaves a loan's reports where they were, out of this list", async () => {
		const { activeLoan, COPY_A } = await import("../test/api.ts");
		const loan = await activeLoan(SAM, DANA, COPY_A);
		await as(SAM).post(`/v1/loans/${loan}/report`, { kind: "other" });
		expect((await as(SAM).get("/v1/me/reports")).body.reports).toEqual([]);
	});

	describe("from a moderator", () => {
		it("goes to the other moderators, when there are any", async () => {
			await role(NOA, "moderator");
			expect((await as(DANA).get("/v1/me/reports")).body.otherModerators).toBe(
				1,
			);
			const sent = await as(DANA).post("/v1/reports", {
				body: "A second opinion?",
			});
			expect(sent.status).toBe(201);
			expect(
				(await as(NOA).get("/v1/admin/reports")).body.reports.map(
					(one: any) => one.id,
				),
			).toEqual([sent.body.id]);
		});

		it("is refused when nobody else moderates: it would reach only its writer", async () => {
			expect((await as(DANA).get("/v1/me/reports")).body.otherModerators).toBe(
				0,
			);
			const sent = await as(DANA).post("/v1/reports", { body: "Anyone?" });
			expect(sent.status).toBe(409);
			// A member is never refused for that: Dana is there to read it.
			expect((await as(SAM).get("/v1/me/reports")).body.otherModerators).toBe(
				1,
			);
		});
	});
});

describe("the check reports_unanswered", () => {
	const aged = (id: string, days: number) =>
		env.DB.prepare("UPDATE reports SET created_at = ? WHERE id = ?")
			.bind(now() - days * DAY, id)
			.run();

	it("counts a report a week old that no moderator has answered, and no other", async () => {
		const { id } = (await as(SAM).post("/v1/reports", { body: "Hello?" })).body;
		expect(await unanswered.count(env, now())).toBe(0);
		await aged(id, 6);
		expect(await unanswered.count(env, now())).toBe(0);
		await aged(id, 8);
		expect(await unanswered.count(env, now())).toBe(1);
		// The member writing again is not an answer.
		await as(SAM).post(`/v1/reports/${id}/replies`, { body: "Anyone?" });
		expect(await unanswered.count(env, now())).toBe(1);
		await as(DANA).post(`/v1/admin/reports/${id}/replies`, { body: "Here" });
		expect(await unanswered.count(env, now())).toBe(0);
	});

	it("does not count one that was closed without a word", async () => {
		const { id } = (await as(SAM).post("/v1/reports", { body: "Hello?" })).body;
		await aged(id, 8);
		await as(DANA).post(`/v1/admin/reports/${id}/dismiss`, {});
		expect(await unanswered.count(env, now())).toBe(0);
	});

	it("uses an index", async () => {
		const plan = await env.DB.prepare(
			`EXPLAIN QUERY PLAN SELECT count(*) AS n FROM reports r
			  WHERE r.status = 'open' AND r.created_at < ?
			    AND NOT EXISTS (SELECT 1 FROM report_replies rr
			                     WHERE rr.report_id = r.id AND rr.from_moderators = 1)`,
		)
			.bind(now())
			.all<{ detail: string }>();
		expect(plan.results.map((row) => row.detail).join("\n")).not.toMatch(
			/SCAN r\b(?! USING)/,
		);
	});
});
