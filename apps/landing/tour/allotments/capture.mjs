#!/usr/bin/env node
// The fourth tour's pictures and words (/tour/allotments): one loan played
// out in a made-up library of things shared by two allotment sites, from
// "may I borrow the fork?" to the fork being given, and lent again by its
// new owner.
//
//   npm run tour:allotments   (stop `npm run dev` first: it uses the same
//                              ports)
//
// It starts a clean library (../stack.mjs), fills it with library.sql and
// things.json, then does what the two plot holders would do on their phones,
// with the real pages and the real buttons. What it leaves:
//
//   site/images/tour-allotments/<screen>.jpg and .webp   one per screen
//   tour/allotments/beats.json                           every message the
//                                                        library sent
//
// story.mjs tells the story in order and names these screens and
// notifications; build.mjs lays the page out from the two. A screen or a
// notification added here needs its place there (tour-allotments.test.js
// checks both ways).
//
// The story runs from a March to the next one and names no date, so no
// screen kept here may show one. Things are listed newest first: the last in
// things.json is the first a visitor sees.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open } from "../phones.mjs";
import { root } from "../stack.mjs";

const here = join(root, "apps/landing/tour/allotments");
const pictures = join(root, "apps/landing/site/images/tour-allotments");
// The made-up library lists fourteen things, and two sites' sheds hold more:
// the count on the front page is written over with what it would be with
// this many more, and nothing else on any screen is touched.
const THINGS_UNSEEN = 53;

const MEMBER = {
	jamal: { id: "01J0MEMBER0000000000000001", email: "jamal@example.com" },
	edie: { id: "01J0MEMBER0000000000000002", email: "edie@example.com" },
	ken: { id: "01J0MEMBER0000000000000003", email: "ken@example.com" },
	maureen: { id: "01J0MEMBER0000000000000004", email: "maureen@example.com" },
	winston: { id: "01J0MEMBER0000000000000005", email: "winston@example.com" },
	ola: { id: "01J0MEMBER0000000000000006", email: "ola@example.com" },
};
/** The thing the story is about, by its photo's name in things.json. */
const THING = "fork";
const NOTE = "Plot 31. Couch grass. I own a trowel.";
const PLACE = "The Cemetery Road gate, by the honesty box";
/** How long Jamal has had it when Edie writes: the loan was for a week. */
const DAYS_OUT = 10;
const DAYS_LATE = 3;
const GIFT = "It likes the work. Mind the third tine.";
/** A year on, at the other site. */
const NEXT = {
	who: "ola",
	note: "Plot 12 at Cemetery Road. Brambles. I own a spoon.",
};
const DAY = 86400;
// Two of the screens are kept on a shorter phone than the others. The
// thing's page ends in a map of where its owner is, and a made-up allotment
// site is nowhere a real map shows; the loan's page has a calendar above
// what Edie does, and the story names no date.
const PHONE = { width: 412, height: 760 };
const SHORT = { width: 412, height: 590 };
// Shorter still: the loan's page ends soon after what Edie does, and a page
// scrolls no further than its end.
const SHORTER = { width: 412, height: 545 };

const { as, upload, phone, shot, notice, sql, screens, notices, close } =
	await open({
		seed: join(here, "library.sql"),
		members: MEMBER,
		pictures,
		link: "https://our-street.example.org/loans",
	});

const photo = (name) => readFileSync(join(here, "photos", `${name}.jpg`));

// The shelves: fourteen things out of two sites' sheds.
let thing;
for (const entry of JSON.parse(
	readFileSync(join(here, "things.json"), "utf8"),
)) {
	const copy = await as(entry.owner, "/v1/copies", {
		thing: {
			name: entry.name,
			category: entry.category,
			...(entry.details ? { details: entry.details } : {}),
			photoUrl: await upload(entry.owner, photo(entry.photo)),
		},
	});
	if (entry.photo === THING) thing = { ...entry, ...copy };
}
const name = thing.name;

// When each of them can meet: Saturday mornings are when a plot is dug.
const week = (periods) =>
	[0, 1, 2, 3, 4, 5, 6].flatMap((weekday) =>
		periods.map((period) => ({ weekday, period })),
	);
await as(
	"edie",
	"/v1/me/availability",
	{ slots: week(["morning"]), meetingPlace: PLACE },
	"PUT",
);
await as(
	"jamal",
	"/v1/me/availability",
	{ slots: week(["morning", "evening"]), meetingPlace: null },
	"PUT",
);

const jamal = await phone("jamal");
const edie = await phone("edie");
const loanPage = (id) => `/loans/${id}`;
/** The library's front page on a phone, counting the things not shown. */
async function shelves(page) {
	await page.goto("/");
	await page.waitForLoadState("networkidle");
	await page.locator(".listing-total").evaluate((total, unseen) => {
		total.textContent = total.textContent.replace(
			/\d+/,
			(listed) => Number(listed) + unseen,
		);
	}, THINGS_UNSEEN);
}

// Jamal looks along the shelves of both sites.
await shelves(jamal);
await shot(jamal, "shelves");

// The good fork is on the far side of the railway. Jamal asks all the same.
await jamal.goto(`/works/${thing.workId}`);
const asking = jamal.locator('form:has(input[name="message"])').first();
await asking.locator('input[name="message"]').fill(NOTE);
await jamal.setViewportSize(SHORT);
await shot(jamal, "borrow", jamal.locator("body"), "start");
await jamal.setViewportSize(PHONE);
await asking.locator('button[type="submit"]').click();
await jamal.waitForURL(/requested=1/);
const loan = (await as("jamal", "/v1/me/loans")).borrowing[0].id;
notice("asked", "edie", {
	kind: "loan_request",
	libraryType: "things",
	bookTitle: name,
	borrowerName: "Jamal",
	note: NOTE,
	relay: false,
});

// Edie says yes. They agree a morning, and meet at the gate: Edie reads the
// code out, Jamal types it in.
await as("edie", `/v1/loans/${loan}/accept`, {});
const { options } = await as("jamal", `/v1/loans/${loan}/slots`);
const slot = options.find((option) => option.both);
if (!slot) throw new Error("No time suits both: see the availability above");
await as("jamal", `/v1/loans/${loan}/handoff/propose`, {
	day: slot.day,
	period: slot.period,
});
await as("edie", `/v1/loans/${loan}/handoff/confirm`, {});
await edie.goto(loanPage(loan));
const code = (await edie.locator("code.code").innerText()).trim();
await jamal.goto(loanPage(loan));
const typed = jamal.locator('input[name="code"]');
await typed.fill(code);
await typed.press("Enter");
await jamal.waitForLoadState("networkidle");
if ((await as("jamal", "/v1/me/loans")).borrowing[0]?.status !== "active")
	throw new Error("The fork did not change hands");

// Ten days on. The loan was for a week: it is three days late, all but an
// hour, so that the library counts three.
sql(`UPDATE loans
        SET requested_at = requested_at - ${DAYS_OUT * DAY},
            decided_at = decided_at - ${DAYS_OUT * DAY},
            started_at = started_at - ${DAYS_OUT * DAY},
            due_at = unixepoch() - ${DAYS_LATE * DAY} + 3600
      WHERE id = '${loan}';`);
// The library does not chase anybody. Edie does, with the loan's own button.
await edie.goto(loanPage(loan));
await edie
	.locator('form:has(input[name="action"][value="nudge"]) button')
	.click();
await edie.waitForURL(/nudged=1/);
notice("nudged", "jamal", {
	kind: "loan_nudge",
	bookTitle: name,
	fromName: "Edie",
	stage: "overdue",
	days: DAYS_LATE,
});

// Edie comes for the fork, and lets Jamal keep it instead.
await edie.goto(loanPage(loan));
const giving = edie.locator('form:has(input[name="action"][value="give"])');
await giving.locator('input[name="note"]').fill(GIFT);
await edie.setViewportSize(SHORTER);
// From "Mark as returned" down, clear of the bar at the top of every page.
const returning = edie.getByRole("button", { name: "Mark as returned" });
await returning.evaluate((button) => {
	button.style.scrollMarginTop = "4.5rem";
});
await shot(edie, "offer", returning, "start");
await edie.setViewportSize(PHONE);
await giving.locator('button[type="submit"]').click();
await edie.waitForLoadState("networkidle");
notice("offered", "jamal", {
	kind: "loan_give",
	libraryType: "things",
	bookTitle: name,
	otherName: "Edie",
	stage: "proposed",
	by: "lender",
	note: GIFT,
});

// Jamal says yes, thank you.
await jamal.goto(loanPage(loan));
await jamal
	.locator('form:has(input[name="action"][value="give-yes"]) button')
	.click();
await jamal.waitForLoadState("networkidle");
notice("kept", "edie", {
	kind: "loan_give",
	libraryType: "things",
	bookTitle: name,
	otherName: "Jamal",
	stage: "agreed",
	by: "lender",
});

// A given thing has a month with its new owner before it is lent again.
// Jamal does not wait the month: it goes back on the shelves the same week.
const { copies } = await as("jamal", "/v1/me/shelf");
const given = copies.find((copy) => copy.title === name);
if (!given) throw new Error("The fork is not on Jamal's shelf");
await as("jamal", `/v1/copies/${given.id}`, { lending: "lendable" }, "PATCH");
await shelves(edie);
await shot(edie, "listed");

// The next March, somebody at the other site has brambles.
notice("next", "jamal", {
	kind: "loan_request",
	libraryType: "things",
	bookTitle: name,
	borrowerName: MEMBER_NAME(NEXT.who),
	note: NEXT.note,
	relay: false,
});

writeFileSync(
	join(here, "beats.json"),
	`${JSON.stringify(
		{ thing: name, screens, notices },
		null,
		// Two spaces, as Prettier keeps JSON: the file passes the lint as written.
		2,
	)}\n`,
);
await close();
console.log(`✓ ${Object.keys(screens).length} screens in ${pictures}`);
process.exit(0);

/** A member's name as the library shows it. */
function MEMBER_NAME(who) {
	return who[0].toUpperCase() + who.slice(1);
}
