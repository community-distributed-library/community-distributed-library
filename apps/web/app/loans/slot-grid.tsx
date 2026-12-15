import type { SlotOption } from "@cdl/contracts";
import type { Locale, Strings } from "../../lib/i18n.ts";
import { dateFormat } from "../../lib/dates.ts";

const PERIODS = ["morning", "afternoon", "evening"] as const;

/**
 * Two weeks as a calendar: a row per day, a cell per part of it. A cell is
 * filled where both are free, outlined where one of you is, and blank where
 * neither is. Each cell is a native radio, so a tap picks it and the form
 * posts as before; no script is needed for any of it. A time already on
 * the table is marked as pending, so a counter-proposal is made knowingly.
 *
 * Days with nothing to pick take one dashed line, not a row each: a stretch
 * somebody is away, named with its dates, and a run of days neither of you
 * ticked. A phone shows the days that can be chosen, and why the rest cannot.
 */
export function SlotGrid({
	days,
	away = [],
	options,
	proposed,
	locale,
	t,
}: {
	days: string[];
	/** Away periods whose days are not in `days`: where each starts, in words. */
	away?: { from: number; until: number; label: string }[];
	options: SlotOption[];
	/** The time one side has put forward, awaiting the other's word. */
	proposed: { day: string; period: string } | null;
	locale: Locale;
	t: Strings;
}) {
	const byKey = new Map(
		options.map((option) => [`${option.day}|${option.period}`, option]),
	);
	const weekday = dateFormat(locale, { weekday: "short" });
	const dayOfMonth = dateFormat(locale, { day: "numeric" });
	const month = dateFormat(locale, { month: "short" });
	const long = dateFormat(locale, {
		weekday: "long",
		day: "numeric",
		month: "long",
	});
	const noon = (day: string) => new Date(`${day}T12:00:00Z`);
	const anyBoth = options.some((option) => option.both);
	const anyOne = options.some((option) => !option.both);
	const pending = proposed ? `${proposed.day}|${proposed.period}` : null;
	const free = new Set(options.map((option) => option.day));
	const startOf = (day: string) => Date.parse(`${day}T00:00:00Z`) / 1000;

	// The picker, top to bottom: a row for a day with something to pick, and
	// one line for whatever lies between two such days. Somebody away gives
	// the line its word, even when days nobody ticked touch the stretch: the
	// reader needs one reason, and away is the one that explains the jump.
	type Gap = {
		kind: "gap";
		key: string;
		who: string[];
		first: Date;
		last: Date;
	};
	type Line = { kind: "day"; day: string; index: number } | Gap;
	const lines: Line[] = [];
	const gap = (key: string, first: Date, last: Date, who?: string): void => {
		const open = lines.at(-1);
		if (open?.kind === "gap") {
			if (first < open.first) open.first = first;
			if (last > open.last) open.last = last;
			if (who && !open.who.includes(who)) open.who.push(who);
		} else lines.push({ kind: "gap", key, who: who ? [who] : [], first, last });
	};
	const absences = [...away].sort((a, b) => a.from - b.from);
	const missed = (period: { from: number; until: number; label: string }) =>
		gap(
			`away-${period.from}`,
			new Date(Math.max(period.from * 1000, Date.now())),
			new Date(period.until * 1000),
			period.label,
		);
	days.forEach((day, index) => {
		// A period sits before the first day that comes after it began.
		while (absences.length && absences[0]!.from < startOf(day) + 86_400)
			missed(absences.shift()!);
		if (free.has(day) || proposed?.day === day)
			lines.push({ kind: "day", day, index });
		else gap(`none-${day}`, noon(day), noon(day));
	});
	for (const period of absences) missed(period);
	const sameDay = (a: Date, b: Date) =>
		a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);

	return (
		<div className="slot-grid" role="radiogroup" aria-label={t.pickSlot}>
			<div className="slot-row slot-head" aria-hidden="true">
				<span />
				{PERIODS.map((period) => (
					<span key={period}>{t.periodName(period)}</span>
				))}
			</div>
			{lines.map((line) => {
				if (line.kind === "gap")
					return (
						<p key={line.key} className="slot-gap">
							<span>
								{line.who.length ? line.who.join(" · ") : t.slotNoTimes}
								{/* The rows either side show the dates; a reader who
								    cannot glance at them is told. */}
								<span className="sr-only">
									{" "}
									{t.slotGapDays(
										long.format(line.first),
										sameDay(line.first, line.last)
											? null
											: long.format(line.last),
									)}
								</span>
							</span>
						</p>
					);
				const { day, index } = line;
				const date = noon(day);
				// A new month gets named; a Monday starts a week with a breath.
				const newMonth =
					index === 0 ||
					month.format(date) !== month.format(noon(days[index - 1]!));
				const monday = date.getUTCDay() === 1;
				return (
					<div
						key={day}
						className={`slot-row${monday && index > 0 ? " slot-week" : ""}`}
					>
						<span className="slot-date">
							<b>{weekday.format(date)}</b> {dayOfMonth.format(date)}
							{newMonth ? <small> {month.format(date)}</small> : null}
						</span>
						{PERIODS.map((period) => {
							const key = `${day}|${period}`;
							const option = byKey.get(key);
							const mark = key === pending ? " slot-pending" : "";
							if (!option)
								return (
									<span key={period} className={`slot-cell slot-none${mark}`} />
								);
							return (
								<label
									key={period}
									className={`slot-cell ${option.both ? "slot-both" : "slot-one"}${mark}`}
								>
									<input
										type="radio"
										name="slot"
										value={`${day}|${period}`}
										required
									/>
									<span className="sr-only">
										{long.format(date)} · {t.periodName(period)}
										{option.both ? ` · ${t.bothFree}` : ` · ${t.oneFree}`}
										{mark ? ` · ${t.slotPending}` : ""}
									</span>
								</label>
							);
						})}
					</div>
				);
			})}
			<p className="slot-legend muted">
				{anyBoth ? (
					<span>
						<i className="slot-cell slot-both" aria-hidden="true" />{" "}
						{t.bothFree}
					</span>
				) : null}
				{anyOne ? (
					<span>
						<i className="slot-cell slot-one" aria-hidden="true" /> {t.oneFree}
					</span>
				) : null}
				{pending ? (
					<span>
						<i className="slot-cell slot-pending" aria-hidden="true" />{" "}
						{t.slotPending}
					</span>
				) : null}
			</p>
		</div>
	);
}
