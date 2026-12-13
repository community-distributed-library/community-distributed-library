import narration from "./words.json" with { type: "json" };
import { timeline } from "./timeline.ts";

export { frameAt, type Sentence, type Word } from "./timeline.ts";

/** The explainer's narration. */
export const explainer = timeline(narration);
export const { sentences, words, narrationMs, cue, cueEnd } = explainer;
