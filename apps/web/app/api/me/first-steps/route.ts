import { core } from "../../../../lib/core.ts";
import { settled } from "../../../../lib/form-reply.ts";

/** "Not now" on the first-steps card: closed for good, on every device. */
export async function POST(): Promise<Response> {
	const { status } = await core("/v1/me", {
		method: "PATCH",
		body: JSON.stringify({ firstStepsClosed: true }),
	});
	return settled(status, 204, "/", "/");
}
