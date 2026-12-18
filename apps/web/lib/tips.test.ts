import { readdirSync, statSync } from "node:fs";
import { expect, test } from "vitest";
import { languages } from "@cdl/languages";
import { locales } from "./i18n.ts";
import { PAGES } from "./markdown.ts";
import { TIPS, tipIds, tipPicture, tipPictures } from "./tips.ts";

const types = ["books", "things"] as const;

test("every tip is said whole, in every language, of books and of things", () => {
	for (const locale of locales) {
		for (const type of types) {
			const said = languages.web(locale, type).tips;
			expect(Object.keys(said).sort(), `${locale} ${type}`).toEqual(
				[...tipIds].sort(),
			);
			for (const id of tipIds) {
				const tip = said[id];
				const where = `${id}, ${locale} ${type}`;
				expect(tip.title.trim(), where).not.toBe("");
				expect(tip.action.trim(), where).not.toBe("");
				expect(tip.body.length, where).toBeGreaterThan(0);
				// Short enough to read in the sheet next to the feature.
				expect(tip.body.length, where).toBeLessThanOrEqual(3);
				for (const line of tip.body) expect(line.trim(), where).not.toBe("");
			}
		}
	}
});

test("a library of things never speaks of books in a tip", () => {
	const said = JSON.stringify(languages.web("en", "things").tips);
	expect(said).not.toMatch(/\bbooks?\b/i);
});

test("every tip's link leads to a page of the app", () => {
	const folders = new Set(
		readdirSync(new URL("../app", import.meta.url), { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.map((entry) => entry.name),
	);
	for (const id of tipIds) {
		const first = TIPS[id].split(/[/#?]/)[1] ?? "";
		expect(TIPS[id], id).toMatch(/^\/[a-z]/);
		expect(folders.has(first), `${id}: ${TIPS[id]}`).toBe(true);
		expect(PAGES[first], `${id}: ${TIPS[id]}`).toBeTruthy();
	}
});

test("every tip's drawing is there, and small", () => {
	const folder = new URL("../public/tips/", import.meta.url);
	const held = readdirSync(folder).sort();
	expect(held).toEqual(tipPictures.map((name) => `${name}.webp`).sort());
	for (const file of held) {
		expect(statSync(new URL(file, folder)).size, file).toBeLessThan(30_000);
	}
	for (const type of types) {
		for (const id of tipIds) {
			expect(tipPicture(id, type)).toMatch(/^\/tips\/[a-z-]+\.webp$/);
		}
	}
});

test("the Tips page is for members", () => {
	expect(PAGES.tips).toBe("members");
});
