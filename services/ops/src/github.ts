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

/** Signs in for a few calls to the repository's issues. */
async function github(env: Env, now: number): Promise<Ask> {
	const call = async (
		token: string,
		method: string,
		url: string,
		body?: unknown,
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
		if (!answer.ok) throw new Error(`GitHub answered ${answer.status}`);
		return (await answer.json()) as Record<string, unknown>;
	};
	const { token } = await call(
		await appPass(env, now),
		"POST",
		`${API}/app/installations/${env.GITHUB_INSTALLATION}/access_tokens`,
	);
	return (method, path, body) =>
		call(
			String(token),
			method,
			`${API}/repos/${env.GITHUB_REPOSITORY}${path}`,
			body,
		);
}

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
		head?: { ref?: string; repo?: { full_name?: string } | null };
		body?: string | null;
		created_at?: string;
	};
	return {
		open: found.state === "open",
		ours: found.head?.repo?.full_name === env.GITHUB_REPOSITORY,
		branch: String(found.head?.ref ?? ""),
		body: String(found.body ?? ""),
		openedAt: Math.floor(Date.parse(String(found.created_at)) / 1000),
	};
}
