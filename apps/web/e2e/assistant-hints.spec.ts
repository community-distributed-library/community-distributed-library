import { expect, test, type APIRequestContext } from "@playwright/test";
import { BORROWER, CORE, asMember, disconnectAll } from "./library.ts";

/**
 * Bring your own AI: a member without an assistant is told, in one line where
 * it would save them work, that theirs could do it. Once one is connected,
 * the lines go, but for the one where a book is added: it carries the tip
 * that says what to tell the assistant, which is of most use then. The menu's
 * way to it is there for everyone.
 */
const asBorrower = { "X-Member-Id": BORROWER.id };

async function connectOne(request: APIRequestContext) {
	const made = await request.post(`${CORE}/v1/me/tokens`, {
		headers: asBorrower,
		data: { clientName: `Assistant ${Date.now()}`, scopes: ["shelf:write"] },
	});
	expect(made.status()).toBe(201);
}

/** One of the borrower's own copies, for its page. */
async function aCopyOfMine(request: APIRequestContext): Promise<string> {
	const shelf = await asMember(request, BORROWER.id, "/v1/me/shelf");
	const first = (shelf.body.copies as { id: string }[])[0];
	if (first) return first.id;
	const added = await asMember(request, BORROWER.id, "/v1/copies", {
		manual: { title: `Hinted ${Date.now()}`, authors: ["A Tester"] },
	});
	return added.body.id as string;
}

const words = {
	en: {
		add: "Faster: just tell your assistant the titles.",
		shelf: "Your assistant can list your books",
		item: "Or ask your assistant to change it.",
		menu: "Your assistant",
	},
	he: {
		add: "מהר יותר: פשוט אמרו לעוזר שלכם את הכותרות.",
		shelf: "העוזר שלכם יכול לרשום את הספרים שלכם",
		item: "או בקשו מהעוזר שלכם לשנות את זה.",
		menu: "העוזר שלכם",
	},
};

test.describe("suggesting your own assistant", () => {
	test.afterAll(async ({ playwright }) => {
		const request = await playwright.request.newContext();
		await disconnectAll(request);
		await request.dispose();
	});

	for (const locale of ["en", "he"] as const) {
		test(`says where it saves work, until one is connected (${locale})`, async ({
			page,
			context,
			request,
		}) => {
			await context.addCookies([
				{ name: "locale", value: locale, url: "http://localhost:3000" },
			]);
			const say = words[locale];
			await disconnectAll(request);
			const copy = await aCopyOfMine(request);

			await page.goto("/shelf/add");
			const add = page.locator(".callout", { hasText: say.add });
			await expect(add).toHaveCount(1);
			await expect(add.locator('a[href="/connect"]')).toHaveCount(1);

			await page.goto("/shelf");
			const shelf = page.locator(".assistant-hint", { hasText: say.shelf });
			await expect(shelf).toHaveCount(1);
			await expect(shelf.locator('a[href="/connect"]')).toHaveCount(1);

			await page.goto(`/shelf/${copy}`);
			await expect(
				page.locator(".assistant-hint", { hasText: say.item }),
			).toHaveCount(1);

			// Connected: no more suggestions to connect one. Where a book is
			// added the line stays, with its tip and without the way to connect.
			await connectOne(request);
			await page.goto("/shelf/add");
			await expect(add).toHaveCount(1);
			await expect(add.locator('a[href="/connect"]')).toHaveCount(0);
			await expect(add.locator("button.tip-button")).toHaveCount(1);
			await page.goto("/shelf");
			await expect(page.locator(".assistant-hint")).toHaveCount(0);
			await page.goto(`/shelf/${copy}`);
			await expect(page.locator("h1")).toBeVisible();
			await expect(page.locator(".assistant-hint")).toHaveCount(0);

			// But the way to it stays in the menu, for everyone.
			await expect(page.locator('.menu a[href*="back="]')).toHaveCount(1);
			await page.locator(".menu > summary").click();
			const entry = page.locator('.menu-panel a[href="/connect"]');
			await expect(entry).toHaveText(say.menu);
		});
	}

	test("the connect page leads with what you can say", async ({ page }) => {
		await page.goto("/connect");
		const headings = await page.locator("main h2").allInnerTexts();
		expect(headings[0]).toBe("What you can say");
		await expect(page.locator(".connect-say li")).toHaveCount(4);
		await expect(page.locator(".connect-say li").first()).toHaveText(
			"Add these books to my shelf",
		);
		// Then how to set it up, with the address ready to copy.
		expect(headings[1]).toBe("Set it up");
		await expect(page.locator(".connect-address code")).toHaveText(
			/^https?:\/\/.+\/mcp$/,
		);
	});
});
