import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const ORIGIN = "https://community-distributed-library.com";
/** The stories, in the order a reader is led through them. */
const STORIES = [
	"/tour/books",
	"/tour/things",
	"/tour/languages",
	"/tour/allotments",
];
const section = (html, name) =>
	html.match(
		new RegExp(
			`<section class="(?:[^"]* )?${name}(?: [^"]*)?"[\\s\\S]*?</section>`,
		),
	)?.[0] ?? "";

/**
 * /tour is the page about the people: what a library is for, the four stories
 * that show it, and how to tell us a real one. Each story lives one step
 * under it (/tour/books and the rest), leads to the next and leads back here.
 */
describe("the page of stories", () => {
	let html;
	let markdown;
	before(() => {
		execFileSync(process.execPath, ["build.mjs"], {
			cwd: here,
			stdio: "ignore",
		});
		html = readFileSync(`${here}dist/tour.html`, "utf8");
		markdown = readFileSync(`${here}dist/tour.md`, "utf8");
	});

	it("is one whole page, and is not itself a story", () => {
		assert.equal(html.match(/<html/g).length, 1);
		assert.equal(html.match(/<main/g).length, 1);
		assert.doesNotMatch(html, /\{\{/);
		assert.doesNotMatch(html, /class="beat/);
	});

	it("leads to every story, each with a drawing from it", () => {
		const cards = section(html, "stories").split('<li class="story">').slice(1);
		assert.equal(cards.length, STORIES.length);
		for (const [index, path] of STORIES.entries()) {
			assert.match(cards[index], new RegExp(`<a[^>]*href="${path}"`), path);
			assert.match(
				cards[index],
				/<img[^>]*src="\/images\/tour-[a-z0-9-]+-drawn\.jpg"/,
			);
		}
	});

	it("says a library is ready for an assistant and made for people", () => {
		const made = section(html, "stories-made");
		assert.match(made, /<a[^>]*href="\/assistants"/);
		assert.match(made, /assistant/);
		assert.match(made, /-drawn\.jpg"/);
	});

	// A neighbour is not asked to open an account anywhere to say something:
	// both invitations are an email, and the address is in words as well, for
	// a reader whose phone opens nothing.
	it("asks for a reader's own story, by email", () => {
		const tell = section(html, "stories-tell");
		assert.match(tell, /-drawn\.jpg"/);
		assert.match(
			tell,
			/<a\s+class="button"\s+href="mailto:stories@community-distributed-library\.com\?subject=[^"]+"/,
		);
		assert.match(tell, />stories@community-distributed-library\.com</);
		assert.doesNotMatch(tell, /github/i);
	});

	it("offers help with opening a library, by email", () => {
		const help = section(html, "stories-help");
		assert.match(help, /-drawn\.jpg"/);
		assert.match(help, /<a[^>]*href="\/open-a-library"/);
		assert.match(
			help,
			/href="mailto:help@community-distributed-library\.com\?subject=[^"]+"/,
		);
		assert.doesNotMatch(help, /github/i);
	});

	it("has a Markdown twin, a sitemap entry and a place in llms.txt", () => {
		assert.match(markdown, new RegExp(`url: ${ORIGIN}/tour\\n`));
		assert.match(
			readFileSync(`${here}dist/sitemap.xml`, "utf8"),
			new RegExp(`<loc>${ORIGIN}/tour</loc>`),
		);
		assert.match(
			readFileSync(`${here}dist/llms.txt`, "utf8"),
			new RegExp(`\\(${ORIGIN}/tour\\)`),
		);
	});

	it("has a picture to share that exists, and is not a story's", () => {
		const [, image] =
			html.match(/property="og:image"\s+content="([^"]+)"/) ?? [];
		assert.ok(existsSync(`${here}dist${new URL(image).pathname}`));
		for (const path of STORIES)
			assert.ok(
				!readFileSync(`${here}dist${path}.html`, "utf8").includes(image),
				`${path} shares the same picture`,
			);
	});

	it("is where every story ends: the next story, and all of them", () => {
		for (const [index, path] of STORIES.entries()) {
			const end = section(
				readFileSync(`${here}dist${path}.html`, "utf8"),
				"tour-end",
			);
			const next = STORIES[(index + 1) % STORIES.length];
			assert.match(end, new RegExp(`<a[^>]*href="${next}"`), `${path}: next`);
			assert.match(end, /<a[^>]*href="\/tour"/, `${path}: all the stories`);
		}
	});

	it("names Hebrew only in the story that is about it, never in a file's name", () => {
		// /tour/languages is the story of a Hebrew novel; nothing else says so.
		const story = /^tour\/languages\.(html|md)$/;
		for (const name of readdirSync(`${here}dist`, { recursive: true })) {
			assert.doesNotMatch(String(name), /hebrew/i, name);
			if (story.test(name)) continue;
			if (!/\.(html|md|txt|xml|json|webmanifest)$/.test(name)) continue;
			const text = readFileSync(`${here}dist/${name}`, "utf8");
			assert.doesNotMatch(text, /hebrew|עברית/i, name);
		}
	});

	it("is in the navigation of every page", () => {
		for (const name of readdirSync(`${here}dist`, { recursive: true }).filter(
			(name) => name.endsWith(".html"),
		)) {
			const [nav] =
				readFileSync(`${here}dist/${name}`, "utf8").match(
					/<nav aria-label="Sections">[\s\S]*?<\/nav>/,
				) ?? [];
			assert.match(nav ?? "", /<a href="\/tour">Stories<\/a>/, name);
		}
	});

	it("is offered by the front page under its four story cards", () => {
		const inside = section(
			readFileSync(`${here}dist/index.html`, "utf8"),
			"look",
		);
		const [, cards, after] =
			inside.match(
				/<div class="tour-cards">([\s\S]*)<\/div>\s*(<p class="tour-more">[\s\S]*)$/,
			) ?? [];
		assert.equal(cards?.match(/<div class="tour-card">/g)?.length, 4);
		assert.match(after ?? "", /<a[^>]*href="\/tour"/);
	});

	it("is offered on /open-a-library under its questions, with the same cards", () => {
		const read = (name) => readFileSync(`${here}dist/${name}`, "utf8");
		const cards = (html, id) =>
			section(html, id).match(
				/<div class="tour-cards">[\s\S]*<\/div>(?=\s*<p class="tour-more">)/,
			)?.[0];
		const fit = section(read("open-a-library.html"), "faq");
		assert.ok(
			fit.lastIndexOf("</details>") < fit.indexOf('class="tour-cards"'),
		);
		assert.equal(
			cards(read("open-a-library.html"), "faq"),
			cards(read("index.html"), "look"),
		);
		assert.match(fit, /<p class="tour-more">\s*<a href="\/tour">/);
	});
});
