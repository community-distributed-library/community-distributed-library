import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const FILM = "/video/ask-your-street.mp4";

/**
 * /ask-your-street: for someone wondering whether their street wants a
 * library. It holds the film they send to the street's group chat, and the
 * message to send with it; the neighbours see only the film.
 */
describe("the page for asking a street first (/ask-your-street)", () => {
	let html;
	before(() => {
		execFileSync(process.execPath, ["build.mjs"], {
			cwd: here,
			stdio: "ignore",
		});
		html = readFileSync(`${here}dist/ask-your-street.html`, "utf8");
	});

	it("plays the film, upright, with a drawn poster", () => {
		const video = html.match(/<video[\s\S]*?<\/video>/)?.[0] ?? "";
		assert.match(video, new RegExp(`<source src="${FILM}" type="video/mp4"`));
		assert.match(video, /width="1080"/);
		assert.match(video, /height="1920"/);
		assert.match(video, /poster="\/video\/[a-z-]+-drawn\.jpg"/);
	});

	it("offers the film as one file to send", () => {
		assert.match(html, new RegExp(`<a[^>]*href="${FILM}"[^>]*download`));
	});

	it("is small enough for WhatsApp to send as a video", () => {
		const size = statSync(`${here}site${FILM}`).size;
		assert.ok(size < 16 * 1000 * 1000, `${size} bytes`);
	});

	it("gives a message to send with it, that asks nothing of anyone", () => {
		assert.match(html, /No need to answer anything/);
		assert.match(html, /the chat is fine/);
	});

	it("says what the film says, for those who will not watch it", () => {
		assert.match(html, /Anyone got a wallpaper steamer\?/);
		assert.match(html, /Either is a\s+fine answer\./);
	});

	for (const page of ["open-a-library", "tour"]) {
		it(`is reached from /${page}`, () => {
			const from = readFileSync(`${here}dist/${page}.html`, "utf8");
			assert.match(from, /<a[^>]*href="\/ask-your-street"/);
		});
	}
});
