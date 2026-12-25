import { log } from "@cdl/contracts";
import type { Env } from "./env.ts";
import { comment, facts, merge, open, pull } from "./github.ts";
import { plain, proposal } from "./proposal.ts";
import { judge, type Rule } from "./gate.ts";
import { mailEach } from "./relay.ts";
import { fire } from "./routine.ts";
import {
	ENDINGS,
	beginWithin,
	restart,
	byHand,
	byId,
	byKey,
	claim,
	claimed,
	held,
	hold,
	isOn,
	letGo,
	mergesOn,
	SILENCE,
	release,
	move,
	unmark,
	type Ending,
	type Repair,
	type RepairState,
} from "./repairs.ts";

/**
 * The only words the ops Worker writes to the issue about a repair. The
 * repository is public: nothing of an alert, a library or the fixer's goes
 * in, only a number where a line has one.
 */
export const LINES = {
	fired:
		"A repair has started: a session is reading the evidence. It ends in a pull request, or says here why not.",
	not_fired: "A repair could not be started. A person is needed.",
	before:
		"A repair was tried for this failure before, and it has come again. Nothing is tried a second time: a person is needed.",
	proposed: (pull: number) =>
		`A repair is proposed in #${pull}. It is read by a second session, and waits for the owner to merge it.`,
	/** The one place the session's own words go on an issue, and they are marked as its. */
	account: (note: string) => `The session's account:\n\n${note}`,
	nothing_to_fix:
		"The session found nothing in the code to fix. Its reasons are in its own comment. A person closes this, or asks again.",
	person_needed:
		"The session could not explain this failure. A person is needed.",
	too_many:
		"Repairs have started 5 times in a day, so none starts for this failure. A person is needed.",
	no_report: "The session did not say how it ended. A person is needed.",
	merged: (pull: number) =>
		`Pull request #${pull} was merged by the repair rules. It goes to the staging library; production waits for the owner.`,
	merged_elsewhere: (pull: number) =>
		`Pull request #${pull} was merged by the repair rules, but not into main. A person is needed.`,
	merged_by_hand: (pull: number) =>
		`Pull request #${pull} was merged by a person.`,
	closed: (pull: number) =>
		`Pull request #${pull} was closed without being merged. A person is needed.`,
	waiting: (pull: number, rule: Rule) =>
		`This repair's pull request #${pull} waits for a person: rule \`${rule}\`.`,
} as const;

/** A second alert this soon after the first is a race between the two, not a recurrence. */
const RACE = 300;

/**
 * Most repairs that start in one day. A stranger can vary a failure's words
 * and so make a new failure each time: this is the Worker's own cap on
 * sessions, whatever the routine's.
 */
export const DAILY_FIRES = 5;
const DAY = 86_400;

type Outcome = "fired" | "not_fired" | "before" | "too_many" | "nothing";

/** Says a line on the issue; one that cannot be written changes nothing else. */
async function say(
	env: Env,
	issue: number,
	line: string,
	now: number,
): Promise<void> {
	await comment(env, issue, line, now).catch((error: unknown) =>
		log.error("repair.not_said", { issue }, error),
	);
}

/**
 * After a ticket: starts the repair, or says why none starts. Returns what it
 * did. With no routine, or the switch off, it does nothing at all.
 */
export async function start(
	env: Env,
	given: { issue: number; key: string; fresh: boolean; alert: string },
	now: number,
): Promise<Outcome> {
	if (!env.ROUTINE_ID || !env.ROUTINE_TOKEN || !(await isOn(env)))
		return "nothing";
	// An issue that was already open is a repeat: its repair has begun, or the
	// loop was off when it opened.
	if (!given.fresh) return "nothing";
	// The daily cap and the insert are one statement: a failure that has a row
	// is not new (`held`), and is told apart from a day that is full.
	const made = await beginWithin(env, given, now, {
		span: DAY,
		most: DAILY_FIRES,
	});
	if (made === "full") {
		await say(env, given.issue, LINES.too_many, now);
		if (env.ALERTS_EMAIL)
			await mailEach(
				env,
				[env.ALERTS_EMAIL],
				{
					subject: "Repairs are paused for a day: a person is needed",
					text: `Repairs have started ${DAILY_FIRES} times in a day, so none starts for issue #${given.issue}. A person is needed.`,
				},
				"repair.not_mailed",
			);
		return "too_many";
	}
	if (made === "held") {
		const held = await byKey(env, given.key);
		// Two alerts of one failure, a moment apart: the first one's repair is
		// the repair; the second says nothing.
		if (held && now - held.fired_at < RACE) return "nothing";
		await say(env, given.issue, LINES.before, now);
		if (env.ALERTS_EMAIL)
			await mailEach(
				env,
				[env.ALERTS_EMAIL],
				{
					subject: "A failure that a repair was tried for has come again",
					text: `A failure that a repair was tried for before has come again: issue #${given.issue}. Nothing is tried a second time, and a person is needed.`,
				},
				"repair.not_mailed",
			);
		return "before";
	}
	const repair = made;
	return launch(env, repair, given, now);
}

/** Fires the routine for a row that has begun, and says how it went. */
async function launch(
	env: Env,
	repair: Repair,
	given: { issue: number; alert: string },
	now: number,
): Promise<"fired" | "not_fired"> {
	let session: string | null = null;
	try {
		session = await fire(
			env,
			`Alert ${given.alert}. Issue #${given.issue}. Repair ${repair.id}.`,
		);
	} catch (error) {
		log.error("repair.not_fired", { issue: given.issue }, error);
	}
	if (session) {
		// A session is running now: what cannot be written down is its own error.
		await move(env, repair.id, ["fired"], "fired", { session }, now).catch(
			(error: unknown) =>
				log.error("repair.not_recorded", { issue: given.issue }, error),
		);
		await say(env, given.issue, LINES.fired, now);
		return "fired";
	}
	await move(
		env,
		repair.id,
		["fired"],
		"stopped",
		{ reason: "not_fired" },
		now,
	);
	await say(env, given.issue, LINES.not_fired, now);
	if (env.ALERTS_EMAIL)
		await mailEach(
			env,
			[env.ALERTS_EMAIL],
			{
				subject: "A repair could not be started: a person is needed",
				text: `A repair could not be started for issue #${given.issue}. A person is needed.`,
			},
			"repair.not_mailed",
		);
	return "not_fired";
}

/**
 * The owner fires again by hand, whatever the switch says: the failure's
 * row is replaced, and a new session starts.
 */
export async function again(
	env: Env,
	given: { issue: number; key: string; alert: string },
	now: number,
): Promise<"fired" | "not_fired"> {
	return launch(env, await restart(env, given, now), given, now);
}

const REFUSED = "That repair is not waiting for an ending.";
const NOT_OURS = "That pull request is not this repair's.";

/** The fixer's ending. Throws, and moves nothing, when it does not hold. */
export async function end(
	env: Env,
	given: { id: string; ending: Ending; pull?: number; note?: unknown },
	now: number,
): Promise<{ state: RepairState }> {
	if (!ENDINGS.includes(given.ending)) throw new Error("Unknown ending.");
	// Why there is no fix, in the session's words: it holds no GitHub
	// credential, so the ops Worker writes them for it.
	const note = given.ending === "pull_request" ? undefined : given.note;
	if (note !== undefined) {
		if (typeof note !== "string" || note.trim() === "" || note.length > 1000)
			throw new Error("Give the account in plain words, 1000 letters at most.");
		plain(note);
	}
	// A repair in flight stops where it is when the switch goes off. One the
	// owner started by hand is theirs to hear the end of, whatever it says.
	const row = await byId(env, given.id);
	if (!(await isOn(env)) && !(row && byHand(row)))
		throw new Error("Repairs are off.");
	// An id it does not know, one that has ended and one whose proposal is
	// being written are refused alike.
	if (!row || row.state !== "fired" || held(row)) throw new Error(REFUSED);
	if (given.ending === "pull_request") {
		const number = given.pull;
		if (!Number.isInteger(number) || number === undefined || number < 1)
			throw new Error(NOT_OURS);
		const found = await pull(env, number, now);
		if (
			!found.open ||
			!found.ours ||
			!found.branch.startsWith("claude/") ||
			!(found.openedAt >= row.fired_at) ||
			!found.body.includes(`Repair ${row.id}`)
		)
			throw new Error(NOT_OURS);
		// One pull request is one repair's: the table holds it to that, so two
		// repairs naming one at once cannot both be proposed.
		const moved = await move(
			env,
			row.id,
			["fired"],
			"proposed",
			{ pull: number },
			now,
		).catch((error: unknown) => {
			if (/UNIQUE constraint/i.test(String((error as Error)?.message)))
				throw new Error(NOT_OURS);
			throw error;
		});
		if (!moved) throw new Error(REFUSED);
		await unmark(env, row.id);
		await say(env, row.issue, LINES.proposed(number), now);
		return { state: "proposed" };
	}
	if (
		!(await move(
			env,
			row.id,
			["fired"],
			"stopped",
			{ reason: given.ending },
			now,
		))
	)
		throw new Error(REFUSED);
	await say(env, row.issue, LINES[given.ending], now);
	if (typeof note === "string")
		await say(env, row.issue, LINES.account(note.trim()), now);
	if (given.ending === "person_needed" && env.ALERTS_EMAIL)
		await mailEach(
			env,
			[env.ALERTS_EMAIL],
			{
				subject: "A repair stopped: a person is needed",
				text: `The session repairing issue #${row.issue} could not explain the failure. A person is needed.`,
			},
			"repair.not_mailed",
		);
	return { state: "stopped" };
}

/**
 * The fixer's change, proposed for it. The session holds no GitHub
 * credential: it hands over whole files, and the ops Worker opens the pull
 * request as its GitHub App, on a branch that is this repair's. Throws, and
 * moves nothing, when it does not hold; nothing is written to GitHub for a
 * change that may not be proposed.
 */
export async function propose(
	env: Env,
	given: { id: string; title?: unknown; body?: unknown; files?: unknown },
	now: number,
): Promise<{ state: RepairState; pull: number }> {
	const row = await byId(env, given.id);
	if (!(await isOn(env)) && !(row && byHand(row)))
		throw new Error("Repairs are off.");
	if (!row || row.state !== "fired") throw new Error(REFUSED);
	const change = proposal(given);
	// One call writes to GitHub, and no other: two at once, or many in one
	// request, would move the branch under a pull request already recorded.
	if (!(await hold(env, row.id))) throw new Error(REFUSED);
	let number: number;
	try {
		number = await open(
			env,
			{
				// The whole id: a part of one could be another repair's too.
				branch: `claude/repair-${row.id}`,
				title: change.title,
				// The two first lines are what the ops Worker knows a repair's pull
				// request by; the session's account follows.
				body: `Repair ${row.id}\n\nIssue #${row.issue}\n\n${change.body}`,
				files: change.files,
			},
			now,
		);
	} catch (error) {
		await letGo(env, row.id, false);
		throw error;
	}
	const moved = await move(
		env,
		row.id,
		["fired"],
		"proposed",
		{ pull: number },
		now,
	);
	await letGo(env, row.id, true);
	if (!moved) throw new Error(REFUSED);
	await say(env, row.issue, LINES.proposed(number), now);
	return { state: "proposed", pull: number };
}

/**
 * A repair whose session said nothing for `SILENCE`: stopped, so that it
 * does not stay started for ever, and said once. Whatever the switches say:
 * a session that began is owed an ending, also one the owner started by
 * hand. A report that comes after is refused like any that has ended.
 */
async function lapse(
	env: Env,
	repair: Repair,
	now: number,
): Promise<"stopped" | "left"> {
	if (!(repair.fired_at < now - SILENCE)) return "left";
	const moved = await move(
		env,
		repair.id,
		["fired"],
		"stopped",
		{ reason: "no_report" },
		now,
	);
	if (!moved) return "left";
	log.info("repair.no_report", { repair: repair.id });
	await say(env, repair.issue, LINES.no_report, now);
	if (env.ALERTS_EMAIL)
		await mailEach(
			env,
			[env.ALERTS_EMAIL],
			{
				subject: "A repair stopped: its session did not report",
				text: `The session repairing issue #${repair.issue} did not say how it ended. A person is needed.`,
			},
			"repair.not_mailed",
		);
	return "stopped";
}

/**
 * A repair that waits for a person: records how the person ended it. Only
 * the pull request is read, and only whether it is open or merged; the
 * rules never judge or merge one that waits.
 */
async function follow(
	env: Env,
	repair: Repair,
	number: number,
	now: number,
): Promise<"merged" | "stopped" | "left"> {
	// With both switches off nothing is asked of GitHub.
	if (!(await mergesOn(env)) && !(await isOn(env))) return "left";
	const found = await pull(env, number, now);
	if (found.open) return "left";
	if (found.merged) {
		const moved = await move(
			env,
			repair.id,
			["waiting"],
			"merged",
			{ merged_sha: found.mergeSha ?? undefined },
			now,
		);
		if (!moved) return "left";
		await say(env, repair.issue, LINES.merged_by_hand(number), now);
		return "merged";
	}
	const moved = await move(
		env,
		repair.id,
		["waiting"],
		"stopped",
		{ reason: "closed" },
		now,
	);
	if (!moved) return "left";
	await say(env, repair.issue, LINES.closed(number), now);
	return "stopped";
}

/**
 * Reads the facts for a repair in `proposed` and merges, waits or leaves it.
 * Nothing is written to GitHub unless this call moved the row, so two
 * deliveries at once say each thing once.
 */
export async function consider(
	env: Env,
	repair: Repair,
	now: number,
): Promise<"merged" | "waiting" | "not_yet" | "stopped" | "left"> {
	if (repair.state === "fired") return lapse(env, repair, now);
	const number = repair.pull;
	if (number === null) return "left";
	if (repair.state === "waiting") return follow(env, repair, number, now);
	if (repair.state !== "proposed") return "left";
	if (!(await mergesOn(env))) {
		// With both switches off a repair stops where it is: nothing is asked
		// of GitHub, and nothing is written.
		if (!(await isOn(env))) return "left";
		// Repairs run and every merge is a person's: said once, and no fact
		// is read.
		const moved = await move(
			env,
			repair.id,
			["proposed"],
			"waiting",
			{ reason: "off" },
			now,
		);
		if (!moved) return "left";
		log.info("repair.waiting", {
			repair: repair.id,
			pull: number,
			rule: "off",
		});
		await say(env, repair.issue, LINES.waiting(number, "off"), now);
		return "waiting";
	}
	const found = await facts(env, number, repair.issue, now);
	if (found.merged) {
		// The row as it is now: a merge the rules began carries its mark.
		const row = await byId(env, repair.id);
		if (!row || row.state !== "proposed") return "left";
		const moved = await move(
			env,
			repair.id,
			["proposed"],
			"merged",
			{ merged_sha: found.mergeSha ?? undefined },
			now,
		);
		if (!moved) return "left";
		if (claimed(row)) await merged(env, row, number, found.base, now);
		else await say(env, repair.issue, LINES.merged_by_hand(number), now);
		return "merged";
	}
	if (!found.open) {
		const moved = await move(
			env,
			repair.id,
			["proposed"],
			"stopped",
			{ reason: "closed" },
			now,
		);
		if (!moved) return "left";
		await say(env, repair.issue, LINES.closed(number), now);
		return "stopped";
	}
	const verdict = judge(found, true);
	if (verdict.decision === "not_yet") return "not_yet";
	if (verdict.decision === "wait") {
		const moved = await move(
			env,
			repair.id,
			["proposed"],
			"waiting",
			{ reason: verdict.rule },
			now,
		);
		if (!moved) return "left";
		log.info("repair.waiting", {
			repair: repair.id,
			pull: number,
			rule: verdict.rule,
		});
		await say(env, repair.issue, LINES.waiting(number, verdict.rule), now);
		return "waiting";
	}
	// Marked before GitHub is asked, so a merge that is not written down
	// is still known for the rules' own.
	const mark = await claim(env, repair.id);
	if (!mark) return "left";
	const done = await merge(env, number, found.head, now);
	if (!done.merged) {
		// The call that marked the row takes the mark off; one that joined
		// leaves it to the call still merging.
		if (mark === "set") await release(env, repair.id);
		return "not_yet";
	}
	const moved = await move(
		env,
		repair.id,
		["proposed"],
		"merged",
		{ merged_sha: done.sha || undefined },
		now,
	);
	if (!moved) return "left";
	await merged(env, repair, number, found.base, now);
	return "merged";
}

/**
 * What a merge by the rules says and does, once its row has moved. Only a
 * merge into main goes to the staging library; the gate merges into nothing
 * else, so any other is said to need a person. The base's name is never
 * written: a stranger can name a branch.
 */
async function merged(
	env: Env,
	repair: Repair,
	number: number,
	base: string,
	now: number,
): Promise<void> {
	const main = base === "main";
	log.info("repair.merged", { repair: repair.id, pull: number, main });
	await say(
		env,
		repair.issue,
		main ? LINES.merged(number) : LINES.merged_elsewhere(number),
		now,
	);
	if (env.ALERTS_EMAIL)
		await mailEach(
			env,
			[env.ALERTS_EMAIL],
			{
				subject: "A repair was merged by the rules",
				text: main
					? `Pull request #${number} for issue #${repair.issue} was merged by the repair rules. It goes to the staging library; production waits for you.`
					: `Pull request #${number} for issue #${repair.issue} was merged by the repair rules, but not into main. A person is needed.`,
			},
			"repair.not_mailed",
		);
}
