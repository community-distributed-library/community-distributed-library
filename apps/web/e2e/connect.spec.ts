import { expect, test } from "@playwright/test";
import { copied, watchClipboard } from "./clipboard.ts";

/** The address is what everybody comes to /connect for. */
test.describe("connecting an assistant", () => {
	test.use({
		permissions: ["clipboard-write"],
	});

	test("puts the MCP address on the clipboard", async ({ page }) => {
		await watchClipboard(page);
		await page.goto("/connect");
		// The buttons only work once the client islands have hydrated.
		await expect(page.locator('.menu a[href*="back="]')).toHaveCount(1);
		const first = page.locator(".copyable").first();
		const shown = await first.locator("code").innerText();
		expect(shown).toMatch(/^https?:\/\/.+\/mcp$/);

		await first.locator("button").click();
		await expect(first.locator("button")).toHaveText(/Copied/);

		const clipboard = await copied(page);
		expect(clipboard).toBe(shown);
	});

	test("copies the command too", async ({ page }) => {
		await watchClipboard(page);
		await page.goto("/connect");
		await expect(page.locator('.menu a[href*="back="]')).toHaveCount(1);
		const block = page.locator(".copyable-block").first();
		await block.locator("button").click();
		const clipboard = await copied(page);
		expect(clipboard).toContain("claude mcp add");
	});
});

/**
 * The tab is named after the tools, so a developer looking for them knows
 * this is it. The heading is short, and the page names them further down.
 */
test.describe("the connect page for developers", () => {
	test("names the MCP server, WebMCP and the API", async ({ page }) => {
		await page.goto("/connect");
		await expect(page.locator("h1")).toHaveText("Connect an assistant");
		await expect(page.locator("main")).toContainText(
			/REST API[\s\S]*MCP server[\s\S]*WebMCP/,
		);
		await expect(page).toHaveTitle(
			/^Connect an assistant: MCP server, WebMCP and API/,
		);
		const links = page.locator(".connect-dev-links");
		await expect(links.locator('a[href="/api/v1/openapi.json"]')).toHaveCount(
			1,
		);
		await expect(links.locator('a[href="#webhooks"]')).toHaveCount(1);
		await expect(
			links.locator(
				'a[href="https://github.com/community-distributed-library/community-distributed-library"]',
			),
		).toHaveCount(1);
		await expect(
			links.locator(
				'a[href="https://community-distributed-library.com/developers"]',
			),
		).toHaveCount(1);
		await expect(links.locator("code")).toHaveText(/^https?:\/\/.+\/mcp$/);
	});

	test("is linked as Developers from a visitor's footer", async ({
		browser,
	}) => {
		const visitor = await browser.newContext({
			storageState: { cookies: [], origins: [] },
		});
		const page = await visitor.newPage();
		await page.goto("/about");
		await expect(page.locator('footer a[href="/connect"]')).toHaveText(
			"Developers",
		);
		await visitor.close();
	});
});
