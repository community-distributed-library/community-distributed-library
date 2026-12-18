import type { LibraryType } from "@cdl/contracts";
import type { Web } from "@cdl/languages";

/** A tip's name: its key among the words (`tips` in the language folders). */
export type TipId = keyof Web["tips"];

/**
 * The tips, in the order the Tips page lists them, and where each one's link
 * leads. A tip is said next to the feature it is about, behind a small
 * button, and whole on /tips: one record, so the two never differ. Its words
 * are in the language folders; a new feature gets its tip here and there.
 */
export const TIPS: Record<TipId, string> = {
	bulk: "/connect",
	away: "/settings#away",
	waiting: "/loans",
	extend: "/loans",
	limit: "/settings",
	gift: "/shelf",
};

export const tipIds = Object.keys(TIPS) as TipId[];

/**
 * Each tip's drawing, by what the library lends: a person and the thing the
 * tip is about, on plain paper, taken from one of the website's scenes
 * (apps/landing/site/images) and kept in apps/web/public/tips. It says
 * nothing the words do not, so it has no words of its own.
 */
const PICTURES: Record<LibraryType, Record<TipId, string>> = {
	books: {
		bulk: "bulk",
		away: "away",
		waiting: "waiting",
		extend: "extend",
		limit: "limit",
		gift: "gift",
	},
	things: {
		bulk: "things-bulk",
		away: "away",
		waiting: "things-waiting",
		extend: "things-extend",
		limit: "things-limit",
		gift: "things-gift",
	},
};

/** Where a tip's drawing is served from. */
export const tipPicture = (id: TipId, type: LibraryType): string =>
	`/tips/${PICTURES[type][id]}.webp`;

/** Every drawing a tip can show: what public/tips must hold. */
export const tipPictures = [
	...new Set(Object.values(PICTURES).flatMap((byTip) => Object.values(byTip))),
];
