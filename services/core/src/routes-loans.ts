import type { Locale } from "./library.ts";
import { Hono, type Context } from "hono";
import {
	AlsoLoans,
	ExtendLoan,
	MAX_EXTENSIONS,
	RequestLoan,
	problem,
	log,
} from "@cdl/contracts";
import { BACK_WITH_OWNER, CLAIMED, OWNER_OUT } from "./sets.ts";
import type { Env } from "./env.ts";
import { awayEdge } from "./away.ts";
import { dropStaleHandoffs } from "./stale-handoffs.ts";
import { holdNotice, tell } from "./notify.ts";
import { viewerWith } from "./auth.ts";
import { ulid, now } from "./ids.ts";
import { denied, json } from "./problem.ts";
import { holdOn, onCopyAvailable } from "./waitlist.ts";
import { emit, loanClosed } from "./events.ts";
import { joinGroupHandoff, titles } from "./loan-groups.ts";
import { give } from "./gifts.ts";
import { movedOn } from "./loan-parties.ts";

/**
 * A loan from request to return: ask, answer, take back, hand over, return,
 * extend. Keeping it is in routes-loan-gifts.ts, the thread in
 * routes-loan-messages.ts, and how a member reads their loans in
 * routes-loan-views.ts.
 */
export const loans = new Hono<{ Bindings: Env }>();

/**
 * Ask to borrow. The copy stays on the shelf until the lender says yes; the
 * unique index on open loans makes a second request on the same copy fail
 * cleanly instead of racing.
 */
loans.post("/v1/loans", async (c) => {
	const { member, forbidden } = await viewerWith(c, "loans:write");
	if (!member) return denied(c, forbidden);

	const parsed = RequestLoan.safeParse(await c.req.json().catch(() => null));
	if (!parsed.success) return json(c, problem(422, "Invalid request"));
	const { copyId, message, quantity } = parsed.data;

	const copy = await c.env.DB.prepare(
		`SELECT c.owner_id, c.state, c.lending, c.relay_allowed, c.give_away, c.holder_id, e.title, e.work_id,
		        c.quantity, ${CLAIMED} AS claimed,
		        m.email, m.locale, m.lend_limit,
		        ${awayEdge("m.id", "from")} AS away_from, ${awayEdge("m.id", "until")} AS away_until,
		        ${OWNER_OUT} AS owner_out,
		        EXISTS (SELECT 1 FROM memberships om WHERE om.member_id = c.owner_id
		                 AND om.community_id = cs.community_id AND om.status = 'active') AS owner_active,
		        EXISTS (SELECT 1 FROM memberships hm WHERE hm.member_id = c.holder_id
		                 AND hm.community_id = cs.community_id AND hm.status = 'active') AS holder_active,
		        (SELECT display_name FROM members WHERE id = ?) AS borrower_name
		   FROM copies c
		   JOIN copy_shares cs ON cs.copy_id = c.id AND cs.community_id = ?
		   JOIN editions e ON e.id = c.edition_id
		   JOIN members m ON m.id = c.owner_id
		  WHERE c.id = ?`,
	)
		.bind(member.id, member.communityId, copyId)
		.first<{
			owner_id: string;
			state: string;
			lending: string;
			relay_allowed: number;
			give_away: number;
			holder_id: string | null;
			title: string;
			work_id: string;
			email: string;
			locale: Locale;
			lend_limit: number | null;
			away_from: number | null;
			away_until: number | null;
			owner_out: number;
			quantity: number;
			claimed: number;
			owner_active: number;
			holder_active: number;
			borrower_name: string | null;
		}>();
	if (!copy) return json(c, problem(404, "No such copy"));
	// Suspended: nobody writes to them, so nothing is asked of them.
	if (!copy.owner_active)
		return json(
			c,
			problem(409, "Not available", "This copy cannot be requested right now"),
		);
	// Part of a set, or the whole of anything else.
	const ofSet = copy.quantity > 1;
	if (!ofSet && quantity > 1)
		return json(c, problem(422, "Not a set", "This one is lent whole"));
	if (copy.owner_id === member.id)
		return json(c, problem(409, "That is your own book"));
	if (copy.lending !== "lendable") {
		return json(
			c,
			problem(409, "Not available", "This copy cannot be requested right now"),
		);
	}
	// Away freezes nothing: the book can be asked for, and the days its owner
	// is away are not offered when the two arrange to meet (routes-handoffs).
	// The owner sets how many books they will have out at once.
	if (copy.lend_limit !== null && copy.owner_out >= copy.lend_limit) {
		return json(
			c,
			problem(
				409,
				"Lending as many as they can",
				"This member already has as many books out as they lend at once",
			),
		);
	}
	// A relay: the copy is out, the owner allows passing it on, and the holder
	// is not the asker. Never for a set: it comes back to its owner.
	const relay =
		!ofSet &&
		copy.state === "on_loan" &&
		copy.relay_allowed === 1 &&
		copy.holder_id !== member.id &&
		copy.holder_active === 1;
	// Free to a good home goes to whoever asked first; there is no one to pass it on.
	if (relay && copy.give_away === 1)
		return json(
			c,
			problem(422, "Not for relaying", "This one is being given away"),
		);
	if (copy.state !== "shelved" && !relay) {
		return json(
			c,
			problem(409, "Not available", "This copy cannot be requested right now"),
		);
	}
	if (ofSet) {
		const asked = await c.env.DB.prepare(
			`SELECT 1 FROM loans WHERE copy_id = ? AND borrower_id = ?
			   AND status IN ('requested', 'accepted', 'active')`,
		)
			.bind(copyId, member.id)
			.first();
		if (asked)
			return json(
				c,
				problem(409, "Already asked", "You already have some of this set"),
			);
		const free = copy.quantity - copy.claimed;
		if (quantity > free)
			return json(
				c,
				problem(
					409,
					"Not that many free",
					free > 0 ? `${free} of ${copy.quantity} are free` : "None are free",
				),
			);
	}
	// First dibs: someone on the waitlist may be holding this copy. Never a
	// set: part of one is never held, so the rest stays free to ask for.
	const hold = ofSet ? null : await holdOn(c.env, copyId);
	if (hold && hold.member_id !== member.id) {
		return json(
			c,
			problem(
				409,
				"On hold",
				"A member on the waitlist has first dibs on this copy",
			),
		);
	}

	const id = ulid();
	// Asked for at last: whatever the asker was waiting in the queue for this
	// work for, a hold or a place, is spent. Written in the same batch as the
	// request, and only once the request is in, so neither lands without the
	// other.
	const spent = c.env.DB.prepare(
		`DELETE FROM waitlist WHERE member_id = ? AND work_id = ? AND community_id = ?
		   AND EXISTS (SELECT 1 FROM loans WHERE id = ?)`,
	).bind(member.id, copy.work_id, member.communityId, id);
	// The owner hears of it in a few minutes, not now: until then the asker
	// can take it back and nobody is told (notify.ts, HOLD_MINUTES).
	const notice = holdNotice(c.env, id, {
		kind: "loan_request",
		to: copy.email,
		locale: copy.locale,
		url: `${c.env.APP_URL}/loans`,
		bookTitle: copy.title,
		borrowerName: copy.borrower_name ?? "",
		note: message ?? null,
		relay,
		// Away now: they are told the pick-up waits for them to be back.
		away: copy.away_until !== null && (copy.away_from ?? 0) <= now(),
	});
	if (ofSet) {
		// Asked and counted in one statement, so two neighbours asking at once
		// cannot take more of the set than there is; and one open loan of it
		// per member, kept by the database when a form is sent twice.
		const written = await c.env.DB.batch([
			c.env.DB.prepare(
				`INSERT INTO loans (id, copy_id, borrower_id, lender_id, community_id, status, message, requested_at, quantity, of_set, give)
			 SELECT ?1, ?2, ?3, ?4, ?5, 'requested', ?6, ?7, ?8, 1, (SELECT give_away FROM copies WHERE id = ?2)
			  WHERE (SELECT quantity FROM copies WHERE id = ?2)
			        - (SELECT coalesce(sum(quantity), 0) FROM loans
			            WHERE copy_id = ?2 AND status IN ('requested', 'accepted', 'active')) >= ?8`,
			).bind(
				id,
				copyId,
				member.id,
				copy.owner_id,
				member.communityId,
				message ?? null,
				now(),
				quantity,
			),
			spent,
			notice,
		]).catch((error: unknown) => {
			if (String(error).includes("UNIQUE")) return null;
			throw error;
		});
		if (!written)
			return json(
				c,
				problem(409, "Already asked", "You already have some of this set"),
			);
		const [result] = written;
		if (!result?.meta.changes)
			return json(
				c,
				problem(409, "Not that many free", "Someone asked just before you"),
			);
	} else
		try {
			await c.env.DB.batch([
				c.env.DB.prepare(
					`INSERT INTO loans (id, copy_id, borrower_id, lender_id, community_id, status, message, requested_at, relay_from, previous_loan_id, give)
			 VALUES (?, ?, ?, ?, ?, 'requested', ?, ?, ?, (SELECT id FROM loans WHERE copy_id = ? AND status = 'active' AND of_set = 0),
			         (SELECT give_away FROM copies WHERE id = ?))`,
				).bind(
					id,
					copyId,
					member.id,
					copy.owner_id,
					member.communityId,
					message ?? null,
					now(),
					relay ? copy.holder_id : null,
					copyId,
					copyId,
				),
				spent,
				notice,
			]);
		} catch (error) {
			if (String(error).includes("UNIQUE")) {
				return json(
					c,
					problem(
						409,
						"Already requested",
						"Someone has an open request on this copy",
					),
				);
			}
			throw error;
		}

	c.executionCtx.waitUntil(
		emit(c.env, c.executionCtx, "loan.requested", { loanId: id }),
	);
	return c.json({ id, status: "requested", relay }, 201);
});

/** Lender's answer. Accepting reserves the copy; declining leaves it on the shelf. */
loans.post("/v1/loans/:id/accept", (c) => decide(c, true));
loans.post("/v1/loans/:id/decline", (c) => decide(c, false));

async function decide(c: Context<{ Bindings: Env }>, accept: boolean) {
	const { member, forbidden } = await viewerWith(c, "loans:write");
	if (!member) return denied(c, forbidden);
	const id = c.req.param("id") ?? "";
	const also = await alsoLoans(c, id);

	const first = await decideOne(c, member.id, id, accept);
	if (first === "missing") return json(c, problem(404, "No open request"));
	if (first === "moved") return json(c, movedOn());
	const decided = [first];
	for (const other of also) {
		const one = await decideOne(c, member.id, other, accept);
		if (typeof one === "object") decided.push(one);
	}

	// One email to each borrower, naming every book decided in this go.
	const byBorrower = new Map<string, typeof decided>();
	for (const one of decided)
		byBorrower.set(one.email, [...(byBorrower.get(one.email) ?? []), one]);
	for (const group of byBorrower.values())
		c.executionCtx.waitUntil(
			tell(c.env, {
				kind: "loan_decision",
				to: group[0]!.email,
				locale: group[0]!.locale,
				url: `${c.env.APP_URL}/loans`,
				bookTitle: titles(group.map((one) => one.title)),
				lenderName: group[0]!.lender_name,
				accepted: accept,
			}).catch((error: unknown) => log.error("loans.notify_failed", {}, error)),
		);
	return c.body(null, 204);
}

/**
 * The other loans named with this one, to move in the same go. Optional:
 * a call with no body moves the one loan.
 */
async function alsoLoans(
	c: Context<{ Bindings: Env }>,
	id: string,
): Promise<string[]> {
	const parsed = AlsoLoans.safeParse(await c.req.json().catch(() => ({})));
	return parsed.success
		? [...new Set(parsed.data.also ?? [])].filter((other) => other !== id)
		: [];
}

/** One request answered; who to tell is the caller's to work out. */
async function decideOne(
	c: Context<{ Bindings: Env }>,
	memberId: string,
	id: string,
	accept: boolean,
) {
	const loan = await c.env.DB.prepare(
		`SELECT l.copy_id, l.borrower_id, e.title, m.email, m.locale, o.display_name AS lender_name
		   FROM loans l
		   JOIN copies c ON c.id = l.copy_id
		   JOIN editions e ON e.id = c.edition_id
		   JOIN members m ON m.id = l.borrower_id
		   JOIN members o ON o.id = l.lender_id
		  WHERE l.id = ? AND l.lender_id = ? AND l.status = 'requested'`,
	)
		.bind(id, memberId)
		.first<{
			copy_id: string;
			borrower_id: string;
			title: string;
			email: string;
			locale: Locale;
			lender_name: string;
		}>();
	if (!loan) return "missing" as const;

	const at = now();
	const [decided] = await c.env.DB.batch([
		// Still a request when written, not only when read: a decline racing an
		// accept, or the borrower cancelling, wins or loses cleanly.
		c.env.DB.prepare(
			"UPDATE loans SET status = ?, decided_at = ? WHERE id = ? AND status = 'requested'",
		).bind(accept ? "accepted" : "declined", at, id),
		// Answered, so plainly heard of: its held notice has nothing left to say.
		c.env.DB.prepare(
			`DELETE FROM held_notices WHERE loan_id = ?1
			   AND EXISTS (SELECT 1 FROM loans WHERE id = ?1 AND status != 'requested' AND decided_at = ?2)`,
		).bind(id, at),
		...(accept
			? [
					c.env.DB.prepare(
						// A set stays on its owner's shelf while parts of it are out.
						`UPDATE copies SET state = 'reserved' WHERE id = ?1 AND state = 'shelved' AND quantity = 1
						   AND EXISTS (SELECT 1 FROM loans WHERE id = ?2 AND status = 'accepted' AND decided_at = ?3)`,
					).bind(loan.copy_id, id, at),
				]
			: []),
		dropStaleHandoffs(c.env, loan.copy_id),
		// Accepted while a time is on the table for the borrower's other
		// books: this one comes to the same meeting.
		...(accept ? [joinGroupHandoff(c.env, id, ulid())] : []),
	]);
	if (!decided?.meta.changes) return "moved" as const;
	if (accept) {
		c.executionCtx.waitUntil(
			emit(c.env, c.executionCtx, "loan.accepted", { loanId: id }),
		);
		c.executionCtx.waitUntil(
			emit(c.env, c.executionCtx, "copy.state_changed", {
				copyId: loan.copy_id,
			}),
		);
	} else {
		loanClosed(c.env, c.executionCtx, id, at);
		c.executionCtx.waitUntil(
			onCopyAvailable(c.env, loan.copy_id).catch((error: unknown) =>
				log.error("waitlist.offer_failed", { copyId: loan.copy_id }, error),
			),
		);
	}
	return loan;
}

/** Either side may cancel before the handoff; an accepted loan frees the copy again. */
loans.post("/v1/loans/:id/cancel", async (c) => {
	const { member, forbidden } = await viewerWith(c, "loans:write");
	if (!member) return denied(c, forbidden);
	const id = c.req.param("id");

	const loan = await c.env.DB.prepare(
		`SELECT copy_id, status FROM loans
		  WHERE id = ? AND (borrower_id = ? OR lender_id = ?) AND status IN ('requested', 'accepted')`,
	)
		.bind(id, member.id, member.id)
		.first<{ copy_id: string; status: string }>();
	if (!loan) return json(c, problem(404, "Nothing to cancel"));

	const at = now();
	const [cancelled] = await c.env.DB.batch([
		c.env.DB.prepare(
			"UPDATE loans SET status = 'cancelled', outcome = 'cancelled', closed_at = ? WHERE id = ? AND status IN ('requested', 'accepted')",
		).bind(at, id),
		// Taken back before the owner heard of it: they never will.
		c.env.DB.prepare(
			`DELETE FROM held_notices WHERE loan_id = ?1
			   AND EXISTS (SELECT 1 FROM loans WHERE id = ?1 AND status = 'cancelled' AND closed_at = ?2)`,
		).bind(id, at),
		c.env.DB.prepare(
			`UPDATE copies SET state = 'shelved' WHERE id = ?1 AND state = 'reserved'
			   AND EXISTS (SELECT 1 FROM loans WHERE id = ?2 AND status = 'cancelled' AND closed_at = ?3)`,
		).bind(loan.copy_id, id, at),
		dropStaleHandoffs(c.env, loan.copy_id),
	]);
	if (!cancelled?.meta.changes) return json(c, movedOn());
	loanClosed(c.env, c.executionCtx, id, at);
	c.executionCtx.waitUntil(
		onCopyAvailable(c.env, loan.copy_id).catch((error: unknown) =>
			log.error("waitlist.offer_failed", { copyId: loan.copy_id }, error),
		),
	);
	c.executionCtx.waitUntil(
		emit(c.env, c.executionCtx, "copy.state_changed", { copyId: loan.copy_id }),
	);
	return c.body(null, 204);
});

/**
 * The book changed hands. Either party may say so; custody and the clock
 * move together. Two-sided code confirmation arrives with M3 scheduling.
 */
loans.post("/v1/loans/:id/handed", async (c) => {
	const { member, forbidden } = await viewerWith(c, "loans:write");
	if (!member) return denied(c, forbidden);
	const id = c.req.param("id");
	const also = await alsoLoans(c, id);
	const at = now();

	const first = await handOne(c, member.id, id, at);
	if (first === "missing") return json(c, problem(404, "Nothing to hand over"));
	if (first === "moved") return json(c, movedOn());
	const handed = [first];
	for (const other of also) {
		const one = await handOne(c, member.id, other, at);
		if (typeof one === "object") handed.push(one);
	}
	// Handed over together, so due back together: on the longest of their
	// lengths, so nobody's book comes back sooner than its owner allows.
	// A gift closes at once and has no length to count.
	const lent = handed.filter((one) => !one.give);
	if (lent.length > 1)
		await c.env.DB.prepare(
			`UPDATE loans SET due_at = ?1 WHERE status = 'active' AND started_at = ?2
			   AND id IN (SELECT value FROM json_each(?3))`,
		)
			.bind(
				at + Math.max(...lent.map((one) => one.days)) * 86_400,
				at,
				JSON.stringify(lent.map((one) => one.id)),
			)
			.run();
	return c.body(null, 204);
});

/** One loan handed over at `at`; the caller lines up the due dates. */
async function handOne(
	c: Context<{ Bindings: Env }>,
	memberId: string,
	id: string,
	at: number,
) {
	const loan = await c.env.DB.prepare(
		`SELECT l.copy_id, l.borrower_id, coalesce(c.loan_days, o.loan_days) AS loan_days, co.loan_days AS community_days,
		        l.give,
		        (SELECT p.id FROM loans p WHERE p.copy_id = l.copy_id AND p.status = 'active'
		            AND p.of_set = 0 AND p.id != l.id) AS previous
		   FROM loans l
		   JOIN copies c ON c.id = l.copy_id
		   JOIN members o ON o.id = c.owner_id
		   JOIN communities co ON co.id = l.community_id
		  WHERE l.id = ? AND (l.borrower_id = ? OR l.lender_id = ? OR l.relay_from = ?) AND l.status = 'accepted'`,
	)
		.bind(id, memberId, memberId, memberId)
		.first<{
			copy_id: string;
			borrower_id: string;
			loan_days: number | null;
			community_days: number;
			give: number;
			previous: string | null;
		}>();
	if (!loan) return "missing" as const;

	const days = loan.loan_days ?? loan.community_days;
	const [relay, started] = await c.env.DB.batch([
		// A relay closes the previous loan as "relayed" in the same breath, and
		// first: a copy has one active loan at a time.
		c.env.DB.prepare(
			`UPDATE loans SET status = 'completed', outcome = 'relayed', closed_at = ?1
			  WHERE copy_id = ?2 AND status = 'active' AND id != ?3 AND of_set = 0
			    AND EXISTS (SELECT 1 FROM loans WHERE id = ?3 AND status = 'accepted')`,
		).bind(at, loan.copy_id, id),
		c.env.DB.prepare(
			// A gift has no due date: it closes as given below.
			"UPDATE loans SET status = 'active', started_at = ?, due_at = ? WHERE id = ? AND status = 'accepted'",
		).bind(at, loan.give ? null : at + days * 86_400, id),
		c.env.DB.prepare(
			`UPDATE copies SET state = 'on_loan', holder_id = ?1 WHERE id = ?2 AND quantity = 1
			   AND EXISTS (SELECT 1 FROM loans WHERE id = ?3 AND status = 'active' AND started_at = ?4)`,
		).bind(loan.borrower_id, loan.copy_id, id, at),
		dropStaleHandoffs(c.env, loan.copy_id),
	]);
	if (!started?.meta.changes) return "moved" as const;
	if (loan.previous && relay?.meta.changes)
		loanClosed(c.env, c.executionCtx, loan.previous, at);
	c.executionCtx.waitUntil(
		emit(c.env, c.executionCtx, "copy.state_changed", { copyId: loan.copy_id }),
	);
	// The hand-over happened whatever becomes of this: the daily pass finishes it.
	if (loan.give)
		await give(c.env, c.executionCtx, id, at).catch((error: unknown) =>
			log.error("give.failed", { id }, error),
		);
	return { id, days, give: loan.give === 1 };
}

/** The book is back with its owner. Closes the loan and reopens the shelf slot. */
loans.post("/v1/loans/:id/returned", async (c) => {
	const { member, forbidden } = await viewerWith(c, "loans:write");
	if (!member) return denied(c, forbidden);
	const id = c.req.param("id");

	const loan = await c.env.DB.prepare(
		`SELECT copy_id, lender_id FROM loans
		  WHERE id = ? AND (borrower_id = ? OR lender_id = ?) AND status = 'active'`,
	)
		.bind(id, member.id, member.id)
		.first<{ copy_id: string; lender_id: string }>();
	if (!loan) return json(c, problem(404, "Nothing to return"));

	const at = now();
	const returnedNow = `EXISTS (SELECT 1 FROM loans WHERE id = ?2 AND outcome = 'returned' AND closed_at = ?3)`;
	const [returned] = await c.env.DB.batch([
		c.env.DB.prepare(
			"UPDATE loans SET status = 'completed', outcome = 'returned', closed_at = ? WHERE id = ? AND status = 'active'",
		).bind(at, id),
		c.env.DB.prepare(
			`UPDATE copies SET state = ${BACK_WITH_OWNER}, holder_id = owner_id WHERE id = ?1 AND quantity = 1 AND ${returnedNow}`,
		).bind(loan.copy_id, id, at),
		// A pending relay on this copy is now an ordinary request from the owner.
		c.env.DB.prepare(
			`UPDATE loans SET relay_from = NULL WHERE copy_id = ?1 AND status IN ('requested', 'accepted') AND ${returnedNow}`,
		).bind(loan.copy_id, id, at),
		dropStaleHandoffs(c.env, loan.copy_id),
	]);
	if (!returned?.meta.changes) return json(c, movedOn());
	loanClosed(c.env, c.executionCtx, id, at);
	c.executionCtx.waitUntil(
		onCopyAvailable(c.env, loan.copy_id).catch((error: unknown) =>
			log.error("waitlist.offer_failed", { copyId: loan.copy_id }, error),
		),
	);
	c.executionCtx.waitUntil(
		emit(c.env, c.executionCtx, "copy.state_changed", { copyId: loan.copy_id }),
	);
	return c.body(null, 204);
});

/**
 * Push the due date back. The borrower may do it alone when nobody is waiting
 * for the work; the owner may always. Two extensions per loan.
 */
loans.post("/v1/loans/:id/extend", async (c) => {
	const { member, forbidden } = await viewerWith(c, "loans:write");
	if (!member) return denied(c, forbidden);
	const id = c.req.param("id");
	const parsed = ExtendLoan.safeParse(
		(await c.req.json().catch(() => null)) ?? {},
	);
	if (!parsed.success) return json(c, problem(422, "Invalid extension"));

	const loan = await c.env.DB.prepare(
		`SELECT l.borrower_id, l.lender_id, l.due_at, l.extensions, l.community_id, l.give, e.work_id
		   FROM loans l JOIN copies c ON c.id = l.copy_id JOIN editions e ON e.id = c.edition_id
		  WHERE l.id = ? AND (l.borrower_id = ? OR l.lender_id = ?) AND l.status = 'active'`,
	)
		.bind(id, member.id, member.id)
		.first<{
			borrower_id: string;
			lender_id: string;
			due_at: number;
			extensions: number;
			community_id: string;
			give: number;
			work_id: string;
		}>();
	if (!loan) return json(c, problem(404, "No active loan"));
	if (loan.give)
		return json(
			c,
			problem(409, "Being given", "A gift has no due date to move"),
		);
	if (loan.extensions >= MAX_EXTENSIONS)
		return json(
			c,
			problem(409, "No more extensions", "Ask the owner directly"),
		);

	if (member.id === loan.borrower_id) {
		const waiting = await c.env.DB.prepare(
			"SELECT 1 FROM waitlist WHERE work_id = ? AND community_id = ? AND member_id != ? LIMIT 1",
		)
			.bind(loan.work_id, loan.community_id, member.id)
			.first();
		if (waiting)
			return json(
				c,
				problem(409, "Someone is waiting", "Ask the owner to extend"),
			);
	}

	const base = Math.max(loan.due_at, now());
	// Counted as read: a form sent twice extends once.
	const extended = await c.env.DB.prepare(
		`UPDATE loans SET due_at = ?, extensions = extensions + 1,
		        reminded_due_at = NULL, reminded_overdue_at = NULL, escalated_at = NULL
		  WHERE id = ? AND status = 'active' AND extensions = ?`,
	)
		.bind(base + parsed.data.days * 86_400, id, loan.extensions)
		.run();
	if (!extended.meta.changes) return json(c, movedOn());
	return c.body(null, 204);
});
