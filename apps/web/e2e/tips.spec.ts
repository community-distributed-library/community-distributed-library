import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { disconnectAll } from "./library.ts";

/**
 * Tips: a short answer next to the feature it is about, behind a small
 * button, and all of them on one page in the menu. The signed-in browser is
 * the borrower, a member.
 */
const words = {
	en: {
		menu: "Tips",
		help: "Need help?",
		bulk: "Add many books at once",
		own: "The library has no assistant of its own.",
		away: "Set your away days ahead",
		all: "All tips",
		close: "Got it",
	},
	he: {
		menu: "טיפים",
		help: "צריכים עזרה?",
		bulk: "להוסיף הרבה ספרים בבת אחת",
		own: "לספרייה אין עוזר משלה.",
		away: "לקבוע חופשה מראש",
		all: "כל הטיפים",
		close: "הבנתי",
	},
};

for (const locale of ["en", "he"] as const) {
	const say = words[locale];

	test.describe(`tips (${locale})`, () => {
		test.beforeEach(async ({ context, request }) => {
			await context.addCookies([
				{ name: "locale", value: locale, url: "http://localhost:3000" },
			]);
			// The line on the add page is said until an assistant is connected.
			await disconnectAll(request);
		});

		test("are in the menu, above the way to a person", async ({ page }) => {
			await page.goto("/");
			await page.locator(".menu > summary").click();
			const entries = await page.locator(".menu-panel > a").allInnerTexts();
			expect(entries).toContain(say.menu);
			expect(entries.indexOf(say.menu)).toBe(entries.indexOf(say.help) - 1);

			await page.locator('.menu-panel a[href="/tips"]').click();
			await expect(page).toHaveURL(/\/tips$/);
			await expect(page.getByRole("heading", { level: 1 })).toHaveText(
				say.menu,
			);
		});

		test("the page lists every tip, each with somewhere to go", async ({
			page,
		}) => {
			await page.goto("/tips");
			const tips = page.locator("main .tip");
			await expect(tips).toHaveCount(7);
			await expect(tips.first().locator("h2")).toHaveText(say.bulk);
			for (const tip of await tips.all()) {
				await expect(tip.locator("a")).toHaveCount(1);
			}
			// Shut, the page is the list of them; one opens at a tap.
			await expect(page.locator("main .tip[open]")).toHaveCount(0);
			await expect(page.getByText(say.own)).toBeHidden();
			await tips.first().locator("summary").click();
			await expect(page.getByText(say.own)).toBeVisible();
			await expect(page.locator("main .tip[open]")).toHaveCount(1);
		});

		test("a tip opens over the page it is on, and closes again", async ({
			page,
		}) => {
			await page.goto("/shelf/add");
			const sheet = page.locator("#tip-bulk");
			await expect(sheet).toBeHidden();

			await page.getByRole("button", { name: say.bulk }).click();
			await expect(sheet).toBeVisible();
			await expect(sheet.getByRole("heading")).toHaveText(say.bulk);
			await expect(sheet).toContainText(say.own);
			// Still on the page: nothing was left behind to read it.
			await expect(page).toHaveURL(/\/shelf\/add$/);

			const found = await new AxeBuilder({ page })
				.withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
				.include("#tip-bulk")
				.analyze();
			expect(found.violations.map((violation) => violation.id)).toEqual([]);

			await sheet.getByRole("button", { name: say.close }).click();
			await expect(sheet).toBeHidden();

			await page.getByRole("button", { name: say.bulk }).click();
			await page.keyboard.press("Escape");
			await expect(sheet).toBeHidden();
		});

		test("the sheet leads to the same tip on the page of them all", async ({
			page,
		}) => {
			await page.goto("/settings");
			await page.getByRole("button", { name: say.away }).click();
			const sheet = page.locator("#tip-away");
			await expect(sheet).toBeVisible();
			// Already where its link would lead: only the way to all of them.
			await expect(sheet.locator("a")).toHaveCount(1);
			await sheet.getByRole("link", { name: say.all }).click();
			await expect(page).toHaveURL(/\/tips\?open=away#away$/);
			await expect(page.locator("#away h2")).toHaveText(say.away);
			await expect(page.locator("#away")).toBeInViewport();
			// That one is open, and only that one.
			await expect(page.locator("#away")).toHaveAttribute("open", "");
			await expect(page.locator("main .tip[open]")).toHaveCount(1);
			await expect(page.locator("#away a")).toBeVisible();
		});
	});
}

test("a list with nothing in it, and the way to an assistant, have a drawing", async ({
	page,
}) => {
	const drawn = async (picture: string) => {
		const image = page.locator('main img.tip-picture[src="' + picture + '"]');
		await expect(image).toHaveCount(1);
		await image.scrollIntoViewIfNeeded();
		await expect
			.poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth))
			.toBeGreaterThan(0);
		// Decoration: the words beside it say everything.
		await expect(image).toHaveAttribute("alt", "");
	};
	await page.goto("/?q=zzzz-nothing-is-called-this&lang=en");
	await drawn("/tips/search.webp");
	await page.goto("/connect");
	await drawn("/tips/connect.webp");
});

test("the times to meet have a tip that says who sees the place", async ({
	page,
}) => {
	await page.goto("/settings?lang=en");
	await page
		.getByRole("button", { name: "How a handover is arranged" })
		.click();
	const sheet = page.locator("#tip-meet");
	await expect(sheet).toBeVisible();
	await expect(sheet).toContainText("only after a time is agreed");
});

test("a tip opens without script", async ({ browser }) => {
	const context = await browser.newContext({
		javaScriptEnabled: false,
		storageState: "e2e/.auth/borrower.json",
	});
	const page = await context.newPage();
	await page.goto("/settings?lang=en");
	const sheet = page.locator("#tip-limit");
	await expect(sheet).toBeHidden();
	await page
		.getByRole("button", { name: "Lend only as much as suits you" })
		.click();
	await expect(sheet).toBeVisible();
	await context.close();
});
