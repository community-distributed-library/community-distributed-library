import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider";
import type { JobState } from "@cdl/contracts";

/** What a library's core answers the ops MCP (services/core/src/ops.ts). */
export interface LibraryOps {
	opsStatus(): Promise<LibraryStatus>;
	opsJobRuns(job: string | null, days: number): Promise<unknown[]>;
	opsDeliveryTrace(loanId: string): Promise<unknown>;
	opsAdmins(): Promise<string[]>;
	opsRunCheck(name?: string): Promise<unknown[]>;
	opsTakeBackup(): Promise<unknown>;
}

export interface CheckRow {
	name: string;
	value: number;
	previous_value: number | null;
	severity: string;
	checked_at: number;
	failing_since: number | null;
}

export interface LibraryStatus {
	library: string;
	deployedAt: number | null;
	ok: boolean;
	parts: Record<string, string>;
	late: string[];
	checks: CheckRow[];
	jobs: (JobState & { worker: string })[];
	queues: Record<string, number>;
}

/** One library as the manifest describes it to ops. */
export interface Library {
	slug: string;
	host: string;
	/** The name of the binding to its core's Internal entrypoint. */
	binding: string;
	/** The sampling rates its Workers deploy with (scripts/libraries.mjs). */
	sampling: Record<string, Record<string, number>>;
}

export interface Env {
	DB: D1Database;
	ANALYTICS_SQL?: AnalyticsSQLBinding;
	EMAIL?: SendEmail;
	/** JSON: Library[]. */
	LIBRARIES: string;
	FROM_ADDRESS: string;
	/** The operator's address, told of every failure; may be empty. */
	ALERTS_EMAIL?: string;
	/** Secret: the bearer token MCP clients send (.keys/ops.key). */
	OPS_TOKEN?: string;
	/** Secret: the fixer's bearer token (.keys/fixer.key). Opens reading tools only. */
	FIXER_TOKEN?: string;
	/** Secret: what Cloudflare's alert webhook sends in cf-webhook-auth. */
	ALERTS_SECRET?: string;
	/**
	 * The GitHub App that opens an issue for a failure (src/github.ts): the
	 * repository as owner/name, the app's id and its installation there. A
	 * deploy writes them from the manifest (shared.ops.github); may be empty.
	 */
	GITHUB_REPOSITORY?: string;
	GITHUB_APP_ID?: string;
	GITHUB_INSTALLATION?: string;
	/** Secret: the app's private key, PKCS#8 in PEM (.keys/github-app.pem). */
	GITHUB_APP_KEY?: string;
	/** Secret: signs what the GitHub App sends to /github (.keys/github-webhook.key). */
	GITHUB_WEBHOOK_SECRET?: string;
	/** The routine that repairs (docs/runbooks/repair.md); a deploy writes its id. May be empty. */
	ROUTINE_ID?: string;
	/** Secret: that routine's own token (.keys/routine.key). */
	ROUTINE_TOKEN?: string;
	/** Grants and client registrations of MCP clients that sign in. */
	OAUTH_KV: KVNamespace;
	OAUTH_PROVIDER: OAuthHelpers;
	/** This Worker's public origin: the OAuth resource is its /mcp. */
	SELF_URL: string;
	/** Client registrations per caller address (wrangler.jsonc). */
	REGISTER_LIMIT: RateLimit;
	/** Tries at the key on the sign-in page, per caller address. */
	SIGNIN_LIMIT: RateLimit;
	[binding: string]: unknown;
}

export function libraries(env: Env): Library[] {
	try {
		return JSON.parse(env.LIBRARIES) as Library[];
	} catch {
		return [];
	}
}

export function core(env: Env, lib: Library): LibraryOps {
	return env[lib.binding] as LibraryOps;
}
