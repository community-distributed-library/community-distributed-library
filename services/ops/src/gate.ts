import type { Facts } from "./github.ts";

/**
 * When the ops Worker may merge a repair on its own: one pure function over
 * what GitHub says about a pull request. It reads files, checks, statuses,
 * labels and who wrote them; never a title, a body or a comment, which a
 * stranger can write. Every rule errs towards waiting for a person, and the
 * ones that need no CI come first, so a pull request that can never merge is
 * told so at once.
 *
 * The rules are public. They are not a secret; they are a bound.
 *
 * What a match on text cannot see: a changed constant (a number, a limit, a
 * time), a renamed variable that now means something else, an allowed value
 * moved to another file, logic that is wrong without a word the patterns
 * know. These are left to the second reading of the pull request and to
 * staging.
 */

/** At most this many files in one repair. */
export const MAX_FILES = 10;
/** At most this many changed lines (additions plus deletions). */
export const MAX_LINES = 300;

/** Every rule a wait can name, in the order they are read. */
export const RULES = [
	"off",
	"issue",
	"hold",
	"pull_request",
	"checks",
	"review",
	"paths",
	"test",
	"size",
	"access",
	"imports",
	"hosts",
] as const;
export type Rule = (typeof RULES)[number];

export type Verdict =
	| { decision: "merge" }
	| { decision: "wait"; rule: Rule }
	| { decision: "not_yet" };

/**
 * A removed line that mentions who may do what is not merged alone. Crude on
 * purpose: it errs towards waiting.
 */
export const ACCESS =
	/auth|session|role|admin|moderator|member(Id|_id)|\b40[134]\b|unauthori[sz]ed|forbidden|permission|allowed|grant|token|secret|csrf|owner|member\b|viewer|borrower|lender|\bplace\b|private|visible|hidden|scope/i;

/** An added line that makes a check pass whatever it is given. */
const SHORT_CIRCUIT =
	/^\s*return\b|if\s*\(\s*(false|true)\b|\|\|\s*true\b|&&\s*false\b/;

/** A call to fetch: the one reach a test may make, to an address it may name. */
const FETCH = /fetch\s*\??\.?\(/i;

/**
 * An added line that reaches out or runs what it is given: an address, a
 * socket, a script, a dynamic import, an evaluation. (Calls to fetch are
 * read apart, in `reachesOut`.)
 */
const HOSTS = new RegExp(
	[
		"https?://",
		"\\.workers\\.dev",
		"connect\\(",
		"new\\s+WebSocket",
		// A protocol-relative address: a quote, then two slashes and a name.
		"[\"'`]//[a-z0-9]",
		"sendBeacon",
		"XMLHttpRequest",
		"EventSource",
		"import\\s*\\(",
		"\\beval\\s*\\(",
		"new\\s+Function",
		"globalThis\\s*\\[",
		"<script",
		"\\bsrc\\s*=",
	].join("|"),
	"i",
);

/** An address a test may name: it goes nowhere that matters. */
const TEST_HOSTS =
	/https?:\/\/(example\.org|example\.com|localhost|127\.0\.0\.1)(?=[:/?#"'`)\s]|$)/gi;

/**
 * Whether an added line reaches out. In a test, an address it may name
 * (example.org, example.com, localhost, 127.0.0.1) is not a reach, and a
 * call to fetch on a line that names one is a call to it.
 */
function reachesOut(line: string, inTest: boolean): boolean {
	const stripped = inTest ? line.replace(TEST_HOSTS, "") : line;
	if (HOSTS.test(stripped)) return true;
	return FETCH.test(stripped) && stripped === line;
}

/** A specifier of an import, a re-export, a dynamic import or a require. */
const SPECIFIER = /(?:\bfrom|\bimport|\brequire)\s*\(?\s*(["'`])([^"'`]+)\1/gi;

/** An import of a test or of the browser tests: source must not take them in. */
function importsTest(line: string): boolean {
	return [...line.matchAll(SPECIFIER)].some(([, , specifier]) =>
		/\.(test|spec)(\.[cm]?[jt]sx?)?$|(^|\/)e2e(\/|$)/i.test(specifier!),
	);
}

/** A line that checks something: a test with none tests nothing. */
const CHECKS = /expect\(|assert/;

/** A test: by its name, or by living under `apps/web/e2e/`, no other `e2e`. */
const TEST_NAME = /\.(test|spec)\.[cm]?tsx?$/;
const isTest = (name: string) =>
	TEST_NAME.test(name) || name.startsWith("apps/web/e2e/");

/**
 * The files that decide who may sign in and who may see or change what. A
 * repair never edits them alone. An entry ending in `/` is a whole folder.
 * Found by reading the code: what mints and checks a session or a token,
 * what answers 401 or 403, what the web app does with a cookie, and what the
 * Markdown gate lets an agent read. A file listed that does not matter costs
 * a person's glance; a file missing costs more, so this errs towards listing.
 */
export const SIGN_IN_AND_ACCESS_FILES: readonly string[] = [
	// Core: who the caller is, their scopes, admin and moderator checks.
	"services/core/src/auth.ts",
	// Core: a session's creation, lifetime and lookup.
	"services/core/src/sessions.ts",
	// Core: token minting and hashing.
	"services/core/src/tokens.ts",
	// Core: scoped tokens and the one-time codes that redeem them.
	"services/core/src/tokens-store.ts",
	// Core: the seal over an invite's secret link.
	"services/core/src/seal.ts",
	// Core: the shape of a 401 or 403 answer.
	"services/core/src/problem.ts",
	// Core: the limits on sign-in and other calls by caller.
	"services/core/src/rate-limit.ts",
	// Core: the routes themselves are mounted here, with what guards them.
	"services/core/src/app.ts",
	// Core: magic links, codes, invites and the sign-in exchange.
	"services/core/src/routes-auth.ts",
	// Core: the admin and moderator routes.
	"services/core/src/routes-admin.ts",
	// Core: a member's data export and erasure, the admin's alone.
	"services/core/src/routes-privacy.ts",
	// Core: tokens a member hands to an assistant.
	"services/core/src/routes-tokens.ts",
	// Core: reports, which only the writer and the moderators read.
	"services/core/src/routes-reports.ts",
	// Core: handoffs, whose meeting place only the borrower sees.
	"services/core/src/routes-handoffs.ts",
	// Core: who sees which loan, its messages, and a report's replies.
	"services/core/src/routes-loan-views.ts",
	"services/core/src/routes-loan-messages.ts",
	// Core: who is on a loan and who may read or change it.
	"services/core/src/loan-parties.ts",
	// Core: duplicates, places, tags, push, contact and webhooks answer 401/403.
	"services/core/src/routes-duplicates.ts",
	"services/core/src/routes-places.ts",
	"services/core/src/routes-tags.ts",
	"services/core/src/routes-push.ts",
	"services/core/src/routes-contact.ts",
	"services/core/src/routes-webhooks.ts",
	// Core: where a webhook may be sent, which keeps a Worker from calling in.
	"services/core/src/webhook-target.ts",
	// Core: what an assistant's token may do and how often.
	"services/core/src/assistant-limits.ts",
	// MCP: the grant handling and what runs behind the OAuth gate.
	"services/mcp/src/index.ts",
	// MCP: the consent handshake that ends in a grant.
	"services/mcp/src/consent.ts",
	// MCP: calls core as the member, with their token, and drops a revoked grant.
	"services/mcp/src/core-client.ts",
	// MCP: what an assistant is told about who decides.
	"services/mcp/src/safety.ts",
	// MCP: the moderator's tools.
	"services/mcp/src/moderator-tools.ts",
	// Web: the request proxy, which sets the session-dependent headers and policy.
	"apps/web/proxy.ts",
	// Web: the Worker in front of every page, including the Markdown answer.
	"apps/web/worker.ts",
	// Web: the session cookie, its name and its attributes.
	"apps/web/lib/session-cookie.ts",
	"apps/web/lib/session.ts",
	// Web: the cookies a browser keeps while it waits for a sign-in email.
	"apps/web/lib/sign-in.ts",
	// Web: the cookie that carries a secret shown once.
	"apps/web/lib/shown-once-cookie.ts",
	"apps/web/lib/shown-once.ts",
	// Web: a moderator's view as a member, which must not read others' threads.
	"apps/web/lib/view-as.ts",
	// Web: the Markdown gate: what an agent may read without a session.
	"apps/web/lib/markdown.ts",
	// Web: every call to core carries the session here.
	"apps/web/lib/core.ts",
	// Web: where a sign-in may send somebody back to.
	"apps/web/lib/safe-path.ts",
	// Web: headers the proxy sets on the request, always over a visitor's.
	"apps/web/lib/proxy-headers.ts",
	// Web: the edge's copy of pages anybody may see.
	"apps/web/lib/edge-cache.ts",
	// Web: the admin pages, and the guard in front of them.
	"apps/web/app/admin/",
	// Web: sign-in, sign-out and the OAuth consent screen.
	"apps/web/app/login/",
	"apps/web/app/auth/",
	"apps/web/app/logout/",
	"apps/web/app/oauth/",
	"apps/web/app/view-as/",
	"apps/web/app/welcome/",
	"apps/web/app/auth.md/",
	// Web: the routes that sign in, approve a grant, and hand out tokens.
	"apps/web/app/api/auth/",
	"apps/web/app/api/oauth/",
	"apps/web/app/api/admin/",
	"apps/web/app/api/me/",
	"apps/web/app/api/v1/",
	"apps/web/app/api/tools/",
];

/** The first segment names a forbidden place, anywhere in the path. */
const FORBIDDEN_SEGMENTS = new Set([
	"migrations",
	".github",
	".claude",
	"scripts",
	"docs",
]);
const FORBIDDEN_NAMES =
	/^(agents\.md|claude\.md|package\.json|package-lock\.json|wrangler\.jsonc|wrangler\..+\.json)$/;
const FORBIDDEN_PREFIXES = [
	"services/ops/",
	"packages/languages/",
	"packages/design/",
];
const FORBIDDEN_FILES = [
	"services/core/src/checks.ts",
	"packages/contracts/src/checks.ts",
];
const ALLOWED_ROOTS = [
	/^services\/[^/]+\/src\//,
	// Only what holds page code: not the config files, `public/` or dotfiles.
	/^apps\/web\/(app|lib|e2e)\//,
	/^packages\/[^/]+\/src\//,
];

/** Whether a repair may touch this path at all. */
function allowed(path: string): boolean {
	if (path.startsWith("/") || path.includes("\\") || path.includes("\0"))
		return false;
	const parts = path.split("/");
	// An empty segment, `.`, `..`, and any dotfile or dot folder.
	if (parts.some((part) => part === "" || part.startsWith("."))) return false;
	if (!ALLOWED_ROOTS.some((root) => root.test(path))) return false;
	const lower = path.toLowerCase();
	if (
		parts
			.slice(0, -1)
			.some((part) => FORBIDDEN_SEGMENTS.has(part.toLowerCase()))
	)
		return false;
	if (FORBIDDEN_NAMES.test(parts[parts.length - 1]!.toLowerCase()))
		return false;
	if (FORBIDDEN_PREFIXES.some((prefix) => lower.startsWith(prefix)))
		return false;
	if (FORBIDDEN_FILES.includes(lower)) return false;
	return !SIGN_IN_AND_ACCESS_FILES.some((entry) =>
		entry.endsWith("/") ? lower.startsWith(entry) : lower === entry,
	);
}

/**
 * The lines a patch removes or adds. GitHub's per-file patches hold no file
 * headers, so every line that starts with the sign is a change; `@@` lines
 * start with neither.
 */
function lines(patch: string, sign: "-" | "+"): string[] {
	return patch
		.split("\n")
		.filter((line) => line.startsWith(sign))
		.map((line) => line.slice(1));
}

/**
 * Whether an added file may be a symbolic link. The facts carry no file mode,
 * but a link's content is its target: one line that is a path. Errs towards
 * waiting.
 */
function maybeLink(one: Facts["files"][number]): boolean {
	if (one.status !== "added" || one.patch === null) return false;
	const changes = one.patch
		.split("\n")
		.filter((line) => line.startsWith("+") || line.startsWith("-"));
	if (changes.length !== 1 || !changes[0]!.startsWith("+")) return false;
	const target = changes[0]!.slice(1).trim();
	return (
		/^(\.{0,2}\/)/.test(target) || (!/\s/.test(target) && target.includes("/"))
	);
}

/** Merge, wait and why, or not yet: from what GitHub says, and the switch. */
export function judge(facts: Facts, on: boolean): Verdict {
	const wait = (rule: Rule): Verdict => ({ decision: "wait", rule });

	if (!on) return wait("off");
	if (!facts.issue.open) return wait("issue");
	if (facts.issue.labels.includes("hold")) return wait("hold");
	if (
		!facts.open ||
		facts.draft ||
		!facts.ours ||
		!facts.branch.startsWith("claude/") ||
		!facts.filesComplete
	)
		return wait("pull_request");

	const { files } = facts;
	for (const one of files)
		if (
			!allowed(one.name) ||
			(one.previous !== null && !allowed(one.previous)) ||
			maybeLink(one)
		)
			return wait("paths");
	if (
		!files.some(
			(one) =>
				isTest(one.name) &&
				(one.status === "added" || one.status === "modified") &&
				lines(one.patch ?? "", "+").some((line) => CHECKS.test(line)),
		)
	)
		return wait("test");
	const changed = files.reduce(
		(sum, one) => sum + one.additions + one.deletions,
		0,
	);
	if (files.length > MAX_FILES || changed > MAX_LINES) return wait("size");

	// A file GitHub gave no patch for cannot be read: a test as little as source.
	if (files.some((one) => one.patch === null)) return wait("access");
	// A deleted test removes a layer, and a removed line of one may be a check.
	if (files.some((one) => isTest(one.name) && one.status === "removed"))
		return wait("access");
	const removed = (one: (typeof files)[number]) => lines(one.patch ?? "", "-");
	const added = (one: (typeof files)[number]) => lines(one.patch ?? "", "+");
	if (files.some((one) => removed(one).some((line) => ACCESS.test(line))))
		return wait("access");
	const source = files.filter((one) => !isTest(one.name));
	if (source.some((one) => added(one).some((line) => SHORT_CIRCUIT.test(line))))
		return wait("access");
	if (source.some((one) => added(one).some(importsTest)))
		return wait("imports");
	if (
		files.some((one) =>
			added(one).some((line) => reachesOut(line, isTest(one.name))),
		)
	)
		return wait("hosts");

	if (!facts.checksComplete) return wait("checks");
	const actions = facts.checks.filter((run) => run.app === "github-actions");
	if (actions.some((run) => run.status !== "completed"))
		return { decision: "not_yet" };
	if (
		actions.some(
			(run) =>
				!["success", "skipped", "neutral"].includes(run.conclusion ?? ""),
		)
	)
		return wait("checks");
	if (
		!actions.some((run) => run.name === "check" && run.conclusion === "success")
	)
		return { decision: "not_yet" };
	if (
		facts.checks.some(
			(run) =>
				run.app !== "github-actions" &&
				run.status === "completed" &&
				run.conclusion === "failure",
		)
	)
		return wait("checks");

	const verdict = facts.statuses.find(
		(one) =>
			one.context === "review/verdict" && one.creator === "github-actions[bot]",
	);
	if (!verdict || verdict.state === "pending") return { decision: "not_yet" };
	if (verdict.state !== "success") return wait("review");
	return { decision: "merge" };
}
