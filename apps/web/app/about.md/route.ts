import { pages, strings } from "../../lib/i18n.ts";
import { answered, library, libraryWords } from "../../lib/library.ts";
import { aboutMarkdown, markdownResponse } from "../../lib/page-markdown.ts";
import { appBase } from "../../lib/site.ts";

/**
 * The about page as Markdown, for an agent: the same text, in English. A
 * request for /about that prefers Markdown is answered with this
 * (lib/markdown.ts).
 */
export async function GET(): Promise<Response> {
	// The library first: it says whether the words are of books or of things.
	const info = await library();
	// Core did not say which library this is: the Worker answers for it
	// (lib/markdown.ts), and nobody keeps a text with no name on it.
	if (!answered(info)) return markdownResponse("", { status: 503 });
	const words = await libraryWords("en");
	return markdownResponse(
		aboutMarkdown({
			t: strings("en"),
			about: pages("en").about,
			type: info.type,
			close: info.compact,
			name: words.name,
			own: words.about,
			site: appBase().replace(/\/$/, ""),
			loanDays: info.loanDays,
		}),
		{ seconds: 3600 },
	);
}
