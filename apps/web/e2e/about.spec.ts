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

test("the about page says how long a loan lasts here, and that late is never a fine", async ({
	page,
}) => {
	await page.goto("/about?lang=en");
	const late = page.locator("#late");
	await expect(late.getByRole("heading")).toHaveText(
		"How long, and if it is late",
	);
	// The library's own number, not a placeholder.
	await expect(late).toContainText(/A loan lasts \d+ days/);
	await expect(late).not.toContainText("{n}");
	await expect(late).toContainText("There are no fines");
});
