/**
 * The text after `q=` in one parameter, or undefined when it is not a weight.
 * No pattern that can backtrack: trim, check the start, trim the rest. A line
 * break inside the value was never a weight, and still is not.
 */
function weightOf(param: string): string | undefined {
	const trimmed = param.trim();
	if (!trimmed.startsWith("q=")) return undefined;
	const value = trimmed.slice(2).trim();
	return /[\n\r\u2028\u2029]/.test(value) ? undefined : value;
}

/**
 * Whether a request's Accept header names text/markdown, and likes it at
 * least as much as HTML. A browser never names it, so it always gets HTML; an
 * agent that asks for Markdown first, or only, gets Markdown.
 *
 * One rule for the project's website and for every library. This file is
 * read as it is by Node (the website's tests) and by the Workers' bundler, so
 * it imports nothing.
 */
export function prefersMarkdown(accept: string): boolean {
	let markdown = 0;
	let html = 0;
	let rank = -1;
	for (const part of accept.split(",")) {
		const [type = "", ...params] = part.trim().toLowerCase().split(";");
		// A weight is a number from 0 to 1. More than 1 counts as 1; anything
		// that is no number (q=abc, q=1.2.3, q=-1) is no wish for that type.
		const q = params
			.map((param) => weightOf(param))
			.find((value) => value !== undefined);
		const weight =
			q === undefined
				? 1
				: /^\d+(\.\d*)?$/.test(q)
					? Math.min(1, Number(q))
					: 0;
		const named = type.trim();
		if (named === "text/markdown") markdown = weight;
		// The most specific of text/html, text/* and */* is what HTML is worth.
		const specific = ["*/*", "text/*", "text/html"].indexOf(named);
		if (specific > rank) {
			rank = specific;
			html = weight;
		}
	}
	return markdown > 0 && markdown >= html;
}
