import { expect, test } from "@playwright/test";

test("the about page names the project's home, says the software is open and links to it", async ({
	page,
}) => {
	await page.goto("/about?lang=en");
	const open = page.locator(".about-open");
	await expect(open.getByRole("heading")).toHaveText(
		"Open source, and everyone's",
	);
	await expect(
		open.getByRole("link", { name: "community-distributed-library.com" }),
	).toHaveAttribute("href", "https://community-distributed-library.com");
	await expect(
		open.getByRole("link", { name: "The code on GitHub" }),
	).toHaveAttribute(
		"href",
		"https://github.com/community-distributed-library/community-distributed-library",
	);
	// A reader whose language is not here is told how it gets here.
	await expect(open).toContainText("Missing your language?");
	await expect(
		open.getByRole("link", { name: "how to add a language" }),
	).toHaveAttribute(
		"href",
		"https://github.com/community-distributed-library/community-distributed-library/blob/main/CONTRIBUTING.md#add-a-language",
	);
});

test("the about page says how borrowing works, from the ask to the return", async ({
	page,
}) => {
	await page.goto("/about?lang=en");
	const late = page.locator("#late");
	await expect(late.getByRole("heading")).toHaveText("How borrowing works");
	const lines = late.getByRole("listitem");
	await expect(lines.first()).toContainText("Press Borrow");
	await expect(late).toContainText("The owner answers");
	await expect(late).toContainText("short code");
	// The library's own number, not a placeholder.
	await expect(late).toContainText(/The loan lasts \d+ days/);
	await expect(late).not.toContainText("{n}");
	await expect(lines.last()).toContainText("A late book gets a reminder only");
});

test("the library's own words come first, and every part after them looks alike", async ({
	page,
}) => {
	await page.goto("/about?lang=en");
	const main = page.locator("main");
	// The page is about this library, and says so by name.
	await expect(main.getByRole("heading", { level: 1 })).toHaveText(
		/^About .?Our Street Library.?$/,
	);
	// Straight after the page's name: what the library says of itself.
	const own = main.locator("h1 + .about-own, .page-head + .about-own");
	await expect(own).toHaveCount(1);
	// One level of heading under the page's name, and one size for all of them.
	await expect(main.locator("h3")).toHaveCount(0);
	const sizes = await main
		.locator("h2")
		.evaluateAll((all) => all.map((h) => getComputedStyle(h).fontSize));
	expect(new Set(sizes).size).toBe(1);
});
