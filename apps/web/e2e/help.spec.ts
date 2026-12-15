import { expect, test } from "@playwright/test";
import { BORROWER, OWNER, asMember, signIn } from "./library.ts";

const WORK = "01J0SEEDWORK00000000000001";

/** Whatever the borrower wrote is closed again, so no test leaves a report open. */
async function closeMine(
	request: Parameters<typeof asMember>[0],
): Promise<void> {
	const mine = await asMember(request, BORROWER.id, "/v1/me/reports");
	for (const report of mine.body?.reports ?? []) {
		if (report.status === "open")
			await asMember(
				request,
				OWNER.id,
				`/v1/admin/reports/${report.id}/dismiss`,
				{},
			);
	}
}

/**
 * A person to ask, without needing a loan to report on. The signed-in
 * browser is the borrower, a member; the library's one admin moderates.
 */
test.describe("writing to the moderators", () => {
	test.afterEach(async ({ request }) => {
		await closeMine(request);
	});

	test("is in the menu, in both languages", async ({ page }) => {
		await page.goto("/?lang=en");
		await page.locator(".menu > summary").click();
		const entry = page.locator('.menu-panel a[href="/help"]');
		await expect(entry).toHaveText("Need help?");
		await entry.click();
		await expect(page).toHaveURL(/\/help$/);
		await expect(page.getByRole("heading", { level: 1 })).toHaveText(
			"Need help?",
		);
		await page.goto("/help?lang=he");
		await expect(page.getByRole("heading", { level: 1 })).toHaveText(
			"צריכים עזרה?",
		);
		await page.goto("/?lang=en");
	});

	test("an item's page offers it to a member, and the message names the item", async ({
		page,
	}, testInfo) => {
		await page.goto(`/works/${WORK}?lang=en`);
		const line = page.locator(".item-wrong");
		await expect(line).toContainText("Something wrong with this item?");
		await line.getByRole("link", { name: "Tell the moderators" }).click();
		await expect(page).toHaveURL(new RegExp(`/help\\?about=${WORK}$`));
		await expect(page.locator(".help-about")).toContainText("About this item:");

		// One browser sends: a member may write five times a day, and the
		// suite runs in several.
		test.skip(testInfo.project.name !== "desktop", "sent once, on desktop");
		const words = `The picture is of another book ${Date.now()}`;
		await page.locator("#body").fill(words);
		await page.getByRole("button", { name: "Send" }).click();
		await page.waitForURL(/\/help\?/);
		test.skip(
			/error=rate/.test(page.url()),
			"this member has written five times today",
		);
		await expect(page).toHaveURL(/\/help\?sent=1$/);
		const entry = page.locator(".help-mine .report-entry", { hasText: words });
		await expect(entry).toContainText("You wrote to the moderators about");
		await expect(entry.locator(".badge")).toHaveText("Open");
		// A letter, not a warning: a plain card, where a loan's report is tinted.
		expect(
			await entry.evaluate((card) => getComputedStyle(card).backgroundColor),
		).toBe(
			await page
				.locator('form[action="/api/help"] textarea')
				.evaluate((box) => getComputedStyle(box).backgroundColor),
		);

		// The moderator answers; the member reads it unsigned, and may reply.
		const mine = await asMember(page.request, BORROWER.id, "/v1/me/reports");
		const report = mine.body.reports.find(
			(one: { body: string }) => one.body === words,
		);
		expect(report.item.id).toBe(WORK);
		await asMember(
			page.request,
			OWNER.id,
			`/v1/admin/reports/${report.id}/replies`,
			{ body: "Thank you, put right" },
		);
		await page.goto("/help?lang=en");
		const answered = page.locator(".help-mine .report-entry", {
			hasText: words,
		});
		await expect(answered.locator(".from-moderators")).toContainText(
			"The moderators",
		);
		await expect(answered.locator(".from-moderators")).toContainText(
			"Thank you, put right",
		);
		await expect(answered.locator("form.report-reply")).toBeVisible();
	});

	test("the form is plain: a box, a button, and where a complaint goes", async ({
		page,
	}) => {
		await page.goto("/help?lang=en");
		await expect(page.locator('form[action="/api/help"] textarea')).toHaveCount(
			1,
		);
		await expect(page.locator(".help-about")).toHaveCount(0);
		await expect(
			page.getByRole("link", { name: "Write to the library" }),
		).toHaveAttribute("href", "/contact");
	});
});

test.describe("for a moderator", () => {
	test.beforeAll(async ({ playwright }) => {
		const request = await playwright.request.newContext();
		await asMember(request, OWNER.id, `/v1/admin/members/${BORROWER.id}/role`, {
			role: "moderator",
		});
		await request.dispose();
	});

	test.afterAll(async ({ playwright }) => {
		const request = await playwright.request.newContext();
		await asMember(request, OWNER.id, `/v1/admin/members/${BORROWER.id}/role`, {
			role: "member",
		});
		await request.dispose();
	});

	test("an item's page has no such line, and the form goes to the other moderators", async ({
		page,
	}) => {
		await page.goto(`/works/${WORK}?lang=en`);
		await expect(page.locator("#book-extras")).toBeVisible();
		await expect(page.locator(".item-wrong")).toHaveCount(0);

		await page.goto("/help?lang=en");
		await expect(page.locator("main")).toContainText(
			"This goes to the other moderators.",
		);
		await expect(page.locator('form[action="/api/help"]')).toBeVisible();
	});
});

/**
 * The library's one admin, signed in on their own: nobody else moderates,
 * so there is nobody to write to.
 */
test.describe("for an admin who moderates alone", () => {
	test.use({ storageState: { cookies: [], origins: [] } });

	test("there is no form: the project's site, and how to appoint a second moderator", async ({
		page,
		request,
	}) => {
		const others = await asMember(request, OWNER.id, "/v1/me/reports");
		test.skip(
			others.body.otherModerators !== 0,
			"another test has made a second moderator just now",
		);
		await signIn(page, request, OWNER.email);
		await page.goto("/help?lang=en");
		await expect(page.locator('form[action="/api/help"]')).toHaveCount(0);
		const alone = page.locator(".help-alone");
		await expect(
			alone.getByRole("link", { name: "The project's site" }),
		).toHaveAttribute("href", "https://community-distributed-library.com");
		await expect(
			alone.getByRole("link", { name: "Appoint a second moderator" }),
		).toHaveAttribute("href", "/admin/members");

		await page.goto("/admin/settings?lang=en");
		await expect(page.locator("main")).toContainText(
			"You are the only moderator.",
		);
	});
});
