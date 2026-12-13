import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { Message } from "@cdl/contracts";
import sharp from "sharp";
import { every as beatsOf, tale } from "./tour/allotments/story.mjs";

const every = beatsOf();

const here = fileURLToPath(new URL(".", import.meta.url));
const ORIGIN = "https://community-distributed-library.com";
const beats = JSON.parse(
	readFileSync(`${here}tour/allotments/beats.json`, "utf8"),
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
 * /tour/allotments is the fourth story, put together the way /tour is: the
 * story (tour/allotments/story.mjs), what the capture took from a real
 * library of things shared by two allotment sites
 * (tour/allotments/beats.json and site/images/tour-allotments/, written by
 * `npm run tour:allotments`), and the drawings. It is about a loan that ends
 * with the thing given, and still lent. When one of these tests fails after
 * a change to the app or to a message, run `npm run tour:allotments` and
 * read the page again.
 */
describe("the tour of a library of things on two allotment sites", () => {
	let html;
	let markdown;
	before(() => {
		execFileSync(process.execPath, ["build.mjs"], {
			cwd: here,
			stdio: "ignore",
		});
		html = readFileSync(`${here}dist/tour/allotments.html`, "utf8");
		markdown = readFileSync(`${here}dist/tour/allotments.md`, "utf8");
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
			readdirSync(`${here}site/images/tour-allotments`).sort(),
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

	it("names its own library on every notification, and no other story's", () => {
		assert.ok(html.includes(`<span>${tale.library}</span>`));
		assert.doesNotMatch(
			html,
			/Our Street Library|Our Block Library|The Suitcase Library/,
		);
	});

	it("is about one thing, which the library names as its owner did", () => {
		assert.ok(html.includes(escaped(beats.thing)));
		for (const { message } of Object.values(beats.notices))
			assert.equal(message.bookTitle, beats.thing);
	});

	it("ends the loan with the thing given, and tells both of them so", () => {
		const gives = Object.values(beats.notices).filter(
			({ message }) => message.kind === "loan_give",
		);
		assert.deepEqual(
			gives.map(({ to, message }) => [to, message.stage, message.by]),
			[
				["jamal", "proposed", "lender"],
				["edie", "agreed", "lender"],
			],
		);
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
		assert.match(markdown, new RegExp(`url: ${ORIGIN}/tour/allotments`));
		assert.match(
			readFileSync(`${here}dist/sitemap.xml`, "utf8"),
			new RegExp(`<loc>${ORIGIN}/tour/allotments</loc>`),
		);
		assert.match(
			readFileSync(`${here}dist/llms.txt`, "utf8"),
			new RegExp(`\\(${ORIGIN}/tour/allotments\\)`),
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
		assert.match(how, /<a class="button[^"]*" href="\/tour\/allotments"/);
	});

	it("has a picture to share that exists", () => {
		const [, image] =
			html.match(/property="og:image"\s+content="([^"]+)"/) ?? [];
		assert.ok(existsSync(`${here}dist${new URL(image).pathname}`));
	});
});
