/**
 * A Worker for not-found-page.test.ts only: what happens to visitors who wait
 * for a page that another visitor's request is rendering, when that visitor
 * hangs up. Only the real runtime ties a promise to the request that made it.
 */

import { NOT_FOUND_PATH, withNotFoundPage } from "./not-found-page.ts";

const RENDER_MS = 300;

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

let renders = 0;

const app = {
	async fetch(request: Request) {
		if (new URL(request.url).pathname !== NOT_FOUND_PATH)
			return new Response("ok");
		renders++;
		await wait(RENDER_MS);
		return new Response("<p>lost</p>", {
			status: 404,
			headers: { "content-type": "text/html" },
		});
	},
};

const worker = withNotFoundPage(app, []);

async function ask(self: Fetcher, path: string, init: RequestInit = {}) {
	try {
		const request = new Request(`https://library.test${path}`, init);
		const response = await self.fetch(request);
		return await response.text();
	} catch (error) {
		return (error as Error).name;
	}
}

/** One visitor starts the render and hangs up; one is waiting, one comes later. */
async function hangUp(self: Fetcher) {
	const visitor = new AbortController();
	const first = ask(self, "/.env", { signal: visitor.signal });
	await wait(RENDER_MS / 3);
	const second = ask(self, "/backup.zip");
	await wait(RENDER_MS / 3);
	visitor.abort();
	return {
		first: await first,
		waiting: await second,
		later: await ask(self, "/site/.env"),
		renders,
	};
}

export default {
	async fetch(
		request: Request,
		env: { SELF: Fetcher; CUT_SHORT: boolean },
		ctx: ExecutionContext,
	): Promise<Response> {
		if (new URL(request.url).pathname === "/hang-up")
			return Response.json(await hangUp(env.SELF));
		// The runtime gives a request that ended only so long to finish its
		// work. CUT_SHORT is that time running out at once.
		const context = env.CUT_SHORT
			? ({ waitUntil() {} } as unknown as ExecutionContext)
			: ctx;
		return worker.fetch(request, env, context);
	},
};
