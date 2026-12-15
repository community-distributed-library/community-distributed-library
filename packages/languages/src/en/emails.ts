/**
 * The words of every message the library sends, by email or as a notification
 * on a device. One entry per kind of message; each is given that message's
 * fields and gives back what it says: the subject, the lines above the link
 * (`lead`) and the line below it (`tail`). What a message is made of (the
 * link, a sign-in code, the HTML around the words) is the email Worker's
 * (services/notify/src/templates.ts), not a language's.
 *
 * This file is the reference: another language's emails.ts has the same
 * entries, each taking the same fields. A language still being translated may
 * leave any message out, and that message is then sent in English, whole.
 *
 * `things` is true in a library that lends things, not books.
 */

/** What a message says. */
export interface Words {
	subject: string;
	lead: string;
	tail: string;
}

const quoted = (title: string) => `“${title}”`;

/** What happens after a gift's pause, for the new owner; the date may move. */
const afterPause = (waiting: boolean | undefined) =>
	waiting
		? "It stays with you for 30 days, then goes back on the library shelf, as neighbours are waiting for it. If you need longer, you can push the date back on its page."
		: "It stays with you for 30 days, then goes back on the library shelf. You can push the date back on its page, or keep it to yourself there.";

export const emails = {
	magic_link: ({
		expiresInMinutes,
	}: {
		expiresInMinutes: number;
	}): Words & { code: string } => ({
		subject: "Your sign-in link for the Community Library",
		lead: "Tap to sign in:",
		/** Above the code to type instead of following the link. */
		code: "Opened in another app? Type this code where you asked. Never share it:",
		tail: `Works for ${expiresInMinutes} minutes, once. In junk? Mark it "not junk". Did not ask? Ignore this.`,
	}),

	/** The neighbour a member invited has joined. */
	invite_joined: ({ memberName }: { memberName: string }): Words => ({
		subject: `${memberName} joined from your invite`,
		lead: `${memberName} used your invite and is now a member of the library.`,
		tail: "Say hello to them yourself, the way you sent the invite: a familiar face is a good start. Your invites are on your settings page.",
	}),

	/** Only ever a notification on a device: it checks that they arrive. */
	push_test: (): Words => ({
		subject: "Notifications work",
		lead: "This is how the library's notifications look on this device.",
		tail: "",
	}),

	invitation: ({
		inviterName,
		communityName,
		expiresInDays,
		things,
	}: {
		inviterName: string;
		communityName: string;
		expiresInDays: number;
		things: boolean;
	}): Words => ({
		subject: `${inviterName} invited you to the ${communityName}`,
		lead: things
			? "A neighbourhood library where people lend each other things: tools, gear and whatever else they have. Click the link to join:"
			: "A neighbourhood library where people lend each other books. Click the link to join:",
		tail: `The link works for ${expiresInDays} days and only once, and signs you in. If this landed in your junk folder, mark it "not junk" and add us to your contacts. If you were not expecting it, ignore it.`,
	}),

	loan_request: ({
		borrowerName,
		bookTitle,
		note,
		relay,
		away,
		things,
	}: {
		borrowerName: string;
		bookTitle: string;
		/** The borrower's own words, if they wrote any. */
		note: string | null;
		/** It is out on loan, and would pass straight from that borrower. */
		relay: boolean;
		/** The reader is away today. */
		away?: boolean | undefined;
		things: boolean;
	}): Words => {
		const later = away
			? "\n\nYou are away, so no pick-up is offered on your away days. If you accept, you meet after you are back."
			: "";
		const said = note ? `\n\n“${note}”` : "";
		const passing = relay
			? things
				? "\n\nIt is currently with another borrower; if you accept, it passes straight on instead of coming back to you first."
				: "\n\nThe book is currently with another reader; if you accept, it passes straight on instead of coming back to you first."
			: "";
		return {
			subject: `${borrowerName} would like to borrow ${quoted(bookTitle)}`,
			lead: `${borrowerName} is asking to borrow ${quoted(bookTitle)}.${said}${passing}${later}`,
			tail: "Accept or decline on your loans page. No explanation needed.",
		};
	},

	loan_decision: ({
		bookTitle,
		lenderName,
		accepted,
	}: {
		bookTitle: string;
		lenderName: string;
		accepted: boolean;
	}): Words =>
		accepted
			? {
					subject: `${quoted(bookTitle)} — ${lenderName} said yes`,
					lead: `${lenderName} accepted your request for ${quoted(bookTitle)}. It is reserved for you.`,
					tail: "Next: arrange the handoff on your loans page.",
				}
			: {
					subject: `${quoted(bookTitle)} — not this time`,
					lead: `${lenderName} cannot lend ${quoted(bookTitle)} right now.`,
					tail: "There may be another copy nearby.",
				},

	/** A line from the other person on a loan. */
	loan_message: ({
		fromName,
		bookTitle,
		body,
	}: {
		fromName: string;
		bookTitle: string;
		body: string;
	}): Words => ({
		subject: `${fromName} about ${quoted(bookTitle)}`,
		lead: `${fromName} wrote about ${quoted(bookTitle)}:\n\n“${body}”`,
		tail: "Reply on the loan page.",
	}),

	/** A reminder one member sends another, worded by where the loan is. */
	loan_nudge: ({
		fromName,
		bookTitle,
		stage,
		days,
	}: {
		fromName: string;
		bookTitle: string;
		stage: "answer" | "handoff" | "due" | "overdue";
		/** Days until it is due (`due`), or days late (`overdue`). */
		days: number;
	}): Words => {
		const book = quoted(bookTitle);
		return {
			subject: `A reminder about ${book}`,
			lead: {
				answer: `${fromName} is still waiting for an answer about ${book}.`,
				handoff: `${fromName} reminds you: ${book} is accepted — the handoff is still to arrange.`,
				due: `${fromName} reminds you: ${book} is due back in ${days} days.`,
				overdue: `${fromName} reminds you: ${book} is ${days} days overdue.`,
			}[stage],
			tail: "Reply on the loan page.",
		};
	},

	/** The library's own reminder: no person sent it. */
	loan_reminder: ({
		otherName,
		bookTitle,
		stage,
		days,
	}: {
		otherName: string;
		bookTitle: string;
		stage: "unanswered" | "due_soon" | "overdue";
		days: number;
	}): Words => {
		const book = quoted(bookTitle);
		return {
			subject: {
				unanswered: `A request is waiting: ${book}`,
				due_soon: `Due soon: ${book}`,
				overdue: `Overdue: ${book}`,
			}[stage],
			lead: {
				unanswered: `${otherName} asked to borrow ${book} ${days} days ago and is still waiting for an answer.`,
				due_soon: `${book} from ${otherName} is due back in ${days} days.`,
				overdue: `${book} from ${otherName} is ${days} days overdue.`,
			}[stage],
			tail: "An automatic reminder from the library. Reply on the loan page.",
		};
	},

	/** For moderators: the loans that need a person. */
	librarian_digest: ({
		items,
	}: {
		items: readonly {
			bookTitle: string;
			borrowerName: string;
			lenderName: string;
			daysOverdue: number;
		}[];
	}): Words => {
		const lines = items
			.map(
				(item) =>
					`${quoted(item.bookTitle)} — ${item.borrowerName} borrowed from ${item.lenderName}, ${item.daysOverdue} days overdue`,
			)
			.join("\n");
		return {
			subject: `Loans that need a moderator (${items.length})`,
			lead: `These loans crossed the 14-day line:\n\n${lines}`,
			tail: "No fines, no blocking — a conversation. The list is on the moderator page.",
		};
	},

	/** Keeping an item at the end of a loan: asked, answered, or moved to the queue. */
	loan_give: ({
		bookTitle,
		otherName: name,
		stage,
		by,
		note,
		waiting,
	}: {
		bookTitle: string;
		otherName: string;
		/** `queued`: the reader had asked for it, it was given, they now wait. */
		stage: "proposed" | "agreed" | "declined" | "queued";
		/** Who put it forward. */
		by: "borrower" | "lender";
		/** The line that came with a proposal. */
		note?: string | null | undefined;
		/** Others wait for it: it goes back on the shelf, it is not kept. */
		waiting?: boolean | undefined;
		things: boolean;
	}): Words => {
		const item = quoted(bookTitle);
		// The line that came with a proposal belongs to the proposal alone.
		const said = note ? `\n\n“${note}”` : "";
		const done = "The loan page shows what happened.";
		switch (stage) {
			case "proposed":
				return by === "borrower"
					? {
							subject: `${name} would like to keep ${item}`,
							lead: `${name} asks whether they can keep ${item} instead of returning it.${said}`,
							tail: "Answer on the loan page. Saying no changes nothing: the loan carries on.",
						}
					: {
							subject: `${name} offers you ${item} to keep`,
							lead: `${name} offers to let you keep ${item}, with no need to return it.${said}`,
							tail: "Answer on the loan page. Saying no changes nothing: the loan carries on.",
						};
			case "agreed":
				return by === "borrower"
					? {
							subject: `${item} is yours`,
							lead: `${name} said yes: ${item} is yours, and there is nothing to return.`,
							tail: afterPause(waiting),
						}
					: {
							subject: `${name} will keep ${item}`,
							lead: `${name} accepted: ${item} stays with them and will not come back to you.`,
							tail: done,
						};
			case "declined":
				return by === "borrower"
					? {
							subject: `${name} would like ${item} back`,
							lead: `${name} would rather have ${item} back.`,
							tail: "The loan carries on as before. You can ask again later.",
						}
					: {
							subject: `${name} will return ${item}`,
							lead: `${name} would rather return ${item}.`,
							tail: "The loan carries on as before. You can offer again later.",
						};
			case "queued":
				return {
					subject: `${item} was given away, you are on the waiting list`,
					lead: `${item}, which you asked for, was given to the neighbour who had it, so your request is closed. You are now on the waiting list for it.`,
					tail: "You keep your place from when you asked. When it is back on the library shelf, you will be offered it.",
				};
		}
	},

	/** A given item is about to go back on the library shelf, or has. */
	shelf_return: ({
		bookTitle,
		at,
		stage,
		waiting,
	}: {
		bookTitle: string;
		/** When it goes back, in seconds since 1970. */
		at: number;
		stage: "soon" | "back";
		waiting?: boolean | undefined;
		things: boolean;
	}): Words => {
		const item = quoted(bookTitle);
		const date = new Date(at * 1000).toLocaleDateString("en-GB", {
			day: "numeric",
			month: "long",
			timeZone: "UTC",
		});
		return stage === "soon"
			? {
					subject: `${item} goes back on the library shelf on ${date}`,
					lead: `${item}, which you were given, goes back on the library shelf on ${date}, and neighbours will be able to borrow it.`,
					tail: waiting
						? "Neighbours are waiting for it. If you need longer, you can push the date back on its page."
						: "If you need longer, you can push the date back on its page, or keep it to yourself there.",
				}
			: {
					subject: `${item} is back on the library shelf`,
					lead: `${item} is back on the library shelf, and neighbours can borrow it again.`,
					tail: "You can change that at any time on its page.",
				};
	},

	/** A time to hand it over: proposed, or agreed. */
	handoff: ({
		bookTitle,
		otherName,
		stage,
		day,
		period,
		place,
		code,
	}: {
		bookTitle: string;
		otherName: string;
		stage: "proposed" | "agreed";
		/** The day, as the library writes it. */
		day: string;
		period: "morning" | "afternoon" | "evening";
		/** Where to meet, only when this reader may know. */
		place: string | null;
		/** The code the lender reads out, only for the lender. */
		code: string | null;
	}): Words => {
		const book = quoted(bookTitle);
		const when = `${day} ${
			{
				morning: "in the morning",
				afternoon: "in the afternoon",
				evening: "in the evening",
			}[period]
		}`;
		if (stage === "proposed")
			return {
				subject: `A time for ${book}`,
				lead: `${otherName} proposes handing over ${book} ${when}.`,
				tail: "Confirm on the loan page, or propose another time.",
			};
		const details = [
			place ? `Where: ${place}` : null,
			code
				? `Handoff code: ${code} — read it out to the borrower when you meet`
				: null,
		]
			.filter(Boolean)
			.join("\n");
		return {
			subject: `Agreed: ${book}, ${when}`,
			lead: `${otherName} confirmed. ${book} ${when}.\n\n${details}`,
			tail: "The details are on the loan page too.",
		};
	},

	/** What a reader waited for is free, and held for them for a while. */
	waitlist_offer: ({
		bookTitle,
		ownerName,
		hours,
		things,
	}: {
		bookTitle: string;
		ownerName: string;
		hours: number;
		things: boolean;
	}): Words => {
		const book = quoted(bookTitle);
		return {
			subject: `${book} is free — held for you`,
			lead: `${things ? "" : "A copy of "}${book} (${ownerName}'s) is free now. It is held for you for ${hours} hours; after that it goes to the next in line.`,
			tail: things
				? "Request it from its page."
				: "Request it from the book page.",
		};
	},

	/** Something on a reader's list is free to borrow. Nothing is held. */
	wishlist_available: ({
		bookTitle,
		ownerName,
		things,
	}: {
		bookTitle: string;
		ownerName: string;
		things: boolean;
	}): Words => {
		const book = quoted(bookTitle);
		return {
			subject: `${book} is free to borrow`,
			lead: things
				? `From your list: ${book} (${ownerName}'s) is free now.`
				: `A book on your list: a copy of ${book} (${ownerName}'s) is free now.`,
			tail: things
				? "Ask for it from its page."
				: "Ask for it from the book page.",
		};
	},

	/** For moderators: a member filed a report. */
	report: ({
		reportKind,
		reporterName,
		subjectName,
		bookTitle,
		body,
	}: {
		/** damage, loss, no_show, conduct or other. */
		reportKind: string;
		reporterName: string;
		subjectName: string | null;
		bookTitle: string | null;
		body: string | null;
	}): Words => {
		const kind =
			{
				damage: "damage",
				loss: "loss",
				no_show: "no-show",
				conduct: "conduct",
				other: "other",
			}[reportKind] ?? reportKind;
		// Written from the help page: no loan, and nobody it is about. It is a
		// message to answer, not a report on a neighbour.
		if (!subjectName && reportKind === "other") {
			const said = [
				bookTitle ? `About: ${quoted(bookTitle)}` : null,
				body ? `“${body}”` : null,
			]
				.filter(Boolean)
				.join("\n");
			return {
				subject: `${reporterName} wrote to the moderators`,
				lead: `${reporterName} wrote to the moderators.\n\n${said}`,
				tail: "This needs a person, not a system. Read it and answer from the moderator page.",
			};
		}
		const about = [
			bookTitle ? `Book: ${quoted(bookTitle)}` : null,
			subjectName ? `About: ${subjectName}` : null,
			body ? `“${body}”` : null,
		]
			.filter(Boolean)
			.join("\n");
		return {
			subject: `New report (${kind}) from ${reporterName}`,
			lead: `${reporterName} filed a ${kind} report.\n\n${about}`,
			tail: "This needs a person, not a system. The list is on the moderator page.",
		};
	},

	/** A reply on a report, or what the moderators decided about it. */
	report_update: ({
		bookTitle,
		event,
		toModerators,
		body,
	}: {
		bookTitle: string | null;
		event: "reply" | "resolved" | "dismissed";
		/** Going to the moderators (the reporter replied), or to the reporter. */
		toModerators: boolean;
		body: string | null;
	}): Words => {
		const about = bookTitle ? ` (${quoted(bookTitle)})` : "";
		const lead =
			event === "reply"
				? toModerators
					? `A new reply on a report${about}`
					: `The moderators wrote about your report${about}`
				: event === "resolved"
					? `Your report has been dealt with${about}`
					: `Your report was closed${about}`;
		return {
			subject: lead,
			lead: body ? `${lead}\n\n“${body}”` : lead,
			tail: "Only you and the moderators see this.",
		};
	},

	/** For the owner: their book reached its next reader damaged. */
	copy_damage: ({
		bookTitle,
		reporterName,
		fromName,
		body,
	}: {
		bookTitle: string;
		reporterName: string;
		/** Who handed it over, when that was not the owner. */
		fromName: string | null;
		body: string | null;
	}): Words => {
		const from = fromName ? ` (passed on by ${fromName})` : "";
		const lead = `${reporterName} says ${quoted(bookTitle)} arrived damaged${from}.`;
		return {
			subject: lead,
			lead,
			tail: [
				body ? `“${body}”` : null,
				"The moderators have the same report. What to do about it is yours to decide.",
			]
				.filter(Boolean)
				.join("\n\n"),
		};
	},

	/**
	 * For whoever runs the library: somebody wrote to them. The email carries
	 * their words and who they are; these are the subject and the last line.
	 */
	contact: ({
		topic,
		who,
	}: {
		topic: "feedback" | "data" | "complaint";
		/** Their name and address, or the address alone. */
		who: string;
	}): { subject: string; tail: string } => ({
		subject: `Library ${
			{
				feedback: "feedback",
				data: "data request",
				complaint: "complaint",
			}[topic] ?? topic
		} from ${who}`,
		tail: "Reply straight to that address. A data request under UK data protection law has one month to be answered.",
	}),

	/** An ask as it moves: asked, offered, taken, or sorted without yours. */
	ask: ({
		stage,
		what: asked,
		otherName: name,
		offered: theirs,
		by,
	}: {
		stage: "new" | "offer" | "taken" | "sorted";
		/** The kind of thing asked for: "Saw". */
		what: string;
		/** The asker; for `offer`, the neighbour who offered. */
		otherName: string;
		/** What theirs is ("Hand saw"), for `offer` and `taken`. */
		offered: string | null;
		/** How soon it is needed, for `new`. */
		by: "today" | "week" | "whenever" | null;
	}): Words => {
		const what = quoted(asked);
		const offered = theirs ? quoted(theirs) : what;
		switch (stage) {
			case "new": {
				const when = {
					today: "today",
					week: "this week",
					whenever: "no rush",
				}[by ?? "whenever"];
				return {
					subject: `${name} is looking for ${what} (${when})`,
					lead: `${name} asked the neighbours for ${what}. Needed: ${when}. If you have one, you can offer yours.`,
					tail: "Offering puts nothing on your shelf.",
				};
			}
			case "offer":
				return {
					subject: `${name} has ${offered} for you`,
					lead: `You asked for ${what}, and ${name} offers ${offered}. Take the offer and you will see where to come.`,
					tail: "If several neighbours offered, you choose one.",
				};
			case "taken":
				return {
					subject: `${name} took your offer`,
					lead: `${name} would like to borrow your ${offered}. The loan page shows when they are coming and the code for handing it over.`,
					tail: "It is not on the shelves unless you choose so.",
				};
			case "sorted":
				return {
					subject: `${what}: sorted, thank you`,
					lead: `${name} no longer needs ${what}. Thank you for offering.`,
					tail: "Want to keep yours on your shelf for next time? Choose on your loans page.",
				};
		}
	},
};

export type Emails = typeof emails;
