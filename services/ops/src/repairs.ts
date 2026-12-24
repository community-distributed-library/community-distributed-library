import type { Env } from "./env";

/** Where a repair stands; the order is the usual one, `stopped` can follow any. */
export type RepairState =
	| "fired"
	| "proposed"
	| "waiting"
	| "merged"
	| "released"
	| "closed"
	| "stopped";

/** How a fixer's session ended. */
export type Ending = "pull_request" | "nothing_to_fix" | "person_needed";
export const ENDINGS: Ending[] = [
	"pull_request",
	"nothing_to_fix",
	"person_needed",
];

/** The repair of one failure: at most one row for each ticket key. */
export interface Repair {
	/** The ticket's key: the failure. */
	key: string;
	/** Random, made here; the fixer quotes it. */
	id: string;
	issue: number;
	/** The alert's id in `alerts`. */
	alert: string;
	state: RepairState;
	reason: string | null;
	session: string | null;
	pull: number | null;
	merged_sha: string | null;
	fired_at: number;
	changed_at: number;
}

interface Given {
	key: string;
	issue: number;
	alert: string;
}

const SWITCH = "repair";

/** Whether the repair loop is on. No row: off. */
export async function isOn(env: Env): Promise<boolean> {
	const row = await env.DB.prepare("SELECT value FROM settings WHERE name = ?")
		.bind(SWITCH)
		.first<{ value: string }>();
	return row?.value === "on";
}

export async function turn(env: Env, on: boolean): Promise<void> {
	await env.DB.prepare(
		"INSERT INTO settings (name, value) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value",
	)
		.bind(SWITCH, on ? "on" : "off")
		.run();
}

/** A new row in state `fired`, or null when the failure already has one. */
export async function begin(
	env: Env,
	given: Given,
	now: number,
): Promise<Repair | null> {
	const id = crypto.randomUUID();
	const { meta } = await env.DB.prepare(
		`INSERT INTO repairs (key, id, issue, alert, state, fired_at, changed_at)
		 VALUES (?, ?, ?, ?, 'fired', ?, ?)
		 ON CONFLICT (key) DO NOTHING`,
	)
		.bind(given.key, id, given.issue, given.alert, now, now)
		.run();
	return meta.changes === 1 ? byId(env, id) : null;
}

/**
 * As `begin`, replacing any row: the owner fires again by hand. One
 * statement, so no moment has the failure without a row.
 */
export async function restart(
	env: Env,
	given: Given,
	now: number,
): Promise<Repair> {
	const id = crypto.randomUUID();
	await env.DB.prepare(
		`INSERT INTO repairs (key, id, issue, alert, state, fired_at, changed_at)
		 VALUES (?, ?, ?, ?, 'fired', ?, ?)
		 ON CONFLICT (key) DO UPDATE SET
		   id = excluded.id, issue = excluded.issue, alert = excluded.alert,
		   state = 'fired', reason = NULL, session = NULL, pull = NULL,
		   merged_sha = NULL, fired_at = excluded.fired_at,
		   changed_at = excluded.changed_at`,
	)
		.bind(given.key, id, given.issue, given.alert, now, now)
		.run();
	return (await byId(env, id))!;
}

/** How many repairs began in the last `span` seconds, by hand or not. */
export async function firedSince(
	env: Env,
	now: number,
	span: number,
): Promise<number> {
	const row = await env.DB.prepare(
		"SELECT COUNT(*) AS n FROM repairs WHERE fired_at > ?",
	)
		.bind(now - span)
		.first<{ n: number }>();
	return row?.n ?? 0;
}

export function byId(env: Env, id: string): Promise<Repair | null> {
	return env.DB.prepare("SELECT * FROM repairs WHERE id = ?")
		.bind(id)
		.first<Repair>();
}

export function byKey(env: Env, key: string): Promise<Repair | null> {
	return env.DB.prepare("SELECT * FROM repairs WHERE key = ?")
		.bind(key)
		.first<Repair>();
}

/** Moves a row; `from` lists the states it may be in. False when it was in none of them. */
export async function move(
	env: Env,
	id: string,
	from: RepairState[],
	to: RepairState,
	more: { reason?: string; session?: string; pull?: number },
	now: number,
): Promise<boolean> {
	const { meta } = await env.DB.prepare(
		`UPDATE repairs
		 SET state = ?, reason = COALESCE(?, reason), session = COALESCE(?, session),
		     pull = COALESCE(?, pull), changed_at = ?
		 WHERE id = ? AND state IN (${from.map(() => "?").join(", ")})`,
	)
		.bind(
			to,
			more.reason ?? null,
			more.session ?? null,
			more.pull ?? null,
			now,
			id,
			...from,
		)
		.run();
	return meta.changes === 1;
}
