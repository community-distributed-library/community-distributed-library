/**
 * The long pages: prose written a page at a time, not string by string. A
 * language has a page whole or not at all, and a page it lacks is shown in
 * English: half a privacy notice in one language and half in another would
 * be worse than either.
 */

/** What the legal pages are told: the library's name, and where to write. */
export interface Facts {
	library: string;
	contact: string;
}

/** One step of plugging an assistant in. */
export interface Step {
	text: string;
	/** Something to copy and run or paste. */
	code?: string;
	/** The server address, offered again where it is pasted. */
	address?: boolean;
}

/**
 * A passage a library of things says differently: as the page says it of
 * books, then as it is said of things. Empty when it has no place there.
 */
export type Passage = [books: string, things: string];

/** What a newly listed item shows of its owner: less where everyone lives close by. */
const shownTo = (close: boolean) =>
	close
		? "It shows up for your neighbours straight away. Your address is shown only to the neighbour you lend to, once you have both agreed on the loan."
		: "It shows up for your neighbours straight away, with your rough area and the distance, never your address.";

/**
 * Who the legal pages name. UK data protection law wants a controller
 * somebody can identify and reach; the library's admin answers for its data.
 */
const admin = (name: string) => `The admin of ${name}`;

const termsOfThings: Passage[] = [
	[
		"Members lend each other books they own. The site only keeps the record: who offers what, who asked, who agreed, and who holds a book right now.",
		"Members lend each other things they own. The site only keeps the record: who offers what, who asked, who agreed, and who has something right now.",
	],
	["children's books for the family", "children's things for the family"],
	["The books are your own", "Your things are your own"],
	[
		"Your books stay your responsibility. This site is not a party to a loan, does not guarantee a book comes back, and takes no responsibility whatsoever for the books themselves — for loss, damage, theft, delay, or the state a book comes back in.",
		"Your things stay your responsibility. This site is not a party to a loan, does not guarantee anything comes back, and takes no responsibility whatsoever for the things themselves — for loss, damage, theft, delay, or the state they come back in. Tools and gear can injure people. Lend only what is safe to use, and tell the borrower what they need to know: how to use it, what it needs, and any fault. Use what you borrow with care, only for what it is meant for, and only if you know how. Whether something is safe to lend or to use is for the owner and the borrower to judge; this site does not check, inspect or vouch for anything listed here.",
	],
	[
		"the books you list, and the messages on each loan",
		"the things you list, and the messages on each loan",
	],
	["Covers and content", "Photos and content"],
	[
		"Books, covers and notes come from members or from public book databases. We keep our own copy of a cover",
		"Items, photos and notes come from members. We keep our own copy of a photo",
	],
];

const privacyOfThings: Passage[] = [
	[
		"The books you list: title, author, condition, notes and tags, and a cover if you upload one or one is found.",
		"The things you list: name, how many, the details you write about them, condition, notes and category, and a photo if you upload one.",
	],
	[
		"the books you list, and the messages you write on a loan",
		"the things you list, and the messages you write on a loan",
	],
	[
		"the database and the covers, and sends the email",
		"the database and the photos, and sends the email",
	],
	[
		"When you look up an ISBN we ask Google Books and Open Library. The number goes, you do not. Our own server fetches the cover image and keeps a copy, so your browser never talks to them.",
		"",
	],
	["so a book's history stays whole", "so an item's history stays whole"],
];

export const pages = {
	/** What the library is and how to use it. */
	about: {
		books: (close: boolean) => {
			const shown = shownTo(close);
			return {
				lede: "A neighbourhood library with no central shelf. The books stay with the people who own them; the site shows who has what near you and carries a loan from the first ask to the return. No money, no fines, no membership fee.",
				howTitle: "How it works",
				steps: [
					[
						"List a book",
						`Type a title and author, or an ISBN if the book has one. With an ISBN, the cover and details come from public book databases, with no typing; you can photograph your own cover instead. ${shown}`,
					],
					[
						"Borrow a book",
						"Search or browse, then ask. The owner agrees, you settle a time and place, and you meet. At the door the owner reads out a short code and you type it in, which confirms the handover. If a book is already out you can ask to be next, and sometimes it passes straight from the previous reader to you.",
					],
					[
						"Lend a book",
						"A request reaches your phone, or your email if you miss it. Accept or decline, agree a time, hand it over. Your profile sets how many books you are willing to have out at once; at that limit your books stay in the catalogue but cannot be requested.",
					],
				],
				borrowTitle: "How borrowing works",
				// One short line each; {n} is the library's own number of days.
				borrow: [
					"Ask. Press Borrow on the book's page, and add a note for the owner if you like.",
					"The owner answers. They say yes or no, and the two of you agree a time and place.",
					"You meet. The owner reads out a short code and you type it in. That confirms the handover.",
					"The loan lasts {n} days, unless the owner has set another length; the book's page says how long before you ask.",
					"Need more time? Push the date back by a week, twice, as long as nobody is waiting for the book; the owner always can.",
					"When you give it back, either of you marks it returned.",
					"A late book gets a reminder only: one three days before it is due and one the day after. After two weeks the moderators hear of it, and help the two of you sort it out. Nothing gets blocked.",
					"There is never any payment: nothing to borrow, nothing to join and nothing if it is late.",
				],
				askTitle: "Or just ask",
				ask: "The library has no assistant of its own. Connect the one you already use, such as Claude or ChatGPT, and say what you want in your own words, with no forms. It searches the catalogue, lists books, asks for them and answers requests on your behalf.",
				yoursTitle: "Your books stay yours",
				yours:
					"Every loan is an agreement between two neighbours. The site keeps the record and takes no responsibility for the books themselves.",
				welcomeTitle: "Every reader, every book",
				welcome:
					"There are no ratings here, no reviews and no stars, for books or for people. That is on purpose. A thumbed paperback is as welcome as a first edition, a slow reader as welcome as a quick one, and nobody's taste is up for marks. A library like this runs on trust between neighbours, and every book lent is already a kindness.",
			};
		},
		things: (close: boolean) => {
			const shown = shownTo(close);
			return {
				lede: "A neighbourhood library with no central shed. Things stay with the people who own them; the site shows who has what near you and carries a loan from the first ask to the return. No money, no fines, no membership fee.",
				howTitle: "How it works",
				steps: [
					[
						"List a thing",
						`Say what it is, how many there are (twelve folding chairs are one item, and neighbours can borrow some of them), its category, and what is worth knowing: the brand, what comes with it, what the borrower brings. Add a photo if you like. ${shown}`,
					],
					[
						"Borrow",
						"Search or browse, then ask, and for a set ask for as many as you need. The owner agrees, you settle a time and place, and you meet. At the door the owner reads out a short code and you type it in, which confirms the handover. If it is already out you can ask to be next.",
					],
					[
						"Lend",
						"A request reaches your phone, or your email if you miss it. Accept or decline, agree a time, hand it over. Your profile sets how many things you are willing to have out at once; at that limit your things stay listed but cannot be asked for.",
					],
				],
				borrowTitle: "How borrowing works",
				// One short line each; {n} is the library's own number of days.
				borrow: [
					"Ask. Press Borrow on its page, and add a note for the owner if you like.",
					"The owner answers. They say yes or no, and the two of you agree a time and place.",
					"You meet. The owner reads out a short code and you type it in. That confirms the handover.",
					"The loan lasts {n} days, unless the owner has set another length; its page says how long before you ask.",
					"Need more time? Push the date back by a week, twice, as long as nobody is waiting for it; the owner always can.",
					"When you give it back, either of you marks it returned.",
					"A late return gets a reminder only: one three days before it is due and one the day after. After two weeks the moderators hear of it, and help the two of you sort it out. Nothing gets blocked.",
					"There is never any payment: nothing to borrow, nothing to join and nothing if it is late.",
				],
				askTitle: "Or just ask",
				ask: "The library has no assistant of its own. Connect the one you already use, such as Claude or ChatGPT, and say what you want in your own words, with no forms. It searches, lists what you own, asks for things and answers requests on your behalf.",
				yoursTitle: "Your things stay yours",
				yours:
					"Every loan is an agreement between two neighbours. The site keeps the record and takes no responsibility for the things themselves. Tools and gear can injure people: lend only what is safe, say what a borrower should know, and use what you borrow with care.",
				welcomeTitle: "Every neighbour, every thing",
				welcome:
					"There are no ratings here, no reviews and no stars, for things or for people. That is on purpose. A library like this runs on trust between neighbours, and every loan is already a kindness.",
			};
		},
		/** Whose software this is. `home` goes either side of a link to the project's site. */
		open: {
			title: "Open source, and everyone's",
			home: [
				"This library is part of Community Distributed Library. The project's home is ",
				".",
			],
			body: "Its software is open source and in the public domain. There is no company behind it, no advertising and no tracking, and nothing here is for sale. Anyone can read the code and check what it does, make it better, or open a library for their own street, and an AI assistant can set it up for them.",
			code: "The code on GitHub",
			start: "Start your own library",
			// Around the link to the steps for adding a language.
			language: [
				"Missing your language? Translations are welcome: here is ",
				"how to add a language",
				".",
			],
		},
	},
	/** How to plug an assistant into the library, app by app. */
	connect: {
		apps: ({
			command,
			editorConfig,
		}: {
			command: string;
			editorConfig: string;
		}): { name: string; steps: Step[] }[] => [
			{
				name: "Claude (web and desktop)",
				steps: [
					{ text: "Open Settings → Connectors → Add custom connector." },
					{ text: "Paste the server address:", address: true },
					{
						text: "A consent screen opens here on the site. Choose what it may do, and allow.",
					},
				],
			},
			{
				name: "Claude Code",
				steps: [
					{ text: "Run:", code: command },
					{
						text: "The first time, type /mcp, pick library and choose Authenticate. A browser opens the consent screen.",
					},
				],
			},
			{
				name: "ChatGPT",
				steps: [
					{
						text: "Turn on Developer mode, then open Settings → Connectors → Create.",
					},
					{
						text: "Paste the server address and choose OAuth:",
						address: true,
					},
				],
			},
			{
				name: "Cursor and other editors",
				steps: [
					{ text: "Add this to mcp.json:", code: editorConfig },
					{
						text: "Editors that support OAuth open the consent screen on their own.",
					},
				],
			},
		],
	},
	/** The terms. `things` is what a library of things says differently. */
	terms: {
		sections: ({
			library,
			contact,
		}: Facts): [heading: string, body: string][] => {
			const operatorName = admin(library);
			return [
				[
					"What this is",
					"A neighbourhood library. Members lend each other books they own. The site only keeps the record: who offers what, who asked, who agreed, and who holds a book right now.",
				],
				[
					"Who runs it",
					`${operatorName} run the library. There is no company behind it and nobody makes money from it. For anything at all — these terms, your data, or asking for something to be taken down — write to ${contact}. You are writing to a person rather than a support desk, so allow a few days.`,
				],
				[
					"Who can join",
					"Members aged 18 or over, invited by a member. There are no accounts for children: a parent lists and borrows children's books for the family and stays responsible for what happens around that. An account held by someone under 18 will be closed.",
				],
				[
					"The books are your own",
					"Your books stay your responsibility. This site is not a party to a loan, does not guarantee a book comes back, and takes no responsibility whatsoever for the books themselves — for loss, damage, theft, delay, or the state a book comes back in. Lending is at the owner's own risk. If something happens, settle it between you. Moderators can help; they do not rule and they do not compensate.",
				],
				[
					"Between neighbours",
					"Every loan is a direct agreement between two members. The site only records what was agreed.",
				],
				[
					"Meeting in person",
					"You arrange the time and place yourselves. Pick somewhere you are comfortable — many people prefer a public spot, and nobody has to give out a home address. The library is not present at a handover, does not check members beyond the invitation that brought them in, and is not responsible for what happens there. Use the judgement you would use with any neighbour.",
				],
				[
					"No money",
					"No fees, no deposits, no fines. Asking for payment for a loan breaks these terms.",
				],
				[
					"What we keep",
					"Your email, a display name, a rough area (about 300 m) that other members see, the meeting place you write yourself — if that is your address, then that is what is stored — the books you list, and the messages on each loan. A meeting place is shown only to the other side of a loan, and only once you have both agreed a time. Messages are deleted 90 days after a loan closes. You can ask for your account to be deleted at any time; past loans are kept without your name. The full account — what is kept, who it reaches, and for how long — is on the privacy page.",
				],
				[
					"Cookies",
					"Cookies, all of them ours: what signs you in, and small preferences such as the language you read in. No tracking, no analytics, no advertising — which is why there is nothing here to accept or refuse. On pages with a map, the map tiles come from OpenStreetMap, so their server sees that you asked for them.",
				],
				[
					"Covers and content",
					`Books, covers and notes come from members or from public book databases. We keep our own copy of a cover so that a page here does not point at somebody else's server. If you hold the rights to an image or a piece of text and would rather it were not here, write to ${contact} and it goes.`,
				],
				[
					"Conduct",
					"Be fair and be kind. Reporting a problem on a loan opens that conversation to the moderators, so they can settle it. Moderators can suspend or close an account — for harassment, for using the library to trade, or for an account that is not a real person from this community. A closed account loses access to the catalogue and to its messages.",
				],
				[
					"No promises about the service",
					"The library is provided as it is. We do not promise it will be available, that a notification will arrive in time, or that nothing will ever be lost, and we may change it or close it. Nothing here limits liability for death or personal injury caused by negligence, or for fraud — the law does not allow that to be limited. Beyond that, and as far as the law allows, we are not liable for any loss arising from your use of the library.",
				],
				[
					"Law",
					"These terms are governed by the law of England and Wales, and its courts.",
				],
				[
					"Changes",
					"These terms may change before the library opens to more communities. A material change goes out by email.",
				],
			];
		},
		things: termsOfThings,
	},
	/** The privacy notice. `things` is what a library of things says differently. */
	privacy: {
		sections: ({
			library,
			contact,
		}: Facts): [heading: string, paragraphs: string[]][] => {
			const operatorName = admin(library);
			return [
				[
					"Who is responsible",
					[
						`${operatorName}. For anything about your own data — a copy of it, a correction, deletion, or an objection — write to ${contact}.`,
					],
				],
				[
					"What is kept",
					[
						"Your email address, your display name, and the language you read in.",
						"A rough area, rounded to about 300 m, which other members see as a distance. Not your address.",
						"A meeting place, if you write one. It is shown only to the other side of a loan, and only once you have both agreed a time.",
						"The books you list: title, author, condition, notes and tags, and a cover if you upload one or one is found.",
						"Your loans: who asked, who agreed, the dates, the handover codes, and the messages on the thread.",
						"If you turn notifications on, your browser's push subscription — the service address and its encryption keys.",
						"Sign-in: one-shot sign-in links, your open sessions, and when you were last active.",
						"If you connect an AI assistant, the token that lets it act for you, until you disconnect it.",
						"Short-lived counters that stop abuse, holding an IP address or an email address. They are pruned automatically when the window ends, daily.",
						"A nightly snapshot of the database, kept 30 days and then deleted.",
					],
				],
				[
					"What it is used for",
					[
						"Running the library: showing who holds what, carrying loan requests, and sending the messages those need. That is the legitimate interest we rely on, and without it there is no service.",
						"Push notifications go only to people who asked for them, and can be switched off at any time.",
						"No advertising, no selling of data, and nothing passed to anybody who wants to sell you something.",
					],
				],
				[
					"Who else sees it",
					[
						"Other members of your community: your display name, your rough area, the books you list, and the messages you write on a loan.",
						"A moderator, if a loan is reported: the report opens that conversation to them, so they can settle what happened. Nothing else opens a thread, and they cannot write in it.",
						"The moderators, when you write to them from the help page: what you wrote, your name, and the item it is about if you named one.",
						"Cloudflare hosts the site, the database and the covers, and sends the email, on our behalf. So it also sees your email address and what each message says.",
						"If you turn notifications on, your browser's push service (Google, Apple or Mozilla) carries them. The contents are encrypted as far as your device.",
						"On pages with a map, the tiles come from OpenStreetMap, so their server sees your IP address and roughly which area you looked at.",
						"To name your area, our server asks postcodes.io in the UK, Zippopotam.us for US ZIP codes, and OpenStreetMap's Nominatim elsewhere. What goes is what you typed or a point rounded to about 300 m, never you.",
						"When you look up an ISBN we ask Google Books and Open Library. The number goes, you do not. Our own server fetches the cover image and keeps a copy, so your browser never talks to them.",
						"If you connect an AI assistant, what it reads from the library also reaches its vendor, under their terms.",
						"Technical fault reports — network failures and security-policy refusals — go to our own reporting endpoint. They carry page addresses and errors, not the contents of your account.",
					],
				],
				[
					"How long",
					[
						"Account details — for as long as the account exists.",
						"Messages on a loan thread — deleted 90 days after the loan closes.",
						"Abuse counters — up to a day.",
						"A note of each notification the library sent you (what kind, about which title, and when; not its words) — 30 days. It is how an AI assistant you connect can tell you what is new.",
						"Backups — 30 days.",
						"After an account is deleted, what remains is the loan record itself, without your name, so a book's history stays whole.",
					],
				],
				[
					"Your rights",
					[
						`You can ask for a copy of your data, have it corrected, ask for it to be deleted, object to our use of it, or ask for it in a portable form. Write to ${contact} and we will deal with it within a month.`,
						"If our answer does not satisfy you, you can complain to the Information Commissioner’s Office (ico.org.uk), the UK regulator.",
					],
				],
				[
					"Security",
					[
						"There are no passwords: you sign in with a one-shot link sent to your email. We never ask for or hold payment details.",
						"The connection is encrypted, and the cookie that signs you in is scoped to this site alone.",
					],
				],
				[
					"Age",
					[
						"Accounts are for people aged 18 or over. We do not knowingly collect anything about children; if something of the sort has reached us, write and it will be deleted.",
					],
				],
				[
					"Changes",
					[
						"A material change to this page goes out by email before it takes effect.",
					],
				],
			];
		},
		things: privacyOfThings,
	},
	/** Something on our side failed while making a page. */
	error: {
		title: "The library is not answering",
		hint: "Something on our side failed. Your sign-in is fine; try again in a moment.",
		again: "Try again",
		home: "Front page",
	},
};

export type Pages = typeof pages;
