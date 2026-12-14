// The third tour, in order (/tour/languages): one novel going round a town
// whose people read in a language the town does not speak, told as a strip.
// It is a story about two readers first and about the app second: most beats
// are drawings, and a screen is there only where the story turns on it. Each
// entry is one beat, as in ../books/story.mjs:
//
//   scene    a drawing (site/images/tour-languages-<scene>-drawn.jpg and
//            .webp)
//   screen   what a phone shows (site/images/tour-languages/<screen>.*,
//            capture.mjs)
//   notice   what a phone says (beats.json, capture.mjs; its words are the
//            library's own, in the language of whoever it is for)
//   time     time passing, said as the story says it
//
// `who` is whose side of the page it sits on, or "both". Tamar's phone is in
// Hebrew and Gwen's is in English, as each of them chose: the captions say
// what a Hebrew screen says, for a reader who has no Hebrew. capture.mjs
// names the same screens and notices; tour-languages.test.js fails when the
// two lists differ.

export const PEOPLE = {
	tamar: {
		name: "Tamar",
		line: "has read everything in the suitcase, twice",
		side: "start",
	},
	gwen: {
		name: "Gwen",
		line: "is on page 212, with a dictionary",
		side: "end",
	},
};

export const story = [
	{
		scene: "town",
		who: "both",
		wide: true,
		size: [1200, 800],
		alt: "A small English high street in steady rain: shops with striped awnings, a bus shelter, a clock tower and a brick town library with a bench under its awning, and Tamar walking past under a green umbrella",
		text: "It has rained since Thursday, and nobody in the town has thought this worth a remark. Tamar moved here at the end of the summer with two suitcases: one of clothes, and one of books.",
	},
	{
		scene: "tamar-sofa",
		who: "tamar",
		size: [800, 800],
		alt: "Tamar on a sofa under a blanket with a hot-water bottle, frowning at a thin instruction booklet, five worn books stacked on the floor and a small boiler on the wall behind",
		text: "Five books came in the suitcase. Tamar has read all five, and then all five again, and has lately started on the instructions for the boiler. They are in English, they go at a page an evening, and nothing happens in them.",
	},
	{
		scene: "desert-birds",
		who: "tamar",
		small: true,
		size: [800, 800],
		alt: "At the desk of the town library, a beaming librarian in a bow tie holds up one thin old book with a long-legged bird on its cover, while Tamar smiles politely, umbrella dripping",
		text: "The town library has one book in Tamar's language, and is proud of it. It is a guide to the birds of the desert, printed in 1974. Tamar has read that as well.",
	},
	{
		scene: "biscuits",
		who: "tamar",
		size: [800, 800],
		alt: "A supermarket aisle of biscuits: a parent with a trolley wags a finger at a small child hugging an armful of packets, and Tamar, basket in hand, has turned round with a delighted smile",
		text: "Then one Saturday, by the biscuits, somebody tells a child, in Tamar's language, to put those back. Tamar has never been so glad to hear anybody told off. By the checkout Tamar has an invitation to something called the Suitcase Library.",
	},
	{
		screen: "shelves",
		who: "tamar",
		heading: "Every one of them came in a suitcase",
		text: "Two hundred and twelve books in Tamar's language, on shelves all over the town, each carried here in the space meant for something else. The library speaks it too, buttons and all, and starts on the right. If you cannot read it, you now know how Tamar gets on with the boiler.",
		alt: "The library's front page on Tamar's phone, in Tamar's language and running right to left: a search box and a grid of book covers with titles in it, each with its owner's name and how far away it is",
	},
	{
		screen: "ask-near",
		who: "tamar",
		heading: "The one everybody at home has read",
		text: "It is called Air Conditioner: six hundred pages about one very hot August. The town has a single copy, Avner's, and it is out. But Avner lets it go from one reader straight to the next, so Tamar asks to be next. The note says: I have read the boiler instructions. Twice.",
		alt: "The book's page on Tamar's phone, in Tamar's language: a cover with an air conditioner on it, one copy, out on loan and free to pass straight on, a button to ask to be next, the note Tamar has typed, and a map of the town with a circle round where Avner lives",
	},
	{
		notice: "accepted",
		who: "tamar",
		text: "It says that Avner said yes. Avner says yes to everybody. The book came over in Avner's suitcase in the space meant for the coffee, went out the same week, and has not been home since.",
	},
	{
		scene: "gwen-dictionary",
		who: "gwen",
		size: [800, 800],
		alt: "Gwen at a kitchen table at night under a lamp, following a line in a thick novel with one finger, an enormous dictionary open beside it with a cat asleep on the pages, a closed notebook, a teapot and a cup of tea",
		text: "The reader who has it is Gwen. Gwen is from here. Gwen took up the language at an evening class six years ago, for a holiday, and somehow never put it down. This is Gwen's first whole novel, and it goes at four pages a night, with a dictionary.",
	},
	{
		scene: "envelope",
		who: "tamar",
		small: true,
		size: [800, 800],
		alt: "Tamar standing at the cooker in a puffy jacket and a long scarf, stirring a saucepan that is boiling over with one hand and doing a sum with a pencil on the back of an envelope with the other, with rain on the kitchen window",
		text: "Gwen is on page 212. Tamar does the sum on the back of an envelope, and then again to be sure. It comes to ninety-seven more nights.",
	},
	{
		screen: "thread",
		who: "tamar",
		heading: "Then Gwen writes",
		text: "In Tamar's language, which takes an hour, and comes out like the phrasebook Gwen learnt it from, printed in 1962: “Greetings and peace to you. Behold, I am at present upon page 212. I beg your forgiveness.” Tamar answers in English, to be polite. Each has now written in the other one's language, and both need a sit down.",
		alt: "The loan on Tamar's phone, in Tamar's language: a short conversation in which Gwen has written two formal lines in it and Tamar has answered in English, Please do not hurry. Which words are hard?",
	},
	{
		scene: "thursdays",
		who: "both",
		wide: true,
		size: [1200, 800],
		alt: "Gwen's kitchen in the evening: Gwen reads aloud from a notebook with one hand flat on the closed thick book, the cat asleep beside it, and Tamar leans back laughing with a hand held up against it",
		text: "So on Thursdays Tamar goes round. Gwen keeps a notebook of every word that had to be looked up, and reads them out; Tamar says what they mean. The book itself stays shut. Tamar would like to be told nothing.",
	},
	{
		scene: "tamar-fingers",
		who: "tamar",
		small: true,
		size: [800, 800],
		alt: "Tamar walking home at dusk under a green umbrella, past lit street lamps and puddles, counting on the fingers of one hand with a puzzled frown",
		text: "By the third Thursday the words have been fuse, wedding, ladder and ambulance. Tamar walks home trying very hard not to put them in order.",
	},
	{
		scene: "council-letter",
		who: "gwen",
		small: true,
		size: [800, 800],
		alt: "In Tamar's flat, Gwen stands by the boiler reading an official letter aloud, glasses low and eyebrows raised, while Tamar winces on the sofa over a mug, the instruction booklet abandoned on the floor",
		text: "In return, Gwen reads Tamar the post. The letter from the council is about the bins, and is not good news. The instructions, it turns out, were for a different boiler.",
	},
	{ time: "Seven Thursdays later" },
	{
		scene: "last-page",
		who: "gwen",
		size: [800, 800],
		alt: "Gwen standing in the kitchen at night, holding the closed thick book high in both hands in triumph, the dictionary shut on the table and the cat leaping off a chair in alarm",
		text: "Four pages a night became eight, which Gwen puts down to the company and Tamar to the ambulance. On a Tuesday Gwen reads page six hundred, and then, to be certain, reads it again. A whole novel. Gwen tells the cat, in Tamar's language. The cat is from here too.",
	},
	{
		notice: "proposed",
		who: "gwen",
		text: "Gwen's phone is in English: one language at a time. The word in the middle is the title, and Gwen no longer needs the dictionary for it.",
	},
	{
		scene: "bench",
		who: "both",
		wide: true,
		size: [1200, 800],
		alt: "On the bench under the awning of the town library, in the rain, Gwen holds a thick book in a striped carrier bag in both arms, Tamar reaches for it with one hand and holds a phone in the other, and a young librarian in a bow tie watches through the window",
		text: "Only now does the library say where: the bench outside the town library, the dry end. Gwen has put the book in a carrier bag against the rain, and hands it over in both hands, like somebody else's baby.",
	},
	{
		pair: [
			{
				screen: "read-code",
				who: "gwen",
				heading: "On Gwen's phone",
				text: "A short code, to show that the two of them really met. Gwen reads it out in Tamar's language, which nobody asked for, and gets it right.",
				alt: "The loan on Gwen's phone, in English: the agreed time, and a six-character handoff code to read out to the next reader",
			},
			{
				screen: "type-code",
				who: "tamar",
				heading: "On Tamar's",
				text: "The same loan from the other side, and the other way round. The book is Tamar's for three weeks. It will not take three weeks.",
				alt: "The same loan on Tamar's phone, in Tamar's language and right to left: where to meet, the handoff code typed into its box, and the button that confirms it",
			},
		],
	},
	{
		scene: "warm",
		who: "tamar",
		size: [800, 800],
		alt: "Tamar sitting up in bed at night in a coat and a woolly hat, reading the thick book with a blissful grin by a small lamp, breath showing in the cold and rain on the window",
		text: "It takes two nights, in bed, in a coat. It is the first time Tamar has been warm since the summer. The ambulance is not for the person Tamar thought.",
	},
	{
		scene: "well",
		who: "both",
		wide: true,
		size: [1200, 800],
		alt: "Gwen's kitchen in the morning: Gwen and Tamar both talking at once across the table, arms waving, the thick book open between the teapot and the toast, the cat looking from one to the other",
		text: "On the third morning Gwen is at the door before the kettle has boiled, to say: well? Gwen has waited six years to say “well?” to somebody. They go through it chapter by chapter, in two languages, neither of them quite big enough for the wedding.",
	},
	{
		scene: "avner",
		who: "both",
		small: true,
		size: [800, 800],
		alt: "Avner at a window with a very small cup of coffee, a jar of coffee on the sill, looking fondly at the one narrow gap in a bookshelf that is otherwise crammed full",
		text: "The book has gone on to its next reader, across the river, and somebody is waiting after that. Avner is told each time, and each time says yes. Avner still keeps the gap on the shelf, to be polite, and buys coffee here now.",
	},
	{ time: "On Saturday" },
	{
		scene: "call",
		who: "tamar",
		size: [800, 800],
		alt: "Tamar at a kitchen table on a video call, the phone propped against a teapot showing an older woman with a long white plait holding up the same thick book with a bookmark near its beginning, and Tamar with a hand clapped over a grin",
		text: "Tamar's mother rings from home and holds a book up to the camera: page ninety, and nobody is to say a word. For the first time since the summer, Tamar is ahead.",
	},
];

/** Every beat on its own: a pair counts as its two halves. */
export const every = () => story.flatMap((beat) => beat.pair ?? [beat]);

/** What strip.mjs needs to lay this story out. */
export const tale = {
	library: "The Suitcase Library",
	/** What the library is called in a language other than the page's. */
	libraries: { he: "ספריית המזוודה" },
	people: PEOPLE,
	story,
	/** A drawing is site<drawn><scene>-drawn.jpg; a portrait, <who> for <scene>. */
	drawn: "/images/tour-languages-",
	screens: "/images/tour-languages/",
	beats: new URL("beats.json", import.meta.url),
};
