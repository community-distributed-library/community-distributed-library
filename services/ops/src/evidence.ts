/**
 * What the fixer may read of an alert. The text of a Real-Time Issue holds
 * the failure's own message, and a stranger can shape a message. So the
 * fixer is given only what a stranger cannot phrase into an instruction:
 * the start of the message cut at the first mark that could open a
 * sentence of someone's own, the place, the part, and the counts.
 * Anything that is not the shape of a Real-Time Issue gives nothing.
 */

// The header is the last "' detected in <worker>." line: whatever the
// message holds comes before it, so a forged header inside it is only more
// message. The lines after it are Cloudflare's.
const HEADER =
	/^Real-Time Issue '([\s\S]*)' detected in ([^\n]*?)\.(?:\r?\n|$)/;
const CUT = /[·:'"`([{<…\r\n]/;
const FACTS = [
	"Issue ID",
	"Type",
	"Status",
	"Occurrences",
	"First observed",
	"Last observed",
];

/**
 * How much of an alert's text is kept. A text that reaches it may have been
 * cut, and then the real header may be gone and only a stranger's left.
 */
export const STORED_TEXT_LIMIT = 4000;

export function starve(text: string): string {
	if (text.length >= STORED_TEXT_LIMIT) return "";
	const header = HEADER.exec(text);
	if (!header) return "";
	const [whole, inside = "", workerText = ""] = header;

	const at = inside.lastIndexOf(" · at ");
	const message = (at === -1 ? inside : inside.slice(0, at))
		.split(CUT)[0]!
		.replace(/[^A-Za-z0-9 ._]/g, "")
		.slice(0, 60)
		.trim();
	// A place is one word: a space ends it, so no sentence is glued into it.
	const place =
		at === -1
			? ""
			: inside
					.slice(at + " · at ".length)
					.trim()
					.split(/\s/)[0]!
					.replace(/[^A-Za-z0-9_./<>-]/g, "")
					.slice(0, 120);
	const worker = /^[a-z0-9-]{1,63}$/.test(workerText) ? workerText : "";

	const head = [
		message,
		place ? `· at ${place}` : "",
		worker ? `(${worker})` : "",
	]
		.filter(Boolean)
		.join(" ");

	const seen = new Set<string>();
	const lines: string[] = [];
	for (const line of text.slice(whole.length).split("\n")) {
		const fact = /^- ([A-Za-z ]+): (\S+)\s*$/.exec(line);
		if (!fact || !FACTS.includes(fact[1]!) || seen.has(fact[1]!)) continue;
		if (!/^[A-Za-z0-9:.\-]+$/.test(fact[2]!)) continue;
		seen.add(fact[1]!);
		lines.push(`- ${fact[1]}: ${fact[2]}`);
	}
	return [head, ...lines].filter(Boolean).join("\n");
}
