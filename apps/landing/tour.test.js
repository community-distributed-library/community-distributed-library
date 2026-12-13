import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const ORIGIN = "https://community-distributed-library.com";
const REPO = "https://github.com/omrilotan/community-distributed-library";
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

	it("asks for a reader's own story, on a form that exists", () => {
		const tell = section(html, "stories-tell");
		assert.match(tell, /-drawn\.jpg"/);
		const [, template] =
			tell.match(
				new RegExp(`href="${REPO}/issues/new\\?template=([a-z-]+\\.md)"`),
			) ?? [];
		assert.ok(template, "no link to a form");
		assert.ok(existsSync(`${here}../../.github/ISSUE_TEMPLATE/${template}`));
	});

	it("offers help with opening a library, on a form that exists", () => {
		const help = section(html, "stories-help");
		assert.match(help, /-drawn\.jpg"/);
		assert.match(help, /<a[^>]*href="\/open-a-library"/);
		const [, template] =
			help.match(
				new RegExp(`href="${REPO}/issues/new\\?template=([a-z-]+\\.md)"`),
			) ?? [];
		assert.ok(template, "no link to a form");
		assert.ok(existsSync(`${here}../../.github/ISSUE_TEMPLATE/${template}`));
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
		const how = section(readFileSync(`${here}dist/index.html`, "utf8"), "how");
		const [, cards, after] =
			how.match(/<div class="tour-cards">([\s\S]*)<\/div>\s*(<p[\s\S]*)$/) ??
			[];
		assert.equal(cards?.match(/<div class="tour-card">/g)?.length, 4);
		assert.match(after ?? "", /<a[^>]*href="\/tour"/);
	});
});
