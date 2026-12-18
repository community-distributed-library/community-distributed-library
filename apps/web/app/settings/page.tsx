import { getMe } from "../../lib/profile.ts";
import { Tipped } from "../tip.tsx";
import { DeviceMobile } from "@phosphor-icons/react/dist/ssr/DeviceMobile";
import { Robot } from "@phosphor-icons/react/dist/ssr/Robot";
import {
	type Availability,
	type MemberStats,
	type MyInvite,
	type TokenSummary,
} from "@cdl/contracts";
import { AvailabilityFields } from "./availability.tsx";
import { PushToggle } from "../push-toggle.tsx";
import { pushLabels } from "../../lib/push-labels.ts";
import { InviteForm } from "../invite-form.tsx";
import { Stats } from "../stats.tsx";
import { core } from "../../lib/core.ts";
import { languageName, strings } from "../../lib/i18n.ts";
import { requireSession, signedOut } from "../../lib/session.ts";
import { AreaPicker, MEMBER_REACH_M } from "../area-picker.tsx";
import { Callout } from "../ui.tsx";
import { UnsavedGuard } from "../unsaved-guard.tsx";
import { dateFormat } from "../../lib/dates.ts";
import { library } from "../../lib/library.ts";
import { titled } from "../../lib/page-title.ts";
import { shownOnce } from "../../lib/shown-once.ts";
import { readerLocale } from "../../lib/reader-locale.ts";

export const generateMetadata = titled((t) => t.profile);

/**
 * First sign-in, and the place to change it later: a name and a rough area.
 * The area is required — distance is what makes the storefront useful.
 * Then, in order: when and where you meet; away until, how many out at
 * once, for how long and the language; one Save for all of it. After it,
 * what acts at once or is only shown: notifications, invitations, figures
 * and connected apps.
 */
export default async function SettingsPage({
	searchParams,
}: {
	searchParams: Promise<{
		error?: string;
		area?: string;
		revoked?: string;
		saved?: string;
		first?: string;
		withdrawn?: string;
		invite?: string;
	}>;
}) {
	await requireSession();
	const {
		first,
		error,
		area: needsArea,
		revoked,
		saved,
		withdrawn,
		invite,
	} = await searchParams;
	const locale = await readerLocale();
	const t = strings(locale);
	const offered = (await library()).languages;
	const me = await getMe();
	if (me.status !== 200) signedOut(me.status);
	const { body } = me;
	// Set up: an area given, or none needed where everyone lives close by.
	const ready = Boolean(body.area) || body.community.compact;
	const tokens = ready
		? await core<{ tokens: TokenSummary[] }>("/v1/me/tokens")
		: null;
	const availability = ready
		? await core<Availability>("/v1/me/availability")
		: null;
	const invites = ready
		? await core<{ invites: MyInvite[] }>("/v1/me/invites")
		: null;
	const myInvites = invites?.status === 200 ? invites.body.invites : [];
	const figures = ready ? await core<MemberStats>("/v1/me/stats") : null;
	const stats = figures?.status === 200 ? figures.body : null;
	const apps = tokens?.status === 200 ? tokens.body.tokens : [];
	const when = dateFormat(locale, { dateStyle: "medium" });

	return (
		<main className="narrow" style={{ maxInlineSize: "34rem" }}>
			<h1>{ready ? t.profile : t.welcome}</h1>
			{ready ? null : <p className="muted">{t.welcomeHint}</p>}
			{/* The account's own doors, first: another device, an assistant. Not
			    on a first visit, which is only about name and area. */}
			{ready ? (
				<nav className="quick-links" aria-label={t.profileQuick}>
					<a href="/device">
						<DeviceMobile size={20} aria-hidden="true" />
						{t.deviceTitle}
					</a>
					<a href="/connect">
						<Robot size={20} aria-hidden="true" />
						{t.connect}
					</a>
				</nav>
			) : null}
			{saved ? <Callout>{t.saved}</Callout> : null}
			{needsArea ? <p className="callout">{t.areaRequired}</p> : null}
			{error === "area" ? <p className="callout">{t.areaMissing}</p> : null}
			{error && error !== "area" ? (
				<p className="callout">{t.adminActionFailed}</p>
			) : null}

			<UnsavedGuard />
			{/* One form, one Save, right after its fields: who you are, when you
			    meet, how you lend. What acts at once (notifications,
			    invitations) and what is only shown come after it. */}
			<form id="profile" action="/api/me" method="post" data-unsaved>
				{first ? <input type="hidden" name="first" value="1" /> : null}
				<section className={ready ? "account-group" : undefined}>
					{ready ? (
						<>
							<h2>{t.aboutYou}</h2>
							<p className="muted">{t.welcomeHint}</p>
						</>
					) : null}
					<p className="form-key">{t.requiredKey}</p>
					<label htmlFor="displayName">{t.displayName}</label>
					<input
						id="displayName"
						name="displayName"
						type="text"
						dir="auto"
						required
						defaultValue={body.displayName}
					/>

					{body.community.compact ? (
						<input type="hidden" name="noArea" value="1" />
					) : (
						<AreaPicker
							centre={body.community.centre}
							reach={MEMBER_REACH_M}
							initial={body.area ?? null}
							labels={{
								area: t.areaLabel,
								areaHint: t.areaLabelHint,
								locate: t.locate,
								located: t.located,
								locatedNoName: t.locatedNoName,
								locatedFar: t.locatedFar,
								locateFailed: t.locateFailed,
								mapHint: t.mapHint,
								mapMore: t.mapMore,
								you: t.you,
							}}
						/>
					)}
				</section>
				{ready && availability?.status === 200 ? (
					<section id="availability" className="account-group">
						<h2>{t.availabilityTitle}</h2>
						<Tipped id="meet" t={t} action={false} />
						<input type="hidden" name="withAvailability" value="1" />
						<AvailabilityFields
							value={availability.body}
							t={t}
							weekStart={(await library()).weekStart}
						/>
					</section>
				) : null}

				<section className="account-group">
					<h2>{t.profilePrefs}</h2>
					{/* A holiday, a house move, a bad week: everything stays listed
					    and nobody can ask for it until the day given. */}
					<fieldset className="away-period" id="away">
						<legend>{t.awayPeriod}</legend>
						<div>
							<label htmlFor="awayFrom">{t.awayFrom}</label>
							{/* Empty means from today: most people set it as they leave. */}
							<input
								id="awayFrom"
								name="awayFrom"
								type="date"
								dir="ltr"
								defaultValue={
									body.awayFrom && body.awayFrom * 1000 > Date.now()
										? new Date(body.awayFrom * 1000).toISOString().slice(0, 10)
										: ""
								}
							/>
						</div>
						<div>
							<label htmlFor="awayUntil">{t.awayUntil}</label>
							<input
								id="awayUntil"
								name="awayUntil"
								type="date"
								dir="ltr"
								defaultValue={
									body.awayUntil
										? new Date(body.awayUntil * 1000).toISOString().slice(0, 10)
										: ""
								}
							/>
						</div>
					</fieldset>
					<Tipped id="away" t={t} action={false}>
						{body.awayUntil && (body.awayFrom ?? 0) * 1000 <= Date.now()
							? t.awayNowHint
							: t.awayHint}
					</Tipped>
					<label htmlFor="lendLimit">{t.lendLimit}</label>
					<input
						id="lendLimit"
						name="lendLimit"
						type="number"
						inputMode="numeric"
						min="1"
						max="999"
						dir="ltr"
						defaultValue={body.lendLimit ?? ""}
						placeholder={t.lendLimitAny}
					/>
					<Tipped id="limit" t={t} action={false}>
						{t.lendLimitHint}
					</Tipped>

					<input type="hidden" name="suggestShelfShown" value="1" />
					<label className="check">
						<input
							type="checkbox"
							name="suggestShelf"
							value="1"
							defaultChecked={body.suggestShelf}
							aria-describedby="suggestShelf-hint"
						/>
						<span>{t.suggestShelf}</span>
					</label>
					<p className="muted" id="suggestShelf-hint">
						{t.suggestShelfHint}
					</p>

					{/* Empty is the library's length, shown in its place. */}
					<label htmlFor="loanDays">{t.loanDaysMine}</label>
					<input
						id="loanDays"
						name="loanDays"
						type="number"
						inputMode="numeric"
						min="1"
						max="90"
						defaultValue={body.loanDays ?? ""}
						placeholder={t.loanDaysLibrary.replace(
							"{n}",
							String(body.community.loanDays),
						)}
					/>
					<p className="muted">{t.loanDaysMineHint}</p>

					{/* The library's languages only: a library in one has no choice
				    to offer, and its emails come in that one. */}
					{offered.length > 1 ? (
						<>
							<label htmlFor="locale">{t.language}</label>
							<select id="locale" name="locale" defaultValue={locale}>
								{offered.map((code) => (
									<option value={code} lang={code} key={code}>
										{languageName(code)}
									</option>
								))}
							</select>
						</>
					) : (
						<input type="hidden" name="locale" value={offered[0] ?? locale} />
					)}
				</section>

				{/* Pinned to the bottom of the screen while any field is in view,
				    like the loan page's composer; it settles after the last one. */}
				<div className="save-bar">
					<button type="submit">{t.save}</button>
				</div>
			</form>

			<section id="notifications" className="account-group">
				<h2>{t.notifications}</h2>
				<PushToggle labels={pushLabels(t)} />
			</section>

			<section id="invite" className="account-group">
				<h2>{t.inviteTitle}</h2>
				{withdrawn ? <Callout>{t.inviteWithdrawn}</Callout> : null}
				{invite === "gone" ? (
					<Callout tone="warn">{t.inviteLinkGone}</Callout>
				) : null}
				<p className="muted">{t.inviteWhy}</p>
				<InviteForm
					made={await shownOnce("invite")}
					failure={invite === "many" || invite === "failed" ? invite : null}
					message={t.inviteMessage(body.community.name)}
					labels={{
						create: t.inviteLinkCreate,
						another: t.inviteAnother,
						creating: t.inviteCreating,
						failed: t.inviteFailed,
						tooMany: t.inviteTooMany,
						shownOnce: t.inviteShownOnce,
						shownAgain: t.inviteShownAgain,
						copy: t.copyLink,
						copied: t.linkCopied,
						share: t.share,
						showQr: t.showQr,
						hideQr: t.hideQr,
						qrAlt: t.inviteQrAlt,
						downloadPng: t.downloadPng,
						downloadSvg: t.downloadSvg,
					}}
				/>
				{myInvites.length ? (
					<ul className="hooks">
						{myInvites.map((one) => (
							<li key={one.id}>
								<div className="muted">
									{one.joined.length ? (
										<>
											{t.inviteJoined}{" "}
											{one.joined.map((who: MyInvite["joined"][number]) => (
												<bdi key={who.id}>{who.displayName}</bdi>
											))}
										</>
									) : (
										t.inviteWaiting(
											Math.max(
												0,
												Math.ceil((one.expiresAt - Date.now() / 1000) / 86400),
											),
										)
									)}
								</div>
								<div className="invite-row-actions">
									{one.showable ? (
										<form
											action={`/api/me/invites/${one.id}/link`}
											method="post"
											className="inline"
										>
											<button type="submit" className="link">
												{t.inviteShowLink}
											</button>
										</form>
									) : null}
									{one.joined.length ? null : (
										<form
											action={`/api/me/invites/${one.id}`}
											method="post"
											className="inline"
										>
											<button type="submit" className="link">
												{t.inviteWithdraw}
											</button>
										</form>
									)}
								</div>
							</li>
						))}
					</ul>
				) : null}
			</section>

			{stats ? (
				<section className="account-group">
					<h2>{t.statsTitle}</h2>
					<Stats
						items={[
							[t.statBooks, String(stats.books)],
							[t.statLoans, String(stats.lent)],
							[t.statReaders, String(stats.readers)],
							[t.statBorrowed, String(stats.borrowed)],
							[t.statOutNow, String(stats.outNow)],
							[t.statMemberSince, when.format(stats.memberSince * 1000)],
						]}
					/>
					<p className="muted">{t.statsPrivate}</p>
				</section>
			) : null}

			{ready ? (
				<section className="account-group">
					<h2>{t.connectedApps}</h2>
					{revoked ? <Callout>{t.appRevoked}</Callout> : null}
					<p className="muted">
						<a href="/connect">{t.connect}</a>
					</p>
					{apps.length === 0 ? <p className="muted">{t.noApps}</p> : null}
					{apps.map((app) => (
						<article className="card" key={app.id}>
							<div>
								<bdi>
									<strong>{app.clientName}</strong>
								</bdi>
								<div className="muted">
									{app.scopes.map((scope) => t.scopes[scope]).join(" · ")}
								</div>
								<div className="muted">
									{t.connectedOn(when.format(app.createdAt * 1000))}
									{app.lastUsedAt
										? ` · ${t.lastUsed(when.format(app.lastUsedAt * 1000))}`
										: ""}
								</div>
								<form
									action={`/api/me/tokens/${app.id}`}
									method="post"
									className="inline"
								>
									<button type="submit" className="link">
										{t.disconnect}
									</button>
								</form>
							</div>
						</article>
					))}
				</section>
			) : null}

			{/* What the law gives a member, where they look for it: a person
			    answers, so these lead to the admin and not to a button. */}
			{ready ? (
				<section id="data" className="account-group">
					<h2>{t.yourData}</h2>
					<p className="muted">{t.yourDataHint}</p>
					<ul className="plain-links">
						<li>
							<a href="/contact?topic=data">{t.yourDataCopy}</a>
						</li>
						<li>
							<a href="/contact?topic=data">{t.yourDataDelete}</a>
						</li>
						<li>
							<a href="/privacy">{t.privacy}</a>
						</li>
						<li>
							<a href="/terms">{t.terms}</a>
						</li>
					</ul>
				</section>
			) : null}
		</main>
	);
}
