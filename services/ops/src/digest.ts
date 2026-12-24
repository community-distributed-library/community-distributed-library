import { core, libraries, type Env } from "./env.ts";
import { admins, isScanner, mailEach } from "./relay.ts";
import { DATASET } from "./tools.ts";

/**
 * The Monday email (docs/observability.md, layer 3): for each library,
 * what is failing now, the week's alerts, and the week's numbers, to every
 * admin of every library; and how many repairs have waited a day for the
 * merge gate. A quiet week says so in one line. Counts only.
 */
export async function digest(env: Env, at = Date.now()): Promise<string> {
	const week = Math.floor(at / 1000) - 7 * 86_400;
	const { results: rows } = await env.DB.prepare(
		"SELECT library, name, COUNT(*) AS n FROM alerts WHERE received_at > ? GROUP BY library, name",
	)
		.bind(week)
		.all<{ library: string | null; name: string; n: number }>();
	// Bots probing for weak spots: one count, not a line each.
	const probes = rows
		.filter((one) => isScanner(one.name))
		.reduce((sum, one) => sum + one.n, 0);
	const alerts = rows.filter((one) => !isScanner(one.name));
	const sections: string[] = [];
	let quiet = true;
	for (const lib of libraries(env)) {
		const lines: string[] = [];
		try {
			const now = await core(env, lib).opsStatus();
			for (const [part, state] of Object.entries(now.parts))
				if (state !== "ok") lines.push(`- ${part} is ${state}`);
			for (const job of now.late) lines.push(`- the ${job} job is late`);
			for (const check of now.checks.filter((one) => one.value > 0))
				lines.push(`- ${check.name} = ${check.value} (${check.severity})`);
		} catch {
			lines.push("- did not answer");
		}
		for (const alert of alerts.filter((one) => one.library === lib.slug))
			lines.push(`- alert: ${alert.name} (${alert.n} times)`);
		if (lines.length) quiet = false;
		const numbers = await weekNumbers(env, lib.slug);
		sections.push(
			[
				`${lib.slug} (https://${lib.host})`,
				...(lines.length ? lines : ["- nothing to look at"]),
				...(numbers ? [`  ${numbers}`] : []),
			].join("\n"),
		);
	}
	const shared = alerts.filter((one) => !one.library);
	if (shared.length) {
		quiet = false;
		sections.push(
			[
				"Shared Workers and certificates",
				...shared.map((alert) => `- alert: ${alert.name} (${alert.n} times)`),
			].join("\n"),
		);
	}
	// A repair the gate has not decided for a day: a check that never came,
	// a verdict that does not count, or GitHub not answering. A count only.
	const stale = await env.DB.prepare(
		"SELECT COUNT(*) AS n FROM repairs WHERE state = 'proposed' AND changed_at < ?",
	)
		.bind(Math.floor(at / 1000) - 86_400)
		.first<{ n: number }>();
	const waiting = Number(stale?.n ?? 0);
	if (waiting) {
		quiet = false;
		sections.push(
			waiting === 1
				? "1 repair was proposed more than a day ago and is still waiting for the merge gate: see docs/runbooks/repair.md."
				: `${waiting} repairs were proposed more than a day ago and are still waiting for the merge gate: see docs/runbooks/repair.md.`,
		);
	}
	if (probes)
		sections.push(
			`Bots probed for weak spots ${probes} times (Cloudflare's "Potential vulnerability scan" Issues): nothing to do.`,
		);
	return [
		quiet
			? "Nothing to report this week: every library works, and no alert fired."
			: "This week in the libraries:",
		"",
		sections.join("\n\n"),
		"",
		"Ask the ops MCP (fleet_status, explain_alert) for more; each runbook is in docs/runbooks/.",
	].join("\n");
}

/** The latest snapshot's numbers, in one line. */
async function weekNumbers(env: Env, slug: string): Promise<string | null> {
	if (!env.ANALYTICS_SQL) return null;
	try {
		const { data } = await env.ANALYTICS_SQL.query<{
			metric: string;
			value: number;
		}>({
			query: `SELECT blob2 AS metric, argMax(double3, timestamp) AS value
			          FROM ${DATASET}
			         WHERE blob1 = 'snapshot' AND index1 = $slug
			           AND timestamp > NOW() - INTERVAL '2' DAY
			         GROUP BY metric`,
			params: { slug },
		});
		const get = (name: string) =>
			data.find((row) => row.metric === name)?.value ?? 0;
		const joins = get("joins_7d");
		const shared = get("joins_by_shared_link_7d");
		const joined = joins
			? `${joins} joined this week${shared ? `, ${shared} of them by a shared link` : ""}; `
			: "";
		return `${get("members")} members (${joined}${get("members_active_7d")} active), ${get("items")} items, ${get("requests_7d")} requests (${get("requests_agreed_7d")} agreed), ${get("loans_overdue")} overdue`;
	} catch {
		return null;
	}
}

/** Sends the digest to every admin of every library, once each. */
export async function sendDigest(env: Env): Promise<number> {
	if (!env.EMAIL || !env.FROM_ADDRESS) return 0;
	return mailEach(
		env,
		await admins(env, null),
		{ subject: "The libraries this week", text: await digest(env) },
		"digest.not_sent",
	);
}
