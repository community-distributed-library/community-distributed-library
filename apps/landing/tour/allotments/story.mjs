// The fourth tour, in order (/tour/allotments): one fork crossing the railway
// between two allotment sites, in a made-up library of things, told as a
// strip. It is a story about two neighbours first and about the app second:
// most beats are drawings, and a screen is there only where the story turns
// on it. Each entry is one beat, as in ../books/story.mjs:
//
//   scene    a drawing (site/images/tour-allotments-<scene>-drawn.jpg and
//            .webp)
//   screen   what a phone shows (site/images/tour-allotments/<screen>.*,
//            capture.mjs)
//   notice   what a phone says (beats.json, capture.mjs; its words are the
//            library's own)
//   time     time passing, said as the story says it
//
// `who` is whose side of the page it sits on, or "both". capture.mjs names
// the same screens and notices; tour-allotments.test.js fails when the two
// lists differ.

export const PEOPLE = {
	jamal: {
		name: "Jamal",
		line: "waited five years for a plot of brambles",
		side: "start",
	},
	edie: {
		name: "Edie",
		line: "has not lent the fork since 1998",
		side: "end",
	},
};

export const story = [
	{
		scene: "two-sites",
		who: "both",
		wide: true,
		size: [1200, 800],
		alt: "A railway line with a small train running between two allotment sites: one on a slope under a churchyard wall and yew trees, the other on flat ground beside the frame of an old gasholder, both full of sheds and bean rows, and a footbridge between them",
		text: "Cemetery Road allotments are on one side of the railway and Gasworks Lane allotments on the other. They share a town, a council and a footbridge, and since the show of 1989 they have shared nothing else. There was a marrow, a set of scales, and a recount.",
	},
	{
		scene: "plot-31",
		who: "jamal",
		size: [800, 800],
		alt: "Jamal in spotless new boots at the edge of an allotment plot, holding a letter and a small key, looking up at brambles as high as a shoulder, an old bath sunk among them and a leaning shed with no door",
		text: "Jamal was on the list at Gasworks Lane for five years. In March the letter came: plot 31. It has brambles to the shoulder, a bath, and a shed with no door.",
	},
	{
		scene: "ken-advice",
		who: "jamal",
		small: true,
		size: [800, 800],
		alt: "Ken in a flat cap, leaning on a red rotavator with a mug of tea and shaking a finger, while Jamal holds up a very small trowel beside a tuft of grass with long white roots",
		text: "Under the brambles is couch grass. Ken, two plots along, says what everybody says: put a rotavator through that and there will be ten thousand of it by June. It wants forking out by hand, with a good fork. Jamal owns a trowel.",
	},
	{
		screen: "shelves",
		who: "jamal",
		heading: "One library, two sheds",
		text: "Only Gasworks Lane has anybody who can set up a library of things: Ken's grandson, who was paid in rhubarb. Cemetery Road would not go without one. So there is one library, and both committees voted to be in it, on the same evening, in different pubs. It holds a rotavator that starts for Ken, a scarecrow with experience, and two sets of scales, each of them the accurate ones.",
		alt: "The library's front page on Jamal's phone: a search box and photos of things the plot holders lend, among them two sets of scales with the same name and different owners",
	},
	{
		screen: "borrow",
		who: "jamal",
		heading: "The good one",
		text: "There is one good fork between the two sites, and it lives on the far side of the railway. Nobody at Gasworks Lane has asked Cemetery Road for anything since the marrow. Jamal has only been here since March, and asks.",
		alt: "The good fork's page on Jamal's phone: Edie's, to be cleaned and oiled, with a button to ask for it and Jamal's note about plot 31, couch grass and a trowel",
	},
	{
		scene: "edie-reads",
		who: "edie",
		size: [800, 800],
		alt: "Edie on a bench outside a tidy shed beside rows of onions as straight as a ruler, a flask at one side, holding a phone at arm's length with raised eyebrows, a garden fork hanging on the shed wall behind",
		text: "Edie has had plot 7 at Cemetery Road since 1974. The onions stand in rows a ruler would approve of. The fork was Frank's, and Frank's father's before that, and hangs on two nails of its own.",
	},
	{
		notice: "asked",
		who: "edie",
		text: "Edie reads it twice. A Gasworks Lane plot. A trowel. Edie says yes, mostly to see what turns up.",
	},
	{
		scene: "gate",
		who: "both",
		wide: true,
		size: [1200, 800],
		alt: "At an iron gate in a stone wall, beside a little wooden honesty box with vegetables in it, Edie frowns and holds a garden fork out to Jamal without quite letting go, while Jamal, in very clean new boots, grips its handle in both hands",
		text: "Saturday at ten, at the Cemetery Road gate, by the honesty box. A code goes from one phone to the other, and the library knows who has the fork. Edie hands it over and does not quite let go. It is to be cleaned, and oiled, and back in a week. Edie looks at Jamal's boots, which are new, and says nothing, which is worse.",
	},
	{
		scene: "digging",
		who: "jamal",
		wide: true,
		size: [1200, 800],
		alt: "Jamal, muddy to the knees, forking over a half-dug plot beside a wheelbarrow heaped with white roots; on an upturned crate lie a spoon, a horseshoe and a toy tractor, and a second bath shows among the last of the brambles",
		text: "The fork knows what it is doing, which makes one of them. In a week it turns up a spoon, a horseshoe, a toy tractor and, under the last of the brambles, a second bath.",
	},
	{ time: "Ten days later" },
	{
		notice: "nudged",
		who: "jamal",
		text: "The week was up on Saturday, and this is Tuesday. The loan has a button for saying so, and Edie has found it.",
	},
	{
		scene: "hole",
		who: "jamal",
		small: true,
		size: [800, 800],
		alt: "Jamal standing in a hole up to the knees beside a half-dug bath, the fork planted in the ground, staring at a phone in horror",
		text: "Jamal reads it standing in a hole, with the reasons all ready: the roots, the rain, the second bath.",
	},
	{
		scene: "edie-arrives",
		who: "both",
		wide: true,
		size: [1200, 800],
		alt: "Edie striding down the middle path of an allotment site with a flask under one arm, the gasholder behind, while three plot holders peer at Edie over a row of beans, round a shed and from behind a water butt",
		text: "There is no time to give them. Edie is already through the gate at Gasworks Lane: the first Cemetery Road boots on this path since 1989. Three people find that the weeding nearest the fence cannot wait.",
	},
	{
		scene: "inspection",
		who: "both",
		size: [800, 800],
		alt: "Edie bent over a neatly dug plot, crumbling a handful of dark soil and frowning at it, while Jamal stands stiffly beside, holding a clean and gleaming garden fork upright like a guard",
		text: "Edie has come for the fork, and looks at the plot instead. It is dug: all of it, to the fence, without a root left in. The fork is clean, and somebody has oiled it. Edie looks for something to object to, and finds the potatoes, which are too close together.",
	},
	{
		scene: "bath-seat",
		who: "both",
		wide: true,
		size: [1200, 800],
		alt: "Edie sitting on an upturned bath with the cup of a flask, pointing with a bean cane, while Jamal kneels in the soil moving seed potatoes further apart, a notebook sticking out of a back pocket and a bucket of mint nearby",
		text: "Edie stays the afternoon, on the upturned bath, with the flask. Jamal learns that beans go in after the last frost, that mint goes in a bucket or else everywhere, and that the committee at Cemetery Road is to hear nothing about any of this.",
	},
	{
		scene: "edie-shed",
		who: "edie",
		small: true,
		size: [800, 800],
		alt: "Edie alone in a shed in the evening with a mug, looking at two bare nails on the wall where a fork used to hang, a kneeling pad and a walking stick by the door",
		text: "Edie's knees gave up digging two winters ago. Since then the fork has hung on its nails, cleaned and oiled, with nothing to do. This week it had mud on it.",
	},
	{
		screen: "offer",
		who: "edie",
		heading: "So Edie does not ask for it back",
		text: "The loan has a button for this as well, and room for a line. Edie uses both.",
		alt: "The loan on Edie's phone, with the button Let them keep it and Edie's note beside it: it likes the work, mind the third tine",
	},
	{
		notice: "offered",
		who: "jamal",
		text: "Jamal reads it twice as well, and then goes and looks at the third tine.",
	},
	{
		notice: "kept",
		who: "edie",
		text: "Jamal says yes, thank you, on the phone, and then again out loud, across two rows of potatoes, to nobody.",
	},
	{
		scene: "committee",
		who: "both",
		wide: true,
		size: [1200, 800],
		alt: "Inside a shed, three committee members at a trestle table in dismay, one with head in hands and one pointing at two bare nails on the wall, while Edie sits back with closed eyes and pours tea from a flask",
		text: "The committee at Cemetery Road hears by Thursday. The best fork on either site now lives at Gasworks Lane. Edie points out that it is still in the library, and that anybody with couch grass has only to ask.",
	},
	{
		screen: "listed",
		who: "edie",
		heading: "Still on the shelves",
		text: "A thing that is given stays a thing the library lends. It has a month with its new owner first, and then goes back on the shelves under that name. Jamal did not wait the month.",
		alt: "The library's front page on Edie's phone: the good fork first among the things the two sites lend, now Jamal's, on the other side of the railway",
	},
	{ time: "In August" },
	{
		scene: "bridge",
		who: "both",
		wide: true,
		size: [1200, 800],
		alt: "On the footbridge over the railway, Jamal and Edie meet in the middle, each carrying a crate heaped with courgettes, and each looking at what the other one has brought",
		text: "In August Jamal carries the first thing plot 31 has ever grown over the footbridge to Edie: nine courgettes. Edie is coming the other way with eleven. Nobody on an allotment needs a courgette in August. They swap, to be polite.",
	},
	{ time: "The next March" },
	{
		notice: "next",
		who: "jamal",
	},
	{
		scene: "jamal-yes",
		who: "jamal",
		size: [800, 800],
		alt: "A year on: Jamal in well-worn boots on a tidy plot of young rows, leaning on the fork and grinning at a phone, rhubarb growing in the old bath and a new door on the shed",
		text: "A new plot holder at Cemetery Road, and brambles. Jamal says yes, mostly to see what turns up.",
	},
];

/** Every beat on its own: a pair counts as its two halves. */
export const every = () => story.flatMap((beat) => beat.pair ?? [beat]);

/** What strip.mjs needs to lay this story out. */
export const tale = {
	library: "The Two Sites Library",
	people: PEOPLE,
	story,
	/** A drawing is site<drawn><scene>-drawn.jpg; a portrait, <who> for <scene>. */
	drawn: "/images/tour-allotments-",
	screens: "/images/tour-allotments/",
	beats: new URL("beats.json", import.meta.url),
};
