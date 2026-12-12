// The tour, in order (/tour): one loan between two made-up neighbours, told
// as a strip. Each entry is one beat:
//
//   scene    a drawing (site/images/tour-<scene>-drawn.jpg and .webp)
//   screen   what a phone shows (site/images/tour/<screen>.*, capture.mjs)
//   notice   what a phone says (beats.json, capture.mjs; its words are the
//            library's own, so none are written here)
//   time     time passing; "handoff" is the day and period they agreed
//
// `who` is whose side of the page it sits on: "sam", "dana" or "both"; each
// of the two has a side of the page (`side` below).
// A `pair` is two beats side by side. capture.mjs names the same screens and
// notices; tour.test.js fails when the two lists differ.

export const PEOPLE = {
	sam: { name: "Sam", line: "moved in last month", side: "start" },
	dana: { name: "Dana", line: "has more books than shelves", side: "end" },
};

/** Every beat on its own: a pair counts as its two halves. */
export const every = () => story.flatMap((beat) => beat.pair ?? [beat]);

export const story = [
	{
		scene: "street",
		who: "both",
		wide: true,
		size: [1200, 800],
		alt: "A street of terraced brick houses at dusk, a wheelie bin at every kerb, one upstairs window lit and a fox trotting along the pavement",
		text: "It is the night before bin day. Sam moved in a month ago and has so far met the fox and, for about a minute, one neighbour.",
	},
	{
		scene: "sam-finds",
		who: "sam",
		size: [800, 800],
		alt: "Sam curled up on a sofa under a blanket, grinning at a phone, a mug of tea on the armrest and a nearly empty bookshelf behind",
		text: "The house is still in boxes, and Sam's books are in one of them, no telling which. The neighbour did say something about a library on the street. Sam has a look.",
	},
	{
		screen: "shelves",
		who: "sam",
		heading: "What the neighbours read",
		text: "Some odd things, it turns out. Each book says whose shelf it is on, how far away that is, and whether it is free.",
		alt: "The library's front page on Sam's phone: a search box and a grid of book covers, each marked available, with its owner's name and distance",
	},
	{
		scene: "over-shoulder",
		who: "sam",
		small: true,
		size: [800, 800],
		alt: "Over Sam's shoulder: two hands holding a phone, a thumb about to tap, moving boxes and an empty bookshelf out of focus behind",
		text: "One of them is a murder mystery about bin day. Bin day is tomorrow.",
	},
	{
		screen: "ask",
		who: "sam",
		heading: "Sam asks for it",
		text: "It belongs to somebody called Dana, 700 metres off. The map draws a circle and never a pin on a house. Sam adds a note, which nobody has to.",
		alt: "The book's page on Sam's phone: Dana has the only copy, 700 metres away, a Borrow button, and a note Sam has typed for the owner",
	},
	{
		screen: "asked",
		who: "sam",
		heading: "Second thoughts allowed",
		text: "The request waits five minutes before Dana hears of it. Sam could still take it back, and nobody would ever know. Sam does not.",
		alt: "The same page after asking: a message that the owner hears about it in five minutes and that Sam can cancel until then",
	},
	{ time: "Five minutes later" },
	{
		scene: "dana-notified",
		who: "dana",
		size: [800, 800],
		alt: "Dana kneeling in a small front garden, repotting a plant, pausing to smile at a phone held in a gardening glove",
		text: "Seven hundred metres away, Dana is repotting a fern that did not ask to be repotted. A pocket buzzes.",
	},
	{
		notice: "request",
		who: "dana",
		text: "Had Dana left it five minutes, fern first, the same news would have come by email.",
	},
	{
		screen: "request",
		who: "dana",
		heading: "Dana says yes",
		text: "Accept or decline, with no reason owed either way. Dana reads the note twice and accepts.",
		alt: "The request on Dana's phone: Sam is waiting for an answer, Sam's note about bin day, and the Accept and Decline buttons",
	},
	{
		scene: "dana-shelves",
		who: "dana",
		small: true,
		size: [800, 800],
		alt: "Dana on a step stool in a hallway lined floor to ceiling with books, blowing the dust off one pulled from a high shelf",
		text: "Dana knows exactly where it is: hallway, top shelf, under the dust.",
	},
	{
		notice: "accepted",
		who: "sam",
		text: 'Sam says "ha" out loud, to a room full of boxes.',
	},
	{
		screen: "pick-time",
		who: "sam",
		heading: "When, then?",
		text: "Each of them has told the library when they are usually free. The grid shows where the two overlap, and Sam takes the first morning going.",
		alt: "The loan on Sam's phone: a grid of the coming days, morning, afternoon and evening, with one morning chosen for the handoff",
	},
	{ notice: "proposed", who: "dana" },
	{
		screen: "confirm-time",
		who: "dana",
		heading: "Dana confirms",
		text: "One tap. There is a link for suggesting another time, for people with busier mornings than Dana.",
		alt: "The loan on Dana's phone: the time Sam proposed, links to add it to a calendar, and the Confirm and Suggest another buttons",
	},
	{
		notice: "agreed",
		who: "sam",
		text: "Only now does the library tell Sam where to go. Nobody else ever sees a meeting place: just the borrower, once a time is agreed.",
	},
	{ time: "handoff" },
	{
		scene: "sam-walks",
		who: "both",
		wide: true,
		size: [1200, 800],
		alt: "Sam walking along the pavement of the terraced street on a bright morning, a tote bag on one shoulder, looking up at the front doors",
		text: "Sam sets off to find the green door. This narrows it down less than hoped.",
	},
	{
		scene: "handover",
		who: "both",
		wide: true,
		size: [1200, 800],
		alt: "At a front garden gate, Dana hands a book to Sam over a low brick wall, each with a phone in the other hand, both smiling",
		text: "Dana is at the gate already, book in hand. It is the longest conversation Sam has had on this street, and it is about bins.",
	},
	{
		pair: [
			{
				screen: "read-code",
				who: "dana",
				heading: "At the gate",
				text: "Dana reads a short code off the phone, so the library knows the two of them really met.",
				alt: "The loan on Dana's phone: the agreed time, where to meet, and a six-character handoff code to read out to the borrower",
			},
			{
				screen: "type-code",
				who: "sam",
				heading: "Sam types it in",
				text: "With that the book is officially on loan, and three weeks start counting.",
				alt: "The loan on Sam's phone: where to meet, the handoff code typed into its box, and the Confirm handoff button",
			},
		],
	},
	{
		scene: "hands",
		who: "both",
		small: true,
		size: [800, 800],
		alt: "Close up over a brick wall: Dana's hands in cardigan cuffs passing a red book to Sam's hands in striped sleeves, flowers around them",
		text: "This is the one part no app can do.",
	},
	{
		screen: "on-loan",
		who: "sam",
		heading: "On loan",
		text: "Day one, twenty-one to go. Should either of them have something to say, the loan has a thread of its own, thrown away 90 days after the book comes home.",
		alt: "Sam's loans on the phone: The Bin Day Murders from Dana, on loan, day 1, due in 21 days, with a button to arrange the return",
	},
	{
		scene: "two-am",
		who: "sam",
		size: [800, 800],
		alt: "Sam sitting up in bed at night, reading wide-eyed with the duvet pulled up, while outside the window a fox sits on a wheelie bin",
		text: "Chapter nine, two in the morning. Sam no longer trusts the recycling.",
	},
	{
		scene: "bin-day",
		who: "sam",
		small: true,
		size: [800, 800],
		alt: "Sam in a dressing gown and slippers, the book under one arm, wheeling a bin to the kerb and eyeing the neighbour's bin with suspicion",
		text: "Thursday. Sam takes the bin out and keeps an eye on next door's.",
	},
	{ time: "later" },
	{
		scene: "sam-reads",
		who: "sam",
		size: [800, 800],
		alt: "Sam reading in an armchair by a window, feet up, a cat asleep on the armrest and a phone lit up on the side table",
		text: "The boxes are no emptier. There are two chapters left and Sam is rationing them.",
	},
	{ notice: "due-soon", who: "sam" },
	{
		screen: "due-soon",
		who: "sam",
		heading: "A nudge, never a fine",
		text: "One reminder as the date comes near, and one more if it passes. That is the whole of it: no fines, and nothing gets blocked.",
		alt: "Sam's loans on the phone: The Bin Day Murders from Dana, on loan, day 20, due in 2 days, with a button to arrange the return",
	},
	{
		scene: "return",
		who: "both",
		wide: true,
		size: [1200, 800],
		alt: "Sam at the green front door handing the book back to Dana along with a jar of jam, Dana laughing in the doorway with a mug",
		text: "Sam finishes it that night and brings it back a day early, with a jar of plum jam by way of interest.",
	},
	{
		scene: "tea",
		who: "both",
		wide: true,
		size: [1200, 800],
		alt: "Dana and Sam laughing over mugs of tea and toast at a small kitchen table, the book between them and a cat on the windowsill",
		text: "Dana puts the kettle on. Who did it is discussed at some length, and Sam turns out to have been wrong about the recycling.",
	},
	{
		scene: "shelf-gap",
		who: "dana",
		small: true,
		size: [800, 800],
		alt: "Dana's hand in a cardigan cuff sliding the red book back into the one gap on a crowded bookshelf",
		text: "The book goes back into its gap on the top shelf.",
	},
	{
		screen: "back-on-shelf",
		who: "dana",
		heading: "On the shelf again",
		text: "Dana marks it returned, and it is free for the next neighbour with a suspicious mind.",
		alt: "Dana's own shelf on the phone: a list of books, The Bin Day Murders among them and available again",
	},
	{
		scene: "sam-adds",
		who: "sam",
		size: [800, 800],
		alt: "Sam kneeling by an open moving box of books, holding one up and photographing it with a phone, a row of books now on the shelf behind",
		text: "That evening Sam finally opens a box. It is the one with the books in. Three of them are on the street's shelves by bedtime.",
	},
];

/** What strip.mjs needs to lay this story out. */
export const tale = {
	library: "Our Street Library",
	people: PEOPLE,
	story,
	/** A drawing is site<drawn><scene>-drawn.jpg; a portrait, <who> for <scene>. */
	drawn: "/images/tour-",
	screens: "/images/tour/",
	beats: new URL("beats.json", import.meta.url),
};
