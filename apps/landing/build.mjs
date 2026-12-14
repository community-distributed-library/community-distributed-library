#!/usr/bin/env node
// Copies site/ to dist/ and inlines the icons: every <svg data-icon="name">
// in a page gets the Phosphor glyph of that name inside it, so each page
// ships as one HTML file with no icon requests and no script. Each page gets
// a Markdown twin and a link to it, and the sitemap gets its dates.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	cpSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { Marked, Renderer } from "marked";
import { tale as books } from "./tour/books/story.mjs";
import { cast, strip } from "./tour/strip.mjs";
import { tale as languages } from "./tour/languages/story.mjs";
import { tale as allotments } from "./tour/allotments/story.mjs";
import { tale as things } from "./tour/things/story.mjs";
import { NodeHtmlMarkdown } from "node-html-markdown";

const require = createRequire(import.meta.url);
const here = fileURLToPath(new URL(".", import.meta.url));
const site = `${here}site`;
const dist = `${here}dist`;

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
cpSync(site, dist, { recursive: true });

// The stylesheet, named after its contents: a browser keeps it for good, and
// a change is a new name (_headers: /styles/*). The plain /styles.css stays
// for a page fetched before the deploy.
const styles = readFileSync(`${site}/styles.css`);
const stamp = createHash("sha256").update(styles).digest("hex").slice(0, 8);
mkdirSync(`${dist}/styles`);
writeFileSync(`${dist}/styles/${stamp}.css`, styles);
const restyled = (html) =>
	html.replaceAll('href="/styles.css"', `href="/styles/${stamp}.css"`);

const glyph = (name) => {
	const file = require.resolve(
		`@phosphor-icons/core/assets/regular/${name}.svg`,
	);
	const svg = readFileSync(file, "utf8");
	// Keep the paths, drop Phosphor's own <svg> wrapper: ours carries the size.
	return svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
};

// Each page again as Markdown, for an agent that asks for it (worker.js):
// what the page says, once, without the navigation, the icons or the styling.
// Links made absolute, so they still lead somewhere once copied out.
const markdown = (html) => {
	const meta = (pattern) => pattern.exec(html)?.[1].replace(/\s+/g, " ").trim();
	const title = meta(/<title>([^<]*)<\/title>/);
	const description = meta(/<meta\s+name="description"\s+content="([^"]*)"/);
	const url = meta(/<link\s+rel="canonical"\s+href="([^"]*)"/);
	const origin = new URL(url).origin;
	const content =
		/<main[^>]*>([\s\S]*)<\/main>[\s\S]*<footer>([\s\S]*)<\/footer>/
			.exec(html)
			.slice(1)
			.join("<hr />")
			.replace(/<svg[\s\S]*?<\/svg>/g, "")
			.replace(/<source[^>]*>/g, "")
			// A picture that says nothing (alt="") is decoration, and so is
			// whatever a page marks as such.
			.replace(/<img[^>]*\salt=""[^>]*>/g, "")
			.replace(/<span data-markdown="skip">[^<]*<\/span>/g, "")
			// What the page says twice for two sizes of screen is said once.
			.replace(/<details[^>]*data-markdown="skip"[\s\S]*?<\/details>/g, "")
			// A step's number is a badge on the page: apart from the name in a
			// list, and left out of a heading that already says "Step 1:".
			.replace(/<span class="step-number" aria-hidden="true">\d+<\/span>/g, "")
			.replace(/<span class="step-number">(\d+)<\/span>/g, "$1. ")
			.replace(/(href|src)="\/(?!\/)/g, `$1="${origin}/`);
	const front = [
		"---",
		`title: ${JSON.stringify(title)}`,
		`description: ${JSON.stringify(description)}`,
		`url: ${url}`,
		"---",
	].join("\n");
	return `${front}\n\n${NodeHtmlMarkdown.translate(content)}\n`;
};

// A page's questions (<details> in section.faq) as FAQPage JSON-LD, from the
// same text the visitor reads, so the two never drift apart.
const plain = (html) => {
	// Strip until nothing tag-shaped is left, so a tag split by another
	// ("<sc<b>ript>") cannot survive one pass.
	let text = html;
	for (let before = ""; before !== text;) {
		before = text;
		text = text.replace(/<[^>]*>/g, "");
	}
	return text.replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
};
const faq = (html) => {
	const section = /<section class="faq"[\s\S]*?<\/section>/.exec(html)?.[0];
	if (!section) return html;
	const questions = [
		...section.matchAll(
			/<details>\s*<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>\s*<\/details>/g,
		),
	].map(([, question, answer]) => ({
		"@type": "Question",
		name: plain(question),
		acceptedAnswer: { "@type": "Answer", text: plain(answer) },
	}));
	if (questions.length !== section.split("<details>").length - 1)
		throw new Error(
			"A question in section.faq is not one <summary> and one <p>",
		);
	const data = {
		"@context": "https://schema.org",
		"@type": "FAQPage",
		mainEntity: questions,
	};
	return html.replace(
		"</head>",
		`\t<script type="application/ld+json">${JSON.stringify(data).replaceAll("<", "\\u003c")}</script>\n\t</head>`,
	);
};

// The last commit to a file, or to any of several, as YYYY-MM-DD; "" with no
// git history to ask (a copy without .git).
const changed = (...files) => {
	try {
		return execFileSync("git", ["log", "-1", "--format=%cs", "--", ...files], {
			cwd: here,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		}).trim();
	} catch {
		return "";
	}
};

// /guide: docs/self-hosting.md inside the site's page (guide.html), so the
// guide has one source and the website never falls behind GitHub. Headings
// get GitHub's anchors, so links into the guide work on both; links to other
// files in the repository go to GitHub.
const ORIGIN = "https://community-distributed-library.com";
const REPO =
	"https://github.com/community-distributed-library/community-distributed-library/blob/main/docs/";
const anchor = (html) =>
	plain(html)
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\s_-]/gu, "")
		.replace(/\s/g, "-");
const escape = (text) =>
	text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const guide = () => {
	const source = readFileSync(`${here}../../docs/self-hosting.md`, "utf8");
	const contents = [];
	const steps = [];
	const parser = new Marked({
		renderer: {
			heading({ tokens, depth }) {
				const text = this.parser.parseInline(tokens);
				const id = anchor(text);
				if (depth !== 2) return `<h${depth} id="${id}">${text}</h${depth}>\n`;
				const step = /^(\d+)\.\s+([\s\S]*)$/.exec(text);
				if (!step) {
					contents.push(`<li><a href="#${id}">${text}</a></li>`);
					return `<h2 id="${id}">${text}</h2>\n`;
				}
				const [, number, name] = step;
				steps.push({ name: plain(name), url: `${ORIGIN}/guide#${id}` });
				contents.push(
					`<li><a href="#${id}"><span class="step-number">${number}</span>${name}</a></li>`,
				);
				return `<h2 id="${id}" class="step-heading"><span class="step-number" aria-hidden="true">${number}</span><span><span class="visually-hidden">Step ${number}: </span>${name}</span></h2>\n`;
			},
			blockquote({ tokens }) {
				return `<aside class="guide-tip"><svg data-icon="sparkle" class="icon"></svg><div>${this.parser.parse(tokens)}</div></aside>\n`;
			},
			code({ text }) {
				return `<pre><code>${escape(text)}</code></pre>\n`;
			},
			table(token) {
				return `<div class="table-scroll">${Renderer.prototype.table.call(this, token)}</div>\n`;
			},
		},
	});
	// The guide's own pictures (docs/images/) go up with the site, under
	// /images/guide/, so they load from here rather than from GitHub.
	const pictures = `${here}../../docs/`;
	mkdirSync(`${dist}/images/guide`, { recursive: true });
	const body = parser
		.parse(source.replace(/^# .*\n/, ""))
		.replace(/<img src="(?!https?:)images\/([^"/]+)"/g, (_, name) => {
			cpSync(`${pictures}images/${name}`, `${dist}/images/guide/${name}`);
			return `<img loading="lazy" src="/images/guide/${name}"`;
		})
		.replace(
			/href="(?!https?:|#|mailto:)([^"]+)"/g,
			(_, path) => `href="${new URL(path, REPO)}"`,
		);
	const modified = changed("../../docs/self-hosting.md");
	const howTo = {
		"@context": "https://schema.org",
		"@type": "HowTo",
		name: "Run your own library",
		description:
			"Open a neighbourhood lending library on your own domain and Cloudflare account.",
		url: `${ORIGIN}/guide`,
		image: `${ORIGIN}/images/guide-checklist-drawn.jpg`,
		totalTime: "PT20M",
		estimatedCost: { "@type": "MonetaryAmount", currency: "USD", value: "5" },
		...(modified && { dateModified: modified }),
		step: steps.map((step, index) => ({
			"@type": "HowToStep",
			position: index + 1,
			...step,
		})),
	};
	const list = `<ul>${contents.join("")}</ul>`;
	// The closing card (guide.html, after-steps) goes where the setup ends:
	// before the first section after the last numbered step.
	let page = readFileSync(`${here}guide.html`, "utf8");
	const card =
		/\s*<!-- after-steps:[^>]*-->([\s\S]*?)<!-- \/after-steps -->/.exec(page);
	page = page.replace(card[0], "");
	const lastStep = body.lastIndexOf('class="step-heading"');
	const after = body.indexOf("<h2", lastStep);
	const placed =
		lastStep < 0 || after < 0
			? body + card[1]
			: body.slice(0, after) + card[1].trim() + "\n" + body.slice(after);
	return page
		.replace(/^<!--[\s\S]*?-->\n/, "")
		.replaceAll("{{toc}}", list)
		.replace("{{body}}", placed)
		.replace("{{modified}}", modified)
		.replace(
			"</head>",
			`\t<script type="application/ld+json">${JSON.stringify(howTo).replaceAll("<", "\\u003c")}</script>\n\t</head>`,
		);
};

// Every page: the stylesheet by its stamped name, and its icons inlined.
const pages = readdirSync(site)
	.filter((name) => name.endsWith(".html"))
	.map((name) => [name, readFileSync(`${site}/${name}`, "utf8")]);
pages.push(["guide.html", guide()]);
// /tour/books, /tour/things, /tour/languages and /tour/allotments: a story as
// a strip, laid out from its folder in tour/ inside its page. What each is
// made of is also what dates it in the sitemap. (/tour itself is a page like
// any other: site/tour.html.)
const TOURS = {
	"tour/books": {
		tale: books,
		page: "tour-books.html",
		from: ["tour-books.html", "tour/strip.mjs", "tour/books"],
	},
	"tour/things": {
		tale: things,
		page: "tour-things.html",
		from: ["tour-things.html", "tour/strip.mjs", "tour/things"],
	},
	"tour/languages": {
		tale: languages,
		page: "tour-languages.html",
		from: ["tour-languages.html", "tour/strip.mjs", "tour/languages"],
	},
	"tour/allotments": {
		tale: allotments,
		page: "tour-allotments.html",
		from: ["tour-allotments.html", "tour/strip.mjs", "tour/allotments"],
	},
};
for (const [path, { tale, page }] of Object.entries(TOURS))
	pages.push([
		`${path}.html`,
		readFileSync(`${here}${page}`, "utf8")
			.replace(/^<!--[\s\S]*?-->\n/, "")
			.replace("{{cast}}", cast(tale))
			.replace("{{strip}}", strip(tale)),
	]);
mkdirSync(`${dist}/tour`);
for (const [page, source] of pages) {
	const html = faq(restyled(source)).replace(
		/<svg data-icon="([a-z-]+)"([^>]*)><\/svg>/g,
		(_, name, attrs) =>
			`<svg${attrs} viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">${glyph(name)}</svg>`,
	);
	if (page === "404.html") {
		writeFileSync(`${dist}/${page}`, html);
		continue;
	}
	// The page says where its Markdown twin is, and where the list of what an
	// agent can use here is (site/.well-known/ard.json), for an agent that
	// reads the HTML and never sees a header.
	const twin = page.replace(/\.html$/, ".md");
	writeFileSync(
		`${dist}/${page}`,
		html.replace(
			"</head>",
			`\t<link rel="alternate" type="text/markdown" href="/${twin}" />\n\t\t<link rel="ard" href="/.well-known/ard.json" />\n\t</head>`,
		),
	);
	writeFileSync(`${dist}/${twin}`, markdown(html));
}

// The sitemap's dates, from each page's last commit, so they are never left
// behind. A search engine stops trusting dates that are wrong; with no git
// history to ask, a page goes without one. The guide's date is its text's.
const sitemap = readFileSync(`${site}/sitemap.xml`, "utf8").replace(
	/(\s*)<loc>https:\/\/[^/]+\/([^<]*)<\/loc>/g,
	(loc, indent, path) => {
		const date =
			path === "guide"
				? changed("../../docs/self-hosting.md")
				: TOURS[path]
					? changed(...TOURS[path].from)
					: changed(`site/${path || "index"}.html`);
		return date ? `${loc}${indent}<lastmod>${date}</lastmod>` : loc;
	},
);
writeFileSync(`${dist}/sitemap.xml`, sitemap);
console.log("built dist/");
