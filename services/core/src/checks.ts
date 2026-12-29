import { isCode } from "@cdl/languages/codes";
import { CHECK_RUNBOOKS, log, type CheckName } from "@cdl/contracts";
import type { Env } from "./env.ts";
import { tallied } from "./tallies.ts";
import { record } from "./telemetry.ts";

/**
 * Whether the library is quietly wrong (docs/observability.md, 1.4):
 * each check is one count that should be 0. They run every 15 minutes from
 * the every-minute cron, and each result is kept in check_results.
 *
 * A failing `critical` check logs an error, which Workers Issues turns into
 * an alert to the library's admins (one Issue per check). `warn` and `info`
 * ones are logged and kept for the weekly digest and the ops tools.
 *
 * When a bug is found that a check could have caught, add the check with the
 * fix. Every query must be index-backed: they run 96 times a day.
 */
export type Severity = "critical" | "warn" | "info";

export interface Check {
	/** Its runbook is listed beside the name in @cdl/contracts (checks.ts). */
	name: CheckName;
	severity: Severity;
	/** Fail only when the previous run failed too: a queue may be busy once. */
	twice?: boolean;
	/**
	 * What should happen, and for whom: one sentence with "should", never
	 * what went wrong. A failure reads as that not happening (the runbook
	 * says more).
	 */
	means: string;
	count(env: Env, at: number): Promise<number>;
}

const MINUTE = 60;
const DAY = 86_400;
/** How long a member's report may wait for a moderator's first word. */
export const UNANSWERED_REPORT_DAYS = 7;

const count = async (
	env: Env,
	sql: string,
	...values: unknown[]
): Promise<number> =>
	(
		await env.DB.prepare(sql)
			.bind(...values)
			.first<{ n: number }>()
	)?.n ?? 0;

export const CHECKS: Check[] = [
	{
		name: "sign_in_mail_failing",
		severity: "critical",
		means: "A member who asks to sign in should get the email.",
		count: (env) => tallied(env, "sign_in_mail_failed", 1),
	},
	{
		name: "emails_stuck",
		severity: "critical",
		twice: true,
		means: "A follow-up email should go to its member when it is due.",
		count: (env, at) =>
			count(
				env,
				"SELECT COUNT(*) AS n FROM pending_emails WHERE send_after < ?",
				at - 15 * MINUTE,
			),
	},
	{
		name: "held_notices_stuck",
		severity: "critical",
		twice: true,
		means: "An owner should hear about a request for their item.",
		count: (env, at) =>
			count(
				env,
				"SELECT COUNT(*) AS n FROM held_notices WHERE send_at < ?",
				at - 10 * MINUTE,
			),
	},
	{
		name: "backup_missing",
		severity: "critical",
		means:
			"Last night's snapshot of the database should be in the backups bucket.",
		count: async (env, at) => {
			// A library that opted out has no bucket and no snapshot to miss.
			if (!env.BACKUPS) return 0;
			// The snapshot runs at 03:20 UTC; before 04:00 yesterday's will do.
			const day = (offset: number) =>
				new Date((at - offset) * 1000).toISOString().slice(0, 10);
			const hour = new Date(at * 1000).getUTCHours();
			const days = hour < 4 ? [day(0), day(DAY)] : [day(0)];
			// Tonight's, or one taken on demand that day (d1/<day>T<time>.sql).
			for (const name of days) {
				const found = await env.BACKUPS.list({
					prefix: `d1/${name}`,
					limit: 1,
				});
				if (found.objects.length) return 0;
			}
			// A library opened today has had no night yet.
			const opened = await count(
				env,
				"SELECT COALESCE(MIN(created_at), 0) AS n FROM communities",
			);
			return at - opened < DAY ? 0 : 1;
		},
	},
	{
		name: "emails_given_up",
		severity: "warn",
		means: "An email to a member should go within its five tries.",
		count: (env) => tallied(env, "email_given_up", 24),
	},
	{
		name: "webhooks_failing",
		severity: "warn",
		means: "An event should reach each webhook that asked for it.",
		count: (env, at) =>
			count(
				env,
				"SELECT COUNT(*) AS n FROM webhook_deliveries WHERE status = 'failed' AND created_at > ?",
				at - DAY,
			),
	},
	{
		name: "copy_loan_mismatch",
		severity: "warn",
		means: "A copy should be marked on loan while it is lent, and only then.",
		count: (env) =>
			count(
				env,
				`SELECT
				   (SELECT COUNT(*) FROM copies c
				     WHERE c.state = 'on_loan' AND c.quantity = 1
				       AND NOT EXISTS (SELECT 1 FROM loans l
				                        WHERE l.copy_id = c.id AND l.status = 'active'))
				 + (SELECT COUNT(*) FROM loans l JOIN copies c ON c.id = l.copy_id
				     WHERE l.status = 'active' AND l.of_set = 0
				       AND c.quantity = 1 AND c.state = 'shelved') AS n`,
			),
	},
	{
		name: "loan_no_handoff",
		severity: "warn",
		means:
			"A loan that was agreed should have a handover proposed within two weeks.",
		count: (env, at) =>
			count(
				env,
				`SELECT COUNT(*) AS n FROM loans l
				  WHERE l.status = 'accepted' AND l.decided_at < ?
				    AND NOT EXISTS (SELECT 1 FROM handoffs h WHERE h.loan_id = l.id)`,
				at - 14 * DAY,
			),
	},
	{
		name: "tokens_abandoned",
		severity: "warn",
		means: "An assistant connection that nobody collected should be revoked.",
		count: (env, at) =>
			count(
				env,
				`SELECT COUNT(*) AS n FROM consent_codes cc
				   JOIN access_tokens t ON t.id = cc.token_id
				  WHERE cc.used_at IS NULL AND cc.expires_at < ?
				    AND t.revoked_at IS NULL AND t.last_used_at IS NULL`,
				at - 2 * DAY,
			),
	},
	{
		name: "covers_external",
		severity: "warn",
		means: "An item's cover should be kept in the library's own store.",
		count: (env, at) =>
			count(
				env,
				`SELECT COUNT(*) AS n FROM editions
				  WHERE cover_tried_at IS NULL AND cover_url IS NOT NULL
				    AND created_at < ?1
				    -- A prefix, not LIKE: D1 refuses a LIKE pattern over 50 bytes.
				    AND substr(cover_url, 1, length(?2)) != ?2`,
				at - 2 * DAY,
				`${env.COVERS_PUBLIC_URL.replace(/\/$/, "")}/`,
			),
	},
	{
		name: "gift_unfinished",
		severity: "critical",
		means:
			"A gift that was handed over should belong to its new owner, with the loan closed.",
		// The hand-over tries once and the daily sweep retries: two days is both failing.
		count: (env, at) =>
			count(
				env,
				"SELECT COUNT(*) AS n FROM loans WHERE status = 'active' AND give = 1 AND started_at < ?",
				at - 2 * DAY,
			),
	},
	{
		name: "gift_not_back",
		severity: "warn",
		means:
			"A given item should be back on the library shelf once its date has passed.",
		// The daily pass flips it on the day; two days late means it did not.
		count: (env, at) =>
			count(
				env,
				"SELECT COUNT(*) AS n FROM copies WHERE paused_until IS NOT NULL AND paused_until < ? AND state != 'retired'",
				at - 2 * DAY,
			),
	},
	{
		name: "languages_not_built",
		severity: "warn",
		means:
			"Members should be offered every language their library chose, and it should open in one of them.",
		// Pages and emails settle on what is built (packages/languages), so
		// nothing fails: members are quietly offered less than the admin chose.
		count: async (env) => {
			const row = await env.DB.prepare(
				"SELECT languages_offered, language_default FROM communities LIMIT 1",
			).first<{ languages_offered: string; language_default: string }>();
			if (!row) return 0;
			const chosen = row.languages_offered.split(",");
			const unbuilt = chosen.filter((code) => !isCode(code)).length;
			return unbuilt || !chosen.includes(row.language_default) ? 1 : 0;
		},
	},
	{
		name: "tag_label_missing",
		severity: "warn",
		means:
			"Every tag and tag group should have a label that can be read, and a rename should reach every reader.",
		// A page shows the old columns then (tag-labels.ts), so nothing is
		// blank: but a rename did not reach every reader. CASE, so that nothing
		// asks a broken value for its parts.
		count: (env) =>
			count(
				env,
				`SELECT ${["tags", "tag_namespaces"]
					.map(
						(table) => `(SELECT count(*) FROM ${table} WHERE CASE
				   WHEN labels IS NULL OR NOT json_valid(labels) THEN 1
				   WHEN json_type(labels) != 'object' THEN 1
				   WHEN NOT EXISTS (SELECT 1 FROM json_each(labels) WHERE type = 'text' AND value != '') THEN 1
				   WHEN json_extract(labels, '$.en') IS NOT NULL AND json_extract(labels, '$.en') != label_en THEN 1
				   WHEN json_extract(labels, '$.he') IS NOT NULL AND json_extract(labels, '$.he') != label_he THEN 1
				   ELSE 0 END = 1)`,
					)
					.join(" + ")} AS n`,
			),
	},
	{
		name: "invite_join_untold",
		severity: "warn",
		means:
			"A member whose one-person invite was used should be told that their neighbour joined.",
		// Telling keeps a notice first (notify.ts), so a join with none near it
		// means core never tried. Whether it then arrived is for emails_stuck
		// and emails_given_up. A link made for many tells nobody.
		count: (env, at) =>
			count(
				env,
				`SELECT count(*) AS n FROM members m
				   JOIN invites i ON i.id = m.invited_via
				   JOIN members b ON b.id = i.created_by
				  WHERE i.max_uses = 1 AND b.deactivated_at IS NULL
				    AND m.created_at BETWEEN ?1 AND ?2
				    AND NOT EXISTS (
				      SELECT 1 FROM notices n
				       WHERE n.member_id = i.created_by AND n.kind = 'invite_joined'
				         AND n.created_at BETWEEN m.created_at - 60 AND m.created_at + 900)`,
				at - DAY,
				at - 15 * 60,
			),
	},
	{
		name: "reports_unanswered",
		severity: "warn",
		means:
			"A member who writes to the moderators should have an answer within a week.",
		// A report is a request for a person. Closing it without a word takes
		// it off this count too: the member is told it was closed. The writer's
		// own replies are not an answer.
		count: (env, at) =>
			count(
				env,
				`SELECT count(*) AS n FROM reports r
				  WHERE r.status = 'open' AND r.created_at < ?
				    AND NOT EXISTS (SELECT 1 FROM report_replies rr
				                     WHERE rr.report_id = r.id AND rr.from_moderators = 1)`,
				at - UNANSWERED_REPORT_DAYS * DAY,
			),
	},
	{
		name: "handoff_while_away",
		severity: "warn",
		means:
			"A handover should be set for a day when neither of the two had said they are away.",
		// Core refuses such a day and the picker does not offer it. A member who
		// goes away after a time was set made their own choice: not counted.
		count: (env, at) =>
			count(
				env,
				`SELECT count(*) AS n FROM handoffs h JOIN loans l ON l.id = h.loan_id
				  WHERE h.status IN ('proposed', 'agreed') AND h.day >= date(?, 'unixepoch')
				    AND EXISTS (SELECT 1 FROM away_periods ap
				                 WHERE ap.member_id IN (l.borrower_id, l.lender_id)
				                   AND ap.created_at < h.created_at
				                   AND ap.from_day < CAST(strftime('%s', h.day) AS INTEGER) + 86400
				                   AND ap.until_day > CAST(strftime('%s', h.day) AS INTEGER))`,
				at,
			),
	},
	{
		name: "push_gone",
		severity: "info",
		means: "A member's browser should keep its push subscription.",
		count: (env) => tallied(env, "push_gone", 24),
	},
	{
		name: "threads_past_purge",
		severity: "critical",
		means:
			"A loan's conversation should be deleted within the 90 days members were promised.",
		// Convo keeps the threads. When it does not answer, this throws, and the
		// run says the check is broken: silence is not a pass.
		count: async (env) => (await env.CONVO.checks()).threads_past_purge,
	},
];

export interface CheckResult {
	name: string;
	severity: Severity;
	value: number;
	ok: boolean;
	failingSince: number | null;
}

/**
 * Runs every check, keeps each result, and logs it: a failing critical one
 * at error (an alert), the rest at warn or info. A check that cannot run
 * logs an error of its own, so a broken check is not taken for a pass.
 */
export async function runChecks(
	env: Env,
	at = Math.floor(Date.now() / 1000),
	only?: string,
): Promise<CheckResult[]> {
	const { results: before } = await env.DB.prepare(
		"SELECT name, value, failing_since FROM check_results",
	).all<{ name: string; value: number; failing_since: number | null }>();
	const out: CheckResult[] = [];
	for (const check of CHECKS.filter((one) => !only || one.name === only)) {
		let value: number;
		try {
			value = await check.count(env, at);
		} catch (error) {
			log.error("check.broken", { key: check.name, check: check.name }, error);
			continue;
		}
		const last = before.find((row) => row.name === check.name);
		const failing = value > 0 && (!check.twice || (last?.value ?? 0) > 0);
		const failingSince = failing ? (last?.failing_since ?? at) : null;
		out.push({
			name: check.name,
			severity: check.severity,
			value,
			ok: !failing,
			failingSince,
		});
		record(env, {
			kind: "check",
			name: check.name,
			outcome: failing ? "failed" : "ok",
			surface: "cron",
			value,
		});
		const fields = { key: check.name, check: check.name, value };
		if (failing && check.severity === "critical")
			log.error("check.failed", {
				...fields,
				means: check.means,
				runbook: CHECK_RUNBOOKS[check.name],
			});
		else if (failing && check.severity === "warn")
			log.warn("check.failed", fields);
		else if (failing) log.info("check.failed", fields);
	}
	if (out.length)
		await env.DB.batch(
			out.map((result) =>
				env.DB.prepare(
					`INSERT INTO check_results (name, value, previous_value, severity, checked_at, failing_since)
					 VALUES (?1, ?2, NULL, ?3, ?4, ?5)
					 ON CONFLICT(name) DO UPDATE SET
					   previous_value = value, value = ?2, severity = ?3,
					   checked_at = ?4, failing_since = ?5`,
				).bind(
					result.name,
					result.value,
					result.severity,
					at,
					result.failingSince,
				),
			),
		);
	return out;
}
