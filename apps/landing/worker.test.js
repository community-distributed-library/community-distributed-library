import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import worker from "./worker.js";

const VIDEO = "https://example.test/video/clip.mp4";
const BYTES = new Uint8Array(100).map((_, index) => index);

/** Assets that serve BYTES whole, as the asset server does for a video. */
function assets() {
	return {
		fetch: async () =>
			new Response(BYTES, {
				headers: { "Content-Type": "video/mp4", "Content-Length": "100" },
			}),
	};
}

/**
 * Assets whose body breaks after the first chunk, as it does when the
 * visitor hangs up while the file is still coming.
 */
function hungUp() {
	return {
		fetch: async () =>
			new Response(
				new ReadableStream({
					pull(controller) {
						if (!this.sent) {
							this.sent = true;
							controller.enqueue(BYTES.slice(0, 10));
						} else {
							controller.error(new Error("Network connection lost."));
						}
					},
				}),
				{ headers: { "Content-Type": "video/mp4" } },
			),
	};
}

describe("a video", () => {
	it("is passed through whole, without being read, when no range is asked for", async () => {
		const response = await worker.fetch(new Request(VIDEO), {
			ASSETS: hungUp(),
		});
		assert.equal(response.status, 200);
		assert.equal(response.headers.get("Accept-Ranges"), "bytes");
	});

	it("is answered whole when no range is asked for", async () => {
		const response = await worker.fetch(new Request(VIDEO), {
			ASSETS: assets(),
		});
		assert.equal(response.status, 200);
		assert.deepEqual(new Uint8Array(await response.arrayBuffer()), BYTES);
	});

	it("is answered in part when a range is asked for", async () => {
		const response = await worker.fetch(
			new Request(VIDEO, { headers: { Range: "bytes=10-19" } }),
			{ ASSETS: assets() },
		);
		assert.equal(response.status, 206);
		assert.equal(response.headers.get("Content-Range"), "bytes 10-19/100");
		assert.deepEqual(
			new Uint8Array(await response.arrayBuffer()),
			BYTES.slice(10, 20),
		);
	});

	it("is refused when the range is past its end", async () => {
		const response = await worker.fetch(
			new Request(VIDEO, { headers: { Range: "bytes=200-" } }),
			{ ASSETS: assets() },
		);
		assert.equal(response.status, 416);
		assert.equal(response.headers.get("Content-Range"), "bytes */100");
	});
});

/** Assets that answer every address with its own path, and remember it. */
function pages(status = 200) {
	const asked = [];
	return {
		asked,
		fetch: async (request) => {
			const { pathname } = new URL(request.url);
			asked.push(pathname);
			return new Response(status === 200 ? `body of ${pathname}` : "gone", {
				status,
				headers: {
					"Content-Type": pathname.endsWith(".md")
						? "text/markdown"
						: "text/html; charset=utf-8",
				},
			});
		},
	};
}

const TWINS = [
	["/", "/index.md"],
	["/assistants", "/assistants.md"],
	["/open-a-library", "/open-a-library.md"],
	["/ask-your-street", "/ask-your-street.md"],
	["/developers", "/developers.md"],
	["/guide", "/guide.md"],
	["/tour", "/tour.md"],
	["/tour/books", "/tour/books.md"],
	["/tour/things", "/tour/things.md"],
	["/tour/languages", "/tour/languages.md"],
	["/tour/allotments", "/tour/allotments.md"],
];
const BROWSER =
	"text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,*/*;q=0.8";
const visit = (path, accept, ASSETS = pages()) =>
	worker
		.fetch(
			new Request(
				`https://example.test${path}`,
				accept === undefined ? {} : { headers: { Accept: accept } },
			),
			{ ASSETS },
		)
		.then((response) => ({ response, ASSETS }));

describe("a page that has a Markdown twin", () => {
	// The Worker only sees an address the configuration sends to it first;
	// any other goes straight to the assets, as HTML, whatever was asked for.
	it("is sent to the Worker first, and served with its charset", () => {
		const { assets } = JSON.parse(
			readFileSync(new URL("wrangler.jsonc", import.meta.url), "utf8")
				.replace(/^\s*\/\/.*$/gm, "")
				.replace(/,(\s*[\]}])/g, "$1"),
		);
		const headers = readFileSync(
			new URL("site/_headers", import.meta.url),
			"utf8",
		);
		for (const [path] of TWINS) {
			assert.ok(assets.run_worker_first.includes(path), `${path}: Worker`);
			assert.match(
				headers,
				new RegExp(`^${path}\\n  Content-Type: text/html; charset=utf-8$`, "m"),
				`${path}: charset`,
			);
		}
	});

	for (const [path, twin] of TWINS) {
		it(`${path}: an agent that prefers Markdown gets the twin`, async () => {
			const { response, ASSETS } = await visit(path, "text/markdown");
			assert.equal(response.status, 200);
			assert.deepEqual(ASSETS.asked, [twin]);
			assert.equal(
				response.headers.get("Content-Type"),
				"text/markdown; charset=utf-8",
			);
			assert.match(response.headers.get("Vary"), /Accept/);
			assert.equal(response.headers.get("Link"), null);
			assert.equal(await response.text(), `body of ${twin}`);
		});

		it(`${path}: a browser gets the page, and is told where the twin is`, async () => {
			const { response, ASSETS } = await visit(path, BROWSER);
			assert.deepEqual(ASSETS.asked, [path]);
			assert.match(response.headers.get("Content-Type"), /^text\/html/);
			assert.match(response.headers.get("Vary"), /Accept/);
			assert.equal(
				response.headers.get("Link"),
				`<${twin}>; rel="alternate"; type="text/markdown"`,
			);
		});
	}

	it("is HTML for a request that names no type, or Markdown as second best", async () => {
		for (const accept of [undefined, "*/*", "text/html, text/markdown;q=0.5"]) {
			const { ASSETS } = await visit("/", accept);
			assert.deepEqual(ASSETS.asked, ["/"], String(accept));
		}
	});

	it("is HTML for a weight that is no number", async () => {
		const { ASSETS } = await visit("/", "text/markdown;q=abc, text/html");
		assert.deepEqual(ASSETS.asked, ["/"]);
	});

	it("that is missing says so, and names no twin", async () => {
		const { response } = await visit("/guide", BROWSER, pages(404));
		assert.equal(response.status, 404);
		assert.equal(response.headers.get("Link"), null);
		assert.match(response.headers.get("Vary"), /Accept/);
	});
});

describe("an address with no twin", () => {
	it("is never turned into Markdown", async () => {
		const { response, ASSETS } = await visit("/styles.css", "text/markdown");
		assert.deepEqual(ASSETS.asked, ["/styles.css"]);
		assert.equal(await response.text(), "body of /styles.css");
	});
});
