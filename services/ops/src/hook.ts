import { log } from "@cdl/contracts";
import type { Env } from "./env.ts";
import { consider } from "./repair.ts";
import { byPull, proposed, silent, waiting, type Repair } from "./repairs.ts";

/** GitHub's own limit on a delivery is 25 MiB; nothing the loop needs is near this. */
const MOST_BYTES = 1024 * 1024;

/** The body, or null as soon as it passes the cap: never more than the cap plus one chunk is held. */
async function read(request: Request): Promise<Uint8Array | null> {
	const parts: Uint8Array[] = [];
	let total = 0;
	const reader = request.body?.getReader();
	while (reader) {
		const { done, value } = await reader.read();
		if (done) break;
		total += value.byteLength;
		if (total > MOST_BYTES) {
			await reader.cancel();
			return null;
		}
		parts.push(value);
	}
	const body = new Uint8Array(total);
	let at = 0;
	for (const part of parts) {
		body.set(part, at);
		at += part.byteLength;
	}
	return body;
}

/** Whether `signature` (`sha256=<hex>`) is the HMAC of `body` under `secret`, compared in constant time. */
async function signed(
	secret: string,
	signature: string,
	body: Uint8Array,
): Promise<boolean> {
	const hex = /^sha256=([0-9a-f]{64})$/i.exec(signature)?.[1];
	if (!hex) return false;
	const mac = Uint8Array.from(hex.match(/../g)!, (pair) =>
		Number.parseInt(pair, 16),
	);
	const key = await crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["verify"],
	);
	return crypto.subtle.verify("HMAC", key, mac, body);
}

const numbers = (list: unknown): number[] =>
	Array.isArray(list)
		? list.flatMap((one) => {
				const number = (one as { number?: unknown } | null)?.number;
				return typeof number === "number" ? [number] : [];
			})
		: [];

/**
 * Which repairs an event may have changed: the ones whose pull request it
 * names. A status names a commit, and GitHub leaves a check's pull requests
 * empty for some events: for those, every repair that waits for the gate.
 * Only the number is read from the payload; the gate asks GitHub for every
 * fact itself.
 */
async function affected(
	env: Env,
	event: string,
	payload: Record<string, unknown>,
): Promise<Repair[] | null> {
	let named: number[];
	if (event === "pull_request") named = numbers([payload.pull_request]);
	else if (event === "check_suite" || event === "check_run") {
		const check = payload[event] as { pull_requests?: unknown } | undefined;
		named = numbers(check?.pull_requests);
		if (!named.length) return proposed(env);
	} else if (event === "status") return proposed(env);
	else return null;
	const rows = await Promise.all(named.map((number) => byPull(env, number)));
	return rows.filter((row): row is Repair => row !== null);
}

/** GitHub's signed message that a pull request or its checks changed (POST /github). */
export async function hook(
	request: Request,
	env: Env,
	now: number,
): Promise<Response> {
	const secret = env.GITHUB_WEBHOOK_SECRET ?? "";
	const signature = request.headers.get("x-hub-signature-256");
	if (!secret || !signature)
		return new Response("Not allowed", { status: 401 });
	const body = await read(request);
	if (!body) return new Response("Too large", { status: 413 });
	if (!(await signed(secret, signature, body)))
		return new Response("Not allowed", { status: 401 });
	let payload: unknown;
	try {
		payload = JSON.parse(new TextDecoder().decode(body));
	} catch {
		return new Response("Not JSON", { status: 400 });
	}
	if (typeof payload !== "object" || payload === null || Array.isArray(payload))
		return new Response("Not JSON", { status: 400 });
	const event = request.headers.get("x-github-event") ?? "";
	try {
		const rows = await affected(env, event, payload as Record<string, unknown>);
		for (const row of rows ?? []) await consider(env, row, now);
	} catch (error) {
		log.error(
			"repair.hook_failed",
			{
				event: event.slice(0, 40),
				delivery: (request.headers.get("x-github-delivery") ?? "").slice(0, 60),
			},
			error,
		);
		return new Response("Failed", { status: 500 });
	}
	return new Response(null, { status: 204 });
}

/**
 * On the schedule: consider every repair that waits for the gate, and every
 * one that waits for a person (to record how the person ended it), so that a
 * lost message is a delay; and stop every one whose session never reported. One repair's failure does not stop the others;
 * all of them failing is a failure of the pass.
 */
export async function pass(
	env: Env,
	now: number,
): Promise<{ considered: number; failed: number }> {
	// The ones the gate has yet to judge, the ones a person has yet to end,
	// and the ones whose session has said nothing for too long.
	const rows = [
		...(await proposed(env)),
		...(await waiting(env)),
		...(await silent(env, now)),
	];
	let failed = 0;
	for (const row of rows) {
		try {
			await consider(env, row, now);
		} catch (error) {
			failed += 1;
			log.error("repair.pass_failed", { repair: row.id }, error);
		}
	}
	// Every one failing is the pass failing (GitHub down, the App's key gone):
	// thrown, so that runJob records it.
	if (rows.length > 0 && failed === rows.length)
		throw new Error(`The pass failed for ${failed} of ${rows.length} repairs.`);
	return { considered: rows.length, failed };
}
