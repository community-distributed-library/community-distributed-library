import {
	AbsoluteFill,
	Html5Audio,
	Img,
	Sequence,
	staticFile,
	useCurrentFrame,
} from "remotion";
import { Captions } from "../Captions.tsx";
import { FPS, LEAD, TAIL, font } from "../theme.ts";
import { timeline } from "../timeline.ts";
import { Logo, ShapeContext, progress } from "../ui.tsx";
import narration from "./words.json" with { type: "json" };

/**
 * "Anyone got a wallpaper steamer?": a film for a street's group chat, about
 * whether the street wants a library of things. Portrait only, captions
 * always on. A drawing fills the top of the frame and is held still; the
 * captions sit in the band below it. Every change of picture is a cut.
 */

const { sentences, cue, cueEnd } = timeline(narration);

export const WIDTH = 1080;
export const HEIGHT = 1920;
const PICTURE = 1620;

/** The drawings' own colours. */
const paper = "#f4ead6";
const ink = "#1f4636";
const clay = "#b9542a";

/** A picture comes in this many frames before its first word. */
const LEAD_IN = 4;
const at = (phrase: string, after = 0) =>
	Math.max(0, cue(phrase, after) - LEAD_IN);

/** The last question stays up this long after it is said, then the end card. */
const ending = cueEnd("is the chat enough") + Math.round(1.6 * FPS);
/** The end card is held long enough to read twice. */
export const length = ending + Math.round((TAIL + 2) * FPS);

type Shot =
	| { kind: "picture"; src: string; at: number }
	| {
			kind: "screens";
			src: string;
			screens: { src: string; at: number }[];
			at: number;
	  }
	| { kind: "end"; at: number };

const picture = (name: string, phrase: string): Shot => ({
	kind: "picture",
	src: `neighbours/images/${name}.jpg`,
	at: phrase === "Tuesday" ? 0 : at(phrase),
});

const shots: Shot[] = [
	picture("nb-01-butter-knife", "Tuesday"),
	picture("nb-02-ask", "Ossie asks"),
	picture("nb-03-bath", "Pip has one"),
	picture("nb-04-bins", "Then it's bin"),
	picture("nb-05-parcel", "a parcel lands"),
	picture("nb-06-cat", "and somebody's cat"),
	picture("nb-09-pip-loft", "Pip never sees"),
	picture("nb-11-shop", "Thursday"),
	picture("nb-12-two-steamers", "The street now owns"),
	picture("nb-08-dev", "Ever seen"),
	picture("nb-14-loft", "What is in your loft"),
	picture("nb-15-scissors", "Have you ever"),
	picture("nb-16-list", "A library of things"),
	picture("nb-17-look", "so you can look"),
	{
		// The phone on its own, after the line, so it never hides a drawing.
		kind: "screens",
		src: "",
		screens: [
			{
				src: "neighbours/screens/shelves.jpg",
				at: cueEnd("before you ask") + 8,
			},
			{ src: "neighbours/screens/ask.jpg", at: at("And if it isn't") },
			{ src: "neighbours/screens/offers.jpg", at: at("When it's sorted") },
		],
		at: cueEnd("before you ask") + 8,
	},
	picture("nb-18-bath-again", "Pip can stay"),
	picture("nb-19-browser", "It opens"),
	picture("nb-20-invite", "A neighbour invites"),
	picture("nb-21-door", "Things change hands"),
	picture("nb-22-doorstep", "which is most"),
	picture("nb-23-marmalade", "Nothing costs"),
	picture("nb-24-cat-bin", "The chat stays"),
	picture("nb-25-street", "So would our"),
	{ kind: "end", at: ending },
];

/**
 * The street's group chat, small in the bottom right corner of the pictures
 * from the ask to the cat.
 * Each message comes in at the bottom and pushes the others up, so the ask
 * climbs out of sight while the street talks about other things.
 */
const chat = {
	from: cue("for a wallpaper steamer"),
	until: at("Pip never sees") - 2,
	messages: [
		{
			who: "Ossie",
			text: "Anyone got a wallpaper steamer? Asking for my wrists.",
			at: cue("for a wallpaper steamer"),
		},
		{ who: "Winnie", text: "Bins tomorrow!", at: cue("bin day") },
		{
			who: "Kemi",
			text: "Parcel for number 9 is on my step. It is raining.",
			at: cue("lands at number"),
		},
		{
			who: "Raf",
			text: "That's mine! Back at six. Sorry!",
			at: cue("lands at number") + 48,
		},
		{ who: "Dev", text: "Whose cat is this?", at: cue("cat is on") },
		{
			who: "Winnie",
			text: "That's Biscuit. He does that.",
			at: cue("cat is on") + 36,
		},
		{ who: "Kemi", text: "He's on mine now.", at: cue("cat is on") + 72 },
		{
			who: "Winnie",
			text: "I'm coming to get him.",
			at: cue("cat is on") + 108,
		},
	],
};

/** The questions the film exists to ask, set large at the foot of the frame; their lines are not captioned twice. */
const questions = [
	"Ever seen an old request, and not known what to do with it?",
	"What is in your loft that the street knows nothing about?",
	"Have you ever made do, rather than ask?",
	"So: would our street use one? Or is the chat enough?",
].map((text) => {
	const first = text
		.replace(/[^A-Za-z' ]/g, "")
		.split(" ")
		.slice(0, 3)
		.join(" ");
	const start = cue(first);
	const next = shots.find((shot) => shot.at > start)?.at ?? length;
	return { text, at: start, until: next - 3 };
});

export function Neighbours() {
	const frame = useCurrentFrame();
	const shot = [...shots].reverse().find((s) => frame >= s.at) ?? shots[0]!;
	return (
		<ShapeContext.Provider value="portrait">
			<AbsoluteFill style={{ background: paper, fontFamily: font, color: ink }}>
				<Shown shot={shot} />
				{frame >= chat.from && frame < chat.until ? <Chat /> : null}
				{questions.map((question) =>
					frame >= question.at && frame < question.until ? (
						<Question
							key={question.text}
							text={question.text}
							at={question.at}
						/>
					) : null,
				)}
				<Captions
					film="neighbours"
					sentences={sentences.filter(
						({ text }) => !questions.some((q) => q.text.includes(text)),
					)}
					bottom={92}
					hold={40}
				/>
				<Sequence from={Math.round(LEAD * FPS)}>
					<Html5Audio src={staticFile("neighbours/voice.mp3")} />
				</Sequence>
			</AbsoluteFill>
		</ShapeContext.Provider>
	);
}

function Shown({ shot }: { shot: Shot }) {
	if (shot.kind === "end") return <End />;
	return (
		<>
			{shot.src ? <Drawing src={shot.src} /> : null}
			{shot.kind === "screens" ? (
				<Phone screens={shot.screens} over={Boolean(shot.src)} />
			) : null}
		</>
	);
}

function Drawing({ src }: { src: string }) {
	return (
		<Img
			src={staticFile(src)}
			style={{
				position: "absolute",
				left: 0,
				top: 0,
				width: WIDTH,
				height: PICTURE,
				objectFit: "cover",
			}}
		/>
	);
}

/** The app's screens, as taken for the library-of-things story (600 × 1106). */
function Phone({
	screens,
	over,
}: {
	screens: { src: string; at: number }[];
	over: boolean;
}) {
	const frame = useCurrentFrame();
	const height = over ? 1120 : 1400;
	const bezel = 18;
	const width = Math.round(((height - bezel * 2) * 600) / 1106) + bezel * 2;
	const rise = progress(frame, screens[0]!.at, 10);
	return (
		<div
			style={{
				position: "absolute",
				left: (WIDTH - width) / 2,
				top: over ? PICTURE - height + 40 : (PICTURE - height) / 2 + 40,
				width,
				height,
				borderRadius: 64,
				background: ink,
				padding: bezel,
				transform: over ? `translateY(${(1 - rise) * 160}px)` : undefined,
				opacity: over ? rise : 1,
			}}
		>
			<div
				style={{
					position: "relative",
					width: "100%",
					height: "100%",
					borderRadius: 48,
					overflow: "hidden",
					background: "#fff",
				}}
			>
				{screens.map(({ src, at }, i) => {
					const t = i === 0 ? 1 : progress(frame, at, 12);
					if (t === 0) return null;
					return (
						<Img
							key={src}
							src={staticFile(src)}
							style={{
								position: "absolute",
								inset: 0,
								width: "100%",
								height: "100%",
								transform: `translateX(${(1 - t) * 100}%)`,
							}}
						/>
					);
				})}
			</div>
		</div>
	);
}

const senders: Record<string, string> = {
	Ossie: clay,
	Winnie: "#2f6f8f",
	Kemi: "#7a4f9a",
	Raf: "#3a7d44",
	Dev: "#a0522d",
};

/** Whose phone the chat is on: that sender's messages are their own. */
const MINE = "Ossie";
const CHAT_TEXT = 40;
const CHAT_LINE = 1.25;
const CHAT_WIDTH = 520;

/** About how tall a message is, to slide it in by its own height. */
const tall = (text: string) =>
	Math.ceil((text.length * CHAT_TEXT * 0.5) / (CHAT_WIDTH - 60)) *
		CHAT_TEXT *
		CHAT_LINE +
	30 +
	36 +
	16;

/** The street's group chat, drawn crisp over the drawing. */
function Chat() {
	const frame = useCurrentFrame();
	const shown = chat.messages.filter((m) => frame >= m.at);
	const newest = shown.at(-1)!;
	const slide = (1 - progress(frame, newest.at, 10)) * tall(newest.text);
	const t = progress(frame, chat.from, 8);
	return (
		<div
			style={{
				// A phone, small in the corner: the chat is seen to move, not read.
				position: "absolute",
				right: 48,
				top: PICTURE - 48 - 1160,
				width: 640,
				height: 1160,
				transform: "scale(0.34)",
				transformOrigin: "bottom right",
				padding: 18,
				background: ink,
				borderRadius: 72,
				boxShadow: `14px 14px 0 ${ink}40`,
				opacity: t,
			}}
		>
			<div
				style={{
					width: "100%",
					height: "100%",
					display: "flex",
					flexDirection: "column",
					background: "#efe6d4",
					borderRadius: 56,
					overflow: "hidden",
				}}
			>
				<div
					style={{
						padding: "56px 36px 18px",
						background: ink,
						color: paper,
						fontSize: 36,
						fontWeight: 600,
						lineHeight: 1.2,
					}}
				>
					Our street
					<span style={{ fontSize: 26, fontWeight: 400, opacity: 0.75 }}>
						{"  "}42 neighbours
					</span>
				</div>
				<div
					style={{
						flex: 1,
						display: "flex",
						flexDirection: "column",
						justifyContent: "flex-end",
						overflow: "hidden",
						padding: "0 24px 8px",
					}}
				>
					<div style={{ transform: `translateY(${slide}px)` }}>
						{shown.map((m) => (
							<div
								key={m.text}
								style={{
									marginTop: 16,
									// The ask is the sender's own message: green, on the right, as in WhatsApp.
									textAlign: m.who === MINE ? "right" : "left",
								}}
							>
								<div
									style={{
										display: "inline-block",
										textAlign: "left",
										maxWidth: CHAT_WIDTH,
										background: m.who === MINE ? "#d9fdd3" : "#ffffff",
										color: "#1b2120",
										padding: "14px 26px 18px",
										borderRadius:
											m.who === MINE
												? "28px 6px 28px 28px"
												: "6px 28px 28px 28px",
									}}
								>
									{m.who === MINE ? null : (
										<div
											style={{
												fontSize: 26,
												fontWeight: 600,
												lineHeight: 1.15,
												color: senders[m.who],
											}}
										>
											{m.who}
										</div>
									)}
									<div
										style={{
											fontSize: CHAT_TEXT,
											fontWeight: 500,
											lineHeight: CHAT_LINE,
										}}
									>
										{m.text}
									</div>
								</div>
							</div>
						))}
					</div>
				</div>
			</div>
		</div>
	);
}

/** One of the film's questions, large, in the drawings' terracotta. */
function Question({ text, at }: { text: string; at: number }) {
	const frame = useCurrentFrame();
	const t = progress(frame, at, 10);
	return (
		<div
			style={{
				position: "absolute",
				left: 48,
				right: 48,
				bottom: 56,
				padding: "32px 44px",
				background: paper,
				border: `4px solid ${ink}`,
				borderRadius: 28,
				color: clay,
				fontSize: 62,
				fontWeight: 700,
				lineHeight: 1.12,
				letterSpacing: "-0.015em",
				opacity: t,
				transform: `translateY(${(1 - t) * 30}px)`,
			}}
		>
			{text}
		</div>
	);
}

/** The end: the street's two questions, and where to read more. */
function End() {
	return (
		<AbsoluteFill
			style={{ background: paper, padding: "260px 90px 0", color: ink }}
		>
			<div
				style={{
					fontSize: 88,
					fontWeight: 700,
					lineHeight: 1.1,
					color: clay,
					letterSpacing: "-0.02em",
				}}
			>
				Would our street use one?
			</div>
			<div
				style={{
					fontSize: 88,
					fontWeight: 700,
					lineHeight: 1.1,
					marginTop: 48,
					letterSpacing: "-0.02em",
				}}
			>
				Or is the chat enough?
			</div>
			<div
				style={{
					position: "absolute",
					left: 90,
					right: 90,
					top: 1180,
					display: "flex",
					alignItems: "center",
					gap: 28,
				}}
			>
				<Logo size={84} />
				<div style={{ fontSize: 40, fontWeight: 500, lineHeight: 1.3 }}>
					A library of things, for a street
					<br />
					<span style={{ color: "#57635f" }}>
						community-distributed-library.com
					</span>
				</div>
			</div>
		</AbsoluteFill>
	);
}
