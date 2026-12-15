import { z } from "zod";
import { Id, Timestamp } from "./primitives.ts";
import { Condition, CopyListing, ListingSort, WorkListing } from "./copies.ts";
import { Edition, Work } from "./catalogue.ts";
import { LoanAsk } from "./asks.ts";

/**
 * Minutes a new loan request waits before its owner hears of it: until then
 * the asker can take it back and nobody is told.
 */
export const REQUEST_HOLD_MINUTES = 5;

export const LoanStatus = z.enum([
	"requested",
	"accepted",
	"declined",
	"active",
	"completed",
	"cancelled",
	"lost",
]);

export const LoanOutcome = z.enum([
	"returned",
	"relayed",
	"lost",
	"cancelled",
	"given",
]);

/** Either side puts it forward that the book stays with the borrower. */
export const ProposeGive = z.object({
	note: z.string().trim().max(280).optional(),
});

/** The other side's answer to a proposal to give. */
export const AnswerGive = z.object({ yes: z.boolean() });

export const RequestLoan = z.object({
	copyId: Id,
	/** A line to the lender: when you could collect, why this book. Optional. */
	message: z.string().trim().max(280).optional(),
	/** Of a set, how many: six of the twelve chairs. Anything else is lent whole. */
	quantity: z.number().int().min(1).max(500).default(1),
});

/**
 * Other loans between the same two people, at the same stage, decided in the
 * same go: accept them all, or hand them all over at once. Each is checked
 * on its own; those that cannot move are left as they were.
 */
export const AlsoLoans = z.object({
	also: z.array(Id).max(20).optional(),
});

/**
 * More from the person a borrower is about to meet: what is on their shelf
 * and free, the borrower's own wishes first. Empty when the owner would
 * rather not have their shelf suggested.
 */
export const MoreFromOwner = z.object({
	owner: z.object({ id: Id, displayName: z.string() }),
	/** On the borrower's list to read. */
	wished: z.array(CopyListing),
	/** The rest: same author first, then newest. */
	more: z.array(CopyListing),
});

/** A loan as either party sees it: the counterparty reduced to a name and area label. */
export const LoanView = z.object({
	id: Id,
	/** Messages and moderators' replies the viewer has not seen yet. */
	unread: z.number().int().nonnegative().default(0),
	status: LoanStatus,
	message: z.string().nullable(),
	requestedAt: Timestamp,
	decidedAt: Timestamp.nullable(),
	/** Set when the book changes hands; the timer starts here. */
	startedAt: Timestamp.nullable(),
	dueAt: Timestamp.nullable(),
	closedAt: Timestamp.nullable(),
	/** How a closed loan ended. */
	outcome: LoanOutcome.nullable().default(null),
	/** A give-away loan: the book is the borrower's to keep once handed over. */
	give: z.boolean().default(false),
	/** A proposal to give, waiting for the other side's answer. */
	giveProposal: z
		.object({
			by: z.enum(["borrower", "lender"]),
			at: Timestamp,
			note: z.string().nullable(),
		})
		.nullable()
		.default(null),
	/** Neighbours waiting for this work, shown before agreeing to give. */
	giveWaiting: z.number().int().nonnegative().default(0),
	/** How many of the set this loan is for; 1 for anything lent whole. */
	quantity: z.number().int().positive().default(1),
	/** Seconds until this side may nudge again; 0 means now. */
	nudgeCooldown: z.number().int().nonnegative(),
	/** How many times the due date was pushed back. */
	extensions: z.number().int().nonnegative(),
	/** Someone is on the waitlist for this work: extensions need the owner. */
	someoneWaiting: z.boolean(),
	/**
	 * Accepted over a day ago and still no time put forward to hand it over;
	 * set only for the two people who meet.
	 */
	needsTime: z.boolean().default(false),
	/**
	 * The time on the table to hand it over (out or back), if any: the day,
	 * the part of it, and whether both have agreed yet.
	 */
	meeting: z
		.object({
			day: z.string(),
			period: z.enum(["morning", "afternoon", "evening"]),
			agreed: z.boolean(),
			/**
			 * Agreed, over, and the viewer one of the two who meet: "They didn't
			 * come" is theirs to tap.
			 */
			missable: z.boolean().default(false),
		})
		.nullable()
		.default(null),
	/**
	 * Set when the loan began as an ask (asks.ts): what was asked for, and
	 * when the lender said to come by. Its item is on no shelf, so it has no
	 * page of its own to visit.
	 */
	ask: LoanAsk.nullable().default(null),
	copy: z.object({
		id: Id,
		/** The book's own page. */
		workId: Id,
		title: z.string(),
		authors: z.array(z.string()),
		coverUrl: z.string().nullable(),
		condition: Condition,
		/** The size of the set: 12, of which this loan is `quantity`. */
		quantity: z.number().int().positive().default(1),
	}),
	borrower: z.object({
		id: Id,
		displayName: z.string(),
		areaLabel: z.string().nullable(),
		/** Suspended by the moderators: not to be messaged or nudged; they handle it. */
		suspended: z.boolean().default(false),
	}),
	lender: z.object({
		id: Id,
		displayName: z.string(),
		areaLabel: z.string().nullable(),
		suspended: z.boolean().default(false),
	}),
	/** Set on a relay: the current holder who will hand the book over instead of the owner. */
	relayFrom: z
		.object({
			id: Id,
			displayName: z.string(),
			suspended: z.boolean().default(false),
		})
		.nullable(),
});

export const MyLoans = z.object({
	borrowing: z.array(LoanView),
	lending: z.array(LoanView),
	/** Relays I am handing over as the current holder. */
	relaying: z.array(LoanView),
});

/** The storefront: available copies, newest first, no query needed. */
export const BrowseRequest = z.object({
	/** Radius in metres. None unless the member asks: the whole library is in reach. */
	within: z.number().int().positive().max(20_000).optional(),
	/**
	 * One member's shelf, as seen from a book page. Any id is accepted: this
	 * narrows a listing rather than fetching a member, so an id nobody holds
	 * is an empty shelf, not an error.
	 */
	owner: z.string().min(1).max(64).optional(),
	/** Up to ten pages, so "more" can be reopened from a link or the Back button. */
	limit: z.number().int().positive().max(240).default(24),
	offset: z.number().int().nonnegative().default(0),
	sort: ListingSort.default("new"),
	/** Hide books nobody can borrow today. */
	availableOnly: z.boolean().default(false),
	/**
	 * The viewer's own copies are left out: browsing is for finding something
	 * to borrow. Asking for them back is the special case.
	 */
	includeOwn: z.boolean().default(false),
	/** Books the viewer has read are left out too, unless asked for. */
	includeRead: z.boolean().default(false),
});

/**
 * The books a member wants to read: those with copies here, as browse shows
 * them, and those nobody here has any more.
 */
export const WishlistResponse = z.object({
	results: z.array(WorkListing),
	withoutCopies: z.array(
		z.object({ id: Id, title: z.string(), authors: z.array(z.string()) }),
	),
});

export const BrowseResponse = z.object({
	results: z.array(WorkListing),
	/** How many books match in all, whatever this page holds. */
	total: z.number().int().nonnegative(),
	nextOffset: z.number().int().nonnegative().nullable(),
});

/** A book page: the work, its editions, and every copy the viewer may request. */
export const WorkPage = z.object({
	work: Work,
	editions: z.array(Edition),
	copies: z.array(
		CopyListing.extend({
			/** True for the viewer's own copies — shown, not requestable. */
			mine: z.boolean(),
			/** The viewer's open request on this copy, if any. */
			myLoanId: Id.nullable(),
			/** Where that request stands: asked, agreed, or with the viewer. */
			myLoanStatus: z
				.enum(["requested", "accepted", "active"])
				.nullable()
				.default(null),
			/** When it is due back, once it is with the viewer. */
			myLoanDue: Timestamp.nullable().default(null),
			/** On loan with relay allowed: the viewer may ask to be next. */
			relayable: z.boolean(),
			/** Someone else on the waitlist has first dibs until then. */
			heldUntil: Timestamp.nullable(),
			/** Held for the viewer, from the waitlist, until then: theirs to ask for. */
			heldForMe: Timestamp.nullable().default(null),
			/**
			 * How many days a loan of this copy lasts: the copy's own, else its
			 * owner's, else the library's. Null where it is not known.
			 */
			loanDays: z.number().int().positive().nullable().default(null),
		}),
	),
	/** The viewer's place in the queue for this work, if any. */
	myWaitlist: z
		.object({ id: Id, position: z.number().int().positive() })
		.nullable(),
	/** The viewer marked this book as read. */
	read: z.boolean(),
	/** The book is on the viewer's wishlist. */
	wished: z.boolean(),
});

export type LoanOutcome = z.infer<typeof LoanOutcome>;
export type ProposeGive = z.input<typeof ProposeGive>;
export type AnswerGive = z.infer<typeof AnswerGive>;
export type LoanStatus = z.infer<typeof LoanStatus>;
export type AlsoLoans = z.infer<typeof AlsoLoans>;
export type MoreFromOwner = z.infer<typeof MoreFromOwner>;
export type RequestLoan = z.input<typeof RequestLoan>;
export type LoanView = z.infer<typeof LoanView>;
export type MyLoans = z.infer<typeof MyLoans>;
export type BrowseRequest = z.input<typeof BrowseRequest>;
export type BrowseResponse = z.infer<typeof BrowseResponse>;
export type WishlistResponse = z.infer<typeof WishlistResponse>;
export type WorkPage = z.infer<typeof WorkPage>;
