import {
	Accent,
	LIBRARY_TYPES,
	type LibraryTexts,
	type LibraryType,
} from "@cdl/contracts";
import { coreRaw } from "./core.ts";
import { locales, offeredHere, type Locale } from "./i18n.ts";
import { rememberLibraryType } from "./library-type.ts";

/** What the site needs to know about the library it belongs to. */
export interface LibraryInfo {
	name: string;
	type: LibraryType;
	languages: Locale[];
	defaultLocale: Locale;
	texts: LibraryTexts;
	/** Everyone lives close by: no areas, map or distances. */
	compact: boolean;
	/** The day a week starts on, 0 for Sunday through 6 for Saturday. */
	weekStart: number;
	/** The library's own colour; null wears the house green. */
	accent: string | null;
	/** How long a loan lasts unless a copy or its owner says otherwise. */
	loanDays: number;
}

/** The library's words in one language, falling back to its plain name. */
export interface LibraryWords {
	name: string;
	shortName: string | null;
	tagline: string | null;
	about: string | null;
}

/**
 * Asked of core and kept for a minute: it is wanted on nearly every request
 * and changes about never. Saving the settings forgets it here at once; other
 * isolates catch up within the minute.
 */
// In development every request asks again, so a change (a library switched
// to things by the browser tests) shows at once.
const TTL_MS = process.env.NODE_ENV === "production" ? 60_000 : 0;
let known: { value: LibraryInfo; until: number } | null = null;

/**
 * Core not answering: a page still renders, without a name, in the language
 * the reader already chose (any built one), and in English for anyone else.
 */
const UNKNOWN: LibraryInfo = {
	name: "",
	type: "books",
	languages: [...locales],
	defaultLocale: "en",
	texts: {},
	compact: false,
	weekStart: 0,
	accent: null,
	loanDays: 21,
};

/**
 * Whether core answered for the library. A page for a person renders either
 * way; what is written in the library's name for somebody to keep (its
 * terms as Markdown) waits until it has.
 */
export function answered(info: LibraryInfo): boolean {
	return info !== UNKNOWN;
}

export async function library(): Promise<LibraryInfo> {
	if (known && known.until > Date.now()) return known.value;
	try {
		const response = await coreRaw("/v1/community", {
			headers: { accept: "application/json" },
		});
		if (!response.ok) return UNKNOWN;
		const body = (await response.json()) as Partial<LibraryInfo>;
		// Core says nothing of languages only when it is older than this
		// page: then every built language, as when it does not answer.
		const speaks = body.languages?.length
			? offeredHere(body.languages, body.defaultLocale)
			: { languages: UNKNOWN.languages, defaultLocale: locales[0]! };
		const value: LibraryInfo = {
			name: body.name ?? "",
			type: LIBRARY_TYPES.includes(body.type as LibraryType)
				? (body.type as LibraryType)
				: "books",
			languages: speaks.languages,
			defaultLocale: speaks.defaultLocale,
			texts: body.texts ?? {},
			compact: body.compact === true,
			weekStart:
				Number.isInteger(body.weekStart) &&
				(body.weekStart as number) >= 0 &&
				(body.weekStart as number) <= 6
					? (body.weekStart as number)
					: 0,
			// Only ever six hex digits: it is written into a style sheet.
			accent: Accent.safeParse(body.accent).data ?? null,
			// An older core says nothing: the length every library starts with.
			loanDays:
				Number.isInteger(body.loanDays) && (body.loanDays as number) > 0
					? (body.loanDays as number)
					: UNKNOWN.loanDays,
		};
		known = { value, until: Date.now() + TTL_MS };
		rememberLibraryType(value.type);
		return value;
	} catch {
		// Ask again next time.
		return UNKNOWN;
	}
}

export async function libraryWords(locale: Locale): Promise<LibraryWords> {
	const info = await library();
	const text = info.texts[locale] ?? {};
	return {
		name: text.name ?? info.name,
		shortName: text.shortName ?? null,
		tagline: text.tagline ?? null,
		about: text.about ?? null,
	};
}

export function forgetLibrary(): void {
	known = null;
}
