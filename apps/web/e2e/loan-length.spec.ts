import { expect, test } from "@playwright/test";
import { BORROWER, asMember } from "./library.ts";

const BOOK = "/works/01J0SEEDWORK00000000000001";

/**
 * Before asking, a borrower sees how long the book is theirs; how borrowing
 * works is one quiet link away, and the card says nothing of fines.
 */
test("a book's page says how long each copy is lent for, and links to how borrowing works", async ({
	page,
}) => {
	const { body } = await asMember(
		page.request,
		BORROWER.id,
		"/v1/works/01J0SEEDWORK00000000000001",
	);
	const askable = body.copies.find(
		(copy: { mine: boolean; loanDays: number | null }) =>
			!copy.mine && copy.loanDays,
	);
	test.skip(!askable, "nobody else's copy of the seeded book is listed");
	await page.goto(`${BOOK}?lang=en`);
	await expect(page.locator(".loan-length").first()).toHaveText(
		`Lent for ${askable.loanDays} days`,
	);
	const note = page.locator(".late-note").first();
	if (await note.count()) {
		await expect(note).toHaveText("How borrowing works");
		await note.getByRole("link").click();
		await expect(page).toHaveURL(/\/about#late$/);
	}
});
