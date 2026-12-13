#!/usr/bin/env node
// The first story's pictures and words (/tour/books): one loan played out in a made-up
// library, from the first tap to the book being back on its shelf.
//
//   npm run tour:books   (stop `npm run dev` first: it uses the same ports)
//
// It starts a clean library (../stack.mjs), fills it with library.sql and
// books.json, then does what Sam and Dana would do on two phones, with the
// real pages and the real buttons. What it leaves:
//
//   site/images/tour/<screen>.jpg and .webp   one per screen it stops at
//   tour/books/beats.json                     what was agreed, and every
//                                             message the library sent
//
// story.mjs tells the story in order and names these screens and
// notifications; build.mjs lays the page out from the two. A screen or a
// notification added here needs its place there (tour-books.test.js checks both
// ways).
//
// Time cannot pass in a test library. A handoff can only be agreed for
// tomorrow or later, yet the code is typed in today; and "19 days later" is
// the loan's dates pushed 19 days back. So from the handover on, a screen
// must not show a date, or it would disagree with the screens before it.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open } from "../phones.mjs";
import { root } from "../stack.mjs";

const here = join(root, "apps/landing/tour/books");
const pictures = join(root, "apps/landing/site/images/tour");
// The made-up library holds twelve books, and a street's library holds more:
// the count on the front page is written over with this, and nothing else
// on any screen is touched.
const BOOKS_SHOWN = 143;

const MEMBER = {
	dana: { id: "01J0MEMBER00000000000DANA", email: "dana@example.com" },
	sam: { id: "01J0MEMBER0000000000SAM00", email: "sam@example.com" },
	priya: { id: "01J0MEMBER00000000000PR1A", email: "priya@example.com" },
	tomasz: { id: "01J0MEMBER00000000000T0MA", email: "tomasz@example.com" },
	nell: { id: "01J0MEMBER00000000000NE11", email: "nell@example.com" },
};
const BOOK = "the-bin-day-murders";
const NOTE = "Bin day is Thursday. I must know.";
const PLACE = "My front gate, the green door";
const DAYS_LATER = 19;

const { as, upload, phone, shot, notice, sql, screens, notices, close } =
	await open({
		seed: join(here, "library.sql"),
		members: MEMBER,
		pictures,
		link: "https://our-street.example.org/loans",
	});

// The shelves: twelve books that do not exist, on four neighbours' shelves.
let book;
for (const entry of JSON.parse(
	readFileSync(join(here, "books.json"), "utf8"),
)) {
	const coverUrl = await upload(
		entry.owner,
		readFileSync(join(here, "covers", `${entry.cover}.jpg`)),
	);
	const copy = await as(entry.owner, "/v1/copies", {
		manual: { title: entry.title, authors: entry.authors, coverUrl },
	});
	if (entry.cover === BOOK) book = { ...entry, ...copy };
}

// When each of them can meet: mornings suit both.
const week = (periods) =>
	[0, 1, 2, 3, 4, 5, 6].flatMap((weekday) =>
		periods.map((period) => ({ weekday, period })),
	);
await as(
	"dana",
	"/v1/me/availability",
	{ slots: week(["morning", "afternoon"]), meetingPlace: PLACE },
	"PUT",
);
await as(
	"sam",
	"/v1/me/availability",
	{ slots: week(["morning", "evening"]), meetingPlace: null },
	"PUT",
);

const sam = await phone("sam");
const dana = await phone("dana");
const loanPage = (id) => `/loans/${id}`;
const title = book.title;

// Sam finds a book and asks for it.
await sam.goto("/");
await sam.waitForLoadState("networkidle");
await sam.locator(".listing-total").evaluate((total, shown) => {
	total.textContent = total.textContent.replace(/\d+/, shown);
}, BOOKS_SHOWN);
await shot(sam, "shelves");
await sam.goto(`/works/${book.workId}`);
await sam.getByPlaceholder("A note for the owner").fill(NOTE);
await shot(sam, "ask");
await sam.getByRole("button", { name: "Borrow" }).first().click();
await sam.waitForURL(/requested=1/);
await shot(sam, "asked");
const loan = (await as("sam", "/v1/me/loans")).borrowing[0].id;

// Five minutes on, Dana hears, and says yes.
notice("request", "dana", {
	kind: "loan_request",
	borrowerName: "Sam",
	bookTitle: title,
	note: NOTE,
	relay: false,
});
await dana.goto(loanPage(loan));
await shot(dana, "request");
await dana.getByRole("button", { name: "Accept", exact: true }).click();
await dana.getByText("arrange the handoff").waitFor();
notice("accepted", "sam", {
	kind: "loan_decision",
	bookTitle: title,
	lenderName: "Dana",
	accepted: true,
});

// Sam picks the first time that suits them both.
const { options } = await as("sam", `/v1/loans/${loan}/slots`);
const slot = options.find((option) => option.both);
if (!slot) throw new Error("No time suits both: see the availability above");
await sam.goto(loanPage(loan));
await sam
	.locator(`label:has(input[name="slot"][value="${slot.day}|${slot.period}"])`)
	.click();
await shot(sam, "pick-time", sam.locator(".slot-grid"));
await sam
	.locator(
		'form:has(input[name="action"][value="propose"]) button[type="submit"]',
	)
	.click();
await sam.getByText("You proposed").waitFor();
notice("proposed", "dana", {
	kind: "handoff",
	bookTitle: title,
	otherName: "Sam",
	stage: "proposed",
	day: slot.day,
	period: slot.period,
	place: null,
	code: null,
});

// Dana agrees.
await dana.goto(loanPage(loan));
await shot(dana, "confirm-time");
await dana
	.locator(
		'form:has(input[name="action"][value="confirm"]) button[type="submit"]',
	)
	.click();
await dana.getByText("Your handoff code").waitFor();
notice("agreed", "sam", {
	kind: "handoff",
	bookTitle: title,
	otherName: "Dana",
	stage: "agreed",
	day: slot.day,
	period: slot.period,
	place: PLACE,
	code: null,
});

// They meet: Dana reads the code out, Sam types it in.
const code = (await dana.locator("code.code").innerText()).trim();
await shot(dana, "read-code", dana.locator("code.code"));
await sam.goto(loanPage(loan));
await sam.getByPlaceholder("Code from the lender").fill(code);
await shot(
	sam,
	"type-code",
	sam.getByRole("button", { name: "Confirm handoff" }),
);
await sam.getByRole("button", { name: "Confirm handoff" }).click();
await sam.getByText("on loan").first().waitFor();
// From here on no screen may show a date (see the top): the list shows none.
await sam.goto("/loans");
await shot(sam, "on-loan");

// Nineteen days go by: the loan's past moves back instead (see the top).
sql(`UPDATE loans
        SET requested_at = requested_at - ${DAYS_LATER} * 86400,
            decided_at = decided_at - ${DAYS_LATER} * 86400,
            started_at = started_at - ${DAYS_LATER} * 86400,
            due_at = due_at - ${DAYS_LATER} * 86400
      WHERE id = '${loan}';`);
const { dueAt } = (await as("sam", "/v1/me/loans")).borrowing[0];
notice("due-soon", "sam", {
	kind: "loan_reminder",
	otherName: "Dana",
	bookTitle: title,
	stage: "due_soon",
	// As services/core/src/reminders.ts counts them.
	days: Math.max(0, Math.ceil((dueAt - Date.now() / 1000) / 86400)),
});
await sam.goto("/loans");
await shot(sam, "due-soon");

// Sam brings it back, and it is on the shelf again.
await as("dana", `/v1/loans/${loan}/returned`, {});
await dana.goto("/shelf");
await shot(dana, "back-on-shelf", dana.getByText(title).first());

writeFileSync(
	join(here, "beats.json"),
	`${JSON.stringify(
		{
			book: { title, author: book.authors[0] },
			handoff: { day: slot.day, period: slot.period },
			daysLater: DAYS_LATER,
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
