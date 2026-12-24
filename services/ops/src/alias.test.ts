import { describe, expect, it } from "vitest";
import type { Library } from "./env.ts";
import { aliases, gone, hide, reveal, scrub } from "./alias.ts";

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
	it("turns a slug that is exactly an alias into its slug, and nothing else", () => {
		expect(
			reveal(
				{
					slug: "library-2",
					text: "library-2",
					repair: "library-1",
					list: ["library-1"],
					n: 3,
				},
				libraries,
			),
		).toEqual({
			slug: "our-street-north",
			text: "library-2",
			repair: "library-1",
			list: ["library-1"],
			n: 3,
		});
	});

	it("leaves a slug that is not an alias, for the caller to refuse", () => {
		expect(reveal({ slug: "library-9" }, libraries)).toEqual({
			slug: "library-9",
		});
	});
});

describe("gone", () => {
	it("names a library no longer in the manifest library-gone, at any depth", () => {
		expect(
			gone(
				[
					{ library: "old-lane", n: 3 },
					{
						deep: { slug: "old-lane", library: "library-2", other: "old-lane" },
					},
					{ library: null },
				],
				libraries,
			),
		).toEqual([
			{ library: "library-gone", n: 3 },
			{
				deep: { slug: "library-gone", library: "library-2", other: "old-lane" },
			},
			{ library: null },
		]);
	});
});

describe("scrub", () => {
	it("hides a name before it cuts what was sent, so a fragment cannot cut a name", () => {
		expect(
			scrub("No alert in our-street-core", { id: "street" }, libraries),
		).toBe("No alert in library-1-core");
	});

	it("cuts what was sent, when longer than 2 characters", () => {
		expect(scrub("No alert zzz-9 of ab", { id: "zzz-9", b: "ab" }, [])).toBe(
			"No alert … of ab",
		);
	});
});
