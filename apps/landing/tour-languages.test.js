import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { Message } from "@cdl/contracts";
import sharp from "sharp";
import { every as beatsOf, tale } from "./tour/languages/story.mjs";

const every = beatsOf();

const here = fileURLToPath(new URL(".", import.meta.url));
const ORIGIN = "https://community-distributed-library.com";
const beats = JSON.parse(
	readFileSync(`${here}tour/languages/beats.json`, "utf8"),
);
const { render } = await import("../../services/notify/src/templates.ts");
const named = (kind) =>
	every.flatMap((beat) => (beat[kind] ? [beat[kind]].flat() : []));
const escaped = (text) =>
	text.replaceAll("&", "&amp;").replaceAll('"', "&quot;");
const STORIES = [
	"/tour",
	"/tour/things",
	"/tour/languages",
	"/tour/allotments",
];

/**
 * /tour/languages is the third story, put together the way /tour is: the
 * story (tour/languages/story.mjs), what the capture took from a real library
 * whose members read Hebrew in an English town (tour/languages/beats.json and
 * site/images/tour-languages/, written by `npm run tour:languages`), and the
 * drawings. One of its two phones is in Hebrew and the other in English.
 * When one of these tests fails after a change to the app or to a message,
 * run `npm run tour:languages` and read the page again.
 */
describe("the tour of a library that reads in another language", () => {
	let html;
	let markdown;
	before(() => {
		execFileSync(process.execPath, ["build.mjs"], {
			cwd: here,
			stdio: "ignore",
		});
		html = readFileSync(`${here}dist/tour/languages.html`, "utf8");
		markdown = readFileSync(`${here}dist/tour/languages.md`, "utf8");
	});

	it("is one whole page, with nothing left to fill in", () => {
		assert.equal(html.match(/<html/g).length, 1);
		assert.equal(html.match(/<main/g).length, 1);
		assert.doesNotMatch(html, /\{\{/);
	});

	it("shows every screen the capture took, and no screen it did not", () => {
		const shown = named("screen").sort();
		assert.deepEqual(shown, Object.keys(beats.screens).sort());
		assert.deepEqual(
			readdirSync(`${here}site/images/tour-languages`).sort(),
			shown.flatMap((name) => [`${name}.jpg`, `${name}.webp`]).sort(),
		);
	});

	it("says every message the library sent, and no other", () => {
		assert.deepEqual(named("notice").sort(), Object.keys(beats.notices).sort());
	});

	it("keeps only messages a library can still send", () => {
		for (const [name, { message }] of Object.entries(beats.notices))
			assert.ok(Message.safeParse(message).success, `${name} is no message`);
	});

	it("says in each notification what the email Worker says today", () => {
		for (const [name, { message }] of Object.entries(beats.notices)) {
			const { subject, text } = render(message);
			assert.ok(html.includes(escaped(subject)), `${name}: its title`);
			assert.ok(
				html.includes(escaped(text.split("\n").find((line) => line.trim()))),
				`${name}: its first line`,
			);
		}
	});

	it("speaks to each of the two in the language their phone is in", () => {
		const locales = Object.values(beats.notices).map(
			({ message }) => message.locale,
		);
		assert.deepEqual([...new Set(locales)].sort(), ["en", "he"]);
	});

	it("marks a notification that is not in English with its language and direction", () => {
		const [hebrew] = html.match(/<div class="notice" lang="he"[^>]*>/) ?? [];
		assert.match(hebrew ?? "", /dir="rtl"/);
		const plain = html.match(/<div class="notice">/g) ?? [];
		assert.equal(
			plain.length,
			Object.values(beats.notices).filter(
				({ message }) => message.locale === "en",
			).length,
			"an English one is left as it is",
		);
	});

	it("names the library on each notification as that phone would", () => {
		assert.ok(html.includes(`<span>${tale.library}</span>`));
		assert.ok(html.includes(`<span>${tale.libraries.he}</span>`));
		assert.doesNotMatch(html, /Our Street Library|Our Block Library/);
	});

	it("names the book in its own letters, as the library does", () => {
		assert.match(beats.book.title, /^[֐-׿]+$/);
		assert.ok(html.includes(beats.book.title));
	});

	it("has each drawing in both formats, at the size the story gives", async () => {
		for (const { scene, size } of every.filter((beat) => beat.scene)) {
			const file = `${here}site${tale.drawn}${scene}-drawn`;
			assert.ok(existsSync(`${file}.webp`), `${scene} has no webp`);
			const { width, height } = await sharp(`${file}.jpg`).metadata();
			assert.deepEqual([width, height], size, scene);
		}
	});

	it("has a portrait for everyone whose phone it shows", () => {
		for (const who of Object.keys(tale.people))
			assert.ok(existsSync(`${here}site${tale.drawn}${who}-drawn.jpg`), who);
	});

	it("puts each of the two it is about on a side of their own", () => {
		assert.match(html, /<li class="beat start[ "]/);
		assert.match(html, /<li class="beat end[ "]/);
	});

	it("has a Markdown twin, a sitemap entry and a place in llms.txt", () => {
		assert.match(markdown, new RegExp(`url: ${ORIGIN}/tour/languages`));
		assert.match(
			readFileSync(`${here}dist/sitemap.xml`, "utf8"),
			new RegExp(`<loc>${ORIGIN}/tour/languages</loc>`),
		);
		assert.match(
			readFileSync(`${here}dist/llms.txt`, "utf8"),
			new RegExp(`\\(${ORIGIN}/tour/languages\\)`),
		);
	});

	it("tells its story in Markdown without the portraits", () => {
		assert.doesNotMatch(markdown, /!\[\]\(/);
		assert.match(markdown, new RegExp(`${tale.library}\\s*\\n`));
		assert.match(markdown, /### /);
	});

	it("is led to from each other story, and leads to each of them", () => {
		for (const path of STORIES) {
			const page = readFileSync(`${here}dist${path}.html`, "utf8");
			const [end] =
				page.match(/<section class="tour-end">[\s\S]*?<\/section>/) ?? [];
			for (const other of STORIES.filter((story) => story !== path))
				assert.match(
					end,
					new RegExp(`<a[^>]*href="${other}"`),
					`${path} leads to ${other}`,
				);
		}
	});

	it("has a card on the front page, beside the other stories", () => {
		const front = readFileSync(`${here}dist/index.html`, "utf8");
		const [how] =
			front.match(/<section class="how" id="how">[\s\S]*?<\/section>/) ?? [];
		const cards = how.match(/<div class="tour-card">/g) ?? [];
		assert.equal(cards.length, STORIES.length, "a card for each story");
		assert.match(how, /<a class="button[^"]*" href="\/tour\/languages"/);
	});

	it("has a picture to share that exists", () => {
		const [, image] =
			html.match(/property="og:image"\s+content="([^"]+)"/) ?? [];
		assert.ok(existsSync(`${here}dist${new URL(image).pathname}`));
	});
});
