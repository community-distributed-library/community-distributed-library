import { FPS, LEAD } from "./theme.ts";

export type Word = { w: string; s: number; e: number };
export type Sentence = { text: string; words: Word[] };
export type Narration = { durationMs: number; sentences: Sentence[] };

const norm = (word: string) => word.toLowerCase().replace(/[^a-z0-9]/g, "");

/** The video frame at which a moment of the narration plays. */
export const frameAt = (ms: number) => Math.round((ms / 1000 + LEAD) * FPS);

/** One film's narration, and where in it each phrase is said. */
export function timeline(narration: Narration) {
	const sentences = narration.sentences;
	const words = sentences.flatMap((sentence) => sentence.words);

	/**
	 * Where a phrase is said, looking from frame `after` on. A phrase that is
	 * not in the script stops the render, so a rewrite cannot leave a scene
	 * waiting for words that never come.
	 */
	function find(phrase: string, after: number): [Word, Word] {
		const target = phrase.split(/\s+/).map(norm);
		for (let i = 0; i <= words.length - target.length; i++) {
			if (frameAt(words[i]!.s) < after) continue;
			if (target.every((t, k) => norm(words[i + k]!.w) === t)) {
				return [words[i]!, words[i + target.length - 1]!];
			}
		}
		throw new Error(`"${phrase}" is not in the narration`);
	}

	return {
		sentences,
		words,
		narrationMs: narration.durationMs,
		/** The frame a phrase starts being said. */
		cue: (phrase: string, after = 0) => frameAt(find(phrase, after)[0].s),
		/** The frame a phrase has been said by. */
		cueEnd: (phrase: string, after = 0) => frameAt(find(phrase, after)[1].e),
	};
}

export type Timeline = ReturnType<typeof timeline>;
