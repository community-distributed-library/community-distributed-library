import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const PAGES = [
	"index",
	"assistants",
	"open-a-library",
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

	// The front page's two invitations leave half a wide screen empty beside
	// their words: a drawing fills it there, and stays away on a phone, where
	// the page is long enough.
	for (const [section, drawing] of [
		["assistants", "own-ai-drawn"],
		["open", "start-one-drawn"],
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
