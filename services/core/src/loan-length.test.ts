import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { activeLoan, api, as, NOA, SAM } from "../test/api.ts";

const DAY = 86400;

/**
 * How long a loan lasts is said before anybody asks: on the item's page, copy
 * by copy, and for the library as a whole. What is said is what a loan gets.
 */
describe("how long a loan lasts, said up front", () => {
	const listed = async (loanDays?: number) => {
		const added = await as(NOA).post("/v1/copies", {
			manual: {
				title: `Length ${Date.now()} ${Math.random()}`,
				authors: ["A. Stub"],
			},
			...(loanDays ? { loanDays } : {}),
		});
		const detail = await as(NOA).get(`/v1/copies/${added.body.id}`);
		return {
			copy: added.body.id as string,
			work: detail.body.work.id as string,
		};
	};
	const shown = async (work: string, copy: string) =>
		(await as(SAM).get(`/v1/works/${work}`)).body.copies.find(
			(one: { id: string }) => one.id === copy,
		).loanDays;

	it("gives the library's own length to anyone, signed in or not", async () => {
		const library = await api(null, "GET", "/v1/community");
		expect(library.body.loanDays).toBe(21);
	});

	it("shows the copy's own length, else its owner's, else the library's", async () => {
		const own = await listed(5);
		expect(await shown(own.work, own.copy)).toBe(5);

		const plain = await listed();
		expect(await shown(plain.work, plain.copy)).toBe(21);
		await as(NOA).patch("/v1/me", { loanDays: 9 });
		expect(await shown(plain.work, plain.copy)).toBe(9);
		expect(await shown(own.work, own.copy)).toBe(5);
		await as(NOA).patch("/v1/me", { loanDays: null });
	});

	it("lends for exactly the days it showed", async () => {
		const { copy, work } = await listed(5);
		const days = await shown(work, copy);
		const loan = await activeLoan(SAM, NOA, copy);
		const row = (await env.DB.prepare(
			"SELECT started_at, due_at FROM loans WHERE id = ?",
		)
			.bind(loan)
			.first<{ started_at: number; due_at: number }>())!;
		expect(row.due_at - row.started_at).toBe(days * DAY);
		await as(NOA).post(`/v1/loans/${loan}/returned`);
	});
});
