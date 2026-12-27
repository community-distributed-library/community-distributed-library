import type { MyReports, WorkPage } from "@cdl/contracts";
import { core } from "../../lib/core.ts";
import { dateFormat } from "../../lib/dates.ts";
import { strings } from "../../lib/i18n.ts";
import { titled } from "../../lib/page-title.ts";
import { requireProfile } from "../../lib/profile.ts";
import { readerLocale } from "../../lib/reader-locale.ts";
import { FRONT_DOOR } from "../../lib/site.ts";
import { ReportEntry } from "../report-entry.tsx";
import { Callout, PageHead } from "../ui.tsx";

export const generateMetadata = titled((t) => t.helpMenu);

/**
 * A person to ask. A member writes to the moderators here without needing a
 * loan to report on: a question, or something wrong with an item. What they
 * sent and what came back stays on this page.
 *
 * A moderator's message goes to the other moderators. With none, there is
 * nobody for it to reach: a moderator is pointed to the library's admin, and
 * an admin alone to the project and to appointing a second moderator.
 */
export default async function HelpPage({
	searchParams,
}: {
	searchParams: Promise<{ about?: string; sent?: string; error?: string }>;
}) {
	const { about, sent, error } = await searchParams;
	const me = await requireProfile();
	const locale = await readerLocale();
	const t = strings(locale);

	const [mine, work] = await Promise.all([
		core<MyReports>("/v1/me/reports"),
		about
			? core<WorkPage>(`/v1/works/${encodeURIComponent(about)}`)
			: Promise.resolve(null),
	]);
	const reports = mine.status === 200 ? mine.body.reports : [];
	const others = mine.status === 200 ? mine.body.otherModerators : 1;
	const item = work?.status === 200 ? work.body.work : null;
	// Their real role, whatever they are viewing the library as: it decides
	// who the message would reach.
	const alone = me.role !== "member" && others === 0;

	const stamp = dateFormat(locale, { dateStyle: "medium", timeStyle: "short" });

	return (
		<main className="narrow" style={{ maxInlineSize: "34rem" }}>
			<PageHead title={t.helpMenu} />

			{sent ? <Callout>{t.helpSent}</Callout> : null}
			{error === "rate" ? <Callout tone="warn">{t.helpTooMany}</Callout> : null}
			{error && error !== "rate" ? (
				<Callout tone="warn">{t.helpFailed}</Callout>
			) : null}

			{alone ? (
				me.role === "admin" ? (
					<section className="help-alone">
						<p>{t.helpAloneAdmin}</p>
						<ul className="plain-links">
							<li>
								<a href={FRONT_DOOR}>{t.helpProjectSite}</a>
							</li>
							<li>
								<a href="/admin/members">{t.helpAppoint}</a>
							</li>
						</ul>
					</section>
				) : (
					<section className="help-alone">
						<p>{t.helpAloneModerator}</p>
						<p>
							<a href="/contact">{t.helpWriteLibrary}</a>
						</p>
					</section>
				)
			) : (
				<>
					<p className="muted">
						{me.role === "member" ? t.helpLede : t.helpLedeModerator}
						{mine.status === 200 && mine.body.moderatorsBackOn
							? ` ${t.helpModeratorsAway(
									dateFormat(locale, { dateStyle: "medium" }).format(
										mine.body.moderatorsBackOn * 1000,
									),
								)}`
							: null}
					</p>
					<form action="/api/help" method="post">
						{item ? (
							<p className="help-about">
								{t.helpAbout}{" "}
								<a href={`/works/${encodeURIComponent(item.id)}`}>
									<bdi>{item.title}</bdi>
								</a>
								<input type="hidden" name="workId" value={item.id} />
							</p>
						) : null}
						<label htmlFor="body">{t.helpBody}</label>
						<textarea
							id="body"
							name="body"
							rows={6}
							dir="auto"
							maxLength={1000}
							required
							defaultValue=""
						/>
						<button type="submit" className="wide">
							{t.send}
						</button>
					</form>
				</>
			)}

			{reports.length ? (
				<section className="help-mine" aria-labelledby="help-mine">
					<h2 id="help-mine">{t.helpMine}</h2>
					<div className="chat-log">
						{reports.map((report) => (
							<ReportEntry
								key={report.id}
								report={report}
								label={
									report.item
										? `${t.helpYouWroteAbout} ${report.item.title}`
										: t.helpYouWrote
								}
								time={(at) => stamp.format(at * 1000)}
								// A question that was closed was not thrown out: to its
								// writer it is closed, or handled.
								status={t.helpStatusNames[report.status]}
								moderatorsName={t.theModerators}
								ownName={t.you}
								reply={
									report.status === "open"
										? {
												action: `/api/reports/${report.id}/replies`,
												back: "/help",
												placeholder: t.writeToModerators,
												send: t.send,
											}
										: null
								}
							/>
						))}
					</div>
				</section>
			) : null}

			<p className="muted">
				{t.helpComplaint} <a href="/contact">{t.helpWriteLibrary}</a>
			</p>
		</main>
	);
}
