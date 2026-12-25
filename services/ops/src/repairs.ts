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
/** A switch of its own: the rules may merge a repair's pull request. */
const MERGES = "merge";

const read = async (env: Env, name: string): Promise<boolean> =>
	(
		await env.DB.prepare("SELECT value FROM settings WHERE name = ?")
			.bind(name)
			.first<{ value: string }>()
	)?.value === "on";

const write = async (env: Env, name: string, on: boolean): Promise<void> => {
	await env.DB.prepare(
		"INSERT INTO settings (name, value) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value",
	)
		.bind(name, on ? "on" : "off")
		.run();
};

/** Whether a new failure starts a repair. No row: off. */
export const isOn = (env: Env) => read(env, SWITCH);

export const turn = (env: Env, on: boolean) => write(env, SWITCH, on);

/**
 * Whether the rules may merge a repair's pull request. No row: off. Apart
 * from `isOn`, so repairs can run while every merge is a person's.
 */
export const mergesOn = (env: Env) => read(env, MERGES);

export const allowMerges = (env: Env, on: boolean) => write(env, MERGES, on);

/** A new row in state `fired`, or null when the failure already has one. */
export async function begin(
	env: Env,
	given: Given,
	now: number,
): Promise<Repair | null> {
	const made = await beginWithin(env, given, now, {
		span: 0,
		most: Number.MAX_SAFE_INTEGER,
	});
	return typeof made === "string" ? null : made;
}

/**
 * As `begin`, but only while fewer than `most` repairs began in the last
 * `span` seconds. The count and the insert are one statement, so two alerts
 * at the same moment cannot both pass the last place. When there is no new
 * row, says why: the failure `held` one already, or the day is `full`.
 */
export async function beginWithin(
	env: Env,
	given: Given,
	now: number,
	cap: { span: number; most: number },
): Promise<Repair | "held" | "full"> {
	const id = crypto.randomUUID();
	const { meta } = await env.DB.prepare(
		`INSERT INTO repairs (key, id, issue, alert, state, fired_at, changed_at)
		 SELECT ?, ?, ?, ?, 'fired', ?, ?
		 WHERE (SELECT COUNT(*) FROM repairs WHERE fired_at > ?) < ?
		 ON CONFLICT (key) DO NOTHING`,
	)
		.bind(
			given.key,
			id,
			given.issue,
			given.alert,
			now,
			now,
			now - cap.span,
			cap.most,
		)
		.run();
	if (meta.changes === 1) return (await byId(env, id))!;
	return (await byKey(env, given.key)) ? "held" : "full";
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
		`INSERT INTO repairs (key, id, issue, alert, state, reason, fired_at, changed_at)
		 VALUES (?, ?, ?, ?, 'fired', ?, ?, ?)
		 ON CONFLICT (key) DO UPDATE SET
		   id = excluded.id, issue = excluded.issue, alert = excluded.alert,
		   state = 'fired', reason = excluded.reason, session = NULL, pull = NULL,
		   merged_sha = NULL, fired_at = excluded.fired_at,
		   changed_at = excluded.changed_at`,
	)
		.bind(given.key, id, given.issue, given.alert, BY_HAND, now, now)
		.run();
	return (await byId(env, id))!;
}

/**
 * What a row started by hand carries while its session runs. The owner asked
 * for that one repair, so its ending is taken whatever the switch says.
 */
const BY_HAND = "by_hand";

/** Whether the owner started this repair by hand and it has not ended. */
export const byHand = (repair: Repair) =>
	repair.state === "fired" && repair.reason === BY_HAND;

/**
 * What a started row carries while its proposal is written to GitHub, so
 * that one call writes and no other. It keeps whether the owner started the
 * repair by hand, for a proposal that fails.
 */
const PROPOSING = "proposing";
const PROPOSING_BY_HAND = "proposing by hand";

/** Whether a proposal of this repair is being written now. */
export const held = (repair: Repair) =>
	repair.reason === PROPOSING || repair.reason === PROPOSING_BY_HAND;

/**
 * Holds a started row for one proposal, before GitHub is written to. False
 * when another call holds it, or the row is not started.
 */
export async function hold(env: Env, id: string): Promise<boolean> {
	const { meta } = await env.DB.prepare(
		`UPDATE repairs
		 SET reason = CASE WHEN reason = ? THEN ? ELSE ? END
		 WHERE id = ? AND state = 'fired' AND (reason IS NULL OR reason = ?)`,
	)
		.bind(BY_HAND, PROPOSING_BY_HAND, PROPOSING, id, BY_HAND)
		.run();
	return meta.changes === 1;
}

/** Lets a held row go: as it was when the proposal failed, clean when it was made. */
export async function letGo(
	env: Env,
	id: string,
	made: boolean,
): Promise<void> {
	await env.DB.prepare(
		`UPDATE repairs
		 SET reason = CASE WHEN ? = 0 AND reason = ? THEN ? ELSE NULL END
		 WHERE id = ? AND reason IN (?, ?)`,
	)
		.bind(
			made ? 1 : 0,
			PROPOSING_BY_HAND,
			BY_HAND,
			id,
			PROPOSING,
			PROPOSING_BY_HAND,
		)
		.run();
}

/** Takes the by-hand mark off, so the rules can claim the row later. */
export async function unmark(env: Env, id: string): Promise<void> {
	await env.DB.prepare(
		"UPDATE repairs SET reason = NULL WHERE id = ? AND reason = ?",
	)
		.bind(id, BY_HAND)
		.run();
}

export function byId(env: Env, id: string): Promise<Repair | null> {
	return env.DB.prepare("SELECT * FROM repairs WHERE id = ?")
		.bind(id)
		.first<Repair>();
}

export function byPull(env: Env, pull: number): Promise<Repair | null> {
	return env.DB.prepare("SELECT * FROM repairs WHERE pull = ?")
		.bind(pull)
		.first<Repair>();
}

/** Every repair whose pull request waits for the gate. */
export async function proposed(env: Env): Promise<Repair[]> {
	const { results } = await env.DB.prepare(
		"SELECT * FROM repairs WHERE state = 'proposed' AND pull IS NOT NULL ORDER BY fired_at",
	).all<Repair>();
	return results;
}

/**
 * How long a session has to say how it ended. A routine's session ends
 * well inside an hour; after this long it has stopped without a word.
 */
export const SILENCE = 6 * 3600;

/** Every repair whose session has said nothing for that long. */
export async function silent(env: Env, now: number): Promise<Repair[]> {
	const { results } = await env.DB.prepare(
		"SELECT * FROM repairs WHERE state = 'fired' AND fired_at < ? ORDER BY fired_at",
	)
		.bind(now - SILENCE)
		.all<Repair>();
	return results;
}

/** How many repairs are in each state, and how many started since a time. */
export async function tally(
	env: Env,
	since: number,
): Promise<{ started: number; byState: Record<string, number> }> {
	const { results } = await env.DB.prepare(
		"SELECT state, COUNT(*) AS n FROM repairs GROUP BY state",
	).all<{ state: string; n: number }>();
	const started = await env.DB.prepare(
		"SELECT COUNT(*) AS n FROM repairs WHERE fired_at > ?",
	)
		.bind(since)
		.first<{ n: number }>();
	return {
		started: started?.n ?? 0,
		byState: Object.fromEntries(results.map((row) => [row.state, row.n])),
	};
}

/**
 * Every repair whose pull request waits for a person. The rules never
 * merge one; it is looked at only to record how the person ended it.
 */
export async function waiting(env: Env): Promise<Repair[]> {
	const { results } = await env.DB.prepare(
		"SELECT * FROM repairs WHERE state = 'waiting' AND pull IS NOT NULL ORDER BY fired_at",
	).all<Repair>();
	return results;
}

const MERGING = "merging";

/**
 * Marks a `proposed` row as being merged by the rules, before GitHub is
 * asked. "set" when this call marked it, "joined" when an earlier call had
 * (only the call that set it may `release` it), false when the row is not
 * `proposed` or is marked for something else.
 */
export async function claim(
	env: Env,
	id: string,
): Promise<"set" | "joined" | false> {
	const { meta } = await env.DB.prepare(
		"UPDATE repairs SET reason = ? WHERE id = ? AND state = 'proposed' AND reason IS NULL",
	)
		.bind(MERGING, id)
		.run();
	if (meta.changes === 1) return "set";
	const row = await byId(env, id);
	return row?.state === "proposed" && claimed(row) ? "joined" : false;
}

/** Takes the mark off a row that is still `proposed`. */
export async function release(env: Env, id: string): Promise<void> {
	await env.DB.prepare(
		"UPDATE repairs SET reason = NULL WHERE id = ? AND state = 'proposed' AND reason = ?",
	)
		.bind(id, MERGING)
		.run();
}

/** Whether a row carries the mark: the rules were merging it. */
export const claimed = (repair: Repair) => repair.reason === MERGING;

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
	more: {
		reason?: string;
		session?: string;
		pull?: number;
		merged_sha?: string | undefined;
	},
	now: number,
): Promise<boolean> {
	const { meta } = await env.DB.prepare(
		`UPDATE repairs
		 SET state = ?, reason = COALESCE(?, reason), session = COALESCE(?, session),
		     pull = COALESCE(?, pull), merged_sha = COALESCE(?, merged_sha),
		     changed_at = ?
		 WHERE id = ? AND state IN (${from.map(() => "?").join(", ")})`,
	)
		.bind(
			to,
			more.reason ?? null,
			more.session ?? null,
			more.pull ?? null,
			more.merged_sha ?? null,
			now,
			id,
			...from,
		)
		.run();
	return meta.changes === 1;
}
