import { cookies } from "next/headers";
import type {
	HandoffView,
	LoanThread,
	MoreFromOwner,
	MyLoans,
	SlotOptions,
	ThreadMessage,
	ThreadReport,
} from "@cdl/contracts";
import { core } from "../../../lib/core.ts";
import { strings } from "../../../lib/i18n.ts";
import { signedOut } from "../../../lib/session.ts";
import { requireProfile } from "../../../lib/profile.ts";
import { Callout, Empty } from "../../ui.tsx";
import { ScrollToEnd } from "../scroll-to-end.tsx";
import {
	GiveLevers,
	LoanActions,
	Nudge,
	counterpart,
} from "../loan-actions.tsx";
import { HandoffPanel } from "../handoff-panel.tsx";
import { AvailabilityNudge } from "../availability-nudge.tsx";
import { loanTimer } from "../../../lib/timer.ts";
import { ReportEntry } from "../../report-entry.tsx";
import { Tipped } from "../../tip.tsx";
import { ShieldWarning } from "@phosphor-icons/react/dist/ssr/ShieldWarning";
import { dateFormat } from "../../../lib/dates.ts";
import { titled } from "../../../lib/page-title.ts";
import { groupOf } from "../../../lib/loan-groups.ts";
import { LoanItem } from "../loan-item.tsx";
import { comeLine } from "../../asks/ask-parts.tsx";
import { MoreFromOwnerSection } from "../more-from-owner.tsx";
import { readerLocale } from "../../../lib/reader-locale.ts";

export const generateMetadata = titled((t) => t.loans);

/**
 * One loan as a conversation: the book at the top, the two people talking, a
 * composer at the bottom. Loans with the same person at the same stage are
 * one page: every item at the top, one conversation, one handoff.
 */
export default async function LoanThreadPage({
	params,
	searchParams,
}: {
	params: Promise<{ id: string }>;
	searchParams: Promise<{
		error?: string;
		nudged?: string;
		handoff?: string;
		extended?: string;
		report?: string;
		requested?: string;
	}>;
}) {
	const me = await requireProfile();
	const { id } = await params;
	const {
		error,
		nudged,
		handoff: handoffFlash,
		extended,
		report: reportOpen,
		requested,
	} = await searchParams;
	const locale = await readerLocale();
	const t = strings(locale);

	const [thread, mine, handoffRes, slotsRes] = await Promise.all([
		core<LoanThread>(`/v1/loans/${encodeURIComponent(id)}/messages`),
		core<MyLoans>("/v1/me/loans"),
		core<{ handoff: HandoffView | null }>(
			`/v1/loans/${encodeURIComponent(id)}/handoff`,
		),
		core<SlotOptions>(`/v1/loans/${encodeURIComponent(id)}/slots`),
	]);
	const handoff = handoffRes.status === 200 ? handoffRes.body.handoff : null;
	// A time both sides agreed: the loan is not waiting on words any more.
	const meetingSet = handoff?.status === "agreed";
	const slots =
		slotsRes.status === 200
			? slotsRes.body
			: {
					days: [],
					options: [],
					myGridEmpty: false,
					theirGridEmpty: true,
					placeMissing: false,
					away: [],
				};
	if (thread.status === 401) signedOut(thread.status);
	if (thread.status !== 200) return <Empty title={t.noSuchLoan} />;

	const group = mine.status === 200 ? groupOf(id, mine.body) : null;
	const loan = group?.loans[0];
	const others = group?.loans.slice(1) ?? [];
	// The rest of the group's conversations, read into this one.
	const otherThreads = (
		await Promise.all(
			others.map((other) =>
				core<LoanThread>(`/v1/loans/${encodeURIComponent(other.id)}/messages`),
			),
		)
	).flatMap((answer) => (answer.status === 200 ? [answer.body] : []));
	const { viewerId, open } = thread.body;
	// Meeting the owner anyway: what else they lend, unless put off for now.
	const hidden = (await cookies()).get("more-hidden")?.value?.split(".") ?? [];
	const more =
		group?.side === "borrower" &&
		loan?.status === "accepted" &&
		!loan.relayFrom &&
		!hidden.includes(loan.lender.id)
			? await core<MoreFromOwner>(
					`/v1/loans/${encodeURIComponent(id)}/more`,
				).then((answer) => (answer.status === 200 ? answer.body : null))
			: null;
	const participants = Object.assign(
		{},
		...otherThreads.map((one) => one.participants),
		thread.body.participants,
	) as LoanThread["participants"];
	const messages = [thread.body, ...otherThreads]
		.flatMap((one) => one.messages)
		.filter(
			(message, index, all) =>
				all.findIndex((other) => other.id === message.id) === index,
		);
	const reports: ThreadReport[] = [thread.body, ...otherThreads].flatMap(
		(one) => one.reports,
	);
	const other =
		Object.entries(participants).find(
			([memberId]) => memberId !== viewerId,
		)?.[1] ?? "";
	const iAmLender = loan?.lender.id === me.id;
	const iAmBorrower = loan?.borrower.id === me.id;
	// On a relay, the reader handing the book on: they hold the code and mark
	// it handed, like an owner would, and have nothing else to do here.
	const iAmHolder = Boolean(loan) && !iAmLender && !iAmBorrower;
	// The book came from the previous reader, so its owner never saw the state
	// it arrived in. Saying so is the borrower's to do, and worth prompting.
	const relayed = Boolean(loan?.relayFrom) && iAmBorrower;
	// The other side was suspended: no messages or nudges reach them, and the
	// moderators are who to write to about the loan.
	const side = iAmHolder ? "holder" : iAmLender ? "lender" : "borrower";
	const ownerAside =
		iAmLender && Boolean(loan?.relayFrom) && loan?.status === "accepted";
	const them = loan ? counterpart(loan, side) : null;
	const cutOff = Boolean(open && them?.suspended);
	const timer = loan ? loanTimer(loan, locale, t) : null;
	const timeFormat = dateFormat(locale, { timeStyle: "short" });
	const dayFormat = dateFormat(locale, { dateStyle: "medium" });
	const stampFormat = dateFormat(locale, {
		dateStyle: "medium",
		timeStyle: "short",
	});

	const loans = group?.loans ?? [];
	const grouped = others.length > 0;
	// The request note is the first thing said; render it as the borrower's opening line.
	const opening: ThreadMessage[] = loans.flatMap((one) =>
		one.message && one.borrower.id
			? [
					{
						id: `request-${one.id}`,
						loanId: one.id,
						authorId: one.borrower.id,
						body: one.message,
						createdAt: one.requestedAt,
					},
				]
			: [],
	);
	// What began as an ask opens with the lender's line too: when to come by.
	const offered: ThreadMessage[] = loans.flatMap((one) =>
		one.ask
			? [
					{
						id: `offer-${one.id}`,
						loanId: one.id,
						authorId: one.lender.id,
						body: `${comeLine(one.ask, t)}${one.ask.note ? ` · ${one.ask.note}` : ""}`,
						createdAt: one.requestedAt,
					},
				]
			: [],
	);
	const log = [...opening, ...offered, ...messages];
	// Reports go where they happened, among the messages.
	// What happened to the loan itself goes where it happened too.
	const notes: { at: number; note: string }[] = [];
	const note = (at: number, text: string) => {
		// Items handed over or returned together say so once.
		if (!notes.some((one) => one.at === at && one.note === text))
			notes.push({ at, note: text });
	};
	for (const one of loans) {
		const named = loans.length > 1 ? `${one.copy.title}: ` : "";
		if (one.startedAt)
			note(
				one.startedAt,
				`${t.handedOn(dayFormat.format(one.startedAt * 1000))}${
					one.dueAt ? ` · ${t.dueOn(dayFormat.format(one.dueAt * 1000))}` : ""
				}`,
			);
		if (one.status === "completed" && one.closedAt) {
			const day = dayFormat.format(one.closedAt * 1000);
			// A gift is not a return: it says who has it now.
			note(
				one.closedAt,
				one.outcome !== "given"
					? t.returnedOn(day)
					: one.borrower.id === me.id
						? t.givenToYou(day)
						: t.givenTo(one.borrower.displayName, day),
			);
		}
		if (one.status === "declined" || one.status === "cancelled")
			note(
				one.closedAt ?? one.decidedAt ?? one.requestedAt,
				`${named}${t.loanStatus(one.status)}`,
			);
	}
	const timeline = [
		...log.map((message) => ({
			at: message.createdAt,
			message,
			report: null,
			note: null,
		})),
		...reports.map((report) => ({
			at: report.createdAt,
			message: null,
			report,
			note: null,
		})),
		...notes.map(({ at, note }) => ({ at, message: null, report: null, note })),
		// At the same moment, what happened to the loan comes before what was said.
	].sort(
		(a, b) => a.at - b.at || Number(Boolean(b.note)) - Number(Boolean(a.note)),
	);

	let lastDay = "";
	return (
		<main className="chat">
			<header className="chat-head">
				{/* The title is the link; the cover is the same link for a thumb. */}
				{!grouped && loan?.copy.coverUrl && !loan.ask ? (
					<a
						href={`/works/${loan.copy.workId}`}
						aria-hidden="true"
						tabIndex={-1}
					>
						<img className="thumb" alt="" src={loan.copy.coverUrl} />
					</a>
				) : null}
				<div>
					<h1>
						{grouped ? (
							<bdi>{other}</bdi>
						) : loan ? (
							<>
								{/* What began as an ask is on no shelf: no page to visit. */}
								{loan.ask ? (
									<bdi>{loan.copy.title}</bdi>
								) : (
									<a
										href={`/works/${loan.copy.workId}`}
										style={{ color: "inherit", textDecoration: "none" }}
									>
										<bdi>{loan.copy.title}</bdi>
									</a>
								)}
								{loan.copy.quantity > 1 ? (
									<span className="muted">
										{" "}
										· {t.partOfSet(loan.quantity, loan.copy.quantity)}
									</span>
								) : null}
							</>
						) : (
							<bdi>{t.loans}</bdi>
						)}
					</h1>
					<div className="muted">
						{grouped ? null : <bdi>{other}</bdi>}
						{loan ? (
							<>
								{grouped ? null : " · "}
								<span
									className={`badge${loan.status === "accepted" || loan.status === "active" ? " badge-ok" : ""}${timer?.overdue ? " badge-warn" : ""}`}
								>
									{loan.status === "accepted" && meetingSet
										? t.acceptedMeetingSet
										: t.loanStatus(loan.status, loan.outcome)}
								</span>
								{timer && !grouped ? <span> · {timer.text}</span> : null}
							</>
						) : null}
					</div>
				</div>
				<span className="spacer" />
				<a className="btn secondary quiet" href="/loans">
					{t.loans}
				</a>
			</header>
			{grouped && group ? (
				<ul className="loan-items loan-items-head">
					{loans.map((one) => (
						<LoanItem
							key={one.id}
							loan={one}
							side={group.side}
							t={t}
							locale={locale}
							back={`/loans/${id}`}
						/>
					))}
				</ul>
			) : null}
			{requested ? <Callout>{t.moreAsked}</Callout> : null}

			{cutOff && them ? (
				<section className="suspended-note" aria-labelledby="suspended-title">
					<ShieldWarning size={28} weight="duotone" aria-hidden="true" />
					<div>
						<h2 id="suspended-title">
							{t.counterpartSuspended(them.displayName)}
						</h2>
						<p>{t.counterpartSuspendedBody(them.displayName)}</p>
						<a className="btn secondary" href="?report=other#report">
							{t.writeToModerators}
						</a>
					</div>
				</section>
			) : null}
			{error === "nudged" ? (
				<Callout tone="warn">{t.nudgedRecently}</Callout>
			) : null}
			{error === "waiting" ? (
				<Callout tone="warn">{t.extendWaiting}</Callout>
			) : null}
			{error &&
			error !== "nudged" &&
			error !== "code" &&
			error !== "waiting" &&
			error !== "which" ? (
				<Callout tone="warn">{t.loanActionFailed}</Callout>
			) : null}

			<section className="chat-log">
				{timeline.length === 0 && !cutOff ? (
					<p className="bubble-system bubble">
						{meetingSet ? t.noMessagesAgreed : t.noMessages}
					</p>
				) : null}
				{timeline.map((entry) => {
					const day = dayFormat.format(entry.at * 1000);
					const separator =
						day !== lastDay ? <span className="day">{day}</span> : null;
					lastDay = day;
					if (entry.note) {
						return (
							<div
								key={`note-${entry.at}-${entry.note}`}
								style={{ display: "contents" }}
							>
								{separator}
								<p className="bubble bubble-system">{entry.note}</p>
							</div>
						);
					}
					if (entry.report) {
						return (
							<div key={entry.report.id} style={{ display: "contents" }}>
								{separator}
								<ReportEntry
									report={entry.report}
									label={t.youReported(t.reportKindName(entry.report.kind))}
									time={(at) => stampFormat.format(at * 1000)}
									status={t.reportStatusName(entry.report.status)}
									moderatorsName={t.theModerators}
									ownName={t.you}
									reply={{
										action: `/api/reports/${entry.report.id}/replies`,
										back: `/loans/${id}`,
										placeholder: t.writeToModerators,
										send: t.send,
									}}
								/>
							</div>
						);
					}
					const message = entry.message!;
					const mine = message.authorId === viewerId;
					return (
						<div key={message.id} style={{ display: "contents" }}>
							{separator}
							<article className={`bubble${mine ? " bubble-me" : ""}`}>
								<bdi>{message.body}</bdi>
								{message.via ? (
									<span className="bubble-via">{t.sentVia(message.via)}</span>
								) : null}
								<time
									dateTime={new Date(message.createdAt * 1000).toISOString()}
								>
									{timeFormat.format(message.createdAt * 1000)}
								</time>
							</article>
						</div>
					);
				})}
				{nudged ? <p className="bubble bubble-system">{t.nudgeSent}</p> : null}
				{/* Not heard back: a nudge, where the waiting shows. */}
				{loan && !cutOff && !nudged ? (
					<Nudge loan={loan} side={side} t={t} back={`/loans/${id}`} />
				) : null}
				{handoffFlash === "confirm" ? (
					<p className="bubble bubble-system">{t.timeAgreed}</p>
				) : null}
				{handoffFlash === "missed" ? (
					<p className="bubble bubble-system">{t.missedFiled}</p>
				) : null}
				{handoffFlash === "complete" ? (
					<p className="bubble bubble-system">{t.handoffDone}</p>
				) : null}
				{extended ? <p className="bubble bubble-system">{t.extended}</p> : null}
				<ScrollToEnd />
			</section>

			{/* A request is the moment to fill the grid in: the handoff comes next.
			    Not with a suspended member: no handover gets arranged with them. */}
			{loan?.status === "requested" && slots.myGridEmpty && !cutOff ? (
				<AvailabilityNudge t={t} />
			) : null}
			{/* On a relay's way out the owner is not at the handover: the holder
			    and the borrower arrange it between them. */}
			{loan && ownerAside ? (
				<p className="muted">
					{t.relayHandover(
						loan.relayFrom?.displayName ?? "",
						loan.borrower.displayName,
					)}
				</p>
			) : null}
			{loan && !cutOff && !ownerAside ? (
				<HandoffPanel
					loan={loan}
					side={iAmLender || iAmHolder ? "lender" : "borrower"}
					handoff={handoff}
					options={slots.options}
					days={slots.days}
					myGridEmpty={slots.myGridEmpty}
					placeMissing={slots.placeMissing}
					theirGridEmpty={slots.theirGridEmpty}
					away={slots.away.map((period) => ({
						from: period.from,
						until: period.until,
						label: period.mine ? t.slotAwayMine : t.slotAwayTheirs(other),
					}))}
					t={t}
					locale={locale}
					flash={error === "code" ? "code" : undefined}
				/>
			) : null}
			{loan ? (
				<LoanActions
					loan={loan}
					others={others}
					side={iAmHolder ? "holder" : iAmLender ? "lender" : "borrower"}
					t={t}
					back={`/loans/${id}`}
				/>
			) : null}
			{/* The borrower, while they hold it: how to keep it longer. */}
			{loan?.status === "active" && !iAmLender && !iAmHolder ? (
				<Tipped id="extend" t={t} action={false} />
			) : null}
			{loan && !cutOff
				? loans.map((one) => (
						<GiveLevers
							key={one.id}
							loan={one}
							side={side}
							t={t}
							back={`/loans/${id}`}
							named={grouped}
						/>
					))
				: null}
			{more && more.wished.length + more.more.length > 0 ? (
				<MoreFromOwnerSection
					more={more}
					back={`/loans/${id}`}
					loanId={id}
					t={t}
				/>
			) : null}

			{cutOff && them ? (
				<p className="muted" style={{ textAlign: "center" }}>
					{t.composerSuspended(them.displayName)}
				</p>
			) : open ? (
				<form
					action={`/api/loans/${id}/messages`}
					method="post"
					className="composer"
				>
					<input
						name="body"
						type="text"
						dir="auto"
						maxLength={1000}
						required
						autoComplete="off"
						placeholder={t.writeMessage}
						aria-label={t.writeMessage}
					/>
					<button type="submit">{t.send}</button>
				</form>
			) : (
				<p className="muted" style={{ textAlign: "center" }}>
					{t.threadClosed}
				</p>
			)}
			{loan && open && !iAmHolder ? (
				<details
					className="report"
					id="report"
					open={Boolean(reportOpen) || cutOff}
				>
					<summary className="muted">{t.reportProblem}</summary>
					<form action={`/api/loans/${id}/report`} method="post">
						{grouped ? (
							<fieldset className="report-choices">
								<legend>{t.reportWhich}</legend>
								<input type="hidden" name="pick" value="1" />
								<p className="muted">{t.reportWhichHint}</p>
								{error === "which" ? (
									<Callout tone="warn">{t.reportWhichMissing}</Callout>
								) : null}
								{loans
									.filter((one) =>
										["requested", "accepted", "active"].includes(one.status),
									)
									.map((one) => (
										<label key={one.id}>
											<input type="checkbox" name="loan" value={one.id} />
											<span dir="auto">{one.copy.title}</span>
										</label>
									))}
							</fieldset>
						) : null}
						<fieldset className="report-choices">
							<legend>{t.reportKind}</legend>
							{(["damage", "loss", "no_show", "conduct", "other"] as const).map(
								(kind) => (
									<label key={kind}>
										<input
											type="radio"
											name="kind"
											value={kind}
											required
											defaultChecked={reportOpen === kind}
										/>
										<span>
											<strong>{t.reportKindName(kind)}</strong>
											<small className="muted">{t.reportKindHint(kind)}</small>
										</span>
									</label>
								),
							)}
						</fieldset>
						<label htmlFor="body">{t.reportBody}</label>
						<textarea
							id="body"
							name="body"
							rows={4}
							dir="auto"
							maxLength={1000}
							placeholder={t.reportBodyPlaceholder}
						/>
						<p className="muted">
							{relayed
								? `${t.reportHint} ${t.reportRelayHint(loan!.lender.displayName)}`
								: t.reportHint}
						</p>
						<button type="submit">{t.reportSend}</button>
					</form>
				</details>
			) : null}
		</main>
	);
}
