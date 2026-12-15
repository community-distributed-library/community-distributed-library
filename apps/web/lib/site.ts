import { env } from "cloudflare:workers";

const vars = env as unknown as {
	APP_URL?: string;
	MCP_URL?: string;
	IMAGES_URL?: string;
};
const development = process.env.NODE_ENV !== "production";

/** This app's public origin, for absolute links (share, OG tags). */
export function appBase(): string {
	return development ? "http://localhost:3000" : (vars.APP_URL ?? "");
}

/** The library's MCP server's origin, without a trailing slash. */
export function mcpBase(): string {
	return (vars.MCP_URL ?? (development ? "http://localhost:8788" : "")).replace(
		/\/$/,
		"",
	);
}

/** The origin the covers come from, when it is not this site's own. */
export function imagesOrigin(): string | null {
	if (!vars.IMAGES_URL) return null;
	try {
		const origin = new URL(vars.IMAGES_URL).origin;
		const own = appBase() ? new URL(appBase()).origin : null;
		return origin === own ? null : origin;
	} catch {
		return null;
	}
}

/** The project's source, for whoever wants to read or run it. */
/** The steps for adding a language, for a person or an assistant. */
export const ADD_A_LANGUAGE =
	"https://github.com/community-distributed-library/community-distributed-library/blob/main/CONTRIBUTING.md#add-a-language";

/**
 * The invitation, in the same words wherever the project gives it: its
 * website, its README, each library's llms.txt.
 */
export const INVITATION =
	"Open source and in the public domain: no permission and no credit needed. Translations, ideas and fixes are welcome. Want something this project will not build? Take the code and build it.";

/** The project's own website: what it is, and the guides for whoever runs one. */
export const FRONT_DOOR = "https://community-distributed-library.com";

export const REPOSITORY =
	"https://github.com/community-distributed-library/community-distributed-library";

/** The project's public page about the API, MCP server and webhooks. */
export const DEVELOPER_PAGE =
	"https://community-distributed-library.com/developers";
