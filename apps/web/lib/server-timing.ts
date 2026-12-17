/**
 * Every answer says how long the Worker took over it and which release
 * wrote it, in the header browsers show beside a request's timing:
 *
 *   Server-Timing: Worker; dur=247; desc="2026.12.14-eef5221"
 *
 * The release is the commit's day and short name (scripts/release.mjs),
 * stamped at build time; the code is public, so it tells nobody anything
 * new. It is how a person, the probe or a rollback sees which code a
 * library is running, without Cloudflare's dashboard.
 *
 * Wraps everything else in worker.ts, the edge's cache too, so a page
 * answered from a copy still carries this request's time and this Worker's
 * release, never the ones it was stored with.
 */

type Handler = {
	fetch(
		request: Request,
		env: unknown,
		ctx: ExecutionContext,
	): Promise<Response> | Response;
};

/** The header's value. The release keeps only what its quotes can hold. */
export function serverTiming(milliseconds: number, release: string): string {
	const dur = Math.max(0, Math.round(milliseconds));
	return `Worker; dur=${dur}; desc="${release.replace(/[^\w.-]/g, "")}"`;
}

export function withServerTiming(
	app: Handler,
	release: string,
	now: () => number = Date.now,
) {
	return {
		async fetch(
			request: Request,
			env: unknown,
			ctx: ExecutionContext,
		): Promise<Response> {
			const started = now();
			const response = await app.fetch(request, env, ctx);
			const value = serverTiming(now() - started, release);
			try {
				response.headers.append("server-timing", value);
				return response;
			} catch {
				// What `fetch` or the cache handed back: its headers are fixed.
				const copy = new Response(response.body, response);
				copy.headers.append("server-timing", value);
				return copy;
			}
		},
	};
}
