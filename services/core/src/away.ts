import type { Env } from "./env.ts";

/**
 * Away is a period, from a moment until a moment (away_periods). It freezes
 * nothing: a member's things stay listed and can be asked for. What it takes
 * away is the days: nobody is offered a handover on a day either person is
 * away, and whoever is away today is not offered a waiting copy or sent a
 * neighbour's ask for today.
 */
export interface AwayPeriod {
	from: number;
	until: number;
}

/** SQL: whether the member in `column` is away at this moment. */
export const awayNow = (column: string): string =>
	`EXISTS (SELECT 1 FROM away_periods ap WHERE ap.member_id = ${column}
	          AND ap.from_day <= unixepoch() AND ap.until_day > unixepoch())`;

/**
 * SQL: the start or the end of the member's period that is running or comes
 * next, null when there is none. One that has been and gone is forgotten.
 */
export const awayEdge = (column: string, edge: "from" | "until"): string =>
	`(SELECT ap.${edge}_day FROM away_periods ap WHERE ap.member_id = ${column}
	   AND ap.until_day > unixepoch() ORDER BY ap.from_day LIMIT 1)`;

/** Each member's periods still running or ahead, soonest first. */
export async function awayPeriods(
	env: Env,
	members: string[],
): Promise<Map<string, AwayPeriod[]>> {
	const found = new Map<string, AwayPeriod[]>(members.map((id) => [id, []]));
	if (members.length === 0) return found;
	const { results } = await env.DB.prepare(
		`SELECT member_id, from_day, until_day FROM away_periods
		  WHERE member_id IN (${members.map(() => "?").join(", ")}) AND until_day > unixepoch()
		  ORDER BY from_day`,
	)
		.bind(...members)
		.all<{ member_id: string; from_day: number; until_day: number }>();
	for (const row of results)
		found
			.get(row.member_id)
			?.push({ from: row.from_day, until: row.until_day });
	return found;
}

/** A calendar day (YYYY-MM-DD), as the moments it starts and ends. */
function bounds(day: string): { start: number; end: number } {
	const start = Math.floor(Date.parse(`${day}T00:00:00Z`) / 1000);
	return { start, end: start + 86_400 };
}

/**
 * Whether any part of the day falls in one of the periods. The day they
 * leave and the day they come back both count: neither is a day to meet.
 */
export function awayOn(periods: AwayPeriod[], day: string): boolean {
	const { start, end } = bounds(day);
	return periods.some((period) => period.from < end && period.until > start);
}

/**
 * The member's one period, replaced: the site sets one at a time. Null
 * clears it. Statements for a batch, so it changes with whatever else does.
 */
export function setAway(
	env: Env,
	memberId: string,
	period: AwayPeriod | null,
	id: string,
	at: number,
): D1PreparedStatement[] {
	return [
		env.DB.prepare("DELETE FROM away_periods WHERE member_id = ?").bind(
			memberId,
		),
		...(period
			? [
					env.DB.prepare(
						`INSERT INTO away_periods (id, member_id, from_day, until_day, created_at)
						 VALUES (?, ?, ?, ?, ?)`,
					).bind(id, memberId, period.from, period.until, at),
				]
			: []),
	];
}
