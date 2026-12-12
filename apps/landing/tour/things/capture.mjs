#!/usr/bin/env node
// The second tour's pictures and words (/tour/things): one ask played out in
// a made-up library of things, from "has anyone got chairs?" to the chairs
// being listed for the next neighbour.
//
//   npm run tour:things   (stop `npm run dev` first: it uses the same ports)
//
// It starts a clean library (../stack.mjs), fills it with library.sql and
// things.json, then does what the neighbours would do on their phones, with
// the real pages and the real buttons. What it leaves:
//
//   site/images/tour-things/<screen>.jpg and .webp   one per screen
//   tour/things/beats.json                           every message the
//                                                    library sent
//
// story.mjs tells the story in order and names these screens and
// notifications; build.mjs lays the page out from the two. A screen or a
// notification added here needs its place there (tour-things.test.js checks
// both ways).
//
// It all happens in one evening and the morning after. An offer to "come by
// now" is a meeting agreed for today, whatever day the pictures are taken
// on, and the story names no day: so no screen kept here may show a date
// (the loan's own page does, and is not kept). Things are listed newest
// first: the last in things.json is the first a visitor sees.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open } from "../phones.mjs";
import { root } from "../stack.mjs";

const here = join(root, "apps/landing/tour/things");
const pictures = join(root, "apps/landing/site/images/tour-things");
// The made-up library lists thirteen things, and a block's library lists
// more: the count on the front page is written over with what it would be
// with this many more, and nothing else on any screen is touched.
const THINGS_UNSEEN = 48;

const MEMBER = {
	noor: { id: "01J0MEMBER0000000000000001", email: "noor@example.com" },
	wilf: { id: "01J0MEMBER0000000000000002", email: "wilf@example.com" },
	bea: { id: "01J0MEMBER0000000000000003", email: "bea@example.com" },
	kofi: { id: "01J0MEMBER0000000000000004", email: "kofi@example.com" },
	magda: { id: "01J0MEMBER0000000000000005", email: "magda@example.com" },
	stan: { id: "01J0MEMBER0000000000000006", email: "stan@example.com" },
};
const ASK = {
	what: "Chairs",
	note: "Nine people for dinner at seven. I own four chairs.",
};
/** What three neighbours have, in the order they answer. */
const OFFERS = [
	{
		who: "wilf",
		name: "Six folding chairs",
		until: "18:30",
		note: "One of them squeaks. It means nothing by it.",
	},
	{
		who: "bea",
		name: "Two deckchairs",
		until: "19:00",
		note: "Stripy. Easy to get into.",
	},
	{
		who: "kofi",
		name: "A piano stool",
		until: "18:45",
		note: "Seats one and a half.",
	},
];
const TAKEN = "wilf";
/** What Kofi asks for at the end. */
const NEXT = { who: "kofi", what: "A very big pot" };

const { as, upload, phone, shot, notice, sql, screens, notices, close } =
	await open({
		seed: join(here, "library.sql"),
		members: MEMBER,
		pictures,
		link: "https://our-street.example.org/loans",
	});

const photo = (name) => readFileSync(join(here, "photos", `${name}.jpg`));

// The shelves: thirteen things nobody quite needs, in five neighbours' flats.
for (const entry of JSON.parse(
	readFileSync(join(here, "things.json"), "utf8"),
)) {
	await as(entry.owner, "/v1/copies", {
		thing: {
			name: entry.name,
			category: entry.category,
			...(entry.details ? { details: entry.details } : {}),
			photoUrl: await upload(entry.owner, photo(entry.photo)),
		},
	});
}

const noor = await phone("noor");
const wilf = await phone("wilf");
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

// Noor looks along the shelves: a great deal, and no chairs.
await shelves(noor);
await shot(noor, "shelves");

// So Noor asks the whole block, for today.
await shelves(noor);
await noor.locator("details.ask-form summary").click();
await noor.locator("#ask-what").fill(ASK.what);
await noor.locator("#ask-note").fill(ASK.note);
await shot(noor, "ask", noor.locator("details.ask-form"));
await noor.locator('details.ask-form button[type="submit"]').click();
await noor.waitForURL(/asked=1/);
const ask = (await as("noor", "/v1/me/asks")).asks[0].id;

// An ask for today goes straight to the neighbours' phones.
notice("asked", "wilf", {
	kind: "ask",
	stage: "new",
	what: ASK.what,
	otherName: "Noor",
	offered: null,
	by: "today",
});

// Wilf has some, and says so on the ask's own page.
await wilf.goto(`/asks/${ask}`);
const [first, ...rest] = OFFERS;
await wilf.locator("#offer-name").fill(first.name);
await wilf.locator('input[name="until"]').fill(first.until);
await wilf.locator("#offer-note").fill(first.note);
await shot(wilf, "offer", wilf.locator(".offer-when"));
await wilf.locator('.offer-form button[type="submit"]').click();
await wilf.waitForURL(/offered=1/);
// So do two more, upstairs.
for (const offer of rest)
	await as(offer.who, `/v1/asks/${ask}/offers`, {
		name: offer.name,
		come: "now",
		time: offer.until,
		note: offer.note,
	});
for (const offer of OFFERS)
	notice(`offer-${offer.who}`, "noor", {
		kind: "ask",
		stage: "offer",
		what: ASK.what,
		otherName: MEMBER_NAME(offer.who),
		offered: offer.name,
		by: null,
	});

// Noor has three to choose from, and takes the six.
await noor.goto("/loans");
await shot(noor, "offers", noor.locator(".ask-offers"));
const taken = OFFERS.find((offer) => offer.who === TAKEN);
await noor
	.locator(".ask-offers li", { hasText: taken.name })
	.getByRole("button")
	.click();
await noor.waitForURL(/\/loans\/[0-9A-Z]+/);
const loan = (await as("noor", "/v1/me/loans")).borrowing[0].id;
notice("taken", TAKEN, {
	kind: "ask",
	stage: "taken",
	what: ASK.what,
	otherName: "Noor",
	offered: taken.name,
	by: null,
});
// The other two are told it is sorted.
notice("sorted", "kofi", {
	kind: "ask",
	stage: "sorted",
	what: ASK.what,
	otherName: "Noor",
	offered: null,
	by: null,
});

// At Wilf's door: Wilf reads the code out, Noor types it in.
await wilf.goto(`/loans/${loan}`);
const code = (await wilf.locator("code.code").innerText()).trim();
await noor.goto(`/loans/${loan}`);
await noor.getByPlaceholder("Code from the lender").fill(code);
await noor.getByRole("button", { name: "Confirm handoff" }).click();
await noor.getByText("on loan").first().waitFor();

// The morning after: everything that happened moves a day back instead.
sql(`UPDATE loans
        SET requested_at = requested_at - 86400,
            decided_at = decided_at - 86400,
            started_at = started_at - 86400,
            due_at = due_at - 86400
      WHERE id = '${loan}';`);
// The chairs come home, and the library asks Wilf one thing.
await as(TAKEN, `/v1/loans/${loan}/returned`, {});
await wilf.goto("/loans");
await shot(wilf, "keep", wilf.locator(".ask-keep").first());
await wilf.locator('.ask-keep button[name="keep"][value="1"]').first().click();
await wilf.waitForURL(/kept=/);
// Wilf takes their picture, as anyone does with a thing on a shelf.
const { copies } = await as(TAKEN, "/v1/me/shelf");
const chairs = copies.find((copy) => copy.title === taken.name);
await as(
	TAKEN,
	`/v1/copies/${chairs.id}`,
	{ photos: [await upload(TAKEN, photo("folding-chairs"))] },
	"PATCH",
);
await shelves(noor);
await shot(noor, "listed");

// A week on, somebody else is short of something.
notice("next", "noor", {
	kind: "ask",
	stage: "new",
	what: NEXT.what,
	otherName: MEMBER_NAME(NEXT.who),
	offered: null,
	by: "today",
});

writeFileSync(
	join(here, "beats.json"),
	`${JSON.stringify(
		{ ask: ASK, offers: OFFERS.length, taken: taken.name, screens, notices },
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
