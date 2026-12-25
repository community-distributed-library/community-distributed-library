import type { Env } from "./env.ts";
import { runbookFor } from "./tools.ts";

/**
 * A failure also becomes an issue in the project's repository, where a fix
 * is proposed and reviewed: one issue for one failure, added to when it
 * comes again. Cloudflare tells of a failure once, and again only after its
 * Issue was resolved there, so silence does not mean it is over: a person,
 * or the pull request that fixes it, closes the issue.
 *
 * The repository is public, and so is the issue. It never says which
 * library, which Worker by name, or what the failure said: those can name a
 * library or hold something of a member's. It says which part failed, the
 * runbook, and the alert's id, which only the operator can look up
 * (explain_alert).
 *
 * It signs in as a GitHub App that may write issues in that one repository
 * (scripts/ops.mjs). Without one, none of this happens.
 */

const API = "https://api.github.com";

/** The parts of a library, as the folders of this repository name them. */
export const PARTS = [
	"core",
	"web",
	"mcp",
	"notify",
	"convo",
	"metadata",
	"reports",
	"ops",
	"landing",
];
const PART = new RegExp(`(?:^|-)(${PARTS.join("|")})$`);

/** Which part failed, from the Worker's name; never the library's. */
export function part(alertName: string): string | null {
	const worker = /\(([\w-]+)\)$/.exec(alertName)?.[1] ?? "";
	return PART.exec(worker)?.[1] ?? null;
}

/** The same failure in the same place has the same key; it says nothing. */
export async function ticketKey(alertName: string): Promise<string> {
	const digest = await crypto.subtle.digest(
		"SHA-256",
		new TextEncoder().encode(alertName),
	);
	return [...new Uint8Array(digest)]
		.slice(0, 8)
		.map((byte) => byte.toString(16).padStart(2, "0"))
		.join("");
}

const base64url = (data: ArrayBuffer | string) =>
	btoa(
		typeof data === "string"
			? data
			: String.fromCharCode(...new Uint8Array(data)),
	)
		.replace(/\+/g, "-")
		.replace(/\//g, "_")
		.replace(/=+$/, "");

/** The app's own short-lived pass, signed with its key (PKCS#8, PEM). */
async function appPass(env: Env, now: number): Promise<string> {
	const der = Uint8Array.from(
		atob((env.GITHUB_APP_KEY ?? "").replace(/-----[^-]+-----|\s/g, "")),
		(char) => char.charCodeAt(0),
	);
	const key = await crypto.subtle.importKey(
		"pkcs8",
		der,
		{ name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
		false,
		["sign"],
	);
	const unsigned = [
		base64url(JSON.stringify({ alg: "RS256", typ: "JWT" })),
		base64url(
			JSON.stringify({ iat: now - 60, exp: now + 300, iss: env.GITHUB_APP_ID }),
		),
	].join(".");
	const signature = await crypto.subtle.sign(
		"RSASSA-PKCS1-v1_5",
		key,
		new TextEncoder().encode(unsigned),
	);
	return `${unsigned}.${base64url(signature)}`;
}

export const configured = (env: Env) =>
	Boolean(
		env.GITHUB_REPOSITORY &&
		env.GITHUB_APP_ID &&
		env.GITHUB_INSTALLATION &&
		env.GITHUB_APP_KEY,
	);

type Ask = (
	method: string,
	path: string,
	body?: unknown,
) => Promise<Record<string, unknown>>;

/** Signs in for a few calls to the repository. */
async function session(
	env: Env,
	now: number,
): Promise<{
	ask: Ask;
	/** Like `ask`, but the codes named come back as an answer, not a throw. */
	attempt: (
		method: string,
		path: string,
		body: unknown,
		tolerate: number[],
	) => Promise<{ status: number; body: Record<string, unknown> }>;
}> {
	const call = async (
		token: string,
		method: string,
		url: string,
		body?: unknown,
		tolerate: number[] = [],
	) => {
		const answer = await fetch(url, {
			method,
			headers: {
				authorization: `Bearer ${token}`,
				accept: "application/vnd.github+json",
				"user-agent": "cdl-ops",
				"x-github-api-version": "2022-11-28",
			},
			...(body === undefined ? {} : { body: JSON.stringify(body) }),
		});
		if (!answer.ok && !tolerate.includes(answer.status))
			throw new Error(`GitHub answered ${answer.status}`);
		return {
			status: answer.status,
			// Only an answer that was expected to say nothing may be unreadable.
			body: (await (tolerate.includes(answer.status)
				? answer.json().catch(() => ({}))
				: answer.json())) as Record<string, unknown>,
		};
	};
	const {
		body: { token },
	} = await call(
		await appPass(env, now),
		"POST",
		`${API}/app/installations/${env.GITHUB_INSTALLATION}/access_tokens`,
	);
	if (typeof token !== "string" || token === "")
		throw new Error("GitHub gave no token");
	const attempt = (
		method: string,
		path: string,
		body: unknown,
		tolerate: number[],
	) =>
		call(
			String(token),
			method,
			`${API}/repos/${env.GITHUB_REPOSITORY}${path}`,
			body,
			tolerate,
		);
	return {
		ask: async (method, path, body) =>
			(await attempt(method, path, body, [])).body,
		attempt,
	};
}

const github = async (env: Env, now: number): Promise<Ask> =>
	(await session(env, now)).ask;

/** What the issue says: nothing of a library's or a member's. */
export function ticketBody(alert: {
	id: string;
	name: string;
	text: string;
}): string {
	const failed = part(alert.name);
	return [
		`A Worker is failing${failed ? `: \`${failed}\`` : ""}.`,
		"",
		`- Runbook: \`${runbookFor(alert.text)}\``,
		`- Alert \`${alert.id}\`: the operator asks the ops MCP (\`explain_alert\`) what failed, where, and for a prompt to fix it.`,
		"",
		"This repository is public, so the issue does not say which library, or what the failure said. Keep it that way in the comments.",
	].join("\n");
}

/** A line on an issue; where no app is set up, nothing. */
export async function comment(
	env: Env,
	issue: number,
	body: string,
	now = Math.floor(Date.now() / 1000),
): Promise<void> {
	if (!configured(env)) return;
	const ask = await github(env, now);
	await ask("POST", `/issues/${issue}/comments`, { body });
}

/**
 * One alert: a new issue, or a line on the issue that is still open for the
 * same failure. Returns the issue's number and the failure's key, and
 * whether the issue is new; or null where no app is set up. `says: false`
 * finds or makes the issue and writes no "came again" line: for a repair
 * the owner starts by hand, when nothing came again.
 */
export async function ticket(
	env: Env,
	alert: { id: string; name: string; text: string },
	now = Math.floor(Date.now() / 1000),
	says = true,
): Promise<{ issue: number; key: string; fresh: boolean } | null> {
	if (!configured(env)) return null;
	const key = await ticketKey(alert.name);
	const known = await env.DB.prepare("SELECT issue FROM tickets WHERE key = ?")
		.bind(key)
		.first<{ issue: number }>();
	const ask = await github(env, now);
	if (known && (await ask("GET", `/issues/${known.issue}`)).state === "open") {
		if (says)
			await ask("POST", `/issues/${known.issue}/comments`, {
				body: `It came again: alert \`${alert.id}\`.`,
			});
		return { issue: known.issue, key, fresh: false };
	}
	const failed = part(alert.name);
	const made = await ask("POST", "/issues", {
		title: `A Worker is failing${failed ? ` (${failed})` : ""}`,
		body: ticketBody(alert),
		labels: ["alert"],
	});
	const issue = Number(made.number);
	await env.DB.prepare(
		"INSERT INTO tickets (key, issue, opened_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET issue = excluded.issue, opened_at = excluded.opened_at",
	)
		.bind(key, issue, now)
		.run();
	return { issue, key, fresh: true };
}

/**
 * What the gate needs to know of a pull request, asked of GitHub. The app
 * needs `Pull requests: read` for it.
 */
export async function pull(
	env: Env,
	number: number,
	now = Math.floor(Date.now() / 1000),
): Promise<{
	open: boolean;
	/** Merged, by anybody; and the commit it became on its base. */
	merged: boolean;
	mergeSha: string | null;
	ours: boolean;
	branch: string;
	body: string;
	openedAt: number;
}> {
	if (!configured(env)) throw new Error("No GitHub App is set up.");
	const ask = await github(env, now);
	const found = (await ask("GET", `/pulls/${number}`).catch(
		(error: unknown) => {
			if (error instanceof Error && error.message.endsWith("403"))
				throw new Error("The GitHub App may not read pull requests.");
			throw error;
		},
	)) as {
		state?: string;
		merged?: boolean;
		merge_commit_sha?: string | null;
		head?: { ref?: string; repo?: { full_name?: string } | null };
		body?: string | null;
		created_at?: string;
	};
	return {
		open: found.state === "open",
		merged: found.merged === true,
		mergeSha: found.merged === true ? (found.merge_commit_sha ?? null) : null,
		ours: found.head?.repo?.full_name === env.GITHUB_REPOSITORY,
		branch: String(found.head?.ref ?? ""),
		body: String(found.body ?? ""),
		openedAt: Math.floor(Date.parse(String(found.created_at)) / 1000),
	};
}

export interface Facts {
	number: number;
	open: boolean;
	draft: boolean;
	/** The head repository is this repository. */
	ours: boolean;
	branch: string;
	/** The branch it would merge into. */
	base: string;
	/** The head repository is not the base's, or GitHub names none. */
	fork: boolean;
	/** The head commit. */
	head: string;
	merged: boolean;
	mergeSha: string | null;
	files: {
		name: string;
		previous: string | null;
		status: string;
		additions: number;
		deletions: number;
		patch: string | null;
	}[];
	/** False when GitHub listed fewer files than the pull request changes. */
	filesComplete: boolean;
	checks: {
		name: string;
		app: string;
		status: string;
		conclusion: string | null;
	}[];
	/**
	 * True when the check runs read are all GitHub counts (`total_count`);
	 * false when it counts more, or does not say. Statuses need no flag:
	 * they come newest first, and the gate reads only the newest of one
	 * context from one creator, so a real one pushed off the first page
	 * reads as absent, which waits.
	 */
	checksComplete: boolean;
	/** Newest first, as GitHub gives them. */
	statuses: {
		context: string;
		state: string;
		/** The status's own words: the review says in them what it concluded. */
		description?: string;
		creator: string;
	}[];
	/**
	 * The workflow run that wrote the newest `review/verdict` of GitHub
	 * Actions, from the run its link names: which workflow file, which commit,
	 * which event, which branch. Null when there is no such verdict, its link
	 * names no run, or GitHub has no such run. Any workflow can write a status
	 * as GitHub Actions; only this says which one did.
	 */
	verdictRun: {
		path: string;
		head: string;
		event: string;
		branch: string;
	} | null;
	/**
	 * The pull request's head, read again after everything else, is not the
	 * one read first: the files, checks and statuses may be of two commits.
	 */
	moved: boolean;
	issue: { open: boolean; labels: string[] };
}

const FILE_PAGES = 3;

/** A workflow run's id, from the link a status carries. */
const RUN = /\/actions\/runs\/(\d+)(?:[/?#]|$)/;

/**
 * What GitHub says of a pull request and its head commit, and of the issue
 * it answers: files, checks, statuses, labels. Nothing the pull request's
 * author wrote in words. Needs `Pull requests`, `Checks`, `Commit statuses`,
 * `Actions` and `Issues`: read.
 */
export async function facts(
	env: Env,
	number: number,
	issue: number,
	now = Math.floor(Date.now() / 1000),
): Promise<Facts> {
	if (!configured(env)) throw new Error("No GitHub App is set up.");
	const { ask, attempt } = await session(env, now);
	// GitHub answers some lists as an array, which `ask` types as an object.
	const list = async (path: string) =>
		(await ask("GET", path)) as unknown as Record<string, any>[];
	const found = (await ask("GET", `/pulls/${number}`)) as Record<string, any>;
	const head = String(found.head?.sha ?? "");
	const files: Record<string, any>[] = [];
	for (let page = 1; page <= FILE_PAGES; page++) {
		const got = await list(`/pulls/${number}/files?per_page=100&page=${page}`);
		files.push(...got);
		if (got.length < 100) break;
	}
	const runs = (await ask(
		"GET",
		`/commits/${head}/check-runs?per_page=100`,
	)) as { total_count?: number; check_runs?: Record<string, any>[] };
	const statuses = await list(`/commits/${head}/statuses?per_page=100`);
	const verdict = statuses.find(
		(one) =>
			one.context === "review/verdict" &&
			one.creator?.login === "github-actions[bot]",
	);
	const runId = RUN.exec(String(verdict?.target_url ?? ""))?.[1];
	let verdictRun: Facts["verdictRun"] = null;
	if (runId) {
		const { status, body: run } = await attempt(
			"GET",
			`/actions/runs/${runId}`,
			undefined,
			[404],
		);
		if (status === 200)
			verdictRun = {
				path: String(run.path ?? ""),
				head: String(run.head_sha ?? ""),
				event: String(run.event ?? ""),
				branch: String(run.head_branch ?? ""),
			};
	}
	const tracked = (await ask("GET", `/issues/${issue}`)) as Record<string, any>;
	// Last: the head again, so that what was read is known to be of one commit.
	const again = (await ask("GET", `/pulls/${number}`)) as Record<string, any>;
	const moved = String(again.head?.sha ?? "") !== head;
	const merged = found.merged === true;
	return {
		number,
		open: found.state === "open",
		draft: found.draft === true,
		ours: found.head?.repo?.full_name === env.GITHUB_REPOSITORY,
		branch: String(found.head?.ref ?? ""),
		base: String(found.base?.ref ?? ""),
		fork:
			!found.head?.repo?.full_name ||
			found.head.repo.full_name !== found.base?.repo?.full_name,
		head,
		merged,
		mergeSha: merged ? String(found.merge_commit_sha ?? "") || null : null,
		files: files.map((one) => ({
			name: String(one.filename),
			previous: one.previous_filename ? String(one.previous_filename) : null,
			status: String(one.status),
			additions: Number(one.additions ?? 0),
			deletions: Number(one.deletions ?? 0),
			patch: typeof one.patch === "string" ? one.patch : null,
		})),
		filesComplete: files.length === Number(found.changed_files),
		checks: (runs.check_runs ?? []).map((run) => ({
			name: String(run.name),
			app: String(run.app?.slug ?? ""),
			status: String(run.status),
			conclusion: run.conclusion ? String(run.conclusion) : null,
		})),
		checksComplete: runs.total_count === (runs.check_runs ?? []).length,
		statuses: statuses.map((one) => ({
			context: String(one.context),
			state: String(one.state),
			description: String(one.description ?? ""),
			creator: String(one.creator?.login ?? ""),
		})),
		verdictRun,
		moved,
		issue: {
			open: tracked.state === "open",
			labels: ((tracked.labels as { name?: string }[]) ?? []).map((label) =>
				String(label.name),
			),
		},
	};
}

/**
 * Squashes a pull request into main, if its head is still the one that was
 * judged. 405 (not mergeable) and 409 (the head moved) are "not yet", not
 * errors. Needs `Contents: write` and `Pull requests: write`.
 */
export async function merge(
	env: Env,
	number: number,
	head: string,
	now = Math.floor(Date.now() / 1000),
): Promise<{ merged: true; sha: string } | { merged: false; status: number }> {
	if (!configured(env)) throw new Error("No GitHub App is set up.");
	const { attempt } = await session(env, now);
	const { status, body } = await attempt(
		"PUT",
		`/pulls/${number}/merge`,
		{ merge_method: "squash", sha: head },
		[405, 409],
	);
	return status === 200
		? { merged: true, sha: String(body.sha ?? "") }
		: { merged: false, status };
}

/**
 * Opens a pull request for a repair session, which holds no GitHub
 * credential of its own: one commit on main's head with the files it
 * handed over, on a `claude/…` branch, as the app. The caller has checked
 * the files (proposal.ts). Needs `Contents: write` and `Pull requests:
 * write`; the app has no `Workflows`, so GitHub refuses a workflow file
 * whatever was checked. A file keeps no executable bit.
 */
export async function open(
	env: Env,
	change: {
		branch: string;
		title: string;
		body: string;
		files: { path: string; content: string | null }[];
	},
	now = Math.floor(Date.now() / 1000),
): Promise<number> {
	if (!configured(env)) throw new Error("No GitHub App is set up.");
	if (!/^claude\/[a-z0-9-]+$/.test(change.branch))
		throw new Error("Not a branch for a repair.");
	const { ask, attempt } = await session(env, now);
	const write: Ask = (method, path, body) =>
		ask(method, path, body).catch((error: unknown) => {
			if (error instanceof Error && error.message.endsWith("403"))
				throw new Error("The GitHub App may not write to the repository.");
			throw error;
		});
	const head = await ask("GET", "/git/ref/heads/main");
	const base = String((head.object as { sha?: string } | undefined)?.sha ?? "");
	const parent = await ask("GET", `/git/commits/${base}`);
	const tree = await write("POST", "/git/trees", {
		base_tree: String((parent.tree as { sha?: string } | undefined)?.sha ?? ""),
		tree: change.files.map(({ path, content }) => ({
			path,
			mode: "100644",
			type: "blob",
			...(content === null ? { sha: null } : { content }),
		})),
	});
	const commit = await write("POST", "/git/commits", {
		message: change.title,
		tree: String(tree.sha ?? ""),
		parents: [base],
	});
	const sha = String(commit.sha ?? "");
	// A try that failed after this step left the branch behind: it is the
	// repair's own, so it is moved.
	const made = await attempt(
		"POST",
		"/git/refs",
		{ ref: `refs/heads/${change.branch}`, sha },
		[422],
	);
	if (made.status === 422)
		await write("PATCH", `/git/refs/heads/${change.branch}`, {
			sha,
			force: true,
		});
	const pulled = await write("POST", "/pulls", {
		title: change.title,
		body: change.body,
		head: change.branch,
		base: "main",
	});
	const number = Number(pulled.number);
	if (!Number.isInteger(number) || number < 1)
		throw new Error("GitHub gave no pull request.");
	return number;
}
