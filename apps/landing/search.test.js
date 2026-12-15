import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));

// Types a search engine shows as a rich result only with a rating or a
// review. The site has neither, and never will: with one of these types the
// markup is read as broken.
const NEEDS_A_RATING = new Set([
	"SoftwareApplication",
	"WebApplication",
	"MobileApplication",
	"Product",
]);

/**
 * What every page says about itself to a search engine: a description short
 * enough to be shown whole, and structured data with nothing missing.
 */
describe("what the pages say to search engines", () => {
	let pages;
	before(() => {
		execFileSync(process.execPath, ["build.mjs"], {
			cwd: here,
			stdio: "ignore",
		});
		pages = readdirSync(`${here}dist`, { recursive: true })
			.filter((name) => name.endsWith(".html") && name !== "404.html")
			.map((name) => [name, readFileSync(`${here}dist/${name}`, "utf8")]);
	});

	it("describes each page in 100 to 130 characters", () => {
		assert.ok(pages.length >= 11);
		for (const [name, html] of pages) {
			const description =
				/<meta\s+name="description"\s+content="([^"]*)"/.exec(html)?.[1] ?? "";
			assert.ok(
				description.length >= 100 && description.length <= 130,
				`${name}: ${description.length} characters`,
			);
		}
	});

	it("marks up nothing that needs a rating", () => {
		let blocks = 0;
		for (const [name, html] of pages)
			for (const [, json] of html.matchAll(
				/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
			)) {
				blocks++;
				const data = JSON.parse(json);
				for (const thing of data["@graph"] ?? [data])
					assert.ok(
						!NEEDS_A_RATING.has(thing["@type"]),
						`${name}: ${thing["@type"]}`,
					);
			}
		assert.ok(blocks >= 6);
	});

	it("says what the software is, on the front page", () => {
		const html = pages.find(([name]) => name === "index.html")[1];
		const graph = JSON.parse(
			/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1],
		)["@graph"];
		const source = graph.find(
			(thing) => thing["@type"] === "SoftwareSourceCode",
		);
		assert.match(source.description, /MCP server/);
		assert.equal(source.isAccessibleForFree, true);
		const site = graph.find((thing) => thing["@type"] === "WebSite");
		assert.ok(site.description.length > 50);
	});
});
