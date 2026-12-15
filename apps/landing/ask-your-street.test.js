import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const here = fileURLToPath(new URL(".", import.meta.url));
const FILM = "/video/ask-your-street-chat.mp4";
const ORIGIN = "https://community-distributed-library.com";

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

	it("says it is small enough for WhatsApp to send as a video", () => {
		// The film itself is in R2; the films repository keeps it under 16 MB.
		const size = Number(html.match(/One file, (\d+) MB/)?.[1]);
		assert.ok(size < 16, `${size} MB`);
	});

	it("gives a message to send with it, that asks nothing of anyone", () => {
		assert.match(html, /No need to answer anything/);
		assert.match(html, /the chat is fine/);
	});

	it("says what the film says, for those who will not watch it", () => {
		assert.match(html, /Anyone got a wallpaper steamer\?/);
		assert.match(html, /Or is the chat\s+enough\?/);
	});

	for (const page of ["index", "open-a-library", "tour"]) {
		it(`is reached from /${page}`, () => {
			const from = readFileSync(`${here}dist/${page}.html`, "utf8");
			assert.match(from, /<a[^>]*href="\/ask-your-street"/);
		});
	}

	it("is offered under the questions on /open-a-library, before the stories", () => {
		const from = readFileSync(`${here}dist/open-a-library.html`, "utf8");
		const [faq] = from.match(/<section class="faq"[\s\S]*?<\/section>/) ?? [""];
		const link = faq.search(/<a[^>]*href="\/ask-your-street"/);
		assert.ok(link > faq.lastIndexOf("</details>"), "after the questions");
		assert.ok(link < faq.indexOf('class="tour-cards"'), "before the stories");
	});

	it("is found by search engines at one address", () => {
		assert.match(
			html,
			new RegExp(
				`<link\\s+rel="canonical"\\s+href="${ORIGIN}/ask-your-street"`,
			),
		);
		assert.match(html, /<meta name="robots" content="index, follow/);
		assert.match(html, /<meta\s+name="description"\s+content="[^"]{100,130}"/);
		assert.match(
			readFileSync(`${here}dist/sitemap.xml`, "utf8"),
			new RegExp(`<loc>${ORIGIN}/ask-your-street</loc>`),
		);
	});

	it("shares as a picture of its own, the size a link preview wants", async () => {
		assert.match(html, /name="twitter:card"\s+content="summary_large_image"/);
		const image = /property="og:image"\s+content="([^"]+)"/.exec(html)?.[1];
		assert.ok(image?.startsWith(`${ORIGIN}/images/share-`), image);
		const file = `${here}site${new URL(image).pathname}`;
		assert.ok(existsSync(file), image);
		const { width, height } = await sharp(file).metadata();
		assert.deepEqual([width, height], [1200, 630]);
		assert.match(html, /property="og:image:width"\s+content="1200"/);
		assert.match(html, /property="og:image:height"\s+content="630"/);
		assert.match(html, /property="og:image:alt"\s+content="[^"]{30,}"/);
		for (const other of ["index", "open-a-library", "tour"])
			assert.ok(
				!readFileSync(`${here}dist/${other}.html`, "utf8").includes(image),
				`${other} shares the same picture`,
			);
	});

	it("describes the film as structured data, with its real length", () => {
		const block = [
			...html.matchAll(
				/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
			),
		]
			.map(([, json]) => JSON.parse(json))
			.find((data) => data["@type"] === "VideoObject");
		assert.ok(block, "a VideoObject");
		assert.equal(block.contentUrl, `${ORIGIN}${FILM}`);
		assert.ok(existsSync(`${here}site${new URL(block.thumbnailUrl).pathname}`));
		const seconds = Number(
			/PT(?:(\d+)M)?(\d+)S/
				.exec(block.duration)
				?.slice(1)
				.reduce((m, s) => Number(m ?? 0) * 60 + Number(s)),
		);
		assert.ok(seconds >= 90 && seconds <= 100, block.duration);
		assert.ok(block.transcript?.includes("wallpaper steamer"), "a transcript");
	});

	it("dates every film on the site with a time and a timezone, as search engines ask", () => {
		for (const page of ["ask-your-street", "open-a-library"]) {
			const [, date] =
				readFileSync(`${here}dist/${page}.html`, "utf8").match(
					/"uploadDate": "([^"]*)"/,
				) ?? [];
			assert.match(
				date ?? "",
				/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(Z|[+-]\d{2}:\d{2})$/,
				page,
			);
			assert.ok(!Number.isNaN(Date.parse(date)), page);
		}
	});
});
