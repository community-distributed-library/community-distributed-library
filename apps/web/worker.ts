import app from "vinext/server/fetch-handler";
import { withEdgeCache } from "./lib/edge-cache.ts";
import { withMarkdown } from "./lib/markdown.ts";
import { withNotFoundPage } from "./lib/not-found-page.ts";
import { withServerTiming } from "./lib/server-timing.ts";

export * from "vinext/server/fetch-handler";

/** Stamped at build time (vite.config.ts): the directories under app/. */
declare const __APP_ROUTES__: string[];
/** Stamped at build time (vite.config.ts): the release, or "dev". */
declare const __RELEASE__: string;

/**
 * vinext's own Worker, with the edge's copy of public pages in front of it,
 * an address with no route answered from memory before either, and first of
 * all a request that prefers Markdown answered with Markdown, before any
 * page runs. Around them all, every answer says how long it took and which
 * release wrote it.
 */
export default withServerTiming(
	withMarkdown(
		withNotFoundPage(withEdgeCache(app), __APP_ROUTES__),
		__APP_ROUTES__,
	),
	__RELEASE__,
);
