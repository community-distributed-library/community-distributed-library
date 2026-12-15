import { expect, test } from "@playwright/test";
import { BORROWER, CORE, asMember, forgetFilters } from "./library.ts";

const WHERE = {
	add: "/shelf/add",
	invite: "/settings#invite",
	notifications: "/settings#notifications",
} as const;

const closed = (
	request: Parameters<typeof asMember>[0],
	firstStepsClosed: boolean,
) =>
	request.fetch(`${CORE}/v1/me`, {
		method: "PATCH",
		headers: { "X-Member-Id": BORROWER.id, "content-type": "application/json" },
		data: { firstStepsClosed },
	});

/**
 * Above the shelves, a member who is new is shown what to do first: each
 * line until it is done, and none of it once they say "Not now".
 */
test.describe("a member's first steps", () => {
	test.beforeEach(async ({ request }) => {
		await forgetFilters(request);
		await closed(request, false);
	});
	test.afterEach(async ({ request }) => {
		await closed(request, false);
	});

	test("lists what is still to do, and never over a search", async ({
		page,
		request,
	}) => {
		const me = await asMember(request, BORROWER.id, "/v1/me");
		const steps = me.body.firstSteps as (keyof typeof WHERE)[];
		test.skip(steps.length === 0, "this member has done all three");

		await page.goto("/?lang=en");
		const card = page.locator(".first-steps");
		await expect(card.getByRole("heading")).toHaveText("To get started");
		const links = await card
			.locator("ul a")
			.evaluateAll((all) => all.map((link) => link.getAttribute("href")));
		expect(links).toEqual(steps.map((step) => WHERE[step]));

		await page.goto("/?q=oz");
		await expect(page.locator(".first-steps")).toHaveCount(0);

		await page.goto("/?lang=he");
		await expect(page.locator(".first-steps h2")).toHaveText("כדי להתחיל");
		await page.goto("/?lang=en");
	});

	test("goes for good on Not now", async ({ page, request }) => {
		const me = await asMember(request, BORROWER.id, "/v1/me");
		test.skip(me.body.firstSteps.length === 0, "nothing left to suggest");

		await page.goto("/?lang=en");
		await page
			.locator(".first-steps")
			.getByRole("button", { name: "Not now" })
			.click();
		await expect(page).toHaveURL(/\/(\?.*)?$/);
		await expect(page.locator(".first-steps")).toHaveCount(0);
		await page.reload();
		await expect(page.locator(".first-steps")).toHaveCount(0);
		expect(
			(await asMember(request, BORROWER.id, "/v1/me")).body.firstSteps,
		).toEqual([]);
	});
});
