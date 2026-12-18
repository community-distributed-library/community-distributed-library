import { strings } from "../../../lib/i18n.ts";
import { CoverPicker } from "./cover-picker.tsx";
import { IsbnField } from "./isbn-field.tsx";
import type { WorkCard } from "@cdl/contracts";
import { core } from "../../../lib/core.ts";
import { requireSession } from "../../../lib/session.ts";
import { getMe } from "../../../lib/profile.ts";
import { Tipped } from "../../tip.tsx";
import { Callout } from "../../ui.tsx";
import { vocabulary } from "../../../lib/vocabulary.ts";
import { library } from "../../../lib/library.ts";
import { ThingForm } from "./thing-form.tsx";
import {
	ConditionButtons,
	LendingCard,
	NoteCard,
	TagFold,
} from "../copy-form.tsx";
import { titled } from "../../../lib/page-title.ts";
import { readerLocale } from "../../../lib/reader-locale.ts";

export const generateMetadata = titled((t) => t.addCopy);

export default async function AddCopyPage({
	searchParams,
}: {
	searchParams: Promise<{
		added?: string;
		n?: string;
		error?: string;
		isbn?: string;
		title?: string;
		authors?: string;
		mine?: string;
		dupe?: string;
		merged?: string;
		kept?: string;
		first?: string;
	}>;
}) {
	await requireSession();
	const {
		added,
		n,
		error,
		isbn,
		title,
		authors,
		mine,
		dupe,
		merged,
		kept,
		first,
	} = await searchParams;
	const count = Number(n ?? 0) || 0;
	const locale = await readerLocale();
	const t = strings(locale);
	const vocab = await vocabulary();
	// A library of things adds things: a name, how many, the owner's details.
	const things = (await library()).type === "things";
	// The book somebody else listed that this one might be a second copy of.
	const me = await getMe();
	const assistantConnected = me.status === 200 && me.body.assistantConnected;
	// What an empty loan length means: the owner's own, else the library's.
	const loanDaysDefault =
		me.status === 200
			? (me.body.loanDays ? t.loanDaysYours : t.loanDaysLibrary).replace(
					"{n}",
					String(me.body.loanDays ?? me.body.community.loanDays),
				)
			: "";
	const twin =
		mine && dupe
			? (await core<WorkCard>(`/v1/works/${encodeURIComponent(dupe)}/card`))
					.body
			: null;

	return (
		<main className="narrow">
			<h1>{things ? t.addThing : first ? t.setupBookTitle : t.addCopy}</h1>
			{added ? (
				<Callout>
					{t.addedCopy(added)}
					{count > 1 ? ` · ${t.addedCount(count)}` : ""}{" "}
					<a href="/shelf">{t.shelf}</a>
				</Callout>
			) : null}
			{first ? <Callout>{t.firstBook}</Callout> : null}
			{/* A pile goes faster through the member's own assistant: said on
			    every visit, with the tip that says how. The way to connect one
			    is offered until they have one. */}
			<div className="callout">
				<Tipped id="bulk" t={t} className="" action={false}>
					{t.assistantAdd}
					{assistantConnected ? null : (
						<>
							{" "}
							<a href="/connect">{t.assistantHow}</a>
						</>
					)}
				</Tipped>
			</div>
			{merged ? <Callout>{t.booksMerged}</Callout> : null}
			{kept ? <Callout>{t.booksKeptApart}</Callout> : null}
			{twin && mine && dupe ? (
				<div className="callout twin">
					<p>{t.sameBookAsk}</p>
					<div className="pair">
						{twin.coverUrl ? (
							<img alt="" src={twin.coverUrl} className="twin-cover" />
						) : null}
						<div>
							<bdi>
								<strong>{twin.title}</strong>
							</bdi>
							<div className="muted">
								<bdi>{twin.authors.join(", ")}</bdi>
							</div>
						</div>
					</div>
					<div className="actions">
						<form
							action={`/api/works/${mine}/merge`}
							method="post"
							className="inline"
						>
							<input type="hidden" name="into" value={dupe} />
							<input type="hidden" name="back" value="/shelf/add" />
							<button type="submit" className="secondary">
								{t.sameBookYes}
							</button>
						</form>
						<form
							action={`/api/works/${mine}/distinct`}
							method="post"
							className="inline"
						>
							<input type="hidden" name="from" value={dupe} />
							<input type="hidden" name="back" value="/shelf/add" />
							<button type="submit" className="link">
								{t.sameBookNo}
							</button>
						</form>
					</div>
				</div>
			) : null}
			{error === "cover" ? (
				<Callout tone="warn">{t.coverFailed}</Callout>
			) : null}
			{error === "1" ? <Callout tone="warn">{t.addFailed}</Callout> : null}
			{error === "merge" ? (
				<Callout tone="warn">{t.mergeFailed}</Callout>
			) : null}
			{things ? (
				<ThingForm
					t={t}
					vocab={vocab}
					locale={locale}
					count={count}
					loanDaysDefault={loanDaysDefault}
				/>
			) : (
				<BookForm />
			)}
		</main>
	);

	function BookForm() {
		return (
			<>
				<p className="muted">{t.scanHint}</p>

				{/* Plain form post: it works without JavaScript. */}
				<form action="/api/copies" method="post" encType="multipart/form-data">
					<input type="hidden" name="n" value={count} />
					<p className="form-key">{t.requiredKey}</p>
					<div className="form-cards">
						<section className="form-card">
							<h2>{t.cardBook}</h2>
							<div>
								<label htmlFor="title">{t.title}</label>
								<input
									id="title"
									name="title"
									maxLength={200}
									type="text"
									dir="auto"
									required
									defaultValue={title ?? ""}
									placeholder={t.titlePlaceholder}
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
									defaultValue={authors ?? ""}
									placeholder={t.authorsPlaceholder}
								/>
							</div>
							<ConditionButtons t={t} selected="good" />
							<div>
								<p className="picker-label">{t.cover}</p>
								<CoverPicker
									labels={{
										choose: t.coverChoose,
										change: t.coverChange,
										remove: t.coverRemove,
										zoom: t.coverZoom,
										hint: t.coverHint,
									}}
								/>
							</div>
							{/* Last: most books here have no ISBN the providers know. */}
							<IsbnField
								initial={isbn ?? ""}
								labels={{
									isbn: t.isbn,
									lookingUp: t.lookingUp,
									notFound: t.isbnNotFound,
									notIsbn: t.notIsbn,
									found: t.isbnFound,
									placeholder: t.isbnPlaceholder,
								}}
							/>
							<div className="card-rows">
								<TagFold t={t} vocab={vocab} locale={locale} selected={[]} />
							</div>
						</section>
						<NoteCard t={t} note={null} placeholder={t.notePlaceholder} />
						<LendingCard
							t={t}
							choice="lendable"
							loanDays={null}
							loanDaysDefault={loanDaysDefault}
							relay
						/>
					</div>

					<div className="save-bar">
						<button type="submit">{t.save}</button>
					</div>
				</form>
			</>
		);
	}
}
