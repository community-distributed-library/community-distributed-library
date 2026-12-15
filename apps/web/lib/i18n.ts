import type { SuggestedAccent } from "@cdl/contracts";
import { languages, type Pages, type Web } from "@cdl/languages";
import { settle } from "@cdl/languages/codes";
import { libraryType } from "./library-type.ts";
import { dateFormat } from "./dates.ts";
/**
 * The languages this codebase speaks: the folders of @cdl/languages, English
 * first. Nothing in this file knows one by name.
 */
export const locales = languages.codes;
export type Locale = (typeof locales)[number];

/**
 * Direction is set once, on <html>. Nothing else in the app branches on it —
 * logical CSS does the rest (packages/design/frontend-conventions.md).
 */
export function direction(locale: string): "ltr" | "rtl" {
	return languages.meta(locale).dir;
}

/** Whether this is a language built here. */
export const isLocale = (value: unknown): value is Locale =>
	typeof value === "string" && (locales as readonly string[]).includes(value);

/** A language's name as it writes it itself: what a switch to it says. */
export const languageName = (code: string): string => languages.meta(code).name;

/** Listed as partial: some of it is still said in English. */
export const isPartial = (code: string): boolean => languages.partial(code);

/** Whether the app's own font carries the language's Hebrew letters. */
export const writtenInHebrew = (code: string): boolean =>
	languages.meta(code).script === "hebrew";

/**
 * What core says a library offers, settled against what this build has, by
 * the rule core itself uses: a language not built is left out, and a default
 * that is not offered gives way to the first that is.
 */
export function offeredHere(
	offered: readonly string[] | undefined,
	preferred: string | undefined,
): { languages: Locale[]; defaultLocale: Locale } {
	return settle(offered ?? [], preferred, locales) as {
		languages: Locale[];
		defaultLocale: Locale;
	};
}

/**
 * The languages an admin ticked on the settings form, and which rule the
 * choice breaks, if any: none ticked, or a default that is not among them. A
 * page opened before there were ticks sends one list, "a,b": read that too.
 */
export function chosenLanguages(
	ticked: readonly string[],
	preferred: string,
): { languages: string[]; error: "languages" | "default" | null } {
	const chosen = ticked
		.flatMap((value) => value.split(","))
		.map((code) => code.trim())
		.filter(Boolean);
	return {
		languages: chosen,
		error: !chosen.length
			? "languages"
			: chosen.includes(preferred)
				? null
				: "default",
	};
}

/**
 * The languages to switch to: every one the library offers but the one being
 * read, each by its own name. One with two languages, none with one.
 */
export function otherLanguages(
	current: string,
	offered: readonly string[],
	name: (code: string) => string = languageName,
): { code: string; name: string; href: string }[] {
	return offered
		.filter((code) => code !== current)
		.map((code) => ({ code, name: name(code), href: `/locale/${code}` }));
}

/**
 * The language a picture the server draws (the share card, the join sign) is
 * written in. Its font has Latin and Hebrew; a language in another script is
 * drawn in the library's own language, and in English if that has no letters
 * in the font either.
 */
export function drawable(
	asked: string,
	fallback: string,
	script: (code: string) => string = (code) => languages.meta(code).script,
): string {
	const can = (code: string) => script(code) !== "other";
	// English is first in the list, and its letters are in every font.
	return can(asked) ? asked : can(fallback) ? fallback : locales[0]!;
}

/** A name from a table of names, when the table has it. */
const named = (names: Record<string, string>, key: string) => names[key];

/**
 * The strings the app puts together itself: which wording a copy's state calls
 * for, a name looked up in a table, a date formatted in the library's time
 * zone. The decisions are here, once; the words are in the language's folder.
 */
function helpers(locale: Locale, w: Web) {
	const availabilityOf = (copy: {
		state: string;
		lending: string;
		relayAllowed: boolean;
		ownerAtLimit?: boolean;
		ownerAway?: boolean;
		ownerAwayFrom?: number | null;
		ownerBackOn?: number | null;
		quantity?: number;
		free?: number | null;
	}): string => {
		// The book is on its shelf, its owner is not here to hand it over.
		if (copy.ownerAway && copy.state === "shelved") {
			if (!copy.ownerBackOn) return w.availabilityAway;
			const back = dateFormat(w.dateTags.awayBack, {
				day: "numeric",
				month: "short",
			}).format(copy.ownerBackOn * 1000);
			return w.availabilityAwayBack(back);
		}
		// Away later: said now, so nobody plans a pick-up on a day not offered.
		if (
			copy.ownerBackOn &&
			copy.ownerAwayFrom &&
			copy.state === "shelved" &&
			copy.lending === "lendable" &&
			!copy.ownerAtLimit &&
			copy.free !== 0
		) {
			const day = dateFormat(w.dateTags.awayBack, {
				day: "numeric",
				month: "short",
			});
			return w.availabilityAwayAhead(
				day.format(copy.ownerAwayFrom * 1000),
				day.format(copy.ownerBackOn * 1000),
			);
		}
		// The owner has as many out as they lend at once: listed, not lendable today.
		if (copy.ownerAtLimit && copy.state === "shelved") {
			return w.availabilityOwnerFull;
		}
		// A set: how many of it are free right now.
		if (
			copy.state === "shelved" &&
			copy.lending === "lendable" &&
			copy.quantity !== undefined &&
			copy.quantity > 1 &&
			copy.free != null
		) {
			if (copy.free === 0) return w.availabilityAllOut;
			return w.availabilityFreeOf(copy.free, copy.quantity);
		}
		if (copy.state === "shelved" && copy.lending === "lendable") {
			return copy.relayAllowed ? w.availabilityFreeRelay : w.availabilityFree;
		}
		if (copy.state === "shelved" && copy.lending === "reference") {
			return w.availabilityReference;
		}
		if (copy.state === "shelved") return w.availabilityPaused;
		if (copy.state === "on_loan" && copy.relayAllowed) {
			return w.availabilityOnLoanRelay;
		}
		return named(w.stateNames, copy.state) ?? copy.state;
	};
	return {
		availability: availabilityOf,
		remindersRan: (summary: string) => {
			const [sent = "0", escalated = "0"] = summary.split(" ");
			return w.remindersRanLine(sent, escalated);
		},
		coversTaken: (summary: string) => {
			const [taken = "0", failed = "0"] = summary.split(" ");
			return w.coversTakenLine(taken, failed);
		},
		periodName: (p: string) => named(w.periodNames, p) ?? p,
		weekdayName: (d: number) =>
			dateFormat(locale, { weekday: "short" }).format(
				new Date(Date.UTC(2024, 0, 7 + d)),
			),
		weekdayLong: (d: number) =>
			dateFormat(locale, { weekday: "long" }).format(
				new Date(Date.UTC(2024, 0, 7 + d)),
			),
		/** The suggested colours' names, as Flat UI gives them in English. */
		accentName: (id: SuggestedAccent) => w.accentNames[id],
		memberStatusName: (status: string) =>
			named(w.memberStatusNames, status) ?? status,
		/** The date is written the way `loc` writes dates. */
		webhookLast: (status: number | null, at: number, loc: string) =>
			`${w.webhookLastLabel} ${status ?? "—"} ${dateFormat(
				languages.web(loc, "books").dateTags.webhookLast,
				{ dateStyle: "short", timeStyle: "short" },
			).format(at * 1000)}`,
		askByText: (by: string) =>
			by === "today"
				? w.askByToday
				: by === "week"
					? w.askByWeek
					: w.askByNoRush,
		askDaysText: (days: number) =>
			days <= 1 ? w.askDaysDay : days <= 3 ? w.askDaysWeekend : w.askDaysWeek,
		/** When the asker may come by, as the one who offered said it. */
		comeText: (come: string, time: string | null) =>
			come === "now"
				? w.comeNow(time ?? "")
				: come === "later"
					? w.comeLater(time ?? "")
					: w.comeUsual,
		copiesBadge: (total: number, available: number, mine: boolean) => {
			if (total === 1 && mine) return w.copiesBadgeYours;
			if (available === 0) return w.copiesBadgeAllOut;
			if (total === 1) return w.copiesBadgeAvailable;
			return w.copiesBadgeFreeOf(available, total);
		},
		myLoanBadge: (status: "requested" | "accepted" | "active") =>
			w.myLoanBadgeNames[status],
		withYou: (due: string | null) => (due ? w.withYouUntil(due) : w.withYouNow),
		/** "Thursday 20 Nov", in the library's time zone. */
		inviteDay: (seconds: number) =>
			dateFormat(w.dateTags.inviteDay, {
				weekday: "long",
				day: "numeric",
				month: "short",
			}).format(seconds * 1000),
		contactTopicName: (topic: string) =>
			named(w.contactTopicNames, topic) ?? topic,
		logAction: (action: string) => named(w.logActionNames, action) ?? action,
		reportKindName: (k: string) => named(w.reportKindNames, k) ?? k,
		reportKindHint: (k: string) => named(w.reportKindHints, k) ?? "",
		reportStatusName: (status: string) =>
			named(w.reportStatusNames, status) ?? status,
		booksFrom: (name: string) =>
			name ? w.booksFromName(name) : w.booksFromMember,
		conditionName: (c: string) => named(w.conditionNames, c) ?? c,
		stateName: (s: string) => named(w.stateNames, s) ?? s,
		/** A loan that ended in a gift is completed too, but not returned. */
		loanStatus: (s: string, outcome?: string | null) =>
			(s === "completed" && outcome === "given"
				? w.loanStatusNames.given
				: named(w.loanStatusNames, s)) ?? s,
	};
}

/** A language's words (@cdl/languages), and what the app makes of them. */
export type Strings = Web & ReturnType<typeof helpers>;

/**
 * Every word on screen, in the reader's language and the library's type: a
 * library of things lays what it says differently over the book words
 * (things.ts in the language's folder).
 */
export function strings(locale: Locale): Strings {
	const words = languages.web(locale, libraryType());
	return { ...words, ...helpers(locale, words) };
}

/**
 * The long pages' prose (about, connect, terms, privacy) and the error page's
 * words: each page in the reader's language, or in English where that
 * language has not written it.
 */
export function pages(locale: Locale): Pages {
	return languages.pages(locale);
}

/** Distances and numbers go through Intl, never string concatenation. */
export function formatDistance(
	locale: Locale,
	metres: number | null,
): string | null {
	if (metres === null) return null;
	const formatter = new Intl.NumberFormat(locale, {
		style: "unit",
		unit: metres >= 1000 ? "kilometer" : "meter",
		maximumFractionDigits: metres >= 1000 ? 1 : 0,
	});
	return formatter.format(metres >= 1000 ? metres / 1000 : metres);
}
