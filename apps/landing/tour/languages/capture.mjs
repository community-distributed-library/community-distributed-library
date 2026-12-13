#!/usr/bin/env node
// The third tour's pictures and words (/tour/languages): one novel going
// round a made-up library whose members read Hebrew in an English town, from
// "may I be next?" to the book changing hands on a bench.
//
//   npm run tour:languages   (stop `npm run dev` first: it uses the same ports)
//
// It starts a clean library (../stack.mjs), fills it with library.sql and
// books.json, then does what the readers would do on their phones, with the
// real pages and the real buttons. Tamar's phone is in Hebrew and Gwen's in
// English: the library offers both, and each member reads it, and is written
// to, in the one they chose. What it leaves:
//
//   site/images/tour-languages/<screen>.jpg and .webp   one per screen
//   tour/languages/beats.json                           the book, and every
//                                                       message the library
//                                                       sent
//
// story.mjs tells the story in order and names these screens and
// notifications; build.mjs lays the page out from the two. A screen or a
// notification added here needs its place there (tour-languages.test.js
// checks both ways).
//
// Time cannot pass in a test library, so the past is moved back instead.
// Seven weeks go by between Tamar's asking and the handover: what was asked
// and written is dated seven weeks before the capture, and Gwen's own loan
// nine weeks before that. A handoff can only be agreed for tomorrow or
// later, yet the code is typed in today. So the story names no day and no
// month, and the conversation's screen stops above the days to choose from.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open } from "../phones.mjs";
import { root } from "../stack.mjs";

const here = join(root, "apps/landing/tour/languages");
const pictures = join(root, "apps/landing/site/images/tour-languages");
// The made-up library holds eight books, and a town's holds more: the count
// on the front page is written over with this, and nothing else on any
// screen is touched.
const BOOKS_SHOWN = 212;

const MEMBER = {
	tamar: { id: "01J0MEMBER0000000000000001", email: "tamar@example.com" },
	gwen: { id: "01J0MEMBER0000000000000002", email: "gwen@example.com" },
	avner: { id: "01J0MEMBER0000000000000003", email: "avner@example.com" },
	yael: { id: "01J0MEMBER0000000000000004", email: "yael@example.com" },
	dov: { id: "01J0MEMBER0000000000000005", email: "dov@example.com" },
	shira: { id: "01J0MEMBER0000000000000006", email: "shira@example.com" },
};
/** The language each of the two reads the library in. */
const READS = { tamar: "he", gwen: "en" };
const BOOK = "mazgan";
/** "I have already read the boiler instructions. Twice." */
const NOTE = "קראתי כבר את הוראות הבוילר. פעמיים.";
/** What the two write to each other, each in the other one's language. */
const LETTERS = [
	// "Greetings and peace to you. Behold, I am at present upon page 212. I
	// beg your forgiveness.", in the Hebrew of an old phrasebook.
	{ from: "gwen", body: "שלום וברכה לך. הנני כעת בעמוד 212. אבקש את סליחתך." },
	{ from: "tamar", body: "Please do not hurry. Which words are hard?" },
];
const PLACE = "The bench outside the town library, the dry end";
const WEEKS_WITH_GWEN = 9;
const WEEKS_WAITING = 7;
const WEEK = 7 * 86400;

const { as, upload, phone, shot, notice, sql, screens, notices, close } =
	await open({
		seed: join(here, "library.sql"),
		members: MEMBER,
		pictures,
		link: "https://our-street.example.org/loans",
	});

// The shelves: eight books that do not exist, on five readers' shelves. The
// last in books.json is the first a visitor sees.
let book;
for (const entry of JSON.parse(
	readFileSync(join(here, "books.json"), "utf8"),
)) {
	const coverUrl = await upload(
		entry.owner,
		readFileSync(join(here, "covers", `${entry.cover}.jpg`)),
	);
	const copy = await as(entry.owner, "/v1/copies", {
		manual: {
			title: entry.title,
			authors: entry.authors,
			language: "he",
			coverUrl,
		},
		// Passing straight to the next reader: how one copy serves a town.
		relayAllowed: true,
	});
	if (entry.cover === BOOK) book = { ...entry, ...copy };
}
const title = book.title;

// When each of them can meet: evenings suit both.
const week = (periods) =>
	[0, 1, 2, 3, 4, 5, 6].flatMap((weekday) =>
		periods.map((period) => ({ weekday, period })),
	);
await as(
	"gwen",
	"/v1/me/availability",
	{ slots: week(["afternoon", "evening"]), meetingPlace: PLACE },
	"PUT",
);
await as(
	"tamar",
	"/v1/me/availability",
	{ slots: week(["evening"]), meetingPlace: null },
	"PUT",
);

// Gwen has had the book for nine weeks: asked, was told yes, was handed it.
const first = (await as("gwen", "/v1/loans", { copyId: book.id })).id;
await as("avner", `/v1/loans/${first}/accept`, {});
await as("avner", `/v1/loans/${first}/handed`, {});
sql(`UPDATE loans
        SET requested_at = requested_at - ${(WEEKS_WITH_GWEN + WEEKS_WAITING) * WEEK},
            decided_at = decided_at - ${(WEEKS_WITH_GWEN + WEEKS_WAITING) * WEEK},
            started_at = started_at - ${(WEEKS_WITH_GWEN + WEEKS_WAITING) * WEEK}
      WHERE id = '${first}';`);

const tamar = await phone("tamar", READS.tamar);
const gwen = await phone("gwen", READS.gwen);
const loanPage = (id) => `/loans/${id}`;

// Tamar finds a town's worth of books, and the one everybody wants.
await tamar.goto("/");
await tamar.waitForLoadState("networkidle");
await tamar.locator(".listing-total").evaluate((total, shown) => {
	total.textContent = total.textContent.replace(/\d+/, shown);
}, BOOKS_SHOWN);
await shot(tamar, "shelves");
await tamar.goto(`/works/${book.workId}`);
const asking = tamar.locator('form:has(input[name="message"])').first();
await asking.locator('input[name="message"]').fill(NOTE);
// From the top, the book's name and cover down to the note: the cover is
// what a reader who has no Hebrew knows the book by.
await shot(tamar, "ask-near", tamar.locator("body"), "start");
await asking.locator('button[type="submit"]').click();
await tamar.waitForURL(/requested=1/);
const loan = (await as("tamar", "/v1/me/loans")).borrowing[0].id;

// Avner, whose book it is, says yes: it will pass straight on from Gwen.
await as("avner", `/v1/loans/${loan}/accept`, {});
notice("accepted", "tamar", {
	kind: "loan_decision",
	locale: READS.tamar,
	bookTitle: title,
	lenderName: "Avner",
	accepted: true,
});

// The two write to each other, each in the other one's language.
for (const letter of LETTERS)
	await as(letter.from, `/v1/loans/${loan}/messages`, { body: letter.body });
// All of it seven weeks ago, by the time the book changes hands.
sql(`UPDATE loans
        SET requested_at = requested_at - ${WEEKS_WAITING * WEEK},
            decided_at = decided_at - ${WEEKS_WAITING * WEEK}
      WHERE id = '${loan}';`);
sql(
	`UPDATE threads SET created_at = created_at - ${WEEKS_WAITING * WEEK} WHERE loan_id = '${loan}';
     UPDATE messages SET created_at = created_at - ${WEEKS_WAITING * WEEK} WHERE loan_id = '${loan}';`,
	"convo",
);
await tamar.goto(loanPage(loan));
await shot(
	tamar,
	"thread",
	tamar.locator(".chat-log .bubble", { hasText: LETTERS[0].body }),
);

// Seven Thursdays on, Gwen has finished. Tamar picks the first evening that
// suits them both, and Gwen agrees.
const { options } = await as("tamar", `/v1/loans/${loan}/slots`);
const slot = options.find((option) => option.both);
if (!slot) throw new Error("No time suits both: see the availability above");
await as("tamar", `/v1/loans/${loan}/handoff/propose`, {
	day: slot.day,
	period: slot.period,
});
notice("proposed", "gwen", {
	kind: "handoff",
	locale: READS.gwen,
	bookTitle: title,
	otherName: "Tamar",
	stage: "proposed",
	day: slot.day,
	period: slot.period,
	place: null,
	code: null,
});
await as("gwen", `/v1/loans/${loan}/handoff/confirm`, {});

// On the bench: Gwen reads the code out, Tamar types it in.
await gwen.goto(loanPage(loan));
const code = (await gwen.locator("code.code").innerText()).trim();
await shot(gwen, "read-code", gwen.locator("code.code"));
await tamar.goto(loanPage(loan));
const typed = tamar.locator('input[name="code"]');
await typed.fill(code);
await shot(tamar, "type-code", typed);
await typed.press("Enter");
await tamar.waitForLoadState("networkidle");
const { borrowing } = await as("tamar", "/v1/me/loans");
if (borrowing[0]?.status !== "active")
	throw new Error("The book did not change hands");

writeFileSync(
	join(here, "beats.json"),
	`${JSON.stringify(
		{
			book: { title, author: book.authors[0] },
			handoff: { day: slot.day, period: slot.period },
			screens,
			notices,
		},
		null,
		// Two spaces, as Prettier keeps JSON: the file passes the lint as written.
		2,
	)}\n`,
);
await close();
console.log(`✓ ${Object.keys(screens).length} screens in ${pictures}`);
process.exit(0);
