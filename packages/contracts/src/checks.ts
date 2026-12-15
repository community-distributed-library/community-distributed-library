/**
 * The runbook of each check a library runs on itself. One list, two
 * readers: core logs the page with a failing check
 * (services/core/src/checks.ts, where each check's query lives), and the
 * operator's Worker names it in the alert email and in explain_alert
 * (services/ops/src/tools.ts, runbookFor). A check that is not here does not
 * compile in core.
 */
export const CHECK_RUNBOOKS = {
	sign_in_mail_failing: "docs/runbooks/sign-in-mail-failing.md",
	emails_stuck: "docs/runbooks/emails-stuck.md",
	held_notices_stuck: "docs/runbooks/held-notices-stuck.md",
	backup_missing: "docs/runbooks/backup-missing.md",
	emails_given_up: "docs/runbooks/delivery-degraded.md",
	webhooks_failing: "docs/runbooks/delivery-degraded.md",
	copy_loan_mismatch: "docs/runbooks/data-drift.md",
	loan_no_handoff: "docs/runbooks/data-drift.md",
	tokens_abandoned: "docs/runbooks/job-missed.md",
	covers_external: "docs/runbooks/job-missed.md",
	gift_unfinished: "docs/runbooks/gift-unfinished.md",
	gift_not_back: "docs/runbooks/gift-unfinished.md",
	languages_not_built: "docs/runbooks/data-drift.md",
	tag_label_missing: "docs/runbooks/data-drift.md",
	invite_join_untold: "docs/runbooks/delivery-degraded.md",
	push_gone: "docs/runbooks/delivery-degraded.md",
	threads_past_purge: "docs/runbooks/threads-past-purge.md",
	reports_unanswered: "docs/runbooks/reports-unanswered.md",
	handoff_while_away: "docs/runbooks/handoff-while-away.md",
} as const;

export type CheckName = keyof typeof CHECK_RUNBOOKS;
