import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const PAGES = [
	"/",
	"/tour",
	"/open-a-library",
	"/ask-your-street",
	"/assistants",
	"/guide",
	"/developers",
];

/**
 * The page for an address that is not there. It is served at any depth
 * (/a/b/c), so it can only point at things from the root; and it is the one
 * page a visitor reaches by mistake, so it has to say where to go next.
 */
describe("the page for an address that is not there", () => {
	let html;
	before(() => {
		execFileSync(process.execPath, ["build.mjs"], {
			cwd: here,
			stdio: "ignore",
		});
		html = readFileSync(`${here}dist/404.html`, "utf8");
	});

	it("stays out of search results and offers no Markdown twin", () => {
		assert.match(html, /<meta name="robots" content="noindex" \/>/);
		assert.doesNotMatch(html, /rel="alternate"/);
	});

	it("points at every page of the site, with a line on what each is for", () => {
		const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
		for (const page of PAGES) {
			assert.match(
				main,
				new RegExp(`<a[^>]*href="${page}"`),
				`no link to ${page}`,
			);
		}
		const places = main.match(/<li>/g) ?? [];
		assert.ok(places.length >= PAGES.length, "a line for each place to go");
	});

	it("says where a member's own library is, since it is not here", () => {
		assert.match(html, /your own library/i);
		assert.match(html, /its own address/i);
	});

	it("has a picture that says what it shows", () => {
		const [img] = html.match(/<img[^>]*>/) ?? [];
		assert.ok(img, "no picture");
		assert.match(img, /alt="[^"]{40,}"/);
		assert.match(img, /width="\d+"/);
		assert.match(img, /height="\d+"/);
	});

	it("names the site in its title, and carries the site's header and footer", () => {
		assert.match(html, /<title>[^<]*Community Distributed Library<\/title>/);
		assert.match(html, /<header class="top">/);
		assert.match(html, /<footer>/);
	});

	it("reaches everything from the root, so it works at any depth", () => {
		const targets = [...html.matchAll(/(?:href|src|srcset)="([^"]+)"/g)].map(
			([, target]) => target,
		);
		assert.ok(targets.length > 8);
		for (const target of targets) {
			assert.match(target, /^(\/|https:\/\/)/, `${target} is relative`);
			if (!target.startsWith("/") || target.includes("#")) continue;
			const file = target === "/" ? "/index.html" : target;
			assert.ok(
				existsSync(`${here}dist${file}`) ||
					existsSync(`${here}dist${file}.html`),
				`${target} is not on the site`,
			);
		}
	});
});
