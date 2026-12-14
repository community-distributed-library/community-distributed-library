#!/usr/bin/env node
// Asks every running library, from outside Cloudflare, whether it works.
// Usage:
//
//   npm run probe
//
// The hosts are CDL_LIBRARY_HOSTS (comma or space separated: the GitHub
// probe, .github/workflows/probe.yml, which has no manifest), else the
// manifest's. Needs nothing installed, so the probe runs without npm ci.
// Exits non-zero when any library fails, one line per failure.
//
// On GitHub the log and the issue are public, so there a failure names its
// library only by a label: six characters of the host's SHA-256. Run
// `npm run probe` at home to see which host has which label.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** A library's name in public: six characters of its host's SHA-256. */
export function label(host) {
	return createHash("sha256").update(host).digest("hex").slice(0, 6);
}

/** What each probed address is, said without the address. */
const PARTS = [
	[/\/api\/v1\/health$/, "health"],
	[/\/\.well-known\/oauth-authorization-server$/, "assistant sign-in"],
	[/\/$/, "home page"],
];
const part = (url) => PARTS.find(([path]) => path.test(url))?.[1] ?? "page";

/**
 * One line per failure. Hidden, a line names the library by its label and
 * the part that failed; else by its full address, with the label beside it.
 */
export function lines(problems, { hidden }) {
	return problems
		.map(({ host, url, said }) =>
			hidden
				? `library ${label(host)}: ${part(url)}: ${said}`
				: `${url}: ${said} [${label(host)}]`,
		)
		.sort();
}

/**
 * Asks every library, from outside Cloudflare, whether it works: its home
 * page, its health route (services/core/src/health.ts) and its assistant
 * sign-in. Returns one { host, url, said } per failure.
 */
export async function probe(hosts) {
	const problems = [];
	const ask = async (host, url, read) => {
		try {
			const reply = await fetch(url, {
				redirect: "manual",
				signal: AbortSignal.timeout(15_000),
			});
			const said = await read(reply);
			if (said) problems.push({ host, url, said });
		} catch (error) {
			problems.push({
				host,
				url,
				said: `${error.cause?.code ?? error.message}`,
			});
		}
	};
	const status = async (reply) =>
		reply.status < 400 ? null : `answered ${reply.status}`;
	await Promise.all(
		hosts.flatMap((host) => [
			ask(host, `https://${host}/`, status),
			ask(host, `https://${host}/api/v1/health`, async (reply) => {
				const body = await reply.json().catch(() => null);
				if (reply.ok && body?.ok) return null;
				if (!body?.parts) return `answered ${reply.status}`;
				const parts = Object.entries(body.parts)
					.filter(([, state]) => state !== "ok")
					.map(([part]) => part);
				return [
					parts.length ? `failing: ${parts.join(", ")}` : "",
					body.late?.length ? `jobs late: ${body.late.join(", ")}` : "",
				]
					.filter(Boolean)
					.join("; ");
			}),
			ask(
				host,
				`https://mcp.${host}/.well-known/oauth-authorization-server`,
				status,
			),
		]),
	);
	return problems;
}

/** The hosts to ask: the variable, else the manifest's libraries. */
function hosts() {
	if (process.env.CDL_LIBRARY_HOSTS)
		return process.env.CDL_LIBRARY_HOSTS.split(/[\s,]+/).filter(Boolean);
	const path =
		process.env.CDL_LIBRARIES ||
		new URL("../libraries.json", import.meta.url).pathname;
	if (!existsSync(path)) {
		console.error(`No CDL_LIBRARY_HOSTS and no manifest at ${path}.`);
		process.exit(2);
	}
	return JSON.parse(readFileSync(path, "utf8")).libraries.map(
		(lib) => lib.host,
	);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	const list = hosts();
	const problems = await probe(list);
	if (problems.length) {
		const hidden = process.env.GITHUB_ACTIONS === "true";
		console.error(
			lines(problems, { hidden })
				.map((line) => `✗ ${line}`)
				.join("\n"),
		);
		process.exit(1);
	}
	console.log(`✓ ${list.length} libraries answer, and their jobs run`);
}
