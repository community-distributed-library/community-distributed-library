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

/** What the fixer sent, with a string that is exactly an alias made its slug. */
export function reveal(
	args: Record<string, unknown>,
	libraries: Library[],
): Record<string, unknown> {
	const slugs = new Map(
		[...aliases(libraries)].map(([slug, alias]) => [alias, slug]),
	);
	return Object.fromEntries(
		Object.entries(args).map(([key, one]) => [
			key,
			typeof one === "string" ? (slugs.get(one) ?? one) : one,
		]),
	);
}
