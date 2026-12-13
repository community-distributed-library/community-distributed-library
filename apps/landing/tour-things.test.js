import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { Message } from "@cdl/contracts";
import sharp from "sharp";
import { every as beatsOf, tale } from "./tour/things/story.mjs";

const every = beatsOf();

const here = fileURLToPath(new URL(".", import.meta.url));
const ORIGIN = "https://community-distributed-library.com";
const beats = JSON.parse(readFileSync(`${here}tour/things/beats.json`, "utf8"));
const { render } = await import("../../services/notify/src/templates.ts");
const named = (kind) =>
	every.flatMap((beat) => (beat[kind] ? [beat[kind]].flat() : []));
const escaped = (text) =>
	text.replaceAll("&", "&amp;").replaceAll('"', "&quot;");

/**
 * /tour/things is the second story, put together the way /tour is: the story
 * (tour/things/story.mjs), what the capture took from a real library of
 * things (tour/things/beats.json and site/images/tour-things/, written by
 * `npm run tour:things`), and the drawings. When one of these tests fails
 * after a change to the app or to a message, run `npm run tour:things` and
 * read the page again.
 */
describe("the tour of a library of things", () => {
	let html;
	let markdown;
	before(() => {
		execFileSync(process.execPath, ["build.mjs"], {
			cwd: here,
			stdio: "ignore",
		});
		html = readFileSync(`${here}dist/tour/things.html`, "utf8");
		markdown = readFileSync(`${here}dist/tour/things.md`, "utf8");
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
			readdirSync(`${here}site/images/tour-things`).sort(),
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

	it("names its own library, never the street's", () => {
		assert.ok(html.includes(`<span>${tale.library}</span>`));
		assert.doesNotMatch(html, /Our Street Library/);
	});

	it("says what was asked for and what was offered in the library's own words", () => {
		assert.ok(html.includes(escaped(`“${beats.ask.what}”`)));
		assert.ok(html.includes(escaped(`“${beats.taken}”`)));
	});

	it("has a Markdown twin, a sitemap entry and a place in llms.txt", () => {
		assert.match(markdown, new RegExp(`url: ${ORIGIN}/tour/things`));
		assert.match(
			readFileSync(`${here}dist/sitemap.xml`, "utf8"),
			new RegExp(
				`<loc>${ORIGIN}/tour/things</loc>\\s*<lastmod>\\d{4}-\\d\\d-\\d\\d</lastmod>|<loc>${ORIGIN}/tour/things</loc>`,
			),
		);
		assert.match(
			readFileSync(`${here}dist/llms.txt`, "utf8"),
			new RegExp(`\\(${ORIGIN}/tour/things\\)`),
		);
	});

	it("tells its story in Markdown without the portraits", () => {
		assert.doesNotMatch(markdown, /!\[\]\(/);
		assert.match(markdown, new RegExp(`${tale.library}\\s*\\n`));
		assert.match(markdown, /### /);
	});

	it("leads to the other story, and the other story leads here", () => {
		assert.match(html, /<a[^>]*href="\/tour"/);
		assert.match(
			readFileSync(`${here}dist/tour.html`, "utf8"),
			/<a[^>]*href="\/tour\/things"/,
		);
	});

	it("is where the front page sends a visitor who wants to see things lent", () => {
		const front = readFileSync(`${here}dist/index.html`, "utf8");
		const [look] =
			front.match(/<section class="look" id="look">[\s\S]*?<\/section>/) ?? [];
		assert.match(look, /<a[^>]*href="\/tour\/things"/);
		const [how] =
			front.match(/<section class="how" id="how">[\s\S]*?<\/section>/) ?? [];
		const cards = how.match(/<div class="tour-card">/g) ?? [];
		assert.equal(cards.length, 4, "a card for each story");
		assert.match(how, /<a class="button[^"]*" href="\/tour\/things"/);
	});

	it("has a picture to share that exists", () => {
		const [, image] =
			html.match(/property="og:image"\s+content="([^"]+)"/) ?? [];
		assert.ok(existsSync(`${here}dist${new URL(image).pathname}`));
	});
});
