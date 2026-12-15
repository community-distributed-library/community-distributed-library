import { traits } from "@cdl/contracts";
import { libraryType } from "../lib/library-type.ts";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type {
	AskView,
	AsksList,
	BrowseResponse,
	FirstStep,
	SearchResponse,
	WantedWork,
} from "@cdl/contracts";
import { parseTags } from "@cdl/contracts";
import { core } from "../lib/core.ts";
import { strings } from "../lib/i18n.ts";
import { libraryWords } from "../lib/library.ts";
import { sessionToken, signedOut } from "../lib/session.ts";
import { requireProfile } from "../lib/profile.ts";
import { vocabulary } from "../lib/vocabulary.ts";
import { WorkCard } from "./copy-card.tsx";
import { AskTags } from "./asks/ask-parts.tsx";
import { Callout, Empty, PageHead } from "./ui.tsx";
import {
	FilterBar,
	SelectedTags,
	SuggestedTags,
	TagFilter,
	collapseFull,
} from "./tags.tsx";
import { GuestShelves } from "./guest-shelves.tsx";
import { TagChips } from "./tag-chips.tsx";
import { MoreButton } from "./more-button.tsx";
import {
	WishedChip,
	OrderControls,
	parseWithin,
	type Sort,
} from "./listing-controls.tsx";
import { readerLocale } from "../lib/reader-locale.ts";
import { BROWSE_CHANGED_HEADER } from "../lib/proxy-headers.ts";

/** How many books a page of the storefront shows. */
const PAGE = 24;
/** The most one page draws (core's own limit): ten of them. */
const MOST = 240;

/**
 * The storefront. Signed in: a search box and, below it, everything that can
 * be requested right now, newest first. Signed out: a short front door, and
 * under it the shelves without anybody's details on them.
 */
/** Where each of a new member's first steps is done. */
const FIRST_STEPS: Record<FirstStep, string> = {
	add: "/shelf/add",
	invite: "/settings#invite",
	notifications: "/settings#notifications",
};

/** The front door's own words, in the language it opens in. */
export async function generateMetadata() {
	const locale = await readerLocale();
	const words = await libraryWords(locale);
	return {
		title: words.name || strings(locale).appShort,
		description: words.tagline ?? undefined,
	};
}

export default async function StorefrontPage({
	searchParams,
}: {
	searchParams: Promise<{
		q?: string;
		offset?: string;
		error?: string;
		tags?: string;
		shown?: string;
		limit?: string;
		owner?: string;
		sort?: string;
		availableOnly?: string;
		showMine?: string;
		showRead?: string;
		wished?: string;
		within?: string;
	}>;
}) {
	const {
		q,
		offset,
		error,
		tags,
		shown,
		limit,
		owner,
		sort: order,
		availableOnly: only,
		showMine: with_,
		showRead: withRead,
		wished: onlyWished,
		within: radius,
	} = await searchParams;
	const sort: Sort = order === "title" || order === "distance" ? order : "new";
	const availableOnly = only === "1";
	const showMine = with_ === "1";
	const showRead = withRead === "1";
	const wished = onlyWished === "1";
	// No distance limit unless the member picks one.
	const within = parseWithin(radius);
	const selected = parseTags(tags);
	const filter = selected.length
		? `&tags=${encodeURIComponent(selected.join(","))}`
		: "";
	const locale = await readerLocale();
	const t = strings(locale);
	// What this library's items can do: read marks, asking by name.
	const kind = traits(libraryType());
	const words = await libraryWords(locale);

	if (!(await sessionToken())) {
		return (
			<GuestShelves
				params={{ q, offset, limit, shown, tags, sort: order }}
				words={words}
				locale={locale}
				t={t}
			/>
		);
	}

	// `shown` is how much of the list this page stands for, so returning to it
	// — from a book, or the Back button — brings back everything More uncovered.
	// `offset`/`limit` are the slice "More" fetches to splice in.
	const at = Number(offset ?? 0) || 0;
	const asked = Number(limit ?? shown ?? 0) || 0;
	const size = Math.min(Math.max(asked || PAGE, PAGE), MOST);
	const how = `${sort === "new" ? "" : `&sort=${sort}`}${availableOnly ? "&availableOnly=1" : ""}${showMine ? "&showMine=1" : ""}${showRead ? "&showRead=1" : ""}${wished ? "&wished=1" : ""}${within ? `&within=${within}` : ""}`;
	// The filters just changed (proxy.ts says so): keep them on the
	// member, so their next device opens the shelves the same way.
	const changed = (await headers()).get(BROWSE_CHANGED_HEADER);
	// Everything the page needs, in one round: the profile check only
	// matters if it fails, and then the rest was cheap to have asked.
	const [me, listing, vocab, wanted, asks] = await Promise.all([
		requireProfile(),
		q
			? core<SearchResponse>(
					`/v1/search?q=${encodeURIComponent(q)}&offset=${at}&limit=${size}${filter}${how}`,
				)
			: core<BrowseResponse>(
					`/v1/browse?offset=${at}&limit=${size}${filter}${how}${owner ? `&owner=${encodeURIComponent(owner)}` : ""}`,
				),
		vocabulary(),
		// Books with a queue and no copy: the front page asks members to list them.
		!q && !owner && !offset
			? core<{ works: WantedWork[] }>("/v1/wanted").then(
					(reply) => reply.body?.works ?? [],
				)
			: Promise.resolve([] as WantedWork[]),
		// What neighbours need today or this week: the front page asks who has one.
		kind.asks && !q && !owner && !offset
			? core<AsksList>("/v1/asks").then((reply) => reply.body?.asks ?? [])
			: Promise.resolve([] as AskView[]),
		changed === null
			? null
			: core("/v1/me", {
					method: "PATCH",
					body: JSON.stringify({ browsePrefs: changed || null }),
				}),
	]);
	if (listing.status === 401) signedOut(listing.status);
	// A device that has not seen this member's filters yet (no cookie, a
	// bare address) opens the shelves the way they left them elsewhere.
	const bare =
		!q &&
		!owner &&
		!tags &&
		!order &&
		!only &&
		!with_ &&
		!withRead &&
		!onlyWished &&
		!radius;
	if (
		changed === null &&
		bare &&
		me.browsePrefs &&
		!(await cookies()).get("browse")
	) {
		redirect(`/?${me.browsePrefs}`);
	}
	const firstSteps = bare && !offset ? me.firstSteps : [];
	// Every value of a group is no filter at all; show it that way.
	const narrowed = collapseFull(vocab, selected);
	const results = listing.status === 200 ? listing.body.results : [];
	const total = listing.status === 200 ? listing.body.total : 0;
	const nextOffset = listing.status === 200 ? listing.body.nextOffset : null;
	const query = {
		...(q ? { q } : {}),
		...(owner ? { owner } : {}),
		...(sort === "new" ? {} : { sort }),
		...(availableOnly ? { availableOnly: "1" } : {}),
		...(showMine ? { showMine: "1" } : {}),
		...(showRead ? { showRead: "1" } : {}),
		...(wished ? { wished: "1" } : {}),
		...(within ? { within: String(within) } : {}),
		...(selected.length ? { tags: selected.join(",") } : {}),
	};
	// What a tag link carries along, and what an order link carries along.
	const keep = {
		q,
		...(owner ? { owner } : {}),
		...(sort === "new" ? {} : { sort }),
		...(availableOnly ? { availableOnly: "1" } : {}),
		...(showMine ? { showMine: "1" } : {}),
		...(showRead ? { showRead: "1" } : {}),
		...(wished ? { wished: "1" } : {}),
		...(within ? { within: String(within) } : {}),
	};
	// What narrows the list, and the same list without it: nothing found
	// should be one tap from everything again. The search, whose shelf and
	// the order stay.
	const narrowing =
		selected.length + [wished, availableOnly, within].filter(Boolean).length;
	const unfiltered = (() => {
		const query = new URLSearchParams();
		if (q) query.set("q", q);
		if (owner) query.set("owner", owner);
		if (sort !== "new") query.set("sort", sort);
		const search = query.toString();
		return search ? `/?${search}` : "/";
	})();
	const controls = {
		params: {
			...(q ? { q } : {}),
			...(owner ? { owner } : {}),
			...(selected.length ? { tags: selected.join(",") } : {}),
		},
		sort,
		availableOnly,
		showMine,
		showRead,
		wished,
		within,
	};
	// Whose shelf this is: the name travels on the copies, so take it from one.
	const whose = owner
		? (results
				.flatMap((listing) => listing.copies)
				.find((copy) => copy.owner.id === owner)?.owner.displayName ?? null)
		: null;

	// Asking for a kind of thing: any neighbour's will do, listed or not. It
	// comes after what a search found, where "not here" is thought; open by
	// itself when nothing was found, and carrying the words searched for. With
	// no search there is no end of the list to wait for, so it sits above it.
	const askForm =
		kind.asks && !owner && !offset ? (
			<details
				className="wanted-ask ask-form"
				open={Boolean(q) && results.length === 0}
			>
				<summary>{t.askTitle}</summary>
				<form action="/api/asks" method="post">
					<p className="muted">{t.askHint}</p>
					<label htmlFor="ask-what">{t.askWhat}</label>
					<input
						id="ask-what"
						name="what"
						maxLength={80}
						type="text"
						dir="auto"
						required
						defaultValue={q ?? ""}
					/>
					<label htmlFor="ask-note">
						{t.askNote} <span className="muted">({t.askOptional})</span>
					</label>
					<input
						id="ask-note"
						name="note"
						maxLength={200}
						type="text"
						dir="auto"
					/>
					<fieldset className="pick">
						<legend>{t.askBy}</legend>
						<div>
							{(
								[
									["today", t.askByToday],
									["week", t.askByWeek],
									["whenever", t.askByWhenever],
								] as const
							).map(([value, label]) => (
								<label key={value}>
									<input
										type="radio"
										name="by"
										value={value}
										defaultChecked={value === "today"}
									/>
									{label}
								</label>
							))}
						</div>
					</fieldset>
					<fieldset className="pick">
						<legend>{t.askDays}</legend>
						<div>
							{(
								[
									[1, t.askDay],
									[3, t.askWeekend],
									[7, t.askWeek],
								] as const
							).map(([value, label]) => (
								<label key={value}>
									<input
										type="radio"
										name="days"
										value={value}
										defaultChecked={value === 1}
									/>
									{label}
								</label>
							))}
						</div>
					</fieldset>
					<button type="submit" className="secondary">
						{t.askSend}
					</button>
				</form>
			</details>
		) : null;

	return (
		<main>
			<form action="/" method="get" role="search" className="search">
				<input
					id="q"
					name="q"
					type="search"
					dir="auto"
					defaultValue={q ?? ""}
					placeholder={t.searchPlaceholder}
					aria-label={t.search}
				/>
				{/* A new search keeps the filters; only the words change. */}
				{Object.entries(query)
					.filter(([name]) => name !== "q" && name !== "owner")
					.map(([name, value]) => (
						<input key={name} type="hidden" name={name} value={value} />
					))}
				<button type="submit">{t.search}</button>
			</form>

			{/* One quick row — what the shelves are narrowed to, and the books
			    kept to read — and everything else behind Filters, so a phone's
			    first screen is mostly books. */}
			<TagChips />
			<FilterBar
				filters={
					<TagFilter
						vocab={vocab}
						selected={narrowed}
						params={keep}
						locale={locale}
						labels={{ filter: t.filters, clear: t.clearFilters }}
						others={
							[
								sort !== "new",
								availableOnly,
								showMine,
								showRead,
								within,
							].filter(Boolean).length
						}
					>
						<OrderControls
							{...controls}
							compact={me.community.compact}
							labels={{
								sortBy: t.sortBy,
								sortNew: t.sortNew,
								sortTitle: t.sortTitle,
								sortDistance: t.sortDistance,
								show: t.filterShow,
								available: t.filterAvailable,
								showMine: t.filterShowMine,
								showRead: kind.readMarks ? t.filterShowRead : "",
								distance: t.filterDistance,
								anyDistance: t.anyDistance,
								withinKm: t.withinKm,
							}}
						/>
					</TagFilter>
				}
			>
				<SelectedTags
					vocab={vocab}
					selected={narrowed}
					params={keep}
					locale={locale}
				>
					<WishedChip {...controls} label={t.wishlist} />
				</SelectedTags>
				<SuggestedTags
					vocab={vocab}
					selected={narrowed}
					params={keep}
					locale={locale}
				/>
			</FilterBar>

			{/* A new member's first things to do, each until it is done, or
			    until they say not now. Never over a search or a filter: then
			    they came for something. */}
			{firstSteps.length ? (
				<section className="card first-steps" aria-labelledby="first-steps">
					<div>
						<h2 id="first-steps">{t.firstStepsTitle}</h2>
						<ul className="plain-links">
							{firstSteps.map((step) => (
								<li key={step}>
									<a href={FIRST_STEPS[step]}>
										{step === "add"
											? t.firstAdd
											: step === "invite"
												? t.inviteTitle
												: t.firstNotifications}
									</a>
								</li>
							))}
						</ul>
						<form action="/api/me/first-steps" method="post">
							<button type="submit" className="link">
								{t.firstNotNow}
							</button>
						</form>
					</div>
				</section>
			) : null}

			{asks.length ? (
				<section className="asks">
					<PageHead as="h2" title={t.lookingFor} />
					<ul className="hooks">
						{asks.map((ask) => (
							<li key={ask.id}>
								<div>
									<a href={`/asks/${ask.id}`}>
										<bdi>
											<strong>{ask.what}</strong>
										</bdi>
									</a>{" "}
									<AskTags ask={ask} t={t} />
									<div className="muted">
										<bdi>{ask.asker.displayName}</bdi>
										{ask.note ? (
											<>
												{" · "}
												<bdi>{ask.note}</bdi>
											</>
										) : null}
									</div>
								</div>
								{ask.mine ? (
									<a className="quiet" href="/loans#asks">
										{ask.offerCount
											? t.askOffersCount(ask.offerCount)
											: t.askYours}
									</a>
								) : ask.myOffer ? (
									<a className="quiet" href={`/asks/${ask.id}`}>
										{t.askYouOffered}
									</a>
								) : (
									<a className="btn" href={`/asks/${ask.id}`}>
										{t.askHaveOne}
									</a>
								)}
							</li>
						))}
					</ul>
					{asks.some((ask) => ask.by === "today") ? (
						<p className="muted">{t.askTodayNote}</p>
					) : null}
				</section>
			) : null}

			<PageHead
				title={
					owner
						? t.booksFrom(whose ?? "")
						: q
							? t.resultsFor(q)
							: t.onTheShelves
				}
				aside={
					// How many books this is: the whole count, however many are shown.
					<>
						<span className="listing-total">{t.booksTotal(total)}</span>
						{owner ? (
							<>
								{" · "}
								<a href="/">{t.allBooks}</a>
							</>
						) : null}
					</>
				}
			/>
			{results.length === 0 ? (
				<Empty
					title={
						wished && !q && !selected.length
							? t.wishlistEmpty
							: q || selected.length || wished
								? t.noResults
								: owner
									? // One member's shelf is empty, not the library.
										t.nothingFromMember
									: t.nothingYet
					}
					hint={
						wished && !q && !selected.length
							? t.wishlistEmptyHint
							: q || selected.length || wished || owner
								? undefined
								: t.nothingYetHint
					}
					action={
						narrowing
							? {
									href: unfiltered,
									label: t.removeFilters(narrowing),
								}
							: owner
								? { href: "/", label: t.allBooks }
								: undefined
					}
				/>
			) : null}
			{error === "wanted" ? (
				<Callout tone="warn">{t.wantedFailed}</Callout>
			) : null}
			{error === "ask" || error === "asks" ? (
				<Callout tone="warn">
					{error === "asks" ? t.askTooMany : t.askFailed}
				</Callout>
			) : null}
			{q ? null : askForm}
			{/* Asking for something by name joins it with whatever is listed
			    later under that name: books only, where names mean one thing. */}
			{q && kind.mergeByName ? (
				<details className="wanted-ask" open={results.length === 0}>
					<summary>{t.wantedTitle}</summary>
					<form action="/api/wanted" method="post">
						<p className="muted">{t.wantedHint}</p>
						<p className="form-key">{t.requiredKey}</p>
						<label htmlFor="wanted-title">{t.title}</label>
						<input
							id="wanted-title"
							name="title"
							maxLength={200}
							type="text"
							dir="auto"
							required
							defaultValue={/^\d{13}$/.test(q) ? "" : q}
						/>
						<label htmlFor="wanted-authors">{t.wantedAuthors}</label>
						<input id="wanted-authors" name="authors" type="text" dir="auto" />
						<label htmlFor="wanted-isbn">{t.isbn}</label>
						<input
							id="wanted-isbn"
							name="isbn13"
							type="text"
							inputMode="numeric"
							dir="ltr"
							defaultValue={/^\d{13}$/.test(q) ? q : ""}
						/>
						<button type="submit" className="secondary">
							{t.wantedAsk}
						</button>
					</form>
				</details>
			) : null}

			<div className="grid" id="listing">
				{results.map((listing, index) => (
					<WorkCard
						key={listing.work.id}
						listing={listing}
						locale={locale}
						t={t}
						eager={at === 0 && index < 8}
					/>
				))}
			</div>

			{nextOffset !== null ? (
				<MoreButton
					query={query}
					shown={at + size}
					total={total}
					pageSize={PAGE}
					most={MOST}
					locale={locale}
					labels={{
						shown: t.moreShown,
						next: t.moreNext,
						last: t.moreLast,
						lastOne: t.moreLastOne,
						loading: t.loadingMore,
					}}
				/>
			) : null}

			{q ? askForm : null}

			{wanted.length ? (
				<section className="wanted">
					<PageHead as="h2" title={t.lookingFor} />
					<ul className="hooks">
						{wanted.map((work) => (
							<li key={work.workId}>
								<div>
									<a href={`/works/${work.workId}`}>
										<bdi>
											<strong>{work.title}</strong>
										</bdi>
									</a>
									<div className="muted">
										<bdi>{work.authors.join(", ")}</bdi>
										{work.authors.length ? " · " : ""}
										{t.waitingCount(work.waiting)}
									</div>
								</div>
								<a
									className="quiet"
									href={`/shelf/add?${new URLSearchParams({
										...(work.isbn13 ? { isbn: work.isbn13 } : {}),
										title: work.title,
										authors: work.authors.join(", "),
									}).toString()}`}
								>
									{t.haveIt}
								</a>
							</li>
						))}
					</ul>
				</section>
			) : null}
		</main>
	);
}
