import { expect, test, type APIRequestContext } from "@playwright/test";
import { BORROWER, CORE, OWNER, aLoanInProgress, asMember } from "./library.ts";

const WORK = "01J0SEEDWORK00000000000001";
const day = (ahead: number) =>
	new Date(Date.now() + ahead * 86_400_000).toISOString().slice(0, 10);

/** The member's away period, set or cleared, as the site would. */
const away = (
	request: APIRequestContext,
	memberId: string,
	period: { awayFrom?: number; awayUntil: number | null },
) =>
	request.fetch(`${CORE}/v1/me`, {
		method: "PATCH",
		headers: { "X-Member-Id": memberId, "content-type": "application/json" },
		data: period,
	});
const at = (ahead: number) => Math.floor(Date.now() / 1000) + ahead * 86_400;

/**
 * Away is a period, from a day until a day. It hides nothing and blocks no
 * request: it takes its days out of the times to meet. The signed-in browser
 * is the borrower.
 */
test.describe("an away period", () => {
	test.afterEach(async ({ request }) => {
		await away(request, BORROWER.id, { awayUntil: null });
		await away(request, OWNER.id, { awayUntil: null });
	});

	test("is two dates on one line, and from today when the first is left empty", async ({
		page,
	}) => {
		await page.goto("/settings?lang=en");
		const from = page.getByLabel("Away from");
		const until = page.getByLabel("until", { exact: true });
		const [a, b] = await Promise.all([from.boundingBox(), until.boundingBox()]);
		// Side by side: the two fields share a line.
		expect(Math.abs((a?.y ?? 0) - (b?.y ?? 99))).toBeLessThan(4);

		await until.fill(day(6));
		await page.locator('form#profile button[type="submit"]').click();
		await page.goto("/shelf?lang=en");
		await expect(page.getByText(/^You are away until/)).toBeVisible();

		// Ahead of time: not away yet, so the shelf says nothing.
		await page.goto("/settings?lang=en");
		await page.getByLabel("Away from").fill(day(3));
		await page.locator('form#profile button[type="submit"]').click();
		await page.goto("/settings?lang=en");
		await expect(page.getByLabel("Away from")).toHaveValue(day(3));
		await page.goto("/shelf?lang=en");
		await expect(page.getByText(/^You are away until/)).toHaveCount(0);
	});

	test("leaves the owner's item to be asked for, and says they are away", async ({
		page,
		request,
	}) => {
		await away(request, OWNER.id, { awayUntil: at(6) });
		await page.goto(`/works/${WORK}?lang=en`);
		await expect(page.getByText(/owner away · back/).first()).toBeVisible();
		await expect(page.locator("form.request").first()).toBeVisible();

		// Still ahead: the days are named, and it can be asked for as ever.
		await away(request, OWNER.id, { awayFrom: at(3), awayUntil: at(6) });
		await page.goto(`/works/${WORK}?lang=en`);
		await expect(page.getByText(/owner away .+ to .+/).first()).toBeVisible();
		await page.goto(`/works/${WORK}?lang=he`);
		await expect(page.getByText(/הבעלים בחופשה/).first()).toBeVisible();
		await page.goto("/?lang=en");
	});

	test("takes one dashed line in the times to meet, and none of its days can be picked", async ({
		page,
		request,
	}) => {
		const { loanId } = await aLoanInProgress(request);
		try {
			await asMember(request, OWNER.id, `/v1/loans/${loanId}/accept`, {});
			await away(request, OWNER.id, { awayFrom: at(3), awayUntil: at(9) });
			await page.goto(`/loans/${loanId}?lang=en`);
			const panel = page.locator(".handoff");
			// One line for the stretch, whatever else is missing beside it.
			await expect(
				panel.locator(".slot-gap", { hasText: "Dana away" }),
			).toHaveCount(1);
			for (const inside of [4, 6, 8])
				await expect(
					panel.locator(`input[name="slot"][value^="${day(inside)}|"]`),
				).toHaveCount(0);
			// Mine reads as mine.
			await away(request, OWNER.id, { awayUntil: null });
			await away(request, BORROWER.id, { awayUntil: at(4) });
			await page.goto(`/loans/${loanId}?lang=en`);
			await expect(
				panel.locator(".slot-gap", { hasText: "you are away" }),
			).toHaveCount(1);
		} finally {
			await asMember(request, BORROWER.id, `/v1/loans/${loanId}/cancel`, {});
		}
	});
});
