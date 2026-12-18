import type { Loose } from "../define.ts";
import type { Web } from "./web.ts";

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/**
 * What a library of things says differently: the same keys as web.ts, said of
 * tools, gear and whatever else neighbours lend rather than books. A key
 * missing here keeps its book wording.
 */
export const things = {
	firstBook: "Add one thing you are happy to lend.",
	assistantAdd:
		"Faster: tell your assistant ‘add the drill and the ladder in this photo’.",
	assistantShelf:
		"Your assistant can list your things, keep them up to date and answer requests for them.",
	emptyShelfHintAssistant:
		"Type what it is — it takes a minute. Or show your assistant a photo.",
	setupAreaHint:
		"Roughly where you live, so neighbours see how far a thing is. Not your address.",
	setupPlaceHint: "Usually your home address.",
	setupBookTitle: "Your first thing",
	editBook: "Correct this item's details",
	editBookHint: "Moderators only. This changes the item's name and photo.",
	statReaders: "Different borrowers",
	statBooks: "Things listed",
	statBorrowed: "Things borrowed",
	manageCopy: "Manage this item",
	cardBook: "The item",
	suggestTagHint:
		"Write it in your own words. A moderator turns it into a category in the library's languages, and it appears on this item once they do.",
	tagRemoveHint: "It comes off every item that carries it.",
	tagBuiltin: "Built in: the library starts with it, so it stays.",
	tagRemoved: "Removed, and taken off every item that had it.",
	tagsLegend: "Category",
	lendLimit: "Things out at once, at most",
	lendLimitHint:
		"While you are at your limit your things stay listed, marked as fully lent out, and nobody can ask for another.",
	loanDaysMine: "Lend my things for (days)",
	loanDaysMineHint:
		"How long a loan of one of your things lasts. A thing can still set its own, on its page.",
	awayHint:
		"Going away? Give the days. Your things stay listed and can be asked for. No pick-up or return is offered on your away days.",
	awayNowHint:
		"You are away. Your things can still be asked for; you meet after you are back. Clear the dates to come back sooner.",
	searchPlaceholder: "What are you looking for?",
	shelf: "My things",
	addCopy: "Add a thing",
	title: "Name",
	relay: "May pass straight to the next borrower",
	cover: "Photo",
	coverHint:
		"Drag the photo, or move it with the arrow keys, to place it inside the frame.",
	notFound: "That page is not here",
	notFoundHint:
		"The link may be old, or the item may have been taken off the list. Nothing is lost: the rest of the library is where you left it.",
	emptyShelf: "Nothing listed yet.",
	workNote: "About this item",
	workNoteFromCopy:
		"Filled in from the note one owner wrote. Keep what describes the item itself before saving.",
	areaRequired: "Set your area first — distances depend on it.",
	extendWaiting:
		"Someone is waiting for this, so only the owner can extend it.",
	bookTurnedUp: "It turned up",
	waitlistJoin: "Tell me when one is free",
	waitlistJoined: "You are on the list. You get first dibs when one frees up.",
	waitlistHint: "None can be asked for right now.",
	relayingHint:
		"Things you have that go straight to the next borrower. Arrange the handoff on each loan.",
	availabilityHint:
		"Tick the times you can usually hand something over. Slots you share with the other person are offered first.",
	meetingPlacePrivacy:
		"Shown only to the person you are handing something to, and only after a time is agreed.",
	needsTimeHint:
		"Accepted a day ago and no time yet. Pick one below so it can change hands.",
	consentHint:
		"Only looking is ticked. Tick the rest only if you want it to act for you — sending messages, asking for things. You can disconnect it any time from your profile. It can never see other members' addresses or emails.",
	wantedHint:
		"We put you on its waitlist. The first one anyone lists is held for you for 48 hours.",
	wantedAsk: "Ask for this",
	haveIt: "Have one? Add yours",
	ogTagline: "neighbourhood library of things",
	webhooksIntro:
		"Get a signed POST when something happens: an item listed, a loan accepted, a handoff confirmed. Delivered at least once, retried for a day, then dropped.",
	nothingYetHint: "Be the first: add something you are happy to lend.",
	emptyShelfHint: "Type what it is — it takes a minute.",
	assets: "Things",
	assetSearch: "Name or owner",
	noAssets: "Nothing matches.",
	noRequestsHint: "Find something in the library and ask for it.",
	adminLoansBook: "Item",
	eraseHint:
		"Their address, name, area, meeting place, messages, devices and connected apps go, and their things come off the list. Past loans stay, with no name on their side. This cannot be undone. Not possible while they have an open loan, or while they are an admin.",
	myTagging: "Sort my things",
	myTaggingHint:
		"Tick what fits. A category that is missing, typed in, goes to the moderators as a suggestion and appears on the item once they approve. Enter saves.",
	myTaggingLink: "Sort my things quickly",
	settingsSizeHint:
		"In a library spread over a neighbourhood or a town, members give a rough area, and things show how far away they are. Where everyone lives a few minutes apart (a building, a street, a congregation), that tells nobody anything: the area, the map and distances are left out.",
	taggingWhich: "Things",
	taggingDone: "Everything has a category. Nothing left to sort.",
	taggingNone: "Nothing listed yet.",
	settleReturned: "It came back",
	settleLost: "It is lost",
	settleLostConfirm:
		"Mark it lost? It comes off the list until somebody puts it back.",
	settleHint:
		"Nobody can message or nudge a suspended member. Close the loan once you know where the thing is.",
	viewBookPage: "See its page",
	copyLocked: "This item has a loan in progress. Settle it first.",
	coverFailed: "The photo could not be saved. Try a smaller image.",
	replaceCover: "Replace the photo",
	removeFromShelf: "Remove this from my things",
	removed: "Removed from your things.",
	statCopies: "items",
	navBooks: "Things",
	colCopies: "Items",
	onTheShelves: "In the library near you",
	guestShelves: "In the library",
	allBooks: "Everything",
	moreShown: "Showing {shown} of {total} things",
	wishlist: "Want to borrow",
	wishlistTab: "Saved",
	wishlistEmptyHint:
		"Tap “Want to borrow” on an item to keep it here. You'll hear when one near you is free.",
	nothingYet: "Nothing to borrow yet. Add something to get things moving.",
	noSuchBook: "No such item.",
	copiesNearby: "Who has it",
	noCopies: "Nobody nearby can lend one right now.",
	requestTaken: "Someone else has an open request on this.",
	youRequested: "You have asked for this.",
	incoming: "Requests for my things",
	noIncoming: "Nobody is asking for your things right now.",
	connectExamples: [
		"Add the drill and the ladder in this photo",
		"What have I lent out, and when is it coming back?",
		"Does anyone nearby have a pressure washer? Ask to borrow it on Saturday",
		"I am away until the 20th: hold my things until then",
	],
	assistantCan: [
		"Search the catalogue and see what is available near you",
		"List your own things, photos included",
		"Ask for a thing, answer requests, message on a loan",
		"Send a gentle reminder (once a day)",
		"For moderators: correct any item and its photo, and keep the categories",
		"For the library's admins: check the library is working, see that backups and reminders ran, find out why someone missed a notice, and see the week's numbers",
	],
	giveWaitingBorrower: (n: number) =>
		`${n === 1 ? "A neighbour is" : `${n} neighbours are`} waiting to borrow this. If you keep it, it goes back into the library when you have finished.`,
	giveWaitingLender: (n: number, name: string) =>
		`${n === 1 ? "A neighbour is" : `${n} neighbours are`} waiting to borrow this. If \u2068${name}\u2069 keeps it, it goes back into the library when they have finished.`,
	counterpartSuspendedBody: (name: string) =>
		`The library's moderators suspended \u2068${name}\u2069, so messages and nudges no longer reach them. To sort out this loan, whether it is getting the thing back or anything else, write to the moderators.`,
	reportRelayHint: (owner: string) =>
		`This was passed to you by the previous borrower. A damage report also reaches ${owner}, who owns it and was not at the handover.`,
	awayShelf: (date: string) =>
		`You are away until ${date}. Your things can still be asked for; you meet after you are back.`,
	offerHeld: (until: string) => `One is held for you until ${until}.`,
	addedCopy: (title: string) => `“${title}” is listed.`,
	teaserCounts: (copies: number, waiting: number) =>
		`${copies} ${plural(copies, "item", "items")} in the community · ${waiting} waiting`,
	booksTotal: (n: number) => `${n} ${plural(n, "thing", "things")}`,
	copiesSummary: (total: number, free: number) =>
		`${total} ${plural(total, "item", "items")}, ${free} free`,
	inviteMessage: (community: string) =>
		`I am in the ${community} neighbourhood library — neighbours lending each other things. Join here:`,
	booksFromName: (name: string) => `Things from ${name}`,
	booksFromMember: "Things from this member",
	otherBooksFrom: (name: string) => `More from ${name}`,
	/** The tips, said of things. */
	tips: {
		bulk: {
			title: "Add many things at once",
			body: [
				"The library has no assistant of its own. The one you already use, Claude, ChatGPT or another, works with it.",
				"Connect it once. Then photograph the shed or the cupboard and say ‘add the drill and the ladder in this photo’. It names each thing and lists it for you.",
			],
			action: "How to connect one",
		},
		away: {
			title: "Set your away days ahead",
			body: [
				"Give the days as soon as you know them. From then on nobody is offered a pick-up or a return on those days, so no plan has to be undone later.",
				"Your things stay listed and can still be asked for; you meet after you are back.",
			],
			action: "Set your away days",
		},
		waiting: {
			title: "When all of them are out",
			body: [
				"On the item's page, tap ‘Tell me when one is free’. When one comes back you get first dibs on it.",
				"What you are waiting for is listed with your loans.",
			],
			action: "See what you are waiting for",
		},
		extend: {
			title: "Keep something a little longer",
			body: [
				"On the loan's page, ‘Extend by a week’ pushes the return date back. You can do it twice.",
				"If someone is waiting for it, only its owner can extend: write to them on the loan's page.",
			],
			action: "Go to your loans",
		},
		limit: {
			title: "Lend only as much as suits you",
			body: [
				"In your profile, set how many things may be out at once. At your limit your things stay listed, marked as fully lent out, and nobody can ask for another.",
				"You can also set how long your things are lent for, if the library's length does not suit you.",
			],
			action: "Open your profile",
		},
		gift: {
			title: "Give something away",
			body: [
				"Something you do not want back can be listed as ‘Give it away’ in place of lending it. Whoever asks for it keeps it.",
				"The list marks it ‘free to a good home’.",
			],
			action: "Go to your things",
		},
		meet: {
			title: "How a handover is arranged",
			body: [
				"Tick the times you can usually meet. When a loan is agreed, the two of you pick a time from the next two weeks, and the times you both ticked are offered first.",
				"Where you meet and your note are private: only the person you are handing something to sees them, and only after a time is agreed.",
			],
			action: "Set when you can meet",
		},
	},
	/** A thing on its owner's shelf is at home, not on a shelf. */
	stateNames: { shelved: "at its owner's" },
} satisfies Loose<Web>;

/** The keys a complete language says of things too. */
export type Things = typeof things;
