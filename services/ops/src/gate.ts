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
 * Structure first, patterns second: a repair changes existing code files
 * only (nothing added, removed or renamed; `.ts`, `.tsx`; no style sheet), adds no
 * import, and changes a test by name. Patterns only catch what is left.
 *
 * A test file is not read for reaching out (`hosts`). Source cannot import a
 * test file (no added import at all), a test runs only in CI, and CI's `check`
 * job holds no secret and a read-only token. A person who changes ci.yml's
 * secrets or token must revisit this.
 *
 * What a match on text cannot see: a changed constant (a number, a limit, a
 * time); an early return placed before a guard; a renamed variable that now
 * means something else; an allowed value moved to another file; a fetch
 * reached through an alias; a host built by joining strings and passed to a
 * fetch wrapper the file already imports; a name made from character codes
 * (`String.fromCharCode`, `atob`) and looked up on an object that is not a
 * global one; navigation by a form; an `expect(`
 * that sits in a comment; `if (1)` and other spellings of a short circuit;
 * logic that is wrong without a word the patterns know. These are left to the
 * second reading of the pull request, to staging, and to the stage 3
 * self-attack.
 */

/**
 * The words of the status the review writes when it wants a person to read
 * the change: `.github/workflows/review.yml` writes the same (a test holds
 * the two together).
 */
export const READ_BEFORE_MERGING = "Read before merging.";

const asksForAPerson = (status: { state: string; description?: string }) =>
	status.state === "pending" && status.description === READ_BEFORE_MERGING;

/**
 * The workflow whose run may write the verdict. On a `pull_request` event
 * GitHub runs the pull request's own copy of it, so a pull request that
 * changes it could write its own verdict: such a one is refused by `paths`,
 * since `.github/` is a place a repair may not touch.
 */
const REVIEW_WORKFLOW = ".github/workflows/review.yml";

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
	/auth(?!or)|authori[sz]|session|role|admin|moderator|member(Id|_id)|\b40[134]\b|unauthori[sz]ed|forbidden|permission|allowed|grant|token|secret|csrf|owner|member\b|viewer|borrower|lender|\bplace\b|private|visible|hidden|scope/i;

/** An added line that makes a check pass whatever it is given. */
const SHORT_CIRCUIT = /if\s*\(\s*(false|true)\b|\|\|\s*true\b|&&\s*false\b/;

/**
 * An added line of source that reaches out or runs what it is given: an
 * address, a call, a socket, a script, an evaluation.
 */
const HOSTS = new RegExp(
	[
		"https?://",
		"fetch\\s*\\??\\.?\\(",
		"\\.workers\\.dev",
		"connect\\(",
		"new\\s+WebSocket",
		// A protocol-relative address: a quote, then two slashes and a name.
		"[\"'`]//[a-z0-9]",
		"sendBeacon",
		"XMLHttpRequest",
		"EventSource",
		// Any evaluation, called or passed on: `(0, eval)(x)` holds no `eval(`.
		"\\beval\\b",
		"new\\s+Function",
		"globalThis\\s*\\[",
		"<script",
		// Style strings in `.tsx`: a url() or an @import fetches by itself.
		"\\burl\\s*\\(",
		"@import",
		"\\bsrc\\s*=",
		// An escape of the `\u` or `\x` kind: a name or an address spelled so
		// that no word above can see it (`\u0066etch`, `https\x3a\x2f\x2f`).
		"\\\\[ux]",
	].join("|"),
	"i",
);

/**
 * The same, where case decides: the constructor `Function` (not the keyword
 * `function`), a global object read by its parts, and a member whose name is
 * built from pieces (`self["fe" + "tch"]`, `` x[`fe${y}`] ``).
 */
const REACH = new RegExp(
	[
		"\\bFunction\\b",
		"\\b(globalThis|self|window|navigator|document|location)\\s*[[.]",
		"\\[\\s*[\"'`][^\\]]*\\+",
		"\\[[^\\]]*\\$\\{",
	].join("|"),
);

/**
 * An added line of source that brings in code: an import, a require, or a
 * re-export (`from "…"`). A repair that needs a new one waits for a reading.
 */
const IMPORTS = /\b(import|require)\b|\bfrom\s*["'`]/;

/** The longest patch line that is read; a longer one is not, and waits. */
const MAX_LINE = 2000;

/** A line that checks something: a test with none tests nothing. */
const CHECKS = /expect\(|assert/;

/** A test: by its name alone. No folder makes a file one. */
const TEST_NAME = /\.(test|spec)\.tsx?$/;
const isTest = (name: string) => TEST_NAME.test(name);

/** Only code: a file of another kind (a picture, a manifest, notes) waits. */
const CODE_NAME = /\.tsx?$/;

/**
 * The files that decide who may sign in and who may see or change what. A
 * repair never edits them alone. An entry ending in `/` is a whole folder, one
 * ending in `-` every file whose name starts so.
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
	// Core: every route file (sign-in, admin, privacy, tokens, reports,
	// handoffs, loans and their messages, duplicates, places, tags, push,
	// contact, webhooks, the catalogue, asks, copies, news, reading, the
	// waitlist): each answers who may see or change what, and a new one will too.
	"services/core/src/routes-",
	// Core: who is on a loan and who may read or change it.
	"services/core/src/loan-parties.ts",
	// Core: where a webhook may be sent, which keeps a Worker from calling in.
	"services/core/src/webhook-target.ts",
	// Core: what an assistant's token may do and how often.
	"services/core/src/assistant-limits.ts",
	// Core: the Worker's entry, where the routes and their guards are wired.
	"services/core/src/index.ts",
	// Core: the operator's calls, which only the operator's key opens.
	"services/core/src/ops.ts",
	// Core: invites, who may bring someone in.
	"services/core/src/invites.ts",
	// Core: the public listing, which must show a guest nothing of a member's.
	"services/core/src/routes-public.ts",
	// Core: the moderation log of who did what.
	"services/core/src/audit.ts",
	// Core: listings, which leave out what a viewer may not see.
	"services/core/src/listings.ts",
	// Core: the community catalogue, shared across members.
	"services/core/src/community-catalogue.ts",
	// Core: how a report is filed, and to whom it goes.
	"services/core/src/report-filing.ts",
	// Core: what a member has not read, which is theirs alone.
	"services/core/src/unread.ts",
	// MCP: the grant handling and what runs behind the OAuth gate.
	"services/mcp/src/index.ts",
	// MCP: the consent handshake that ends in a grant.
	"services/mcp/src/consent.ts",
	// MCP: calls core as the member, with their token, and drops a revoked grant.
	"services/mcp/src/core-client.ts",
	// MCP: the tools an assistant may call, and for whom.
	"services/mcp/src/tools.ts",
	// MCP: the Worker's bindings, among them the grant's storage.
	"services/mcp/src/env.ts",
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
	// Web: the consent a member gives an assistant.
	"apps/web/lib/consent.ts",
	// Web: which tools a page offers, and to whom.
	"apps/web/lib/page-tools.ts",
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
	// Web: connecting an assistant, linking a device, and joining by invite.
	"apps/web/app/connect/",
	"apps/web/app/device/",
	"apps/web/app/join/",
	// Web: the wall in front of what only members see.
	"apps/web/app/members-only.tsx",
	// Contracts: the shapes of tokens, sign-in and admin calls.
	"packages/contracts/src/tokens.ts",
	"packages/contracts/src/auth.ts",
	"packages/contracts/src/admin.ts",
	// Tools: the assistant tools by who may use them, and what a tool is.
	"packages/tools/src/admin.ts",
	"packages/tools/src/moderator.ts",
	"packages/tools/src/member.ts",
	"packages/tools/src/tool.ts",
	// Web: every API route of the web app: sign-in, grants, tokens, the admin's
	// calls, a member's own data, and the calls that turn a 401 into a sign-in.
	"apps/web/app/api/",
	// Web: how a form's answer, a 401 or a 403 reaches the reader.
	"apps/web/lib/form-reply.ts",
	// Web: the member's own profile, as the pages read it.
	"apps/web/lib/profile.ts",
	// Web: pages that send a signed-out visitor to sign in, and show a loan,
	// an ask, a shelf or a wishlist only to those it belongs to.
	"apps/web/app/page.tsx",
	"apps/web/app/asks/",
	"apps/web/app/loans/",
	"apps/web/app/shelf/",
	"apps/web/app/wishlist/",
	"apps/web/app/works/",
	// Web: the root layout, which reads the session for every page.
	"apps/web/app/layout.tsx",
	// Web: the service worker, which decides what a signed-out browser may keep.
	"apps/web/app/service-worker.tsx",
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
const OPS = "services/ops/";
const FORBIDDEN_PREFIXES = [OPS, "packages/languages/", "packages/design/"];
const FORBIDDEN_FILES = [
	"services/core/src/checks.ts",
	// The runbook of each check, which the ops Worker also reads (tools.ts).
	"packages/contracts/src/checks.ts",
	// The ops Worker runs contracts as well as being fenced off itself
	// (`services/ops/`): `log`, `runJob` and `JobState` are here, and every
	// line it logs and every job it records goes through them.
	"packages/contracts/src/telemetry.ts",
	// What `@cdl/contracts` loads, in the ops Worker as everywhere: a line
	// here decides which modules run there.
	"packages/contracts/src/index.ts",
];
const ALLOWED_ROOTS = [
	/^services\/[^/]+\/src\//,
	// Only what holds page code: not the config files, `public/` or dotfiles.
	/^apps\/web\/(app|lib|e2e)\//,
	/^packages\/[^/]+\/src\//,
];

/**
 * Whether a path is code in a place a repair works in: the fence a session's
 * proposal meets before anything is written to GitHub (proposal.ts), and the
 * first half of what the gate lets merge alone. It keeps out what runs in CI
 * or is read as instructions there: package files, settings, scripts, docs,
 * dot folders, migrations.
 */
export function placed(path: string): boolean {
	if (!CODE_NAME.test(path)) return false;
	// In the browser tests only the specs run alone; setup, fixtures and
	// helpers run in CI too, and wait for a person.
	if (path.startsWith("apps/web/e2e/") && !/\.spec\.ts$/.test(path))
		return false;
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
	// The ops Worker holds these fences: it is never a repair's to change.
	return !lower.startsWith(OPS);
}

/** Whether a repair's change to this path may merge with nobody reading it. */
function allowed(path: string): boolean {
	if (!placed(path)) return false;
	const lower = path.toLowerCase();
	if (FORBIDDEN_PREFIXES.some((prefix) => lower.startsWith(prefix)))
		return false;
	if (FORBIDDEN_FILES.includes(lower)) return false;
	return !listed(lower);
}

/** Whether a path is one of the sign-in and access files (lower case). */
export function listed(path: string): boolean {
	return SIGN_IN_AND_ACCESS_FILES.some((entry) =>
		/[/-]$/.test(entry) ? path.startsWith(entry) : path === entry,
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

/** Merge, wait and why, or not yet: from what GitHub says, and the switch. */
export function judge(facts: Facts, on: boolean): Verdict {
	const wait = (rule: Rule): Verdict => ({ decision: "wait", rule });

	if (!on) return wait("off");
	// The facts may be of two commits: none of them is judged.
	if (facts.moved) return { decision: "not_yet" };
	if (!facts.issue.open) return wait("issue");
	if (facts.issue.labels.includes("hold")) return wait("hold");
	if (
		!facts.open ||
		facts.draft ||
		!facts.ours ||
		!facts.branch.startsWith("claude/") ||
		facts.base !== "main" ||
		facts.fork ||
		!facts.filesComplete
	)
		return wait("pull_request");

	const { files } = facts;
	for (const one of files)
		if (
			// A repair changes code that exists: nothing added, removed, renamed.
			one.status !== "modified" ||
			!allowed(one.name) ||
			(one.previous !== null && !allowed(one.previous))
		)
			return wait("paths");
	// A file GitHub gave no patch for, or a line too long to read, cannot be
	// read: a test as little as source. Checked before any pattern runs.
	if (
		files.some(
			(one) =>
				one.patch === null ||
				one.patch.split("\n").some((line) => line.length > MAX_LINE),
		)
	)
		return wait("access");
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

	const removed = (one: (typeof files)[number]) => lines(one.patch ?? "", "-");
	const added = (one: (typeof files)[number]) => lines(one.patch ?? "", "+");
	if (files.some((one) => removed(one).some((line) => ACCESS.test(line))))
		return wait("access");
	const source = files.filter((one) => !isTest(one.name));
	if (source.some((one) => added(one).some((line) => SHORT_CIRCUIT.test(line))))
		return wait("access");
	if (source.some((one) => added(one).some((line) => IMPORTS.test(line))))
		return wait("imports");
	if (
		source.some((one) =>
			added(one).some((line) => HOSTS.test(line) || REACH.test(line)),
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
				["failure", "timed_out", "cancelled", "action_required"].includes(
					run.conclusion ?? "",
				),
		)
	)
		return wait("checks");

	const verdicts = facts.statuses.filter(
		(one) =>
			one.context === "review/verdict" && one.creator === "github-actions[bot]",
	);
	const verdict = verdicts[0];
	// A reading that asks for a person is written as pending, with these
	// words, so that it does not look like a failed check. Any other pending
	// verdict is a reading still to come.
	if (!verdict || (verdict.state === "pending" && !asksForAPerson(verdict)))
		return { decision: "not_yet" };
	// Any workflow can write a status as GitHub Actions. The verdict counts
	// only when the run it links is the review workflow's, on this head and
	// branch, for a pull request; otherwise it is absent.
	const run = facts.verdictRun;
	if (
		!run ||
		run.path !== REVIEW_WORKFLOW ||
		run.head !== facts.head ||
		run.branch !== facts.branch ||
		run.event !== "pull_request"
	)
		return { decision: "not_yet" };
	// A newer success does not cover an earlier no on the same commit.
	if (verdicts.some((one) => one.state !== "success")) return wait("review");
	return { decision: "merge" };
}
