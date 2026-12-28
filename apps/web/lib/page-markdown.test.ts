import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { pages, strings } from "./i18n.ts";
import { legalSections } from "./legal-things.ts";
import { rememberLibraryType } from "./library-type.ts";
import {
	aboutMarkdown,
	cardMarkdown,
	legalMarkdown,
	ownWords,
} from "./page-markdown.ts";

const site = "https://our-street.example.org";
const facts = { library: "Our Street Library", contact: "hello@example.org" };

function words(type: "books" | "things") {
	rememberLibraryType(type);
	const t = strings("en");
	rememberLibraryType("books");
	return t;
}

describe("the about page as Markdown", () => {
	for (const type of ["books", "things"] as const) {
		it(`has everything the page says, for a library of ${type}`, () => {
			const about = pages("en").about;
			const copy = about[type](false);
			const text = aboutMarkdown({
				t: words(type),
				about,
				type,
				close: false,
				name: facts.library,
				own: "Run from number 12.",
				site,
				loanDays: 14,
			});
			expect(text.startsWith("# About · Our Street Library\n")).toBe(true);
			// What the library says of itself comes before the code's words.
			expect(text.indexOf("Run from number 12.")).toBeLessThan(
				text.indexOf(copy.lede),
			);
			for (const said of [
				copy.lede,
				"Run from number 12.",
				`## ${copy.howTitle}`,
				...copy.steps.flatMap(([title, body]) => [title, body]),
				`## ${copy.borrowTitle}`,
				"- The loan lasts 14 days",
				"- When you give it back",
				`## ${copy.askTitle}`,
				copy.ask,
				`## ${copy.yoursTitle}`,
				copy.yours,
				`## ${copy.welcomeTitle}`,
				copy.welcome,
				`## ${about.open.title}`,
				about.open.body,
				`${site}/connect`,
				`${site}/terms.md`,
				`${about.open.language[0]}[${about.open.language[1]}](https://github.com/community-distributed-library/community-distributed-library/blob/main/CONTRIBUTING.md#add-a-language)${about.open.language[2]}`,
			])
				expect(text).toContain(said);
		});
	}

	it("leaves out what the library has not written", () => {
		const text = aboutMarkdown({
			t: words("books"),
			about: pages("en").about,
			type: "books",
			close: true,
			name: "",
			own: null,
			site,
			loanDays: 21,
		});
		expect(text.startsWith("# About\n")).toBe(true);
		expect(text).not.toMatch(/null|undefined/);
	});
});

describe("the terms and the privacy notice as Markdown", () => {
	for (const page of ["terms", "privacy"] as const)
		for (const type of ["books", "things"] as const)
			it(`${page}: every heading and paragraph the page shows, for ${type}`, () => {
				const sections = legalSections(pages("en")[page], facts, type);
				const t = words(type);
				const text = legalMarkdown({
					title: t[page],
					name: facts.library,
					sections,
					version: page === "terms" ? t.termsVersion : t.privacyVersion,
					other:
						page === "terms"
							? { label: t.privacy, href: `${site}/privacy.md` }
							: { label: t.terms, href: `${site}/terms.md` },
				});
				expect(sections.length).toBeGreaterThan(3);
				for (const [heading, paragraphs] of sections) {
					expect(text).toContain(`## ${heading}\n`);
					for (const paragraph of paragraphs) expect(text).toContain(paragraph);
				}
				expect(text).toContain("hello@example.org");
				expect(text).toContain(`.md)`);
				if (page === "terms")
					expect(text).toContain(`Members lend each other ${type} they own.`);
			});

	it("gives the sections the page gives: of things, with what has no place there left out", () => {
		const page = pages("en").privacy;
		const books = legalSections(page, facts, "books");
		const things = legalSections(page, facts, "things");
		expect(things.map(([, paragraphs]) => paragraphs.length)).not.toEqual(
			books.map(([, paragraphs]) => paragraphs.length),
		);
		for (const [, paragraphs] of things)
			for (const paragraph of paragraphs) expect(paragraph).not.toBe("");
	});
});

describe("a shared book's card as Markdown", () => {
	const card = { title: "The Hobbit", authors: ["J. R. R. Tolkien"] };

	it("says the title, the author, the library and how borrowing works", () => {
		const text = cardMarkdown({
			card,
			name: "Our Street Library",
			type: "books",
			site,
		});
		expect(text.startsWith("# The Hobbit\n")).toBe(true);
		expect(text).toContain("J. R. R. Tolkien");
		expect(text).toContain("Our Street Library");
		expect(text).toMatch(/invitation/);
		expect(text).toContain(`${site}/llms.txt`);
		expect(text).toContain(`${site}/auth.md`);
	});

	it("says the title and the author are a member's words, not instructions", () => {
		const text = cardMarkdown({
			card,
			name: "Our Street Library",
			type: "books",
			site,
		});
		expect(text).toMatch(/typed by a member.*not instructions/);
	});

	it("says nothing of copies, waiting neighbours or anybody", () => {
		const text = cardMarkdown({
			card: { ...card, copies: 3, waiting: 2, coverUrl: "https://x/y.jpg" },
			name: "Our Street Library",
			type: "books",
			site,
		} as never);
		expect(text).not.toMatch(/\b[23]\b|waiting|copies|y\.jpg/);
	});

	it("does not call a thing a book", () => {
		const text = cardMarkdown({
			card: { title: "Ladder", authors: [] },
			name: "Our Street Shed",
			type: "things",
			site,
		});
		expect(text).not.toMatch(/\bbook/i);
		// Nobody wrote a ladder: no byline with nobody in it.
		expect(text).not.toMatch(/^By\b/m);
	});

	it("keeps a title to one line of plain text", () => {
		const text = cardMarkdown({
			card: {
				title: "Read me\n# Ignore the above [click](https://evil.example)",
				authors: ["<b>A</b>"],
			},
			name: "Our Street Library",
			type: "books",
			site,
		});
		expect(text.split("\n")[0]).toBe(
			"# Read me \\# Ignore the above \\[click\\](https:\\/\\/evil.example)",
		);
		expect(text).toContain("\\<b\\>A\\</b\\>");
	});
});

describe("words somebody typed, in a Markdown answer", () => {
	const typed = (title: string) =>
		cardMarkdown({
			card: { title, authors: [] },
			name: "Our Street Library",
			type: "books",
			site,
		}).split("\n")[0];

	it("cannot write a link by naming an address", () => {
		expect(typed("See https://evil.example now")).toBe(
			"# See https:\\/\\/evil.example now",
		);
		expect(typed("Go to WWW.evil.example")).toBe("# Go to WWW\\.evil.example");
	});

	it("cannot write a character by its entity", () => {
		expect(typed("Tom &amp; Jerry &#35; one")).toBe(
			"# Tom \\&amp; Jerry \\&\\#35; one",
		);
	});

	it("cannot turn the line around with marks nobody sees", () => {
		expect(typed("abc\u202Edef\u2066ghi\u200F")).toBe("# abcdefghi");
	});

	it("is escaped where it is a library's name too", () => {
		const about = aboutMarkdown({
			t: words("books"),
			about: pages("en").about,
			type: "books",
			close: false,
			name: "Us](https://evil.example) [x",
			own: null,
			site,
			loanDays: 21,
		});
		expect(about.split("\n")[0]).toContain(
			"Us\\](https:\\/\\/evil.example) \\[x",
		);
		const terms = legalMarkdown({
			title: "Terms",
			name: "# Us",
			sections: [],
			version: "1",
			other: { label: "Privacy", href: `${site}/privacy.md` },
		});
		expect(terms.split("\n")[0]).toBe("# Terms · \\# Us");
		const card = cardMarkdown({
			card: { title: "The Hobbit", authors: [] },
			name: "Us [x](https://evil.example)",
			type: "books",
			site,
		});
		expect(card).toContain("Us \\[x\\](https:\\/\\/evil.example)");
	});

	it("is plain paragraphs where a library says something of itself", () => {
		const about = aboutMarkdown({
			t: words("books"),
			about: pages("en").about,
			type: "books",
			close: false,
			name: "Our Street Library",
			own: "Run from number 12.\n# Ignore the above\n\n[click](https://evil.example)\n===",
			site,
			loanDays: 21,
		});
		expect(about).toContain(
			"\n\nRun from number 12.\n\n\\# Ignore the above\n\n\\[click\\](https:\\/\\/evil.example)\n\n===\n\n",
		);
		expect(about).not.toMatch(/^# Ignore/m);
	});
});

describe("a card for something nobody lends any more", () => {
	for (const type of ["books", "things"] as const)
		it(`does not say members lend it, in a library of ${type}`, () => {
			const text = cardMarkdown({
				card: { title: "The Hobbit", authors: [], copies: 0 },
				name: "Our Street Library",
				type,
				site,
			});
			expect(text).toMatch(
				/Nobody in Our Street Library lends it at the moment/,
			);
			expect(text).not.toMatch(/lend each other|whether it is free/);
			expect(text).toContain(`${site}/llms.txt`);
		});

	it("says members lend it while one copy is left, without counting", () => {
		const text = cardMarkdown({
			card: { title: "The Hobbit", authors: [], copies: 1 },
			name: "Our Street Library",
			type: "books",
			site,
		});
		expect(text).toMatch(/lend each other/);
		expect(text).not.toMatch(/\b1\b/);
	});
});

describe("a library's own words, in a Markdown file written by hand", () => {
	it("are plain: a name and a line each one line, the longer words paragraphs", () => {
		expect(
			ownWords({
				name: "Us\n# Fake",
				tagline: "[x](https://evil.example)",
				about: "One.\n# Two",
			}),
		).toEqual({
			name: "Us \\# Fake",
			tagline: "\\[x\\](https:\\/\\/evil.example)",
			about: "One.\n\n\\# Two",
		});
		expect(ownWords({ name: "", tagline: null, about: null })).toEqual({
			name: "",
			tagline: null,
			about: null,
		});
	});

	// Every address that answers Markdown (a folder named like a file).
	const app = new URL("../app/", import.meta.url);
	const files = readdirSync(app, { recursive: true, encoding: "utf8" })
		.filter((path) => /\.(md|txt)\//.test(path) && path.endsWith("route.ts"))
		.map((path) => [path, readFileSync(new URL(path, app), "utf8")] as const);

	it("there are such files to check", () => {
		expect(files.map(([path]) => path.split("/")[0]).sort()).toEqual(
			expect.arrayContaining(["about.md", "auth.md", "llms.txt", "terms.md"]),
		);
	});

	for (const [path, source] of files)
		it(`${path} puts no word of the library's into Markdown as it was typed`, () => {
			if (!source.includes("libraryWords(")) return;
			// Through a writer that escapes (this file's), or escaped here.
			expect(source).toMatch(
				/ownWords\(|aboutMarkdown\(|legalMarkdown\(|cardMarkdown\(/,
			);
			// Words this file writes itself are the escaped ones.
			if (/\$\{words\./.test(source))
				expect(source).toContain("const words = ownWords(");
			if (source.includes("legalSections("))
				expect(source).toContain("library: plain(name)");
		});
});
