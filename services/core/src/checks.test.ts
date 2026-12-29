import { CHECK_RUNBOOKS } from "@cdl/contracts";
import { env } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COPY_A, DANA, SAM } from "../test/api.ts";
import { CHECKS, runChecks } from "./checks.ts";
import { tally } from "./tallies.ts";

const at = () => Math.floor(Date.now() / 1000);
const failing = async (time = at()) =>
	(await runChecks(env, time))
		.filter((check) => !check.ok)
		.map((check) => check.name);

const today = () => `d1/${new Date().toISOString().slice(0, 10)}.sql`;

describe("the checks", () => {
	// Last night's snapshot is there, as it would be.
	beforeEach(() => env.BACKUPS!.put(today(), "-- snapshot"));
	afterEach(async () => {
		vi.restoreAllMocks();
		await env.BACKUPS!.delete(today());
	});

	it("each have a runbook, and no runbook is listed for a check that is gone", () => {
		expect(CHECKS.map((check) => check.name).sort()).toEqual(
			Object.keys(CHECK_RUNBOOKS).sort(),
		);
	});

	// The words only. Whether a sentence is the outcome, and for whom, is for
	// whoever reads the change (AGENTS.md, Expectations).
	it('each have "should" in their sentence, and never "should not"', () => {
		expect(
			CHECKS.filter(
				(check) =>
					!/ should /.test(check.means) ||
					/ should (not|never|no) /.test(check.means),
			).map((check) => check.name),
		).toEqual([]);
	});

	it("all pass on a library that is as it should be", async () => {
		expect(await failing()).toEqual([]);
		const { results } = await env.DB.prepare(
			"SELECT name FROM check_results ORDER BY name",
		).all<{ name: string }>();
		expect(results.map((row) => row.name)).toEqual(
			CHECKS.map((check) => check.name).sort(),
		);
	});

	it("languages_not_built counts a library that chose a language this code does not build", async () => {
		const languages = CHECKS.find(
			(check) => check.name === "languages_not_built",
		)!;
		const set = (offered: string, opensIn: string) =>
			env.DB.prepare(
				"UPDATE communities SET languages_offered = ?, language_default = ?",
			)
				.bind(offered, opensIn)
				.run();
		try {
			expect(languages.severity).toBe("warn");
			expect(await languages.count(env, at())).toBe(0);
			await set("he", "he");
			expect(await languages.count(env, at())).toBe(0);
			// One it offers is not built: its members are quietly offered fewer.
			await set("en,xx", "en");
			expect(await languages.count(env, at())).toBe(1);
			// It opens in one that is not built.
			await set("en", "xx");
			expect(await languages.count(env, at())).toBe(1);
			// It opens in one it does not offer.
			await set("en", "he");
			expect(await languages.count(env, at())).toBe(1);
		} finally {
			await set("en,he", "en");
		}
	});

	it("tag_label_missing counts a tag or a group whose labels are gone, empty or out of step", async () => {
		const check = CHECKS.find((one) => one.name === "tag_label_missing")!;
		expect(check.severity).toBe("warn");
		expect(await check.count(env, at())).toBe(0);
		const tag = (labels: string | null) =>
			env.DB.prepare("UPDATE tags SET labels = ? WHERE slug = 'genre:poetry'")
				.bind(labels)
				.run();
		const row = await env.DB.prepare(
			"SELECT labels, label_en FROM tags WHERE slug = 'genre:poetry'",
		).first<{ labels: string; label_en: string }>();
		for (const broken of [
			null,
			"not json",
			"{}",
			'"abc"',
			'["abc"]',
			'{"en":""}',
			'{"en":7}',
			// The old column says one thing and the labels another.
			JSON.stringify({ en: `${row!.label_en} once` }),
		]) {
			await tag(broken);
			expect(await check.count(env, at()), String(broken)).toBe(1);
		}
		// A label in one language only is a whole tag.
		await env.DB.prepare(
			`UPDATE tags SET labels = '{"he":"שירה"}', label_en = 'שירה', label_he = 'שירה' WHERE slug = 'genre:poetry'`,
		).run();
		expect(await check.count(env, at())).toBe(0);
		await env.DB.prepare(
			"UPDATE tag_namespaces SET labels = '{}' WHERE id = 'genre'",
		).run();
		expect(await check.count(env, at())).toBe(1);
	});

	it("alert when sign-in emails fail, once per check", async () => {
		const errors = vi.spyOn(console, "error").mockImplementation(() => {});
		await tally(env, "sign_in_mail_failed");
		expect(await failing()).toEqual(["sign_in_mail_failing"]);
		expect(errors.mock.calls.map((call) => call[0])).toEqual([
			"check.failed sign_in_mail_failing",
		]);
	});

	it("say threads_past_purge is broken, not passing, when convo does not answer", async () => {
		const errors = vi.spyOn(console, "error").mockImplementation(() => {});
		const silent = {
			...env,
			CONVO: { checks: () => Promise.reject(new Error("convo is down")) },
		} as unknown as typeof env;
		const results = await runChecks(silent, at());
		expect(results.map((check) => check.name)).not.toContain(
			"threads_past_purge",
		);
		expect(errors.mock.calls.map((call) => call[0])).toEqual([
			"check.broken threads_past_purge",
		]);
	});

	it("say an email is stuck only on the second run in a row", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		await env.DB.prepare(
			`INSERT INTO pending_emails (id, member_id, message, created_at, send_after)
			 VALUES ('stuck', ?, '{}', 1, ?)`,
		)
			.bind(SAM, at() - 3600)
			.run();
		expect(await failing()).toEqual([]);
		expect(await failing()).toEqual(["emails_stuck"]);
	});

	it("find a copy on loan with no loan", async () => {
		vi.spyOn(console, "warn").mockImplementation(() => {});
		await env.DB.prepare(
			"UPDATE copies SET state = 'on_loan', holder_id = ? WHERE id = ?",
		)
			.bind(SAM, COPY_A)
			.run();
		expect(await failing()).toEqual(["copy_loan_mismatch"]);
		const row = await env.DB.prepare(
			"SELECT value, failing_since FROM check_results WHERE name = 'copy_loan_mismatch'",
		).first<{ value: number; failing_since: number }>();
		expect(row?.value).toBe(1);
		expect(row?.failing_since).toBeGreaterThan(0);
	});

	it("find a loan agreed two weeks ago with no handover", async () => {
		vi.spyOn(console, "warn").mockImplementation(() => {});
		await env.DB.prepare(
			`INSERT INTO loans (id, copy_id, borrower_id, lender_id, community_id, status, requested_at, decided_at)
			 VALUES ('old', ?, ?, ?, '01J0COMMUNITY0000000FINCH', 'accepted', 1, ?)`,
		)
			.bind(COPY_A, SAM, DANA, at() - 15 * 86_400)
			.run();
		expect(await failing()).toEqual(["loan_no_handoff"]);
	});

	it("alert when last night's snapshot is missing", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		await env.BACKUPS!.delete(today());
		// Before 04:00 UTC, yesterday's would do; take noon to be sure.
		const noon = new Date();
		noon.setUTCHours(12, 0, 0, 0);
		expect(await failing(Math.floor(noon.getTime() / 1000))).toEqual([
			"backup_missing",
		]);
	});

	it("count a snapshot taken on demand as that day's", async () => {
		await env.BACKUPS!.delete(today());
		const noon = new Date();
		noon.setUTCHours(12, 0, 0, 0);
		const key = `d1/${noon.toISOString().replace(/[:.]/g, "-")}.sql`;
		await env.BACKUPS!.put(key, "-- on demand");
		try {
			expect(await failing(Math.floor(noon.getTime() / 1000))).toEqual([]);
		} finally {
			await env.BACKUPS!.delete(key);
		}
	});

	it("tell a cover on another site from one of ours, however long our address", async () => {
		vi.spyOn(console, "warn").mockImplementation(() => {});
		const ours =
			"https://images.a-library-with-a-long-name.community-distributed-library.com";
		const old = at() - 3 * 86_400;
		await env.DB.batch([
			env.DB.prepare(
				`INSERT INTO editions (id, work_id, title, search_key, cover_url, created_at) VALUES
				 ('ours', '01J0WRK0000000000000000ZZ0', 'Oz', 'oz', ?1, ?3),
				 ('theirs', '01J0WRK0000000000000000ZZ0', 'Oz', 'oz', ?2, ?3)`,
			).bind(`${ours}/covers/1.jpg`, "https://covers.ok/b/1.jpg", old),
		]);
		const check = CHECKS.find((one) => one.name === "covers_external")!;
		expect(await check.count({ ...env, COVERS_PUBLIC_URL: ours }, at())).toBe(
			1,
		);
	});

	describe("gifts", () => {
		const check = (name: string) => CHECKS.find((one) => one.name === name)!;
		const DAY = 86_400;
		const open = async (id: string, startedAt: number, give: number) => {
			await env.DB.prepare(
				`INSERT INTO loans (id, copy_id, borrower_id, lender_id, community_id, status, requested_at, started_at, give)
				 VALUES (?, ?, ?, ?, '01J0COMMUNITY0000000FINCH', 'active', 1, ?, ?)`,
			)
				.bind(id, COPY_A, SAM, DANA, startedAt, give)
				.run();
		};
		afterEach(async () => {
			await env.DB.prepare("DELETE FROM loans WHERE id LIKE 'gift-%'").run();
			await env.DB.prepare(
				"UPDATE copies SET paused_until = NULL, state = 'shelved' WHERE id = ?",
			)
				.bind(COPY_A)
				.run();
		});

		it("gift_unfinished counts a gift still open after two days, and nothing else", async () => {
			const now = at();
			const gift = check("gift_unfinished");
			expect(gift.severity).toBe("critical");
			expect(await gift.count(env, now)).toBe(0);
			await open("gift-recent", now - DAY, 1);
			expect(await gift.count(env, now)).toBe(0);
			await env.DB.prepare("DELETE FROM loans WHERE id = 'gift-recent'").run();
			// An ordinary loan out for weeks is not a gift.
			await open("gift-ordinary", now - 20 * DAY, 0);
			expect(await gift.count(env, now)).toBe(0);
			await env.DB.prepare(
				"DELETE FROM loans WHERE id = 'gift-ordinary'",
			).run();
			await open("gift-stuck", now - 3 * DAY, 1);
			expect(await gift.count(env, now)).toBe(1);
		});

		it("gift_unfinished uses its index", async () => {
			const { results } = await env.DB.prepare(
				"EXPLAIN QUERY PLAN SELECT COUNT(*) AS n FROM loans WHERE status = 'active' AND give = 1 AND started_at < ?",
			)
				.bind(at())
				.all<{ detail: string }>();
			expect(results.map((row) => row.detail).join(" ")).toContain(
				"loans_give_active",
			);
		});

		it("gift_not_back counts a copy two days past its date, and nothing else", async () => {
			const now = at();
			const back = check("gift_not_back");
			expect(back.severity).toBe("warn");
			expect(await back.count(env, now)).toBe(0);
			const pause = (until: number | null, state = "shelved") =>
				env.DB.prepare(
					"UPDATE copies SET paused_until = ?, state = ? WHERE id = ?",
				)
					.bind(until, state, COPY_A)
					.run();
			await pause(now + DAY);
			expect(await back.count(env, now)).toBe(0);
			await pause(now - DAY);
			expect(await back.count(env, now)).toBe(0);
			await pause(now - 3 * DAY, "retired");
			expect(await back.count(env, now)).toBe(0);
			await pause(now - 3 * DAY);
			expect(await back.count(env, now)).toBe(1);
		});

		it("gift_not_back uses its index", async () => {
			const { results } = await env.DB.prepare(
				"EXPLAIN QUERY PLAN SELECT COUNT(*) AS n FROM copies WHERE paused_until IS NOT NULL AND paused_until < ? AND state != 'retired'",
			)
				.bind(at())
				.all<{ detail: string }>();
			expect(results.map((row) => row.detail).join(" ")).toContain(
				"copies_paused_until",
			);
		});
	});
});
