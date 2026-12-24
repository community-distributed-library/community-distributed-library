import { log } from "@cdl/contracts";
import type { Env } from "./env.ts";
import { comment } from "./github.ts";
import { mailEach } from "./relay.ts";
import { fire } from "./routine.ts";
import { begin, isOn, move } from "./repairs.ts";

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
		"This failure was repaired before, and it has come again. Nothing is tried a second time: a person is needed.",
} as const;

type Outcome = "fired" | "not_fired" | "before" | "nothing";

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
	const repair = await begin(env, given, now);
	if (!repair) {
		await say(env, given.issue, LINES.before, now);
		if (env.ALERTS_EMAIL)
			await mailEach(
				env,
				[env.ALERTS_EMAIL],
				{
					subject: "A failure that was repaired has come again",
					text: `A failure that was repaired before has come again: issue #${given.issue}. Nothing is tried a second time, and a person is needed.`,
				},
				"repair.not_mailed",
			);
		return "before";
	}
	try {
		const session = await fire(
			env,
			`Alert ${given.alert}. Issue #${given.issue}. Repair ${repair.id}.`,
		);
		if (session) {
			await move(env, repair.id, ["fired"], "fired", { session }, now);
			await say(env, given.issue, LINES.fired, now);
			return "fired";
		}
	} catch (error) {
		log.error("repair.not_fired", { issue: given.issue }, error);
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
	return "not_fired";
}
