import { core } from "../../../lib/core.ts";
import { seeOther } from "../../../lib/form-reply.ts";

/** A member writes to the moderators without a loan. */
export async function POST(request: Request): Promise<Response> {
	const form = await request.formData();
	const body = String(form.get("body") ?? "").trim();
	const workId = String(form.get("workId") ?? "").trim();
	const about = workId ? `about=${encodeURIComponent(workId)}&` : "";

	const { status } = await core("/v1/reports", {
		method: "POST",
		body: JSON.stringify({ body, ...(workId ? { workId } : {}) }),
	});
	if (status === 401) return seeOther("/login");
	return seeOther(
		status === 201
			? "/help?sent=1"
			: status === 429
				? `/help?${about}error=rate`
				: `/help?${about}error=1`,
	);
}
