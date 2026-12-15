import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { Message } from "@cdl/contracts";
import sharp from "sharp";
import { every as beatsOf, tale } from "./tour/books/story.mjs";
import { strip } from "./tour/strip.mjs";

const every = beatsOf();

const here = fileURLToPath(new URL(".", import.meta.url));
const ORIGIN = "https://community-distributed-library.com";
const beats = JSON.parse(readFileSync(`${here}tour/books/beats.json`, "utf8"));
const { render } = await import("../../services/notify/src/templates.ts");
const named = (kind) =>
	every.filter((beat) => beat[kind]).map((beat) => beat[kind]);
const escaped = (text) =>
	text.replaceAll("&", "&amp;").replaceAll('"', "&quot;");

/**
 * /tour/books is the first story, put together from three things that have
 * to agree: the story (tour/books/story.mjs), what the capture took from a
 * real library (tour/books/beats.json and site/images/tour/, written by
 * `npm run tour:books`), and the drawings. When one of these tests fails
 * after a change to the app or to a message, run `npm run tour:books` and
 * read the page again.
 */
describe("the story of one book", () => {
	let html;
	let markdown;
	before(() => {
		execFileSync(process.execPath, ["build.mjs"], {
			cwd: here,
			stdio: "ignore",
		});
		html = readFileSync(`${here}dist/tour/books.html`, "utf8");
		markdown = readFileSync(`${here}dist/tour/books.md`, "utf8");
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
			readdirSync(`${here}site/images/tour`).sort(),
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
			const file = `${here}site/images/tour-${scene}-drawn`;
			assert.ok(existsSync(`${file}.webp`), `${scene} has no webp`);
			const { width, height } = await sharp(`${file}.jpg`).metadata();
			assert.deepEqual([width, height], size, scene);
		}
	});

	it("names the day the two agreed on as a weekday, never as a date", () => {
		const day = new Date(`${beats.handoff.day}T12:00:00Z`).toLocaleDateString(
			"en-GB",
			{ weekday: "long", timeZone: "UTC" },
		);
		assert.ok(html.includes(`${day} ${beats.handoff.period}`));
		assert.ok(html.includes(`${beats.daysLater} days later`));
	});

	it("has a Markdown twin, a sitemap entry and a place in llms.txt", () => {
		assert.match(markdown, new RegExp(`url: ${ORIGIN}/tour/books\\n`));
		assert.match(
			readFileSync(`${here}dist/sitemap.xml`, "utf8"),
			new RegExp(`<loc>${ORIGIN}/tour/books</loc>`),
		);
		assert.match(
			readFileSync(`${here}dist/llms.txt`, "utf8"),
			new RegExp(`\\(${ORIGIN}/tour/books\\)`),
		);
	});

	it("tells its story in Markdown without the portraits", () => {
		assert.doesNotMatch(markdown, /!\[\]\(/);
		assert.match(markdown, /Our Street Library\s*\n/);
		assert.match(markdown, /### Dana says yes/);
	});

	it("is where the front page sends a visitor who wants to see a loan", () => {
		const front = readFileSync(`${here}dist/index.html`, "utf8");
		const [look] =
			front.match(/<section class="look" id="look">[\s\S]*?<\/section>/) ?? [];
		assert.match(look, /<a[^>]*href="\/tour\/books"/);
	});

	it("is offered by the front page's first screen, beside how it works", () => {
		const front = readFileSync(`${here}dist/index.html`, "utf8");
		const [hero] =
			front.match(/<section class="hero">[\s\S]*?<\/section>/) ?? [];
		const [, actions] = hero.match(/<p class="actions">([\s\S]*?)<\/p>/) ?? [];
		assert.match(actions, /href="#how"/);
		assert.match(actions, /<a class="button quiet" href="\/tour\/books"/);
	});

	it("follows the front page's look inside, with a drawing from the story", () => {
		const front = readFileSync(`${here}dist/index.html`, "utf8");
		const [inside] =
			front.match(/<section class="look" id="look">[\s\S]*?<\/section>/) ?? [];
		const [how] =
			front.match(/<section class="how" id="how">[\s\S]*?<\/section>/) ?? [];
		assert.doesNotMatch(how, /class="tour-card/, "the steps stand alone");
		const [card] = inside.match(/<div class="tour-card">[\s\S]*$/) ?? [];
		assert.ok(card, "no card after the look inside");
		assert.ok(
			inside.indexOf("</ol>") < inside.indexOf('class="tour-cards"'),
			"the cards follow the screens",
		);
		assert.match(
			inside,
			/<p class="tour-more">[\s\S]*?<\/p>\s*<\/section>$/,
			"and close the section",
		);
		const [own] =
			front.match(/<section class="agents"[\s\S]*?<\/section>/) ?? [];
		// Listing by voice is drawn, not said again: the line above the drawing
		// ("List what you lend") already promises it.
		assert.doesNotMatch(inside, /fountain-drawn/);
		assert.doesNotMatch(front, /List it in a sentence/);
		assert.ok(
			own.indexOf('class="features"') < own.indexOf("fountain-drawn"),
			"listing by voice is with the assistants",
		);
		assert.ok(
			inside.indexOf('class="tour-cards"') <
				inside.indexOf('class="tour-card"'),
			"the cards are side by side, in one group",
		);
		assert.equal(
			inside.match(/href="\/tour\/books"/g)?.length,
			1,
			"each story is offered once, by its card",
		);
		assert.match(card, /src="\/images\/tour-handover-drawn\.jpg"/);
		assert.match(card, /loading="lazy"/);
		assert.match(card, /<a class="button[^"]*" href="\/tour\/books"/);
	});

	it("has a picture to share that exists", () => {
		const [, image] =
			html.match(/property="og:image"\s+content="([^"]+)"/) ?? [];
		assert.ok(existsSync(`${here}dist${new URL(image).pathname}`));
	});

	// A library may speak more than one language, and writes to each member
	// in theirs. A story told on such a phone shows the message as it lands.
	describe("a notification in another language than the page's", () => {
		const hebrew = structuredClone(beats);
		hebrew.notices.accepted.message.locale = "he";
		const page = strip({ ...tale, libraries: { he: "ספריית הרחוב" } }, hebrew);
		const [notice] =
			page.match(/<div class="notice" lang="he"[\s\S]*?<\/div>/) ?? [];

		it("is marked with its language and its direction", () => {
			assert.match(notice ?? "", /^<div class="notice" lang="he" dir="rtl">/);
		});

		it("says what the email Worker says in that language", () => {
			const { subject } = render(hebrew.notices.accepted.message);
			assert.ok(notice.includes(escaped(subject)));
			assert.notEqual(subject, render(beats.notices.accepted.message).subject);
		});

		it("names the library, and says now, as that phone would", () => {
			assert.ok(notice.includes("<span>ספריית הרחוב</span>"));
			assert.doesNotMatch(notice, />now</);
		});

		it("leaves every other notification as it was", () => {
			const plain = page.match(/<div class="notice">/g) ?? [];
			assert.equal(plain.length, Object.keys(beats.notices).length - 1);
			assert.doesNotMatch(strip(tale, beats), /<div class="notice" lang=/);
		});
	});
});
