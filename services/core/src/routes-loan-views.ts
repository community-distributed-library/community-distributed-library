import { Hono } from "hono";
import {
	LoanAsk,
	problem,
	type ThreadReport,
	type LoanView,
} from "@cdl/contracts";
import type { Env } from "./env.ts";
import { viewerWith } from "./auth.ts";
import { now } from "./ids.ts";
import { denied, json } from "./problem.ts";
import { slotEnd } from "./routes-handoffs.ts";
import { unreadByLoan } from "./unread.ts";
import { listCopies } from "./listings.ts";
import { NUDGE_COOLDOWN } from "./loan-parties.ts";

/**
 * Loans as a member reads them: their own list, what else the owner they are
 * about to meet has free, and the reports on a loan.
 */
export const loanViews = new Hono<{ Bindings: Env }>();

/**
 * What else the owner a borrower is about to meet has free: the borrower's
 * own wishes first, then the same authors, then the newest. Only while the
 * loan waits for its handoff, only for the borrower, and only when the owner
 * has not turned suggestions off. Books the borrower already asked for are
 * left out.
 */
loanViews.get("/v1/loans/:id/more", async (c) => {
	const { member, forbidden } = await viewerWith(c, "loans:read");
	if (!member) return denied(c, forbidden);
	const loan = await c.env.DB.prepare(
		`SELECT l.lender_id, l.status, l.relay_from, o.display_name, o.suggest_shelf, w.authors
		   FROM loans l
		   JOIN members o ON o.id = l.lender_id
		   JOIN copies c ON c.id = l.copy_id
		   JOIN editions e ON e.id = c.edition_id
		   JOIN works w ON w.id = e.work_id
		  WHERE l.id = ? AND l.borrower_id = ?`,
	)
		.bind(c.req.param("id"), member.id)
		.first<{
			lender_id: string;
			status: string;
			relay_from: string | null;
			display_name: string;
			suggest_shelf: number;
			authors: string;
		}>();
	if (!loan) return json(c, problem(404, "No such loan"));
	const owner = { id: loan.lender_id, displayName: loan.display_name };
	// Worth it only on the way to meeting the owner: a relay is collected
	// from the reader before, who has nothing of the owner's to hand over.
	if (
		loan.suggest_shelf !== 1 ||
		loan.status !== "accepted" ||
		loan.relay_from !== null
	)
		return c.json({ owner, wished: [], more: [] });

	const [asked, wished, shelf] = await Promise.all([
		c.env.DB.prepare(
			`SELECT copy_id FROM loans WHERE borrower_id = ?
			   AND status IN ('requested', 'accepted', 'active')`,
		)
			.bind(member.id)
			.all<{ copy_id: string }>(),
		listCopies(c.env, member, {
			ownerId: loan.lender_id,
			availableOnly: true,
			wished: true,
			limit: 6,
		}),
		listCopies(c.env, member, {
			ownerId: loan.lender_id,
			availableOnly: true,
			limit: 24,
		}),
	]);
	const taken = new Set(asked.results.map((row) => row.copy_id));
	const wishedFree = wished.filter((copy) => !taken.has(copy.id));
	const shown = new Set(wishedFree.map((copy) => copy.id));
	const authors = new Set(JSON.parse(loan.authors) as string[]);
	const more = shelf
		.filter((copy) => !taken.has(copy.id) && !shown.has(copy.id))
		// Same author first; the listing's own order (newest) otherwise.
		.map((copy, index) => ({
			copy,
			index,
			same: copy.work.authors.some((author) => authors.has(author)),
		}))
		.sort((a, b) => Number(b.same) - Number(a.same) || a.index - b.index)
		.slice(0, 6)
		.map(({ copy }) => copy);
	return c.json({ owner, wished: wishedFree.slice(0, 6), more });
});

loanViews.get("/v1/me/loans", async (c) => {
	const { member, forbidden } = await viewerWith(c, "loans:read");
	if (!member) return denied(c, forbidden);

	const [{ results }, unread] = await Promise.all([
		c.env.DB.prepare(
			`SELECT l.id, l.status, l.message, l.requested_at, l.decided_at, l.started_at, l.due_at, l.closed_at,
		        l.borrower_nudged_at, l.lender_nudged_at, l.relay_nudged_at, l.extensions,
		        l.quantity, c.quantity AS copy_quantity,
		        l.outcome, l.give, l.give_proposed_by, l.give_proposed_at, l.give_note,
		        (SELECT count(*) FROM waitlist w WHERE w.work_id = e.work_id AND w.community_id = l.community_id
		           AND w.member_id != l.borrower_id) AS waiting,
		        -- Who would be kept waiting by a gift: the waitlist, and open relay requests, each neighbour once.
		        -- someoneWaiting() in gifts.ts counts the same for a work: keep the two in step.
		        (CASE WHEN l.status = 'active' THEN (
		           SELECT count(*) FROM (
		             SELECT w.member_id FROM waitlist w
		               JOIN memberships wm ON wm.member_id = w.member_id AND wm.community_id = w.community_id
		                                  AND wm.status = 'active'
		              WHERE w.work_id = e.work_id AND w.community_id = l.community_id AND w.member_id != l.borrower_id
		             UNION
		             SELECT r.borrower_id FROM loans r
		               JOIN copies rc ON rc.id = r.copy_id JOIN editions re ON re.id = rc.edition_id
		              WHERE re.work_id = e.work_id AND r.community_id = l.community_id
		                AND r.status IN ('requested', 'accepted') AND r.relay_from IS NOT NULL
		                AND r.borrower_id != l.borrower_id
		           )) ELSE 0 END) AS give_waiting,
		        (l.status = 'accepted' AND l.decided_at < unixepoch() - 86400
		         AND NOT EXISTS (SELECT 1 FROM handoffs h WHERE h.loan_id = l.id
		                           AND h.status IN ('proposed', 'agreed'))) AS needs_time,
		        (SELECT h.day || '|' || h.period || '|' || h.status FROM handoffs h
		          WHERE h.loan_id = l.id AND h.status IN ('proposed', 'agreed')
		          ORDER BY h.created_at DESC LIMIT 1) AS meeting,
		        (SELECT json_object('what', a.what, 'come', ao.come, 'time', ao.time, 'day', ao.day, 'note', ao.note)
		           FROM ask_offers ao JOIN asks a ON a.id = ao.ask_id WHERE ao.loan_id = l.id) AS ask,
		        c.id AS copy_id, c.condition, e.work_id, e.title, e.cover_url, w.authors,
		        b.id AS borrower_id, b.display_name AS borrower_name, b.area_label AS borrower_area,
		        o.id AS lender_id, o.display_name AS lender_name, o.area_label AS lender_area,
		        r.id AS relay_id, r.display_name AS relay_name,
		        EXISTS (SELECT 1 FROM memberships ms WHERE ms.member_id = b.id AND ms.community_id = l.community_id AND ms.status = 'suspended') AS borrower_suspended,
		        EXISTS (SELECT 1 FROM memberships ms WHERE ms.member_id = o.id AND ms.community_id = l.community_id AND ms.status = 'suspended') AS lender_suspended,
		        EXISTS (SELECT 1 FROM memberships ms WHERE ms.member_id = r.id AND ms.community_id = l.community_id AND ms.status = 'suspended') AS relay_suspended
		   FROM loans l
		   JOIN copies c ON c.id = l.copy_id
		   JOIN editions e ON e.id = c.edition_id
		   JOIN works w ON w.id = e.work_id
		   JOIN members b ON b.id = l.borrower_id
		   JOIN members o ON o.id = l.lender_id
		   LEFT JOIN members r ON r.id = l.relay_from
		  WHERE (l.borrower_id = ? OR l.lender_id = ?
		         OR (l.relay_from = ? AND l.status IN ('requested', 'accepted')))
		    AND (l.status IN ('requested', 'accepted', 'active') OR l.closed_at > ? OR l.decided_at > ?)
		  ORDER BY l.requested_at DESC`,
		)
			.bind(
				member.id,
				member.id,
				member.id,
				now() - 30 * 86_400,
				now() - 30 * 86_400,
			)
			.all<LoanRow>(),
		unreadByLoan(c.env, member.id),
	]);
	const views = results.map((row) => ({
		...view(row, member.id),
		unread: unread[row.id] ?? 0,
	}));
	return c.json({
		borrowing: views.filter((loan) => loan.borrower.id === member.id),
		lending: views.filter((loan) => loan.lender.id === member.id),
		relaying: views.filter((loan) => loan.relayFrom?.id === member.id),
	});
});

function view(row: LoanRow, viewerId: string): LoanView {
	const mine =
		viewerId === row.borrower_id
			? row.borrower_nudged_at
			: viewerId === row.relay_id
				? row.relay_nudged_at
				: row.lender_nudged_at;
	const cooldown = mine ? Math.max(0, mine + NUDGE_COOLDOWN - now()) : 0;
	return {
		id: row.id,
		// Filled in by the listing, which counts for all the loans at once.
		unread: 0,
		outcome: row.outcome,
		give: row.give === 1,
		// Only while the loan is out: a closed loan has nothing to answer.
		giveProposal:
			row.status === "active" &&
			row.give_proposed_by &&
			row.give_proposed_at !== null
				? {
						by:
							row.give_proposed_by === row.borrower_id ? "borrower" : "lender",
						at: row.give_proposed_at,
						note: row.give_note,
					}
				: null,
		giveWaiting: row.give_waiting,
		status: row.status,
		message: row.message,
		requestedAt: row.requested_at,
		decidedAt: row.decided_at,
		startedAt: row.started_at,
		dueAt: row.due_at,
		closedAt: row.closed_at,
		quantity: row.quantity,
		nudgeCooldown: cooldown,
		extensions: row.extensions,
		someoneWaiting: row.waiting > 0,
		// Only the two who meet: on a relay that is the holder, not the owner.
		needsTime:
			row.needs_time === 1 &&
			(viewerId === row.borrower_id ||
				viewerId === (row.relay_id ?? row.lender_id)),
		meeting: meetingOf(
			row.meeting,
			viewerId === row.borrower_id ||
				viewerId === (row.relay_id ?? row.lender_id),
		),
		ask: askOf(row.ask),
		copy: {
			id: row.copy_id,
			workId: row.work_id,
			title: row.title,
			authors: JSON.parse(row.authors) as string[],
			coverUrl: row.cover_url,
			condition: row.condition,
			quantity: row.copy_quantity,
		},
		borrower: {
			id: row.borrower_id,
			displayName: row.borrower_name,
			areaLabel: row.borrower_area,
			suspended: row.borrower_suspended === 1,
		},
		lender: {
			id: row.lender_id,
			displayName: row.lender_name,
			areaLabel: row.lender_area,
			suspended: row.lender_suspended === 1,
		},
		relayFrom: row.relay_id
			? {
					id: row.relay_id,
					displayName: row.relay_name ?? "",
					suspended: row.relay_suspended === 1,
				}
			: null,
	};
}

/** "day|period|status", as the listing reads it, made a meeting. */
/** The offer a loan began as, when it began as an ask. */
function askOf(stored: string | null): LoanView["ask"] {
	if (!stored) return null;
	const parsed = LoanAsk.safeParse(JSON.parse(stored));
	return parsed.success ? parsed.data : null;
}

function meetingOf(stored: string | null, meets: boolean): LoanView["meeting"] {
	if (!stored) return null;
	const [day, period, status] = stored.split("|");
	return day &&
		(period === "morning" || period === "afternoon" || period === "evening")
		? {
				day,
				period,
				agreed: status === "agreed",
				// The slot is over and nobody handed anything over: only the two
				// who meet can say they didn't come.
				missable: meets && status === "agreed" && slotEnd(day, period) <= now(),
			}
		: null;
}

interface LoanRow {
	id: string;
	status: LoanView["status"];
	message: string | null;
	requested_at: number;
	decided_at: number | null;
	started_at: number | null;
	due_at: number | null;
	closed_at: number | null;
	borrower_nudged_at: number | null;
	lender_nudged_at: number | null;
	relay_nudged_at: number | null;
	extensions: number;
	quantity: number;
	copy_quantity: number;
	outcome: LoanView["outcome"];
	give: number;
	give_proposed_by: string | null;
	give_proposed_at: number | null;
	give_note: string | null;
	give_waiting: number;
	waiting: number;
	needs_time: number;
	meeting: string | null;
	ask: string | null;
	copy_id: string;
	work_id: string;
	condition: LoanView["copy"]["condition"];
	title: string;
	cover_url: string | null;
	authors: string;
	borrower_id: string;
	borrower_name: string;
	borrower_area: string | null;
	lender_id: string;
	lender_name: string;
	lender_area: string | null;
	relay_id: string | null;
	relay_name: string | null;
	borrower_suspended: number;
	lender_suspended: number;
	relay_suspended: number;
}

/**
 * Reports on a loan, oldest first, with what became of them and the replies
 * between the reporter and the moderators. Given a reporter, only their own,
 * as they see them: a moderator's reply is from "the moderators", unnamed.
 */
export async function loanReports(
	env: Env,
	loanId: string,
	reporterId?: string,
): Promise<ThreadReport[]> {
	const { results } = await env.DB.prepare(
		`SELECT id, kind, body, reporter_id, created_at, status, resolution, closed_at
		   FROM reports
		  WHERE loan_id = ?1 AND (?2 IS NULL OR reporter_id = ?2)
		  ORDER BY created_at`,
	)
		.bind(loanId, reporterId ?? null)
		.all<ReportRow>();
	return (await withReplies(env, results, reporterId)).map(
		({ row: _, ...report }) => report,
	);
}

/** A report as its table holds it, before its replies are read. */
export interface ReportRow {
	id: string;
	kind: ThreadReport["kind"];
	body: string | null;
	reporter_id: string;
	created_at: number;
	status: ThreadReport["status"];
	resolution: string | null;
	closed_at: number | null;
}

/**
 * Reports with the replies between their writer and the moderators. Given a
 * reporter, as that member sees them: a moderator's reply is unnamed.
 */
export async function withReplies<Row extends ReportRow>(
	env: Env,
	results: Row[],
	reporterId?: string,
): Promise<(ThreadReport & { row: Row })[]> {
	if (results.length === 0) return [];
	const replies = await env.DB.prepare(
		`SELECT r.id, r.report_id, r.from_moderators, r.body, r.created_at, m.display_name
		   FROM report_replies r JOIN members m ON m.id = r.author_id
		  WHERE r.report_id IN (${results.map(() => "?").join(", ")})
		  ORDER BY r.created_at`,
	)
		.bind(...results.map((row) => row.id))
		.all<{
			id: string;
			report_id: string;
			from_moderators: number;
			body: string;
			created_at: number;
			display_name: string;
		}>();
	return results.map((row) => ({
		row,
		id: row.id,
		kind: row.kind,
		body: row.body,
		reporterId: row.reporter_id,
		createdAt: row.created_at,
		status: row.status,
		resolution: row.resolution,
		closedAt: row.closed_at,
		replies: replies.results
			.filter((reply) => reply.report_id === row.id)
			.map((reply) => ({
				id: reply.id,
				fromModerators: reply.from_moderators === 1,
				authorName:
					reporterId && reply.from_moderators === 1 ? null : reply.display_name,
				body: reply.body,
				createdAt: reply.created_at,
			})),
	}));
}
