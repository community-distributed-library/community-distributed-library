/**
 * Markdown for agents. A request that prefers Markdown (its Accept header
 * names text/markdown and weighs it at least as much as HTML, which a browser
 * never does) is answered with Markdown, in English.
 *
 * The answer is chosen here, before any page runs, from the address and from
 * whether the request carries a session cookie. No page is rendered for such
 * a request, so nothing a page shows a member can reach one: what is public
 * comes from an address anybody may read (llms.txt, about.md, a shared
 * book's card), asked for with no cookie and no token; everything else is a
 * signpost written here, saying whom the page is for and what an assistant
 * can use instead.
 */

import { log } from "@cdl/contracts";
import { prefersMarkdown } from "@cdl/contracts/accept";
import { SESSION_COOKIE } from "./session-cookie.ts";

type Handler = {
	fetch(
		request: Request,
		env: unknown,
		ctx: ExecutionContext,
	): Promise<Response> | Response;
};

/**
 * What a Markdown request for an address is answered with:
 * - `front`: the library's llms.txt.
 * - `reading`: that page's own text.
 * - `card`: a shared book's or thing's public card.
 * - `person`: a signpost. The page is for a person to act on.
 * - `members`: a signpost. The page needs a signed-in member.
 * - `missing`: there is no such page.
 */
export type Kind =
	"front" | "reading" | "card" | "person" | "members" | "missing";

/**
 * Every folder under app/ that is not a file's name, and its kind; `null`
 * for one that is no page (it redirects, or answers a script) and is left
 * alone. A new folder is given a line here: a test fails until it is.
 */
export const PAGES: Record<string, Exclude<Kind, "missing"> | null> = {
	about: "reading",
	terms: "reading",
	privacy: "reading",
	connect: "front",
	works: "card",
	// For a person to act on. `auth` is the sign-in link's landing: its address
	// carries the link, which belongs in no answer to an agent.
	login: "person",
	join: "person",
	contact: "person",
	device: "person",
	oauth: "person",
	auth: "person",
	start: "person",
	admin: "members",
	asks: "members",
	loans: "members",
	help: "members",
	tips: "members",
	settings: "members",
	shelf: "members",
	wishlist: "members",
	api: null,
	locale: null,
	logout: null,
	"view-as": null,
	welcome: null,
	developers: null,
	docs: null,
};

/** The framework's own first segments: its files, its image resizer. */
const FRAMEWORK = ["_next", "__vinext"];

/** How many segments an address under a file's name has, when not one. */
const TAKES: Record<string, number> = { "works.md": 2 };

/**
 * The kind of page an address is, or `null` when it is no page: the API, a
 * discovery file, an image, the framework's own paths. `routes` are the
 * folders under app/.
 */
export function kindOf(
	pathname: string,
	routes: readonly string[],
): Kind | null {
	// Read as the router reads it, letter for letter: an address it would not
	// match is not that page here either.
	const segments = pathname.split("/").filter(Boolean);
	const first = segments[0];
	if (first === undefined) return "front";
	// The framework's own paths; nothing else begins with an underscore.
	if (first.startsWith("_"))
		return FRAMEWORK.includes(first) ? null : "missing";
	// A folder of discovery files.
	if (first.startsWith(".")) return routes.includes(first) ? null : "missing";
	// A file's name: the app's own (llms.txt, about.md, an icon), with no more
	// after it than it takes, or nobody's.
	if (first.includes("."))
		return routes.includes(first) &&
			segments.length === (Object.hasOwn(TAKES, first) ? TAKES[first]! : 1)
			? null
			: "missing";
	if (!Object.hasOwn(PAGES, first))
		return routes.includes(first) ? null : "missing";
	const kind = PAGES[first]!;
	if (kind === "reading" || kind === "front")
		return segments.length === 1 ? kind : "missing";
	if (kind === "card") return segments.length === 2 ? kind : "missing";
	return kind;
}

/** Where the Markdown of a public page is, for anybody: its twin. */
function twinOf(kind: Kind, pathname: string): string | null {
	const segments = pathname.split("/").filter(Boolean);
	if (kind === "front") return "/llms.txt";
	if (kind === "reading") return `/${segments[0]}.md`;
	if (kind === "card") return `/works.md/${segments[1]}`;
	return null;
}

/** The same links under every signpost: where an assistant starts. */
export const links = (
	origin: string,
) => `- [llms.txt](${origin}/llms.txt): what this library is, and how an assistant connects to it
- [auth.md](${origin}/auth.md): how an assistant gets access, with a member's approval
- [About the library](${origin}/about)
`;

const SIGNPOSTS = {
	members: (origin: string) => `# For members

This page is for a signed-in member of the library, and it has no Markdown version. Nothing on it can be read without a member.

If you are an AI assistant acting for a member, connect to the library's MCP server or use its REST API instead of its web pages. The member signs in and approves your access; the tools can do everything the pages can.

${links(origin)}`,
	signedIn: (origin: string) => `# For a member, in a browser

This page is written for a person and has no Markdown version.

If you are an AI assistant working in this member's browser, the page offers WebMCP tools: list them with \`await document.modelContext.getTools()\`. Anywhere else, connect to the library's MCP server or use its REST API. Either way you act as this member, with their approval, and for nobody else.

${links(origin)}`,
	person: (origin: string) => `# For a person

This page is for a person to act on: signing in, joining by invitation, approving an assistant, or writing to the library. It has no Markdown version.

An AI assistant cannot join or sign in for anybody. Membership is by invitation, accepted by a person. A member who already belongs can let an assistant act for them:

${links(origin)}`,
	missing: (origin: string) => `# No such page here

Nothing is at this address.

${links(origin)}`,
	failed: (origin: string) => `# Something went wrong

The library could not write this answer. Try again in a little while.

${links(origin)}`,
};

const hasSession = (request: Request) =>
	new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=[^;]`).test(
		request.headers.get("cookie") ?? "",
	);

/** The Markdown answer, and the record that it was given. */
function answered(
	request: Request,
	kind: Kind,
	answer: { status: number; body: string },
): Response {
	// telemetry: the kind of answer and its status. Not the address, which
	// may name a book or carry a sign-in link, and nothing of who asked.
	log.info("markdown.answered", { kind, status: answer.status });
	return new Response(request.method === "HEAD" ? null : answer.body, {
		status: answer.status,
		headers: {
			"content-type": "text/markdown; charset=utf-8",
			// The answer depends on who asks and how: nobody keeps a copy.
			"cache-control": "no-store",
			vary: "Accept",
			// As every page of a library says (proxy.ts): not for a search
			// engine, and exactly the type it claims.
			"x-robots-tag": "noindex, nofollow",
			"x-content-type-options": "nosniff",
		},
	});
}

export function withMarkdown(app: Handler, routes: readonly string[]) {
	/** A public page's Markdown, from its twin: asked as nobody. */
	async function read(
		kind: Kind,
		url: URL,
		twin: string,
		env: unknown,
		ctx: ExecutionContext,
	): Promise<{ status: number; body: string }> {
		try {
			const response = await app.fetch(
				new Request(`${url.origin}${twin}`, {
					headers: { accept: "text/markdown" },
				}),
				env,
				ctx,
			);
			if (response.ok) return { status: 200, body: await response.text() };
			await response.body?.cancel();
			// No such book, or an address of one that cannot be read: anybody can
			// type either, so it is nobody's failure.
			if (kind === "card" && response.status >= 400 && response.status < 500)
				return { status: 404, body: SIGNPOSTS.missing(url.origin) };
			// telemetry: which kind of answer failed, and core's status; no address.
			log.error("markdown.failed", { key: kind, status: response.status });
		} catch (error) {
			log.error("markdown.failed", { key: kind }, error);
		}
		return { status: 500, body: SIGNPOSTS.failed(url.origin) };
	}

	return {
		async fetch(
			request: Request,
			env: unknown,
			ctx: ExecutionContext,
		): Promise<Response> {
			const url = new URL(request.url);
			const reads = ["GET", "HEAD"].includes(request.method);
			const kind = reads ? kindOf(url.pathname, routes) : null;
			const wanted =
				reads && prefersMarkdown(request.headers.get("accept") ?? "");
			if (!kind) {
				const response = await app.fetch(request, env, ctx);
				// Not a page: the API, a file. Where the app has nothing at such an
				// address it answers with its not-found page, drawn for whoever is
				// signed in. That is no answer to a request for Markdown.
				if (
					wanted &&
					response.status === 404 &&
					(response.headers.get("content-type") ?? "").startsWith("text/html")
				) {
					await response.body?.cancel();
					return answered(request, "missing", {
						status: 404,
						body: SIGNPOSTS.missing(url.origin),
					});
				}
				return response;
			}
			const twin = twinOf(kind, url.pathname);

			if (!wanted) {
				// The page, as before; told that another Accept gets another answer,
				// and where its Markdown is.
				const page = await app.fetch(request, env, ctx);
				const response = new Response(page.body, page);
				response.headers.append("vary", "Accept");
				if (twin && page.ok)
					response.headers.append(
						"link",
						`<${twin}>; rel="alternate"; type="text/markdown"`,
					);
				return response;
			}

			const answer = twin
				? await read(kind, url, twin, env, ctx)
				: kind === "members"
					? hasSession(request)
						? { status: 406, body: SIGNPOSTS.signedIn(url.origin) }
						: { status: 401, body: SIGNPOSTS.members(url.origin) }
					: kind === "person"
						? { status: 406, body: SIGNPOSTS.person(url.origin) }
						: { status: 404, body: SIGNPOSTS.missing(url.origin) };
			return answered(request, kind, answer);
		},
	};
}
