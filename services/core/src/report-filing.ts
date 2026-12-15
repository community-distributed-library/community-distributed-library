import type { Locale } from "./library.ts";
import { log } from "@cdl/contracts";
import type { Env } from "./env.ts";
import { tell } from "./notify.ts";

/** The row a report is: one place for the columns, whoever files it. */
export function insertReport(
	env: Env,
	report: {
		id: string;
		communityId: string;
		reporterId: string;
		/** Who it is about; nobody, when it is written without a loan. */
		subjectId: string | null;
		loanId: string | null;
		/** Without a loan: the item it is about, as a whole, if any. */
		workId?: string | null;
		kind: string;
		body: string | null;
		at: number;
	},
	/** Filed only if the statement before it in the batch changed a row. */
	afterChange = false,
) {
	return env.DB.prepare(
		`INSERT INTO reports (id, community_id, reporter_id, subject_member, loan_id, work_id, kind, body, status, created_at)
		 SELECT ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?
		  WHERE ? OR changes() > 0`,
	).bind(
		report.id,
		report.communityId,
		report.reporterId,
		report.subjectId,
		report.loanId,
		report.workId ?? null,
		report.kind,
		report.body,
		report.at,
		afterChange ? 0 : 1,
	);
}

/** Moderators hear straight away; a report is a request for a human. */
export async function tellModerators(
	env: Env,
	ctx: Pick<ExecutionContext, "waitUntil">,
	report: {
		communityId: string;
		reporterId: string;
		subjectId: string | null;
		kind: string;
		bookTitle: string | null;
		body: string | null;
		/** Where the moderator reads it; the moderators' page when not given. */
		url?: string;
	},
) {
	const names = await env.DB.prepare(
		"SELECT id, display_name FROM members WHERE id IN (?, ?)",
	)
		.bind(report.reporterId, report.subjectId)
		.all<{ id: string; display_name: string }>();
	const name = (memberId: string) =>
		names.results.find((row) => row.id === memberId)?.display_name ?? "";
	const moderators = await env.DB.prepare(
		`SELECT m.email, m.locale FROM memberships ms JOIN members m ON m.id = ms.member_id
		  WHERE ms.community_id = ? AND ms.role IN ('moderator', 'admin') AND ms.status = 'active' AND m.id != ?`,
	)
		.bind(report.communityId, report.reporterId)
		.all<{ email: string; locale: Locale }>();
	ctx.waitUntil(
		Promise.all(
			moderators.results.map((row) =>
				tell(env, {
					kind: "report",
					to: row.email,
					locale: row.locale,
					url: report.url ?? `${env.APP_URL}/admin`,
					reportKind: report.kind,
					reporterName: name(report.reporterId),
					subjectName: report.subjectId ? name(report.subjectId) : null,
					bookTitle: report.bookTitle,
					body: report.body,
				}),
			),
		).catch((error: unknown) => log.error("reports.notify_failed", {}, error)),
	);
}
