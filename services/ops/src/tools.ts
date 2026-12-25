import { CHECK_RUNBOOKS } from "@cdl/contracts";
import { starve } from "./evidence.ts";
import { configured, part, ticket } from "./github.ts";
import { again, DAILY_FIRES, end, propose } from "./repair.ts";
import { MAX_BYTES, MAX_FILES } from "./proposal.ts";
import {
	allowMerges,
	ENDINGS,
	isOn,
	mergesOn,
	tally,
	turn,
	type Ending,
} from "./repairs.ts";
import { isScanner } from "./relay.ts";
import { core, libraries, type Env, type Library } from "./env.ts";

/**
 * The ops MCP's tools (docs/observability.md, layer 4): each answers one
 * kind of question about the libraries, in their own terms. Reads only,
 * except run_check and take_backup, which are safe, idempotent, and run only
 * once the operator has said yes.
 */

/**
 * Who is asking: the operator, by the OPS_TOKEN key, or the fixer, by the
 * FIXER_TOKEN key, which opens the tools that read and nothing else.
 */
export type Caller = "operator" | "fixer";

export interface Tool {
	name: string;
	/** Present: the fixer's key opens it too. Absent: the operator's key only. */
	fixer?: true;
	description: string;
	/** What the fixer's `tools/list` says instead, where the operator's words name what it cannot use. */
	fixerDescription?: string;
	inputSchema: {
		type: "object";
		properties: Record<string, unknown>;
		required?: string[];
	};
	run(
		env: Env,
		args: Record<string, unknown>,
		caller: Caller,
	): Promise<unknown>;
}

/**
 * What every library's core writes (services/core/src/telemetry.ts, where
 * each column is said: index1 the library, blob1 the kind, blob2 the name,
 * blob3 the outcome, blob4 the surface, double2 ms, double3 the value,
 * double4 the weight). Nothing checks that the queries here agree with it.
 */
export const DATASET = 'events.analyticsEngine."cdl_events"';
const slug = {
	type: "string",
	description: "The library's slug, as the manifest names it",
};
const confirm = {
	type: "boolean",
	description:
		"true only after the operator has agreed. Without it, the tool says what it would do.",
};

function find(env: Env, name: unknown): Library {
	const lib = libraries(env).find((one) => one.slug === name);
	if (!lib)
		throw new Error(
			`No library "${String(name)}". Known: ${libraries(env)
				.map((one) => one.slug)
				.join(", ")}`,
		);
	return lib;
}

/** A library's state, or why it did not answer. */
async function state(env: Env, lib: Library) {
	try {
		return await core(env, lib).opsStatus();
	} catch (error) {
		return {
			library: lib.slug,
			ok: false,
			unreachable: error instanceof Error ? error.message : String(error),
		};
	}
}

async function sql<T = Record<string, unknown>>(
	env: Env,
	query: string,
	params: Record<string, string | number> = {},
): Promise<T[]> {
	if (!env.ANALYTICS_SQL)
		throw new Error("No Analytics SQL binding: counts are not available here.");
	const result = await env.ANALYTICS_SQL.query<T & Record<string, unknown>>({
		query,
		params,
	});
	return result.data;
}

const days = (value: unknown, fallback: number, most: number) =>
	Math.min(Math.max(Number(value) || fallback, 1), most);

/**
 * Which runbook an alert or a failing check is for. A check's page is the
 * one core names for it (CHECK_RUNBOOKS in @cdl/contracts); the rules below
 * are for what is not a check: a job, a certificate.
 */
export function runbookFor(text: string): string {
	for (const [name, page] of Object.entries(CHECK_RUNBOOKS))
		if (text.includes(name)) return page;
	const rules: [RegExp, string][] = [
		[/job\.(missed|failed)/, "job-missed"],
		[/certificate|ssl/i, "certificate"],
	];
	const page = rules.find(([pattern]) => pattern.test(text))?.[1];
	return `docs/runbooks/${page ?? "new-failure"}.md`;
}

/**
 * The fix prompt of docs/runbooks/README.md, filled from the evidence. A test
 * keeps the steps here and there the same (scripts/test/agreements.test.mjs).
 */
export function fixPrompt(fields: {
	alert: string;
	slug: string;
	time: string;
	evidence: string;
	runbook: string;
}): string {
	return [
		`Alert ${fields.alert} fired for library ${fields.slug} at ${fields.time}.`,
		`Evidence: ${fields.evidence}.`,
		`Runbook: ${fields.runbook} (read its "Fix prompt notes" and add them after step 1).`,
		"",
		"1. Reproduce from the evidence before changing anything. Pull the library's database with",
		`   \`npm run db:pull -- core --library ${fields.slug}\` if the data matters, and write a failing test`,
		"   (vitest in workerd, against the migrated D1) that shows the fault.",
		"2. Fix at the narrowest layer. Do not widen scope.",
		"3. If the fault was a silent wrong outcome, add or tighten a check in services/core/src/checks.ts",
		"   so it is caught next time.",
		"4. Run npm run typecheck, npm t and npm run format.",
		"5. Open a draft PR that names the alert's id, and nothing else of the evidence: the repository is public. Do not deploy.",
		"If the evidence does not point to a cause, stop and say so. Do not guess a fix.",
	].join("\n");
}

export const TOOLS: Tool[] = [
	{
		name: "fleet_status",
		fixer: true,
		description:
			"Every library at a glance: whether it works, failing parts, late jobs, failing checks, overdue queues and this week's alerts. Start here for 'is anything wrong?'.",
		inputSchema: { type: "object", properties: {} },
		async run(env, _args, caller) {
			const week = Math.floor(Date.now() / 1000) - 7 * 86_400;
			const { results: alerts } = await env.DB.prepare(
				"SELECT library, COUNT(*) AS n FROM alerts WHERE received_at > ? GROUP BY library",
			)
				.bind(week)
				.all<{ library: string | null; n: number }>();
			return Promise.all(
				libraries(env).map(async (lib) => {
					const now = await state(env, lib);
					if (!("checks" in now)) return now;
					return {
						library: lib.slug,
						// The fixer reads in public-safe terms: no library's address.
						...(caller === "fixer" ? {} : { host: lib.host }),
						ok: now.ok,
						failingParts: Object.entries(now.parts)
							.filter(([, part]) => part !== "ok")
							.map(([part]) => part),
						lateJobs: now.late,
						failingChecks: now.checks
							.filter((check) => check.failing_since !== null)
							.map((check) => ({
								check: check.name,
								value: check.value,
								severity: check.severity,
								since: check.failing_since,
							})),
						overdue: {
							emails: now.queues.emailsOverdue,
							notices: now.queues.noticesOverdue,
						},
						alertsThisWeek:
							alerts.find((row) => row.library === lib.slug)?.n ?? 0,
					};
				}),
			);
		},
	},
	{
		name: "library_health",
		fixer: true,
		description:
			"One library in depth: its parts, every check and job, its delivery queues, and its last day of requests (counts by outcome, slowest routes).",
		inputSchema: {
			type: "object",
			properties: { slug },
			required: ["slug"],
		},
		async run(env, args) {
			const lib = find(env, args.slug);
			const now = await state(env, lib);
			const traffic = await sql(
				env,
				`SELECT blob3 AS outcome, SUM(double4) AS requests
				   FROM ${DATASET}
				  WHERE index1 = $slug AND blob1 = 'request'
				    AND timestamp > NOW() - INTERVAL '1' DAY
				  GROUP BY outcome`,
				{ slug: lib.slug },
			).catch((error: Error) => ({ unavailable: error.message }));
			const slowest = await sql(
				env,
				`SELECT blob2 AS route, SUM(double2 * double4) / SUM(double4) AS avg_ms, APPROX_MAX(double2) AS max_ms
				   FROM ${DATASET}
				  WHERE index1 = $slug AND blob1 = 'request'
				    AND timestamp > NOW() - INTERVAL '1' DAY
				  GROUP BY route`,
				{ slug: lib.slug },
			)
				// Analytics SQL orders by nothing a query names: sort here.
				.then((rows) =>
					rows.sort((a, b) => Number(b.avg_ms) - Number(a.avg_ms)).slice(0, 5),
				)
				.catch((error: Error) => ({ unavailable: error.message }));
			return { ...now, lastDay: { traffic, slowest } };
		},
	},
	{
		name: "list_alerts",
		description:
			"The alerts Cloudflare sent (failing Workers, certificates), newest first.",
		inputSchema: {
			type: "object",
			properties: {
				days: { type: "number", description: "How far back; default 7" },
				slug: { ...slug, description: "Only this library's" },
			},
		},
		async run(env, args) {
			const since =
				Math.floor(Date.now() / 1000) - days(args.days, 7, 90) * 86_400;
			const { results } = await env.DB.prepare(
				`SELECT id, received_at, library, name, alert_type, substr(text, 1, 300) AS text
				   FROM alerts WHERE received_at > ? AND (? IS NULL OR library = ?)
				  ORDER BY received_at DESC LIMIT 100`,
			)
				.bind(since, args.slug ?? null, args.slug ?? null)
				.all();
			return results;
		},
	},
	{
		name: "explain_alert",
		fixer: true,
		description:
			"One alert: what Cloudflare said, the library's failing checks and late jobs now, the runbook to read, and a fix prompt for Claude Code filled with the evidence.",
		fixerDescription:
			"One alert: what failed and where, with a stranger's words cut; the library's failing checks and late jobs now; the runbook to read. The id is in the text you were started with.",
		inputSchema: {
			type: "object",
			properties: { id: { type: "string", description: "The alert's id" } },
			required: ["id"],
		},
		async run(env, args, caller) {
			const alert = await env.DB.prepare("SELECT * FROM alerts WHERE id = ?")
				.bind(String(args.id))
				.first<{
					id: string;
					received_at: number;
					library: string | null;
					name: string;
					text: string;
				}>();
			if (!alert) throw new Error(`No alert ${String(args.id)}`);
			const lib = libraries(env).find((one) => one.slug === alert.library);
			const now = lib ? await state(env, lib) : null;
			const failing =
				now && "checks" in now
					? now.checks
							.filter((check) => check.failing_since !== null)
							.map((check) => `${check.name} = ${check.value}`)
					: [];
			if (caller === "fixer") {
				// A stranger can shape an alert's words: the fixer reads them starved,
				// and the runbook it is sent to is chosen from those and the checks.
				// A Worker is named only when it is known: exactly a library's slug
				// in today's manifest and a part (hidden as an alias later), or a
				// shared `cdl-<part>`.
				const all = libraries(env);
				const text = starve(alert.text, (worker) => {
					const kind = part(`(${worker})`);
					return kind &&
						(worker === `cdl-${kind}` ||
							all.some((one) => worker === `${one.slug}-${kind}`))
						? worker
						: kind
							? `library-gone-${kind}`
							: "library-gone";
				});
				const runbook = runbookFor(`${text} ${failing.join(" ")}`);
				return {
					alert: {
						id: alert.id,
						received_at: alert.received_at,
						library: alert.library,
						name: text.split("\n")[0],
						text,
					},
					now,
					runbook,
				};
			}
			const runbook = runbookFor(`${alert.text} ${failing.join(" ")}`);
			const evidence = [
				alert.text.slice(0, 500),
				...failing.map((line) => `check ${line}`),
				...(now && "late" in now
					? now.late.map((job) => `job ${job} late`)
					: []),
			].join("; ");
			return {
				alert,
				now,
				runbook,
				fixPrompt: fixPrompt({
					alert: alert.name,
					slug: alert.library ?? "(shared)",
					time: new Date(alert.received_at * 1000).toISOString(),
					evidence,
					runbook,
				}),
			};
		},
	},
	{
		name: "job_runs",
		fixer: true,
		description:
			"A library's scheduled job runs: 'did every backup run this week?'. Daily jobs' runs and every failure are kept 30 days.",
		inputSchema: {
			type: "object",
			properties: {
				slug,
				job: {
					type: "string",
					description:
						"backup, reminders, snapshot, checks, emails, held-notices, webhooks, revoke-consents, rehost-covers; none for all",
				},
				days: { type: "number", description: "Default 7" },
			},
			required: ["slug"],
		},
		run: (env, args) =>
			core(env, find(env, args.slug)).opsJobRuns(
				typeof args.job === "string" ? args.job : null,
				days(args.days, 7, 30),
			),
	},
	{
		name: "delivery_trace",
		description:
			"Why did somebody not hear about a loan? One loan's path from its events to the held notice and webhooks: ids, kinds, times and statuses, never a person.",
		inputSchema: {
			type: "object",
			properties: {
				slug,
				loan_id: { type: "string", description: "The loan's id" },
			},
			required: ["slug", "loan_id"],
		},
		async run(env, args) {
			const trace = await core(env, find(env, args.slug)).opsDeliveryTrace(
				String(args.loan_id),
			);
			return trace ?? { found: false };
		},
	},
	{
		name: "query_events",
		description: `Read-only SQL over ${DATASET} (every library's counts). Columns: index1 library, blob1 kind (request, domain, check, job, snapshot), blob2 name, blob3 outcome, blob4 surface, double2 ms, double3 value, double4 weight; count with SUM(double4), never COUNT(). Every query needs a time range (WHERE timestamp > NOW() - INTERVAL '1' DAY), and may not ORDER BY when it names columns with AS. At most 1000 rows.`,
		inputSchema: {
			type: "object",
			properties: { sql: { type: "string" } },
			required: ["sql"],
		},
		async run(env, args) {
			const query = String(args.sql).trim().replace(/;\s*$/, "");
			if (!/^select\b/i.test(query) || query.includes(";"))
				throw new Error("One SELECT statement only.");
			const tables = [...query.matchAll(/\bfrom\s+([^\s,()]+)/gi)].map(
				(match) => match[1],
			);
			if (tables.some((table) => table !== DATASET))
				throw new Error(`Only ${DATASET} may be read.`);
			const limited = /\blimit\s+\d+\s*$/i.test(query)
				? query
				: `${query} LIMIT 1000`;
			return sql(env, limited);
		},
	},
	{
		name: "library_trends",
		fixer: true,
		description:
			"The light business view, week by week, from the exact daily snapshot: members, active members, items, loans, requests and how many were agreed, owners' answer time, invites, asks.",
		inputSchema: {
			type: "object",
			properties: {
				slug: { ...slug, description: "One library; none for all" },
				weeks: { type: "number", description: "Default 8" },
			},
		},
		run: (env, args) =>
			sql<{ library: string; week: string; metric: string }>(
				env,
				`SELECT index1 AS library, toStartOfInterval(timestamp, INTERVAL '7' DAY) AS week,
				        blob2 AS metric, APPROX_MAX(double3) AS value
				   FROM ${DATASET}
				  WHERE blob1 = 'snapshot' AND timestamp > NOW() - INTERVAL '${days(args.weeks, 8, 13) * 7}' DAY
				    ${typeof args.slug === "string" ? "AND index1 = $slug" : ""}
				  GROUP BY library, week, metric`,
				typeof args.slug === "string" ? { slug: args.slug } : {},
			).then((rows) =>
				rows.sort(
					(a, b) =>
						a.library.localeCompare(b.library) ||
						String(a.week).localeCompare(String(b.week)) ||
						a.metric.localeCompare(b.metric),
				),
			),
	},
	{
		name: "compare_libraries",
		fixer: true,
		description:
			"Which library is growing or slowing: one snapshot metric for every library, this week against the first week of the span.",
		inputSchema: {
			type: "object",
			properties: {
				metric: {
					type: "string",
					description:
						"members, members_active_7d, members_active_30d, items, items_lendable, items_on_loan, loans_overdue, requests_7d, requests_agreed_7d, answer_median_s, invites_7d, joins_7d, joins_by_shared_link_7d, asks_7d, asks_taken_7d",
				},
				weeks: { type: "number", description: "Default 4" },
			},
			required: ["metric"],
		},
		async run(env, args) {
			if (!/^[a-z0-9_]+$/.test(String(args.metric)))
				throw new Error("No such metric.");
			const span = days(args.weeks, 4, 13) * 7;
			const rows = await sql<{ library: string; first: number; last: number }>(
				env,
				`SELECT index1 AS library,
				        argMin(double3, timestamp) AS first, argMax(double3, timestamp) AS last
				   FROM ${DATASET}
				  WHERE blob1 = 'snapshot' AND blob2 = $metric
				    AND timestamp > NOW() - INTERVAL '${span}' DAY
				  GROUP BY library`,
				{ metric: String(args.metric) },
			);
			return rows
				.map((row) => ({ ...row, change: row.last - row.first }))
				.sort((a, b) => b.last - a.last);
		},
	},
	{
		name: "recent_deploys",
		fixer: true,
		description:
			"When each library's core was last deployed, so 'it broke after Tuesday's release' can be checked against when failures began.",
		inputSchema: { type: "object", properties: {} },
		run: (env) =>
			Promise.all(
				libraries(env).map(async (lib) => {
					const now = await state(env, lib);
					return {
						library: lib.slug,
						deployedAt:
							"deployedAt" in now && now.deployedAt
								? new Date(now.deployedAt).toISOString()
								: null,
					};
				}),
			),
	},
	{
		name: "sampling_status",
		fixer: true,
		description:
			"How much is kept: each library's configured rates per Worker, and its points per day in cdl_events by kind, with the share kept in full (weight 1).",
		inputSchema: { type: "object", properties: {} },
		async run(env) {
			const volume = await sql(
				env,
				`SELECT index1 AS library, blob1 AS kind,
				        SUM(double4) / 7 AS per_day,
				        SUM(CASE WHEN double4 = 1 THEN 1 ELSE 0 END) / SUM(1) AS share_in_full
				   FROM ${DATASET}
				  WHERE timestamp > NOW() - INTERVAL '7' DAY
				  GROUP BY library, kind`,
			).catch((error: Error) => ({ unavailable: error.message }));
			return {
				rates: libraries(env).map((lib) => ({
					library: lib.slug,
					sampling: lib.sampling,
				})),
				volume,
			};
		},
	},
	{
		name: "run_check",
		description:
			"Run a library's checks now (one, or all) and keep the result. Safe and idempotent. Ask the operator first; call with confirm: true once they agree.",
		inputSchema: {
			type: "object",
			properties: {
				slug,
				check: { type: "string", description: "One check; none for all" },
				confirm,
			},
			required: ["slug"],
		},
		async run(env, args) {
			const lib = find(env, args.slug);
			const which = typeof args.check === "string" ? args.check : undefined;
			if (args.confirm !== true)
				return {
					wouldRun: `${which ?? "every check"} on ${lib.slug}`,
					ask: "Ask the operator, then call again with confirm: true.",
				};
			return core(env, lib).opsRunCheck(which);
		},
	},
	{
		name: "take_backup",
		description:
			"Take a library's database snapshot now, into its backups bucket. Safe; it is kept beside the nightly snapshot (d1/<date>T<time>.sql) and never replaces it. Ask the operator first; call with confirm: true once they agree.",
		inputSchema: {
			type: "object",
			properties: { slug, confirm },
			required: ["slug"],
		},
		async run(env, args) {
			const lib = find(env, args.slug);
			if (args.confirm !== true)
				return {
					wouldRun: `a snapshot of ${lib.slug} now`,
					ask: "Ask the operator, then call again with confirm: true.",
				};
			return (await core(env, lib).opsTakeBackup()) ?? { failed: true };
		},
	},
	{
		name: "propose_repair",
		fixer: true,
		description: `Propose the fix of a repair: the ops Worker opens the pull request for you, since your session holds no GitHub credential. Give a title that says what changes, a plain account of the fault and the fix, and every file that changes as its whole new text (null deletes it). Only .ts and .tsx files under services/*/src, packages/*/src, apps/web/app, apps/web/lib and the specs of apps/web/e2e, and nothing of services/ops; at most ${MAX_FILES} files and ${MAX_BYTES / 1000} kB together. A fix that needs anything else is for a person: end with repair_outcome, person_needed, and say what. No "@" and no "Closes" in the words. Call it once, last, after the tests pass; it ends the repair, so do not call repair_outcome after it. Never put a library's name, a host, a production id or the failure's own words in any of it: it is public.`,
		inputSchema: {
			type: "object",
			properties: {
				repair: { type: "string", description: "The repair id you were given" },
				title: {
					type: "string",
					description: "One line, 120 letters at most: what changes",
				},
				body: {
					type: "string",
					description:
						'The fault and the fix, in plain words, 4000 letters at most. Not "Closes" or "Fixes": a person closes the issue.',
				},
				files: {
					type: "array",
					description: "Every file that changes",
					items: {
						type: "object",
						properties: {
							path: {
								type: "string",
								description:
									"From the repository's root, e.g. services/core/src/x.ts",
							},
							content: {
								type: ["string", "null"],
								description: "The file's whole new text, or null to delete it",
							},
						},
						required: ["path", "content"],
					},
				},
			},
			required: ["repair", "title", "body", "files"],
		},
		async run(env, args) {
			if (typeof args.repair !== "string") throw new Error("Say the repair.");
			return propose(
				env,
				{
					id: args.repair,
					title: args.title,
					body: args.body,
					files: args.files,
				},
				Math.floor(Date.now() / 1000),
			);
		},
	},
	{
		name: "repair_outcome",
		fixer: true,
		description:
			"Say how a repair session ended without a fix: nothing in the code to fix, or a person needed, with a note saying why. (A fix is proposed with propose_repair, which ends the repair itself. A session that opened its own pull request names it here, as pull_request with its number.) Call it once, last. The repair id is the one in your instructions.",
		inputSchema: {
			type: "object",
			properties: {
				repair: { type: "string", description: "The repair id you were given" },
				outcome: {
					type: "string",
					enum: ENDINGS,
					description: "pull_request, nothing_to_fix or person_needed",
				},
				pull: {
					type: "integer",
					description: "The pull request's number, for pull_request",
				},
				note: {
					type: "string",
					description:
						"For nothing_to_fix and person_needed: why, in plain words, 1000 letters at most. It is written on the public issue: no library's name, host, production id or word of the failure.",
				},
			},
			required: ["repair", "outcome"],
		},
		async run(env, args) {
			if (
				typeof args.repair !== "string" ||
				!ENDINGS.includes(args.outcome as Ending)
			)
				throw new Error("Say the repair, and how it ended.");
			return end(
				env,
				{
					id: args.repair,
					ending: args.outcome as Ending,
					...(typeof args.pull === "number" ? { pull: args.pull } : {}),
					...(args.note === undefined ? {} : { note: args.note }),
				},
				Math.floor(Date.now() / 1000),
			);
		},
	},
	{
		name: "set_repairs",
		description:
			"Turn the repair loop on or off: while on, a failure that becomes a GitHub issue starts a private session that looks for its cause and proposes a fix in a pull request. It runs with nobody watching. Whether the rules may merge that pull request is set_merges. Ask the operator first; call with confirm: true once they agree.",
		inputSchema: {
			type: "object",
			properties: {
				on: { type: "boolean", description: "true to turn repairs on" },
				confirm,
			},
			required: ["on"],
		},
		async run(env, args) {
			if (typeof args.on !== "boolean")
				throw new Error("Say on: true or false.");
			if (args.confirm !== true)
				return {
					wouldRun: `turn repairs ${args.on ? "on" : "off"}`,
					ask: "Ask the operator, then call again with confirm: true.",
				};
			await turn(env, args.on);
			return { repairs: args.on ? "on" : "off" };
		},
	},
	{
		name: "set_merges",
		description:
			"Let the rules merge a repair's pull request, or stop them: while on, the ops Worker merges one when every rule of its gate holds, and a merge goes to the staging library. While off, a repair's pull request waits for a person. Apart from set_repairs. Ask the operator first; call with confirm: true once they agree.",
		inputSchema: {
			type: "object",
			properties: {
				on: { type: "boolean", description: "true to let the rules merge" },
				confirm,
			},
			required: ["on"],
		},
		async run(env, args) {
			if (typeof args.on !== "boolean")
				throw new Error("Say on: true or false.");
			if (args.confirm !== true)
				return {
					wouldRun: `turn merging by the rules ${args.on ? "on" : "off"}`,
					ask: "Ask the operator, then call again with confirm: true.",
				};
			await allowMerges(env, args.on);
			return { merges: args.on ? "on" : "off" };
		},
	},
	{
		name: "repair_status",
		description:
			"How the repair loop stands: whether repairs are on (set_repairs), whether the rules may merge (set_merges), whether the routine and the GitHub App are set up, how many repairs started in the last day against the most allowed, and how many repairs are in each state. Counts only; changes nothing.",
		inputSchema: { type: "object", properties: {} },
		async run(env) {
			const { started, byState } = await tally(
				env,
				Math.floor(Date.now() / 1000) - 86_400,
			);
			return {
				repairs: (await isOn(env)) ? "on" : "off",
				merges: (await mergesOn(env)) ? "on" : "off",
				routine: env.ROUTINE_ID && env.ROUTINE_TOKEN ? "set up" : "not set up",
				github: configured(env) ? "set up" : "not set up",
				startedInADay: started,
				mostInADay: DAILY_FIRES,
				byState,
			};
		},
	},
	{
		name: "repair_alert",
		description:
			"Start a repair for one alert by hand, whatever the switch says: it makes or finds the alert's GitHub issue, replaces any earlier repair of that failure, and starts a session. Only an Issue alert that is not a scanner's. Ask the operator first; call with confirm: true once they agree.",
		inputSchema: {
			type: "object",
			properties: {
				id: { type: "string", description: "The alert's id (list_alerts)" },
				confirm,
			},
			required: ["id"],
		},
		async run(env, args) {
			const alert = await env.DB.prepare(
				"SELECT id, name, text, alert_type FROM alerts WHERE id = ?",
			)
				.bind(String(args.id))
				.first<{
					id: string;
					name: string;
					text: string;
					alert_type: string | null;
				}>();
			if (
				!alert ||
				alert.alert_type !== "workers_observability_real_time_issue" ||
				isScanner(alert.name)
			)
				throw new Error("That is not an alert a repair can start from.");
			if (part(alert.name) === "ops")
				throw new Error(
					"A failure of the ops Worker is not repaired by itself.",
				);
			if (!configured(env)) throw new Error("No GitHub App is set up.");
			if (!env.ROUTINE_ID || !env.ROUTINE_TOKEN)
				throw new Error("No routine is set up.");
			if (args.confirm !== true)
				return {
					wouldRun: `a repair of alert ${alert.id}, on its GitHub issue`,
					ask: "Ask the operator, then call again with confirm: true.",
				};
			const now = Math.floor(Date.now() / 1000);
			const made = await ticket(env, alert, now, false);
			if (!made) throw new Error("No GitHub App is set up.");
			const outcome = await again(
				env,
				{ issue: made.issue, key: made.key, alert: alert.id },
				now,
			);
			return { issue: made.issue, outcome };
		},
	},
];
