import { describe, expect, it } from "vitest";
import type { Library } from "./env.ts";
import { aliases, hide, reveal } from "./alias.ts";

const lib = (slug: string): Library => ({
	slug,
	host: `${slug}.example.org`,
	binding: "X",
	sampling: {},
});
const libraries = [
	lib("our-street"),
	lib("our-street-north"),
	lib("mill-lane"),
];

describe("aliases", () => {
	it("numbers the slugs from 1, in the manifest's order", () => {
		expect([...aliases(libraries)]).toEqual([
			["our-street", "library-1"],
			["our-street-north", "library-2"],
			["mill-lane", "library-3"],
		]);
	});
});

describe("hide", () => {
	it("puts an alias where a slug was, and a Worker's name keeps its ending", () => {
		expect(hide("failed in our-street-core", libraries)).toBe(
			"failed in library-1-core",
		);
	});

	it("does not leave a longer slug half replaced", () => {
		expect(hide("our-street-north and our-street", libraries)).toBe(
			"library-2 and library-1",
		);
		expect(hide("our-street-north-core", libraries)).toBe("library-2-core");
	});

	it("puts an alias host where a host was", () => {
		expect(hide("https://our-street.example.org/v1", libraries)).toBe(
			"https://library-1.example.org/v1",
		);
		expect(hide("our-street-north.example.org", libraries)).toBe(
			"library-2.example.org",
		);
	});

	it("covers object keys, nested arrays and a string with two slugs", () => {
		expect(
			hide(
				{
					"our-street": [
						{ note: "mill-lane beat our-street", n: 3 },
						["mill-lane"],
					],
					ok: true,
					none: null,
				},
				libraries,
			),
		).toEqual({
			"library-1": [{ note: "library-3 beat library-1", n: 3 }, ["library-3"]],
			ok: true,
			none: null,
		});
	});

	it("leaves the value it was given as it was", () => {
		const given = { a: ["our-street"] };
		hide(given, libraries);
		expect(given).toEqual({ a: ["our-street"] });
	});

	it("changes nothing when there is no library", () => {
		expect(hide({ a: "x" }, [])).toEqual({ a: "x" });
	});
});

describe("reveal", () => {
	it("turns a string that is exactly an alias into its slug, and nothing else", () => {
		expect(
			reveal(
				{
					slug: "library-2",
					text: "library-2",
					other: "see library-2",
					n: 3,
					list: ["library-1"],
				},
				libraries,
			),
		).toEqual({
			slug: "our-street-north",
			text: "our-street-north",
			other: "see library-2",
			n: 3,
			list: ["library-1"],
		});
	});

	it("leaves an alias nobody has", () => {
		expect(reveal({ slug: "library-9" }, libraries)).toEqual({
			slug: "library-9",
		});
	});
});
