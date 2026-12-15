import { pages, strings } from "../../lib/i18n.ts";
import { library, libraryWords } from "../../lib/library.ts";
import { libraryType } from "../../lib/library-type.ts";
import { ADD_A_LANGUAGE } from "../../lib/site.ts";
import { readerLocale } from "../../lib/reader-locale.ts";

/** The page's own words, in the language it opens in. */
export async function generateMetadata() {
	const locale = await readerLocale();
	const t = strings(locale);
	const words = await libraryWords(locale);
	return {
		title: words.name ? `${t.about} · ${words.name}` : t.about,
		description: words.tagline ?? undefined,
	};
}

/**
 * What the library is and how to use it, in about a minute of reading. One
 * lede, the three things people do as a list rather than three identical
 * blocks, the assistant, and the one rule that matters.
 */
export default async function AboutPage() {
	const locale = await readerLocale();
	const t = strings(locale);
	const words = await libraryWords(locale);
	const about = pages(locale).about;
	// Where everyone lives close by, there are no areas or distances to speak
	// of; where they spread out, an item shows its owner's rough area.
	const info = await library();
	const close = info.compact;
	const copy =
		libraryType() === "things" ? about.things(close) : about.books(close);
	const open = about.open;
	return (
		<main className="about">
			<header className="about-head">
				<h1>{t.about}</h1>
				<p className="about-lede">{copy.lede}</p>
				{words.about ? <p className="muted">{words.about}</p> : null}
			</header>

			<section className="about-steps">
				<h2>{copy.howTitle}</h2>
				<ol>
					{copy.steps.map(([title, body]) => (
						<li key={title}>
							<h3>{title}</h3>
							<p>{body}</p>
						</li>
					))}
				</ol>
			</section>

			{/* Before anybody asks: the whole of a loan in a few short lines,
			    from the ask to the return. The number is this library's own. */}
			<section className="about-late" id="late">
				<h2>{copy.borrowTitle}</h2>
				<ul>
					{copy.borrow.map((line) => (
						<li key={line}>{line.replace("{n}", String(info.loanDays))}</li>
					))}
				</ul>
				<p>
					{t.aboutHelp} <a href="/help">{t.helpMenu}</a>
				</p>
			</section>

			<section className="about-ask">
				<div>
					<h2>{copy.askTitle}</h2>
					<p>{copy.ask}</p>
					<p>
						<a className="btn secondary" href="/connect">
							{t.connect}
						</a>
					</p>
				</div>
			</section>

			<section className="about-yours">
				<h2>{copy.yoursTitle}</h2>
				<p>
					{copy.yours} <a href="/terms">{t.terms}</a>
				</p>
			</section>

			{/* No stars, no reviews, for books or for people: on purpose. */}
			<section className="about-welcome">
				<h2>{copy.welcomeTitle}</h2>
				<p>{copy.welcome}</p>
			</section>

			{/* The project's home, then whose software this is: nobody's, and so everybody's. */}
			<section className="about-open">
				<h2>{open.title}</h2>
				<p>
					{open.home[0]}
					<a className="about-home" href={FRONT_DOOR}>
						{new URL(FRONT_DOOR).host}
					</a>
					{open.home[1]}
				</p>
				<p>{open.body}</p>
				<p>
					<a href={REPOSITORY}>{open.code}</a>
					{" · "}
					<a href={`${FRONT_DOOR}/#open`}>{open.start}</a>
				</p>
				<p>
					{open.language[0]}
					<a href={ADD_A_LANGUAGE}>{open.language[1]}</a>
					{open.language[2]}
				</p>
			</section>
		</main>
	);
}

const REPOSITORY =
	"https://github.com/community-distributed-library/community-distributed-library";
const FRONT_DOOR = "https://community-distributed-library.com";
