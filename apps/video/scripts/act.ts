/**
 * Record the narration, one line at a time, with VoiceStudio on this computer.
 *
 * voice/lines.json holds the script one line at a time, each with the second
 * it starts at (`at`), and the voice: a VoiceStudio profile and the settings
 * it is read with (the fields of VoiceStudio's POST /generate). `say` is what
 * the voice is given when the written line would be read wrongly.
 *
 * The start times keep the rhythm the video was cut to. Each line has until
 * the next one starts, less a breath (`end` for the last). A reading longer
 * than that is sped up, by a quarter at most.
 *
 * Every line is read with a few seeds. The first reading in which whisper
 * hears the words (one may differ: whisper writes "$5" for "five dollars")
 * and that fits its time without being sped up by more than a tenth is kept;
 * failing that, the one with the most words heard, then the one that needs
 * the least speeding up. It is kept as voice/clips/NN.mp3, and voice/takes.txt
 * says which. Every reading stays in out/voice/ for listening.
 *
 * Needs VoiceStudio running (its server answers on VOICESTUDIO_URL,
 * http://localhost:3900 by default), ffmpeg and whisper-cli.
 *
 * Usage: npm run act [-- 07 12]   (only those lines again; TAKES=4 for more)
 * Then:  npm run voice
 */
import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";

type Line = { text: string; say?: string; at: number };
type Script = {
	voice: Record<string, string | number | boolean>;
	end: number;
	lines: Line[];
};

/** Seconds of quiet kept before the next line starts. */
const BREATH = 0.2;
/** The most a reading is sped up to fit its time. */
const FASTEST = 1.25;
const SEEDS = [1, 2, 3, 4, 5, 6];

const root = new URL("..", import.meta.url).pathname;
/** FILM=neighbours records voice/neighbours/; the explainer is voice/. */
const film = process.env.FILM ?? "";
const lines = join(root, "voice", film);
const script: Script = JSON.parse(
	readFileSync(join(lines, "lines.json"), "utf8"),
);
const takes = Number(process.env.TAKES ?? 2);
const server = process.env.VOICESTUDIO_URL ?? "http://localhost:3900";
const only = process.argv.slice(2);
const key = (i: number) => String(i + 1).padStart(2, "0");

const model =
	process.env.WHISPER_MODEL ??
	join(root, "models", "ggml-large-v3-turbo-q5_0.bin");
if (!existsSync(model))
	throw new Error(`No whisper model at ${model}: run npm run voice once`);
await fetch(`${server}/health`).catch(() => {
	throw new Error(`VoiceStudio is not answering at ${server}: open it`);
});

const run = (command: string, args: string[]) =>
	execFileSync(command, args, {
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
	});
const seconds = (file: string) =>
	Number(
		run("ffprobe", [
			"-v",
			"error",
			"-show_entries",
			"format=duration",
			"-of",
			"csv=p=0",
			file,
		]).trim(),
	);
const norm = (word: string) =>
	word
		.toLowerCase()
		.replace(/[’']/g, "")
		.replace(/[^a-z0-9]/g, "")
		// Whisper spells the American way: "neighbor", "color".
		.replace(/our/g, "or");
const tokens = (text: string) =>
	text
		.split(/[\s\-–/.]+/)
		.map(norm)
		.filter(Boolean);

const work = join(root, "out", film ? `voice-${film}` : "voice");
const clips = join(lines, "clips");
if (!only.length) rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
mkdirSync(clips, { recursive: true });

/** One reading of a line, as VoiceStudio returns it (a WAV file). */
async function read(text: string, seed: number, file: string) {
	const form = new FormData();
	form.set("text", text);
	form.set("seed", String(seed));
	for (const [name, value] of Object.entries(script.voice))
		form.set(name, String(value));
	// The server now and then drops a kept-alive connection: ask again.
	const ask = () =>
		fetch(`${server}/generate`, {
			method: "POST",
			body: form,
			headers: { connection: "close" },
		});
	const response = await ask().catch(ask);
	if (!response.ok)
		throw new Error(`VoiceStudio: ${response.status} ${await response.text()}`);
	writeFileSync(file, Buffer.from(await response.arrayBuffer()));
}

/** The words whisper hears in a clip. */
function hear(file: string) {
	const wav = `${file}.16k.wav`;
	run("ffmpeg", [
		"-v",
		"error",
		"-y",
		"-i",
		file,
		"-ar",
		"16000",
		"-ac",
		"1",
		wav,
	]);
	run("whisper-cli", [
		"-m",
		model,
		"-f",
		wav,
		"-l",
		"en",
		"-ml",
		"1",
		"-sow",
		"-ojf",
		"-np",
		"-of",
		file,
	]);
	const { transcription } = JSON.parse(
		readFileSync(`${file}.json`, "utf8"),
	) as {
		transcription: { text: string }[];
	};
	return transcription.map(({ text }) => text.trim()).filter(norm);
}

/** How many of the wanted words were heard, in order (longest common run). */
function matched(want: string[], heard: string[]) {
	const row = new Array<number>(heard.length + 1).fill(0);
	for (const w of want) {
		let diagonal = 0;
		for (let j = 1; j <= heard.length; j++) {
			const above = row[j]!;
			row[j] =
				w === heard[j - 1] ? diagonal + 1 : Math.max(row[j]!, row[j - 1]!);
			diagonal = above;
		}
	}
	return row[heard.length]!;
}

const trim =
	"silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.03";
const record = join(lines, "takes.txt");
const rows = new Map<string, string>(
	only.length && existsSync(record)
		? readFileSync(record, "utf8")
				.split("\n")
				.filter(Boolean)
				.map((row) => [row.split("\t")[0]!, row])
		: [],
);
for (const [i, line] of script.lines.entries()) {
	const name = key(i);
	if (only.length && !only.includes(name)) continue;
	const room =
		(script.lines[i + 1]?.at ?? script.end + BREATH) - line.at - BREATH;
	const want = tokens(line.text.replace(/ dot com\b/g, ".com"));
	type Try = {
		seed: number;
		file: string;
		heard: number;
		tempo: number;
		said: string;
	};
	const tried: Try[] = [];
	for (const seed of SEEDS.slice(0, takes)) {
		const raw = join(work, `${name}.seed${seed}.raw.wav`);
		const plain = join(work, `${name}.seed${seed}.plain.wav`);
		const file = join(work, `${name}.seed${seed}.wav`);
		await read(line.say ?? line.text, seed, raw);
		// Trim the quiet at both ends.
		run("ffmpeg", [
			"-v",
			"error",
			"-y",
			"-i",
			raw,
			"-af",
			`${trim},areverse,${trim},areverse`,
			plain,
		]);
		const tempo = Math.min(FASTEST, Math.max(1, seconds(plain) / room));
		// Fit it to its time, and fade the edges so the cuts do not click.
		run("ffmpeg", [
			"-v",
			"error",
			"-y",
			"-i",
			plain,
			"-af",
			`atempo=${tempo.toFixed(3)},afade=t=in:d=0.01,areverse,afade=t=in:d=0.03,areverse`,
			"-ar",
			"24000",
			"-ac",
			"1",
			file,
		]);
		const words = hear(file);
		const heard = matched(
			want,
			words.map((w) => norm(w)),
		);
		tried.push({ seed, file, heard, tempo, said: words.join(" ") });
		if (heard >= want.length - (want.length > 3 ? 1 : 0) && tempo <= 1.1) break;
	}
	tried.sort((a, b) => b.heard - a.heard || a.tempo - b.tempo);
	const { seed, file, heard, tempo, said } = tried[0]!;
	run("ffmpeg", [
		"-v",
		"error",
		"-y",
		"-i",
		file,
		"-b:a",
		"160k",
		join(clips, `${name}.mp3`),
	]);
	const row = [
		name,
		`seed ${seed} (${tried.length} read)`,
		`${seconds(file).toFixed(2)} s of ${room.toFixed(2)}`,
		`x${tempo.toFixed(2)}`,
		`${heard}/${want.length} words`,
		...(heard < want.length ? [`heard: ${said}`] : []),
	].join("\t");
	rows.set(name, row);
	console.log(row);
}
writeFileSync(
	record,
	[...rows.entries()]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([, row]) => row)
		.join("\n") + "\n",
);
