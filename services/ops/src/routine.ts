import type { Env } from "./env.ts";

export const FIRE = "https://api.anthropic.com/v1/claude_code/routines";

/** The API version the fire endpoint asks for (platform.claude.com/docs/en/api/claude-code/routines-fire). */
const VERSION = "2026-10-21";

/**
 * Starts one session of the routine that repairs; its id, or null when no
 * routine is set up. Throws when refused. It never retries: a second call
 * starts a second session.
 */
export async function fire(env: Env, text: string): Promise<string | null> {
	if (!env.ROUTINE_ID || !env.ROUTINE_TOKEN) return null;
	const answer = await fetch(`${FIRE}/${env.ROUTINE_ID}/fire`, {
		method: "POST",
		headers: {
			authorization: `Bearer ${env.ROUTINE_TOKEN}`,
			"content-type": "application/json",
			"anthropic-version": VERSION,
		},
		body: JSON.stringify({ text }),
		signal: AbortSignal.timeout(10_000),
	});
	if (!answer.ok) throw new Error(`The routine answered ${answer.status}`);
	const session = ((await answer.json()) as { claude_code_session_id?: string })
		.claude_code_session_id;
	if (!session) throw new Error("The routine answered with no session");
	return session;
}
