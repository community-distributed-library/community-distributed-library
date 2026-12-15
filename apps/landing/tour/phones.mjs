// What every tour's capture needs (capture.mjs, things/capture.mjs): a clean
// made-up library (stack.mjs), its members' phones, a way to keep what a
// phone shows, and a place for the messages the library would send.
import { chromium, devices, request } from "@playwright/test";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { CORE, WEB, sql, start } from "./stack.mjs";

/** Twice the width a screen is shown at, for sharp text on a dense display. */
const WIDTH = 600;

/**
 * Start the library from `seed` and give back the tools for playing a story
 * out in it. `members` is { name: { id, email } }; `pictures` is the folder
 * the screens go to, emptied first; `link` is where a message's button leads.
 */
export async function open({ seed, members, pictures, link }) {
	const stop = await start(seed);
	const http = await request.newContext();
	const browser = await chromium.launch();
	rmSync(pictures, { recursive: true, force: true });
	mkdirSync(pictures, { recursive: true });
	const screens = {};
	const notices = {};

	return {
		http,
		sql,
		screens,
		notices,

		/** Core, as a member: DEV_AUTH lets the header stand in for a session. */
		async as(who, path, body, method) {
			const response = await http.fetch(CORE + path, {
				method: method ?? (body === undefined ? "GET" : "POST"),
				headers: {
					"X-Member-Id": members[who].id,
					"content-type": "application/json",
				},
				...(body === undefined ? {} : { data: body }),
			});
			if (!response.ok())
				throw new Error(`${who} ${path}: ${response.status()}`);
			return response.json().catch(() => null);
		},

		/** A picture a member took, uploaded as theirs: its address. */
		async upload(who, file) {
			const uploaded = await http.post(`${CORE}/v1/covers`, {
				headers: { "X-Member-Id": members[who].id },
				multipart: {
					file: { name: "cover.jpg", mimeType: "image/jpeg", buffer: file },
				},
			});
			if (!uploaded.ok())
				throw new Error(`${who}'s picture: ${uploaded.status()}`);
			return (await uploaded.json()).coverUrl;
		},

		/**
		 * A phone, signed in the way a member signs in: ask for a link, follow
		 * it. With `language`, the phone is set to it and the member has chosen
		 * to read the library in it, of the languages the library offers.
		 */
		async phone(who, language) {
			const context = await browser.newContext({
				...devices["Pixel 7"],
				viewport: { width: 412, height: 760 },
				baseURL: WEB,
				locale: language && language !== "en" ? language : "en-GB",
			});
			const page = await context.newPage();
			// Nobody in a story is on their first visit: the card that suggests
			// what to do first would stand between the reader and the shelves.
			await http.fetch(`${CORE}/v1/me`, {
				method: "PATCH",
				headers: {
					"X-Member-Id": members[who].id,
					"content-type": "application/json",
				},
				data: { firstStepsClosed: true },
			});
			const asked = await http.post(`${CORE}/v1/auth/magic-link`, {
				data: { email: members[who].email },
			});
			const { debugUrl } = await asked.json();
			await page.goto(debugUrl);
			await page.locator('form[action="/api/auth/exchange"] button').click();
			await page.waitForURL(/\/(\?.*)?$/);
			// The switch every page has, when a library speaks more than one.
			if (language) await page.goto(`/locale/${language}`);
			return page;
		},

		/**
		 * Keep what a phone shows now, in both formats the site serves; with
		 * `middle`, scrolled so that part of the page is mid-screen, or at
		 * the top of it with `block` "start".
		 */
		async shot(page, name, middle, block = "center") {
			await page.waitForLoadState("networkidle");
			if (middle)
				await middle.evaluate(
					// At once: a page that scrolls smoothly would be caught on its way.
					(part, block) => part.scrollIntoView({ block, behavior: "instant" }),
					block,
				);
			const image = sharp(await page.screenshot()).resize({ width: WIDTH });
			const { width, height } = await image
				.clone()
				.jpeg({ quality: 78, mozjpeg: true })
				.toFile(join(pictures, `${name}.jpg`));
			await image
				.clone()
				.webp({ quality: 76 })
				.toFile(join(pictures, `${name}.webp`));
			screens[name] = { width, height };
		},

		/**
		 * A message the library would send at this point, as core would hand it
		 * to the email Worker. Its words are not kept: strip.mjs asks that
		 * Worker's own code for them on every build, so the page never says
		 * what a library no longer says.
		 */
		notice(name, to, message) {
			notices[name] = {
				to,
				message: { to: members[to].email, locale: "en", url: link, ...message },
			};
		},

		async close() {
			await browser.close();
			stop();
		},
	};
}
