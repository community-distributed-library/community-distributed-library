import {
	readLibraryTexts,
	type LibraryTexts,
	type LibraryType,
} from "@cdl/contracts";
import {
	FALLBACK,
	isCode,
	settle,
	speak,
	type Code,
} from "@cdl/languages/codes";
import type { Env } from "./env.ts";

/** A language this code base builds. */
export type Locale = Code;

/**
 * What a library offers and opens in, from what it stored: a language no
 * longer built is left out, and English is offered when none is left.
 */
export function offered(
	languages: string,
	preferred: string | null,
): { languages: Locale[]; defaultLocale: Locale } {
	return settle(languages.split(","), preferred) as {
		languages: Locale[];
		defaultLocale: Locale;
	};
}

/**
 * The language to write to someone in: their own while the library offers
 * it, else the library's. A choice stored long ago can name a language the
 * library has since dropped.
 */
export async function spoken(
	env: Env,
	stored: string | null | undefined,
): Promise<Locale> {
	// Never the reason a message is not sent: when the library cannot be
	// read, their own language if it is built, else English.
	const library = await theLibrary(env).catch(() => null);
	if (!library) return isCode(stored) ? stored : FALLBACK;
	return speak(stored, library.languages, library.defaultLocale) as Locale;
}

/**
 * The library's stored words as they are, every key: what a save lays its
 * changes over, so words in a language this release does not build are still
 * there when the language is back.
 */
export function storedTexts(stored: string): Record<string, unknown> {
	try {
		const parsed: unknown = JSON.parse(stored);
		return parsed && typeof parsed === "object" && !Array.isArray(parsed)
			? (parsed as Record<string, unknown>)
			: {};
	} catch {
		return {};
	}
}

/** The library this database belongs to: one library per deployment. */
export interface Library {
	id: string;
	slug: string;
	name: string;
	type: LibraryType;
	languages: Locale[];
	defaultLocale: Locale;
	compact: boolean;
	/** The day a week starts on, 0 for Sunday through 6 for Saturday. */
	weekStart: number;
	texts: LibraryTexts;
	/** The library's own colour; null wears the house green. */
	accent: string | null;
	/** How long a loan lasts where neither the copy nor its owner says. */
	loanDays: number;
}

/**
 * Each library is its own deployment with its own database, so a database
 * holds exactly one community. Anything that would otherwise reach for "the
 * first community" asks here, and finding none, or more than one, is an error
 * rather than a guess.
 */
export async function theLibrary(env: Env): Promise<Library> {
	const { results } = await env.DB.prepare(
		"SELECT id, slug, name, type, languages_offered, language_default, compact, week_start, texts, accent, loan_days FROM communities LIMIT 2",
	).all<{
		id: string;
		slug: string;
		name: string;
		type: LibraryType;
		languages_offered: string;
		language_default: string;
		compact: number;
		week_start: number;
		texts: string;
		accent: string | null;
		loan_days: number;
	}>();
	const [row, another] = results;
	if (!row || another)
		throw new Error(
			`Expected one library in this database, found ${row ? "several" : "none"}`,
		);
	return {
		id: row.id,
		slug: row.slug,
		name: row.name,
		type: row.type,
		...offered(row.languages_offered, row.language_default),
		compact: row.compact === 1,
		weekStart: row.week_start,
		texts: readTexts(row.texts),
		accent: row.accent,
		loanDays: row.loan_days,
	};
}

/** Stored words, read leniently: what does not fit is left out, a language at a time. */
export function readTexts(stored: string): LibraryTexts {
	try {
		return readLibraryTexts(JSON.parse(stored));
	} catch {
		return {};
	}
}
