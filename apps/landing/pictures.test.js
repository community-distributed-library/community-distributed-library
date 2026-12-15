import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const here = fileURLToPath(new URL(".", import.meta.url));
const PAGES = [
	"index",
	"assistants",
	"open-a-library",
	"ask-your-street",
	"developers",
	"guide",
	"tour",
	"tour/books",
	"tour/things",
	"tour/languages",
	"tour/allotments",
	"404",
];

/**
 * Every page of the site has a drawing, so none is a wall of words; and every
 * drawing says what it shows, holds its place before it loads, and comes in
 * the smaller format with the older one behind it.
 */
describe("the site's pictures", () => {
	before(() => {
		execFileSync(process.execPath, ["build.mjs"], {
			cwd: here,
			stdio: "ignore",
		});
	});

	for (const name of PAGES) {
		it(`${name} has a drawing, described, sized and in both formats`, () => {
			const html = readFileSync(`${here}dist/${name}.html`, "utf8");
			const pictures = html.match(/<picture>[\s\S]*?<\/picture>/g) ?? [];
			const drawn = pictures.filter((picture) => /-drawn\./.test(picture));
			assert.ok(drawn.length > 0, "no drawing on the page");
			for (const picture of pictures) {
				const [, webp] =
					picture.match(/<source\s+srcset="([^"]+\.webp)"/) ?? [];
				const [img] = picture.match(/<img[\s\S]*?>/) ?? [];
				assert.ok(webp, "no webp source");
				assert.ok(img, "no img");
				const [, src] = img.match(/src="([^"]+)"/) ?? [];
				assert.ok(existsSync(`${here}dist${webp}`), `${webp} is missing`);
				assert.ok(existsSync(`${here}dist${src}`), `${src} is missing`);
				assert.match(
					img,
					/alt=(?:"[^"]{40,}"|'[^']{40,}')/,
					`${src} says too little`,
				);
				assert.match(img, /width="\d+"/);
				assert.match(img, /height="\d+"/);
			}
		});
	}

	it("gives every picture the width and height its file has", async () => {
		for (const name of PAGES) {
			const html = readFileSync(`${here}dist/${name}.html`, "utf8");
			for (const img of html.match(/<img[\s\S]*?>/g) ?? []) {
				const [, src] = img.match(/src="(\/images\/[^"]+\.jpg)"/) ?? [];
				if (!src) continue;
				const { width, height } = await sharp(`${here}dist${src}`).metadata();
				const [, w] = img.match(/width="(\d+)"/) ?? [];
				const [, h] = img.match(/height="(\d+)"/) ?? [];
				assert.deepEqual([Number(w), Number(h)], [width, height], src);
			}
		}
	});

	// A drawing that is drawn again gets a new name, and the old file goes:
	// nothing is published that no page shows.
	it("keeps no drawing that no page shows", () => {
		const pages = PAGES.map((name) =>
			readFileSync(`${here}dist/${name}.html`, "utf8"),
		).join("");
		const unused = readdirSync(`${here}site/images`).filter(
			(file) =>
				file.endsWith("-drawn.jpg") && !pages.includes(`/images/${file}`),
		);
		assert.deepEqual(unused, []);
	});

	// A moderator brings their own assistant, and one sentence to it tidies a
	// day's books. The front page says so where it says who moderators are,
	// with a drawing that a phone shows too.
	it("the front page tells moderators what one sentence to an assistant does", () => {
		const html = readFileSync(`${here}dist/index.html`, "utf8");
		const [part] =
			html.match(
				/<section class="keepers" id="moderators">[\s\S]*?<\/section>/,
			) ?? [];
		const [note] =
			part.match(/<aside class="keepers-note">[\s\S]*?<\/aside>/) ?? [];
		assert.ok(note, "no note");
		assert.ok(part.indexOf(note) > part.indexOf("keepers-list"));
		assert.match(note, /\/images\/moderator-assistant-drawn\.webp/);
		assert.match(note, /src="\/images\/moderator-assistant-drawn\.jpg"/);
		assert.match(note, /loading="lazy"/);
		assert.match(note, /<blockquote>[^<]*added today[^<]*<\/blockquote>/);
		assert.match(note, /pays for no AI/);
		assert.match(note, /<a href="\/assistants">/);
		const css = readFileSync(`${here}dist/styles.css`, "utf8");
		assert.doesNotMatch(css, /\.keepers-note picture\s*\{[^}]*display:\s*none/);
	});

	// The front page's two invitations leave half a wide screen empty beside
	// their words: a drawing fills it there, and stays away on a phone, where
	// the page is long enough.
	for (const [section, drawing] of [
		["assistants", "fountain-drawn"],
		["open", "hang-sign-drawn"],
	]) {
		it(`the front page's ${section} section has a drawing beside its words on a wide screen`, () => {
			const html = readFileSync(`${here}dist/index.html`, "utf8");
			const [part] =
				html.match(
					new RegExp(
						`<section class="[^"]*" id="${section}">[\\s\\S]*?</section>`,
					),
				) ?? [];
			assert.ok(part, "no such section");
			const [beside] =
				part.match(/<div class="beside">[\s\S]*?<\/picture>/) ?? [];
			assert.ok(beside, "no picture beside the words");
			assert.match(beside, /class="open-intro"/);
			assert.match(beside, new RegExp(`/images/${drawing}\\.webp`));
			assert.match(beside, new RegExp(`src="/images/${drawing}\\.jpg"`));
			assert.match(beside, /loading="lazy"/);
			const css = readFileSync(`${here}dist/styles.css`, "utf8");
			assert.match(css, /\.beside picture\s*\{[^}]*display:\s*none/);
			assert.match(
				css,
				/@media \(min-width: 64rem\)\s*\{[\s\S]*?\.beside picture\s*\{[^}]*display:\s*block/,
			);
		});
	}
});
