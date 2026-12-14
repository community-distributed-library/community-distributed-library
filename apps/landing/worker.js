/**
 * The site is static files, served without this. It runs only for the
 * pages and for /video/* (run_worker_first in wrangler.jsonc).
 *
 * A page is HTML, or its Markdown twin (build.mjs) for an agent that asks
 * for text/markdown in Accept. The answer varies by Accept either way.
 *
 * A video (an .mp4 under /video/) is not in the site's files: it comes from
 * the VIDEOS bucket (R2), where the films repository puts it. A Range request
 * reads only the part asked for, since Safari will not play a video it cannot
 * ask for in parts. Anything else under /video/, a poster, is a site file.
 */
import { prefersMarkdown } from "@cdl/contracts/accept";
const TWINS = {
	"/": "/index.md",
	"/assistants": "/assistants.md",
	"/open-a-library": "/open-a-library.md",
	"/ask-your-street": "/ask-your-street.md",
	"/developers": "/developers.md",
	"/guide": "/guide.md",
	"/tour": "/tour.md",
	"/tour/books": "/tour/books.md",
	"/tour/things": "/tour/things.md",
	"/tour/languages": "/tour/languages.md",
	"/tour/allotments": "/tour/allotments.md",
};

export default {
	async fetch(request, env) {
		const twin = TWINS[new URL(request.url).pathname];
		if (twin) return page(request, env, twin);

		const { pathname } = new URL(request.url);
		if (pathname.startsWith("/video/") && pathname.endsWith(".mp4"))
			return video(request, env, pathname.slice("/video/".length));
		return env.ASSETS.fetch(request);
	},
};

/** A new cut of a film gets a new name, so a video is kept a year. */
const KEPT = "public, max-age=31536000, immutable";

/** A video from the bucket: whole, in part, or not at all. */
async function video(request, env, key) {
	const object = await env.VIDEOS.head(key);
	if (!object) return env.ASSETS.fetch(request);

	const headers = new Headers();
	object.writeHttpMetadata(headers);
	headers.set("ETag", object.httpEtag);
	headers.set("Cache-Control", KEPT);
	headers.set("Accept-Ranges", "bytes");
	if (request.headers.get("If-None-Match") === object.httpEtag)
		return new Response(null, { status: 304, headers });

	const size = object.size;
	const range = request.headers.get("Range");
	const part = range ? bytes(range, size) : undefined;
	if (part === null) {
		headers.set("Content-Range", `bytes */${size}`);
		return new Response(null, { status: 416, headers });
	}
	const [start, end] = part ?? [0, size - 1];
	headers.set("Content-Length", String(end - start + 1));
	if (part) headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
	const status = part ? 206 : 200;
	if (request.method === "HEAD") return new Response(null, { status, headers });

	const body = await env.VIDEOS.get(
		key,
		part ? { range: { offset: start, length: end - start + 1 } } : {},
	);
	if (!body) return env.ASSETS.fetch(request);
	return new Response(body.body, { status, headers });
}

/**
 * One byte range, as [first, last], or null when it cannot be served.
 * Anything this does not understand (several ranges, another unit) is
 * answered with the whole file, as HTTP allows.
 */
function bytes(header, size) {
	const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
	if (!match || (!match[1] && !match[2])) return undefined;
	if (!match[1]) {
		const suffix = Number(match[2]);
		if (!suffix) return null;
		return [Math.max(0, size - suffix), size - 1];
	}
	const start = Number(match[1]);
	const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
	if (start >= size || end < start) return null;
	return [start, end];
}

/** A page as HTML, or as Markdown when the Accept header prefers it. */
async function page(request, env, twin) {
	const markdown = prefersMarkdown(request.headers.get("Accept") ?? "");
	const asset = await env.ASSETS.fetch(
		markdown
			? new Request(new URL(twin, request.url), {
					method: request.method,
					headers: request.headers,
				})
			: request,
	);
	const response = new Response(asset.body, asset);
	response.headers.append("Vary", "Accept");
	if (!asset.ok) return response;
	if (markdown) {
		response.headers.set("Content-Type", "text/markdown; charset=utf-8");
	} else {
		response.headers.append(
			"Link",
			`<${twin}>; rel="alternate"; type="text/markdown"`,
		);
	}
	return response;
}
