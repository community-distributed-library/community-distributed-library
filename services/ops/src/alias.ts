import type { Library } from "./env.ts";

/**
 * The fixer never holds a library's name: it is given `library-1`,
 * `library-2`, … in the manifest's order, and its answers are written with
 * those (docs/runbooks/repair.md). Pure; index.ts applies it to the fixer's
 * calls only.
 */

/** Each slug to its alias. */
export const aliases = (libraries: Library[]): Map<string, string> =>
	new Map(libraries.map((lib, i) => [lib.slug, `library-${i + 1}`]));

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * A copy of a JSON value with every library's host and slug, in every string
 * and every key, replaced by its alias. One pass, the longest name first: a
 * host (which holds its slug) before its slug, and `our-street-north` before
 * `our-street`.
 */
export function hide(value: unknown, libraries: Library[]): unknown {
	const names = new Map<string, string>();
	for (const [slug, alias] of aliases(libraries)) {
		const lib = libraries.find((one) => one.slug === slug)!;
		if (lib.host) names.set(lib.host, `${alias}.example.org`);
		if (slug) names.set(slug, alias);
	}
	if (!names.size) return structuredClone(value);
	const pattern = new RegExp(
		[...names.keys()]
			.sort((a, b) => b.length - a.length)
			.map(escape)
			.join("|"),
		"g",
	);
	const text = (one: string) =>
		one.replace(pattern, (name) => names.get(name)!);
	const walk = (one: unknown): unknown => {
		if (typeof one === "string") return text(one);
		if (Array.isArray(one)) return one.map(walk);
		if (one && typeof one === "object")
			return Object.fromEntries(
				Object.entries(one).map(([key, inner]) => [text(key), walk(inner)]),
			);
		return one;
	};
	return walk(value);
}

/**
 * What the fixer sent, with `slug` (the one argument that names a library)
 * made a real slug when it is exactly an alias. Nothing else is read as a
 * library: a string in any other argument is not compared with a name.
 */
export function reveal(
	args: Record<string, unknown>,
	libraries: Library[],
): Record<string, unknown> {
	const slug = [...aliases(libraries)].find(([, alias]) => alias === args.slug);
	return slug ? { ...args, slug: slug[0] } : args;
}

/**
 * After `hide`: a library the manifest no longer holds (an old row, a stored
 * alert) is `library-gone`, in every `library` or `slug` string.
 */
export function gone(value: unknown, libraries: Library[]): unknown {
	const known = new Set(aliases(libraries).values());
	const walk = (one: unknown): unknown => {
		if (Array.isArray(one)) return one.map(walk);
		if (one && typeof one === "object")
			return Object.fromEntries(
				Object.entries(one).map(([key, inner]) => [
					key,
					(key === "library" || key === "slug") &&
					typeof inner === "string" &&
					!known.has(inner)
						? "library-gone"
						: walk(inner),
				]),
			);
		return one;
	};
	return walk(value);
}

/**
 * An error's text for the fixer: names hidden first, then every top-level
 * string it sent (over 2 characters), in both spellings, cut out, so a
 * fragment of a real name cannot be used to cut it before it is hidden.
 */
export function scrub(
	text: string,
	sent: Record<string, unknown>,
	libraries: Library[],
): string {
	let out = String(hide(text, libraries));
	for (const one of Object.values(sent))
		if (typeof one === "string")
			// As sent, and as the text now spells it (a name in it is an alias).
			for (const form of [one, String(hide(one, libraries))])
				if (form.length > 2) out = out.split(form).join("…");
	return out;
}
