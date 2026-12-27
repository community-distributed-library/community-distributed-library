import type { CopyDetail } from "@cdl/contracts";
import { core } from "../../../lib/core.ts";
import { strings } from "../../../lib/i18n.ts";
import { signedOut } from "../../../lib/session.ts";
import { requireProfile } from "../../../lib/profile.ts";
import { CoverPicker } from "../add/cover-picker.tsx";
import { PhotosPicker } from "../add/photos-picker.tsx";
import { Callout, Empty, SaveBar } from "../../ui.tsx";
import { Stats } from "../../stats.tsx";
import { vocabulary } from "../../../lib/vocabulary.ts";
import { PlainCover } from "../../plain-cover.tsx";
import { library } from "../../../lib/library.ts";
import { dateFormat } from "../../../lib/dates.ts";
import { titled } from "../../../lib/page-title.ts";
import { currentChoice } from "../../../lib/lending-choice.ts";
import {
	ConditionButtons,
	LendingCard,
	NoteCard,
	TagFold,
} from "../copy-form.tsx";
import { readerLocale } from "../../../lib/reader-locale.ts";

export const generateMetadata = titled((t) => t.shelf);

/** Manage one of my copies: edit what can change, or take it off the shelf. */
export default async function ManageCopyPage({
	params,
	searchParams,
}: {
	params: Promise<{ id: string }>;
	searchParams: Promise<{ saved?: string; error?: string }>;
}) {
	const me = await requireProfile();
	const { id } = await params;
	const { saved, error } = await searchParams;
	const locale = await readerLocale();
	const t = strings(locale);
	const vocab = await vocabulary();
	const when = dateFormat(locale, { dateStyle: "medium" });
	const longDate = dateFormat(locale, { dateStyle: "long" });

	const detail = await core<CopyDetail>(`/v1/copies/${encodeURIComponent(id)}`);
	if (detail.status === 401) signedOut(detail.status);
	if (detail.status !== 200) {
		return <Empty title={t.noSuchBook} />;
	}
	const copy = detail.body;
	const locked = Boolean(copy.openLoan);
	// A thing is named, counted and described by its owner; a book has a title and authors.
	const things = (await library()).type === "things";
	const detailField = (
		name: "brand" | "model" | "included" | "needs" | "care",
		label: string,
		max: number,
	) => (
		<>
			<label htmlFor={name}>{label}</label>
			<input
				id={name}
				name={name}
				type="text"
				dir="auto"
				maxLength={max}
				defaultValue={copy.details?.[name] ?? ""}
			/>
		</>
	);

	// What a folded row shows while it is closed.
	// A picture set without photos (by a moderator, before photos were kept)
	// is still its picture: kept, not lost.
	const keptPhotos = copy.photos.length
		? copy.photos
		: copy.edition.coverUrl
			? [copy.edition.coverUrl]
			: [];
	const detailSummary = [copy.details?.brand, copy.details?.model]
		.filter(Boolean)
		.join(" · ");
	const loanDaysDefault = (
		me.loanDays ? t.loanDaysYours : t.loanDaysLibrary
	).replace("{n}", String(me.loanDays ?? me.community.loanDays));
	const choice = currentChoice(copy);

	const cover = copy.edition.coverUrl ? (
		<img alt="" src={copy.edition.coverUrl} />
	) : (
		<PlainCover title={copy.edition.title} size="book" />
	);

	return (
		<main className="book">
			{/* Cover beside what names the copy; the form below is full width. A
			    thing has none here: its photos open the form, right below. */}
			<header className={things ? "book-head no-cover" : "book-head"}>
				{things ? null : (
					<div className="book-cover">
						{/* A shared edition's cover belongs to every owner: it can be
						    given one, but not swapped by one of them. Where it can
						    change, the button to change it is on it. */}
						{copy.editable.details || !copy.edition.coverUrl ? (
							<CoverPicker
								form="copy-edit"
								current={cover}
								labels={{
									choose: copy.edition.coverUrl
										? t.replaceCover
										: t.coverChoose,
									change: t.coverChange,
									remove: t.coverRemove,
									zoom: t.coverZoom,
									hint: t.coverHint,
								}}
							/>
						) : (
							cover
						)}
					</div>
				)}
				<div>
					<h1>
						<bdi>{copy.edition.title}</bdi>
					</h1>
					<p className="muted">
						<span
							className={`badge badge-${copy.state === "shelved" && copy.lending === "lendable" ? "ok" : "off"}`}
						>
							{t.availability(copy)}
						</span>
						{copy.openLoan ? ` · ${t.loanStatus(copy.openLoan.status)}` : ""}
						{" · "}
						<a href={`/works/${copy.work.id}`}>{t.viewBookPage}</a>
					</p>
					{/* Its history starts with the gift that brought it here. */}
					{copy.givenFrom ? (
						<p className="muted">
							{t.givenFrom(
								copy.givenFrom.giverName,
								longDate.format(copy.givenFrom.at * 1000),
							)}
						</p>
					) : null}
				</div>
			</header>

			<div>
				{saved ? (
					<Callout>
						{saved === "lend"
							? t.pauseLent
							: saved === "keep"
								? t.pauseKept
								: saved === "extend"
									? t.pauseExtended
									: t.saved}
					</Callout>
				) : null}
				{error === "waiting" ? (
					<Callout tone="warn">{t.pauseWaiting}</Callout>
				) : null}
				{error === "extend" ? (
					<Callout tone="warn">{t.pauseNoMore}</Callout>
				) : null}
				{error === "locked" ? (
					<Callout tone="warn">{t.copyLocked}</Callout>
				) : null}
				{error === "shared" ? (
					<Callout tone="warn">{t.editionShared}</Callout>
				) : null}
				{error === "cover" ? (
					<Callout tone="warn">{t.coverFailed}</Callout>
				) : null}
				{error &&
				!["locked", "shared", "cover", "waiting", "extend"].includes(error) ? (
					<Callout tone="warn">{t.adminActionFailed}</Callout>
				) : null}

				{/* A gift waits with its new owner for a while, then goes back on
				    the library shelf by itself; until then it is theirs to
				    decide. Kept to themselves only while nobody waits for it. The
				    choices look alike: the page pushes the owner towards none. */}
				{copy.pausedUntil && copy.lending === "paused" ? (
					<section className="callout gift-pause">
						<p>
							<strong>
								{t.backOnShelfOn(longDate.format(copy.pausedUntil * 1000))}
							</strong>
						</p>
						{copy.someoneWaiting ? (
							<p className="muted">{t.pauseWaiting}</p>
						) : null}
						<div className="actions">
							{(
								[
									["lend", t.lendItNow],
									...(copy.someoneWaiting ? [] : [["keep", t.keepToMyself]]),
									...(copy.pauseExtensions < 2 ? [["extend", t.pushBack]] : []),
								] as [string, string][]
							).map(([value, label]) => (
								<form
									action={`/api/copies/${copy.id}`}
									method="post"
									className="inline"
									key={value}
								>
									<input type="hidden" name="pause" value={value} />
									<button type="submit" className="secondary">
										{label}
									</button>
								</form>
							))}
						</div>
					</section>
				) : null}

				<form
					id="copy-edit"
					action={`/api/copies/${copy.id}`}
					method="post"
					encType="multipart/form-data"
				>
					{things || copy.editable.details ? (
						<p className="form-key">{t.requiredKey}</p>
					) : null}
					<div className="form-cards">
						<section className="form-card">
							<h2>{t.cardBook}</h2>
							{things ? (
								<>
									<input type="hidden" name="kind" value="thing" />
									<div>
										<label htmlFor="title">{t.thingName}</label>
										<input
											id="title"
											name="title"
											maxLength={120}
											type="text"
											dir="auto"
											required
											defaultValue={copy.edition.title}
										/>
									</div>
									<div>
										<label htmlFor="quantity">{t.quantity}</label>
										<input
											id="quantity"
											name="quantity"
											type="number"
											min={1}
											max={500}
											dir="ltr"
											defaultValue={copy.quantity}
											disabled={locked}
										/>
									</div>
								</>
							) : copy.editable.details ? (
								<>
									<div>
										<label htmlFor="title">{t.title}</label>
										<input
											id="title"
											name="title"
											maxLength={200}
											type="text"
											dir="auto"
											required
											defaultValue={copy.edition.title}
										/>
									</div>
									<div>
										<label htmlFor="authors">{t.authors}</label>
										<input
											id="authors"
											name="authors"
											type="text"
											dir="auto"
											required
											defaultValue={copy.work.authors.join(", ")}
										/>
									</div>
								</>
							) : (
								<p className="muted">{t.editionSharedHint}</p>
							)}

							<ConditionButtons t={t} selected={copy.condition} />

							<div className="card-rows">
								<input type="hidden" name="workId" value={copy.work.id} />
								<TagFold
									t={t}
									vocab={vocab}
									locale={locale}
									selected={copy.work.tags}
									things={things}
								/>
								{/* A thing's photos and its details: kept or changed in place. */}
								{things ? (
									<>
										<details className="fold-row">
											<summary>
												<span>{t.photos}</span>
												<span className="fold-value">
													{keptPhotos.length} / 4
												</span>
											</summary>
											<div className="fold-body">
												<fieldset className="photos-kept">
													<legend className="picker-label">{t.photos}</legend>
													<PhotosPicker
														max={4}
														kept={keptPhotos}
														labels={{
															add: t.photosAdd,
															remove: t.photosRemove,
															zoom: t.coverZoom,
															hint: t.photosHint,
															main: t.photosMain,
															keep: t.photosKeep,
															earlier: t.photosEarlier,
															later: t.photosLater,
															room: {
																none: t.photosRoomNone,
																one: t.photosRoomOne,
																many: t.photosRoomMany,
															},
														}}
													/>
												</fieldset>
											</div>
										</details>
										<details className="fold-row">
											<summary>
												<span>{t.thingDetails}</span>
												<span
													className="fold-value"
													dir="auto"
													data-live
													data-none={t.foldNone}
												>
													{detailSummary || t.foldNone}
												</span>
											</summary>
											<div className="fold-body thing-details">
												{detailField("brand", t.brand, 80)}
												{detailField("model", t.model, 80)}
												{detailField("included", t.included, 300)}
												{detailField("needs", t.needs, 300)}
												{detailField("care", t.care, 300)}
												<label htmlFor="link">{t.productLink}</label>
												<input
													id="link"
													name="link"
													type="url"
													dir="ltr"
													maxLength={500}
													inputMode="url"
													defaultValue={copy.details?.link ?? ""}
													placeholder={t.productLinkPlaceholder}
												/>
											</div>
										</details>
									</>
								) : null}
							</div>
						</section>

						<NoteCard t={t} note={copy.note} />

						<LendingCard
							t={t}
							choice={choice}
							was={choice}
							locked={locked}
							loanDays={copy.loanDays}
							loanDaysDefault={loanDaysDefault}
							// A set always comes back to its owner.
							relay={copy.quantity > 1 ? null : copy.relayAllowed}
						/>
					</div>

					<SaveBar label={t.save} />
				</form>
				{/* Quiet, under the form: the same changes, said in a sentence. */}
				{me.assistantConnected ? null : (
					<p className="muted assistant-hint">
						{t.assistantItem} <a href="/connect">{t.assistantHow}</a>
					</p>
				)}

				<h2>{t.removeHeading}</h2>
				{locked ? (
					<p className="muted">{t.copyLockedHint}</p>
				) : (
					// The question opens where the tap was, with no reload to send
					// the page back to the top. Tapping the line again closes it.
					<details className="confirm">
						<summary>{t.removeFromShelf}</summary>
						<form
							action={`/api/copies/${copy.id}/delete`}
							method="post"
							className="callout"
						>
							<p>{t.removeConfirm}</p>
							<button type="submit" className="danger">
								{t.removeYes}
							</button>
						</form>
					</details>
				)}
			</div>
			<section>
				<h2>{t.statsTitle}</h2>
				<Stats
					items={[
						[t.statAdded, when.format(copy.stats.addedAt * 1000)],
						[t.statLoans, String(copy.stats.loans)],
						[t.statReaders, String(copy.stats.readers)],
						[t.statDaysOut, String(copy.stats.daysOut)],
						[
							t.statLastLoan,
							copy.stats.lastLoanAt
								? when.format(copy.stats.lastLoanAt * 1000)
								: t.statNever,
						],
					]}
				/>
				<p className="muted">{t.statsPrivate}</p>
			</section>
		</main>
	);
}
