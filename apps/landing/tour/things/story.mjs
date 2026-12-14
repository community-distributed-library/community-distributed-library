// The second tour, in order (/tour/things): one ask in a made-up library of
// things, told as a strip. It is a story about a dinner first and about the
// app second: most beats are drawings, and a screen is there only where the
// story turns on it. Each entry is one beat, as in ../books/story.mjs:
//
//   scene    a drawing (site/images/tour-things-<scene>-drawn.jpg and .webp)
//   screen   what a phone shows (site/images/tour-things/<screen>.*,
//            capture.mjs)
//   notice   what a phone says, or a list of them arriving together
//            (beats.json, capture.mjs; their words are the library's own)
//   time     time passing, said as the story says it
//
// `who` is whose side of the page it sits on, or "both". capture.mjs names
// the same screens and notices; tour-things.test.js fails when the two lists
// differ.

export const PEOPLE = {
	noor: {
		name: "Noor",
		line: "has nine people coming at seven",
		side: "start",
	},
	wilf: { name: "Wilf", line: "has a cupboard nobody has opened", side: "end" },
	// Flat 6. In the strip, not in the cast above it.
	kofi: { name: "Kofi", side: "end", extra: true },
};

export const story = [
	{
		scene: "block",
		who: "both",
		wide: true,
		size: [1200, 800],
		alt: "A four-storey brick block of flats on an autumn afternoon, balconies with washing and plant pots, a cat asleep on a rail, and one lit window on the top floor",
		text: "Ten past four. Noor has lived on the top floor for three years and knows the neighbours mostly by their footsteps.",
	},
	{
		scene: "noor-counts",
		who: "noor",
		size: [800, 800],
		alt: "Noor in an apron, wooden spoon in hand, holding up four fingers in alarm at four mismatched chairs round a small table, a pot steaming behind and a cat asleep on a beanbag",
		text: "Nine people are coming to dinner at seven. It seemed a lovely idea on Tuesday. Noor has now counted the chairs twice, and both times there were four.",
	},
	{
		screen: "shelves",
		who: "noor",
		heading: "What the block keeps in its cupboards",
		text: "The block has a library of things. It turns out to hold a fondue set, a unicycle and a punch bowl one cup short. It does not hold a chair.",
		alt: "The library's front page on Noor's phone: a search box and a grid of photos of things the neighbours lend, each with its owner's name",
	},
	{
		screen: "ask",
		who: "noor",
		heading: "So Noor asks everybody",
		text: "Not for one thing on one shelf: for anything with four legs, from anyone who is in. Noor is honest about the numbers.",
		alt: "The ask form on Noor's phone: what do you need, chairs; a note about nine people for dinner and four chairs; needed today, for a day",
	},
	{
		scene: "wilf-puzzle",
		who: "wilf",
		size: [800, 800],
		alt: "Wilf at a table by the window with a nearly finished jigsaw of a lighthouse, one piece in hand, glancing at a phone that is buzzing beside a cup of tea",
		text: "Three floors down, Wilf is on the last piece of a lighthouse that is mostly sky. It is not the right piece. The phone buzzes, and is a relief.",
	},
	{
		notice: "asked",
		who: "wilf",
		text: "An ask for today goes to phones and never to an inbox. By midnight it is gone, like the dinner.",
	},
	{
		scene: "wilf-cupboard",
		who: "wilf",
		small: true,
		size: [800, 800],
		alt: "Wilf beaming at an open hall cupboard, lifting out one of six folded wooden chairs stacked beside an ironing board and a broom, a cobweb in the corner",
		text: "Wilf owns six folding chairs, bought for a wedding in 1987 and waiting ever since for a second occasion.",
	},
	{
		screen: "offer",
		who: "wilf",
		heading: "Wilf has some",
		text: "What they are, and how long the door will be answered. Offering puts nothing on anybody's shelf. The note is a matter of conscience.",
		alt: "The ask on Wilf's phone, with Wilf's answer filled in: six folding chairs, come by now until half past six, and a note that one of them squeaks",
	},
	{
		scene: "noor-phone",
		who: "noor",
		small: true,
		size: [800, 800],
		alt: "Noor stirring a very large pot with one hand and holding up a buzzing phone with the other, eyebrows raised, three little bells floating above the phone",
		text: "Upstairs the soup wants stirring and the phone will not stop.",
	},
	{
		notice: ["offer-wilf", "offer-bea", "offer-kofi"],
		who: "noor",
		text: "The block, it turns out, has been sitting on a great deal of seating.",
	},
	{
		screen: "offers",
		who: "noor",
		heading: "Noor does the sum",
		text: "Ten people, counting the cook, and four chairs. Noor takes the six. The deckchairs and the piano stool are thanked, and told it is sorted.",
		alt: "Noor's ask on the phone with three offers under it: six folding chairs from Wilf, two deckchairs from Bea and a piano stool from Kofi, each with a button to take it",
	},
	{
		notice: "taken",
		who: "wilf",
		text: "Wilf goes to comb the moustache.",
	},
	{
		notice: "sorted",
		who: "kofi",
		text: "In flat 6, Kofi reads this standing next to a piano stool that had already been dusted.",
	},
	{
		scene: "handover-wilf",
		who: "both",
		wide: true,
		size: [1200, 800],
		alt: "In a ground-floor corridor, Wilf in the doorway hands a folded wooden chair to Noor with both hands, a phone in the pocket of Wilf's knitted vest, five more chairs leaning against the wall, a boot scraper by the doormat, and Noor holding a phone",
		text: "Only now does the library say which door: flat 3, the one with the boot scraper. Wilf has the chairs out, counted, and in order of merit. A short code is read off one phone and typed into the other, and that is all the paperwork there is.",
	},
	{
		scene: "stairs",
		who: "both",
		wide: true,
		size: [1200, 800],
		alt: "Wilf and Noor climbing the stairwell, each carrying three folded wooden chairs, past lift doors with a paper sign taped across them and a big cross drawn on it",
		text: "The lift has been out of order since March. Wilf takes three chairs and will not hear otherwise. Somewhere around the second floor Noor says: well, you had better stay for dinner.",
	},
	{
		scene: "kofi-door",
		who: "both",
		size: [800, 800],
		alt: "Kofi at an open flat door, hugging a small piano stool and smiling hopefully, while Noor in the corridor raises a finger, about to ask",
		text: "Which makes eleven people and ten chairs. Kofi was told an hour ago that it was sorted, and answers the door holding the piano stool anyway.",
	},
	{
		scene: "bea-landing",
		who: "both",
		small: true,
		size: [800, 800],
		alt: "Bea on a landing of the stairwell with a folded striped deckchair under each arm, grinning, one foot already on the next stair",
		text: "Twelve people, eleven seats. Bea is on the landing with both deckchairs before anybody knocks. The walls here are thin.",
	},
	{
		scene: "dinner",
		who: "both",
		wide: true,
		size: [1200, 800],
		alt: "A crowded dinner at two tables pushed together: neighbours and guests on folding chairs and kitchen chairs, Kofi on a piano stool, Bea sunk low in a deckchair, Wilf laughing, Noor ladling soup",
		text: "Thirteen people, thirteen seats, if a deckchair counts. Bea eats with the table at chin height and says it is fine. The chair that squeaks squeaks all evening, under Wilf, who chose it.",
	},
	{ time: "The next morning" },
	{
		scene: "return",
		who: "both",
		wide: true,
		size: [1200, 800],
		alt: "The morning after, at the door with the boot scraper: six folded chairs stacked against the wall, Noor handing a tub of soup to Wilf, who is in a dressing gown and delighted",
		text: "The chairs go back down three flights, with a tub of soup on top. Wilf says the chairs have not had such an evening since 1987.",
	},
	{
		screen: "keep",
		who: "wilf",
		heading: "The library asks one thing",
		text: "The chairs were never on a shelf: Wilf only answered an ask. Now that they are home, would Wilf like them listed, for the next neighbour who cannot count?",
		alt: "Wilf's loans page: it is back from Noor; keep your six folding chairs on your shelf for next time? with the buttons Keep it listed and No thanks",
	},
	{
		scene: "wilf-photo",
		who: "wilf",
		small: true,
		size: [800, 800],
		alt: "Wilf in a hallway, crouching to photograph six wooden folding chairs set out in a row, the one at the end standing a little apart",
		text: "Wilf says yes, and takes their picture. The squeaky one is asked to stand at the end.",
	},
	{
		screen: "listed",
		who: "noor",
		heading: "On the shelves",
		text: "Six folding chairs, first in the list, next to the fondue set. Free to whoever asks, with a squeak thrown in.",
		alt: "The library's front page again: six folding chairs, Wilf's, now first among the things the neighbours lend, and available",
	},
	{ time: "A week later" },
	{
		notice: "next",
		who: "noor",
	},
	{
		scene: "noor-pot",
		who: "noor",
		size: [800, 800],
		alt: "Noor sunk in a beanbag in the evening with the cat, grinning at a phone and glancing up at a very large pot on the shelf above",
		text: "Noor looks at the phone, and then at the pot.",
	},
];

/** Every beat on its own: a pair counts as its two halves. */
export const every = () => story.flatMap((beat) => beat.pair ?? [beat]);

/** What strip.mjs needs to lay this story out. */
export const tale = {
	library: "Our Block Library",
	people: PEOPLE,
	story,
	/** A drawing is site<drawn><scene>-drawn.jpg; a portrait, <who> for <scene>. */
	drawn: "/images/tour-things-",
	screens: "/images/tour-things/",
	beats: new URL("beats.json", import.meta.url),
};
