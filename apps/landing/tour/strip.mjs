// A tour's strip as HTML, for build.mjs. A story (story.mjs here, and
// things/story.mjs) says what happens and in which order; its beats.json
// (written by its capture.mjs) holds what the library said and how big each
// screen came out. Nothing here is drawn at runtime: the page is plain HTML
// and works without scripts.
import { readFileSync } from "node:fs";

// The email Worker's own code, so a notification here says what a library's
// says today (services/notify/src/templates.ts names this file in return).
const { render } = await import("../../../services/notify/src/templates.ts");

const escape = (text) =>
	String(text)
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;");

/** Both formats of a picture, the page's place for it held before it loads. */
const picture = (path, [width, height], alt, eager) =>
	`<picture><source srcset="${path}.webp" type="image/webp" /><img src="${path}.jpg" width="${width}" height="${height}" alt="${escape(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} /></picture>`;

/** Which side of the page a beat sits on: its person's, or the middle. */
const side = (tale, who) => (who === "both" ? "both" : tale.people[who].side);

/** Whose phone, or whose side of the page. */
const chip = (tale, who) =>
	who === "both"
		? ""
		: `<p class="who"><img src="${tale.drawn}${who}-drawn.jpg" width="200" height="200" alt="" loading="lazy" />${tale.people[who].name}</p>`;

const weekday = (day) =>
	new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", {
		weekday: "long",
		timeZone: "UTC",
	});

/**
 * How a notification in another language than the page's is marked: its
 * language and its direction, so Hebrew sits on a lock screen the way it
 * does on a phone. One in English is left as it is.
 */
function spoken(locale) {
	if (locale === "en") return "";
	const { direction } = new Intl.Locale(locale).getTextInfo();
	return ` lang="${locale}" dir="${direction}"`;
}

/** One notification, as it lands on a lock screen. */
function notification(tale, beats, name) {
	const sent = beats.notices[name];
	if (!sent) throw new Error(`No notice "${name}": take the tour's pictures`);
	const { subject, text } = render(sent.message);
	// As services/notify/src/index.ts makes a notification of a message.
	const said = {
		title: subject,
		body: text.split("\n").find((line) => line.trim()) ?? "",
	};
	const { locale } = sent.message;
	// The library's name and "now", as that phone says them.
	const library = tale.libraries?.[locale] ?? tale.library;
	const now = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(
		0,
		"second",
	);
	return `<div class="notice"${spoken(locale)}><p class="notice-app"><svg data-icon="bell-ringing" class="icon"></svg><span>${escape(library)}</span><span data-markdown="skip">${escape(now)}</span></p><p class="notice-title">${escape(said.title)}</p><p class="notice-body">${escape(said.body)}</p></div>`;
}

function body(tale, beat, beats, first) {
	if (beat.scene)
		return `<figure class="panel">${picture(`${tale.drawn}${beat.scene}-drawn`, beat.size, beat.alt, first)}<figcaption>${escape(beat.text)}</figcaption></figure>`;
	if (beat.screen) {
		const size = beats.screens[beat.screen];
		if (!size)
			throw new Error(`No screen "${beat.screen}": take the tour's pictures`);
		return `${chip(tale, beat.who)}<figure class="phone">${picture(`${tale.screens}${beat.screen}`, [size.width, size.height], beat.alt)}<figcaption><h3>${escape(beat.heading)}</h3><p>${escape(beat.text)}</p></figcaption></figure>`;
	}
	if (beat.notice)
		// One, or several that arrive together and pile up.
		return `${chip(tale, beat.who)}${[beat.notice]
			.flat()
			.map((name) => notification(tale, beats, name))
			.join(
				"",
			)}${beat.text ? `<p class="aside">${escape(beat.text)}</p>` : ""}`;
	throw new Error(`A beat that is nothing: ${JSON.stringify(beat)}`);
}

/** What the clock in the middle says. */
function time(beat, beats) {
	if (beat.time === "handoff")
		return `${weekday(beats.handoff.day)} ${beats.handoff.period}`;
	if (beat.time === "later") return `${beats.daysLater} days later`;
	return beat.time;
}

export function strip(
	tale,
	beats = JSON.parse(readFileSync(tale.beats, "utf8")),
) {
	const items = tale.story.map((beat, index) => {
		if (beat.time)
			return `<li class="beat time"><p><svg data-icon="clock" class="icon"></svg>${escape(time(beat, beats))}</p></li>`;
		if (beat.pair)
			return `<li class="beat pair">${beat.pair.map((half) => `<div class="half ${side(tale, half.who)}">${body(tale, half, beats)}</div>`).join("")}</li>`;
		const classes = [
			"beat",
			side(tale, beat.who),
			beat.wide && "wide",
			beat.small && "small",
		]
			.filter(Boolean)
			.join(" ");
		return `<li class="${classes}">${body(tale, beat, beats, index === 0)}</li>`;
	});
	return `<ol class="strip">\n${items.join("\n")}\n</ol>`;
}

/** The two it is about, above the strip. */
export function cast(tale) {
	return `<ul class="cast">${Object.entries(tale.people)
		.filter(([, person]) => !person.extra)
		.map(
			([who, { name, line, side }]) =>
				`<li class="${side}"><img src="${tale.drawn}${who}-drawn.jpg" width="200" height="200" alt="" /><span><b>${name}</b> ${escape(line)}</span></li>`,
		)
		.join("")}</ul>`;
}
