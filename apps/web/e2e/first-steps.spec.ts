import { expect, test } from "@playwright/test";
import { BORROWER, CORE, asMember, forgetFilters } from "./library.ts";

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
 * Above the shelves, a member who is new is offered two things that keep
 * the library close: notifications, and the home screen where this device
 * can put it there. "Dismiss" closes it for good.
 */
test.describe("a member's first steps", () => {
	test.beforeEach(async ({ request, page }) => {
		// A browser that has not been asked about notifications yet, as a
		// phone is: a headless one says "denied", and where notifications
		// cannot be turned on there is nothing to offer.
		await page.addInitScript(() => {
			Object.defineProperty(Notification, "permission", {
				get: () => "default",
			});
		});
		await forgetFilters(request);
		await closed(request, false);
	});
	test.afterEach(async ({ request }) => {
		await closed(request, false);
	});

	test("offers notifications, and never over a search", async ({
		page,
		request,
	}) => {
		const me = await asMember(request, BORROWER.id, "/v1/me");
		test.skip(
			!me.body.firstSteps.includes("notifications"),
			"a device of this member's has notifications",
		);

		await page.goto("/?lang=en");
		const card = page.locator(".first-steps");
		await expect(card).toHaveAttribute("aria-label", "Keep the library close");
		// No heading and no explaining: the box is its buttons.
		await expect(card.locator("h2, li, a")).toHaveCount(0);
		// This browser has not offered to install, so that button is not there.
		await expect(card.locator(".first-steps-install")).toHaveCount(0);
		await expect(
			card.getByRole("button", { name: "Turn on notifications" }),
		).toBeVisible();
		await expect(card.getByRole("button", { name: "Dismiss" })).toBeVisible();

		await page.goto("/?q=oz");
		await expect(page.locator(".first-steps")).toHaveCount(0);

		await page.goto("/?lang=he");
		await expect(page.locator(".first-steps")).toHaveAttribute(
			"aria-label",
			"שהספרייה תהיה קרובה",
		);
		await page.goto("/?lang=en");
	});

	test("offers the home screen where the browser can put it there", async ({
		page,
	}) => {
		// Stand in for Chrome's offer, which it makes before the page scripts run.
		await page.addInitScript(() => {
			(window as { __installPrompt?: unknown }).__installPrompt = {
				prompt: () => Promise.resolve(),
			};
		});
		await page.goto("/?lang=en");
		const add = page.locator(".first-steps .first-steps-install");
		await expect(add).toHaveText("Add to home screen");
		await add.click();
		// Taking the offer spends it.
		await expect(add).toHaveCount(0);
	});

	test("goes for good on Dismiss", async ({ page, request }) => {
		const me = await asMember(request, BORROWER.id, "/v1/me");
		test.skip(
			!me.body.firstSteps.includes("notifications"),
			"nothing this browser would be shown",
		);

		await page.goto("/?lang=en");
		await page
			.locator(".first-steps")
			.getByRole("button", { name: "Dismiss" })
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
