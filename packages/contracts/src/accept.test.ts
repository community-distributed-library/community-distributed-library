import { expect, test } from "vitest";
import { prefersMarkdown } from "./accept.ts";

const BROWSER =
	"text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8";

test("Markdown asked for first, alone, or as much as HTML is preferred", () => {
	for (const accept of [
		"text/markdown",
		"text/markdown, text/html;q=0.9",
		"text/markdown;q=0.8, text/html;q=0.8",
		"TEXT/MARKDOWN; q=1, */*;q=0.1",
		"text/markdown ;q=0.5, text/html;q=0.4",
	])
		expect(prefersMarkdown(accept), accept).toBe(true);
});

test("a browser, no header, and Markdown as second best get HTML", () => {
	for (const accept of [
		"",
		BROWSER,
		"*/*",
		"text/html, text/markdown;q=0.5",
		"text/html ;q=0.9, text/markdown;q=0.4",
		"text/markdown;q=0",
	])
		expect(prefersMarkdown(accept), accept).toBe(false);
});

test("the most specific of text/html, text/* and */* is what HTML is worth", () => {
	expect(prefersMarkdown("text/markdown;q=0.5, text/*;q=0.9")).toBe(false);
	expect(
		prefersMarkdown("text/markdown;q=0.5, */*;q=0.9, text/html;q=0.1"),
	).toBe(true);
});

test("a weight above one counts as one, and never outbids HTML", () => {
	expect(prefersMarkdown("text/html, text/markdown;q=5")).toBe(true);
	expect(prefersMarkdown("text/html;q=5, text/markdown")).toBe(true);
	expect(prefersMarkdown("text/html;q=5, text/markdown;q=0.9")).toBe(false);
});

test("a very long run of spaces after q= is read quickly", () => {
	const spaces = " ".repeat(200_000);
	const started = performance.now();
	expect(prefersMarkdown(`text/markdown;q=${spaces}x`)).toBe(false);
	expect(prefersMarkdown(`text/markdown;q=1${spaces}`)).toBe(true);
	expect(prefersMarkdown(`text/markdown;q=${spaces}`)).toBe(false);
	expect(performance.now() - started).toBeLessThan(500);
});

test("a line break inside a weight still makes it no weight", () => {
	expect(prefersMarkdown("text/markdown;q=1\n2;q=0.5, text/html;q=0.4")).toBe(
		true,
	);
	expect(prefersMarkdown("text/markdown;q=1\n")).toBe(true);
});

test("a weight that is no number is no wish at all", () => {
	for (const accept of [
		"text/markdown;q=abc, text/html",
		"text/markdown;q=1.2.3",
		"text/markdown;q=, text/html;q=0.1",
		"text/markdown;q=-1",
	])
		expect(prefersMarkdown(accept), accept).toBe(false);
});
