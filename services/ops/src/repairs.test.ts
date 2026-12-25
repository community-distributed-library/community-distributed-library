import { beforeEach, describe, expect, it } from "vitest";
import { database } from "../test/d1";
import type { Env } from "./env";
import {
	begin,
	byId,
	byKey,
	byPull,
	isOn,
	move,
	proposed,
	restart,
	turn,
} from "./repairs";

let e: Env;
beforeEach(() => {
	e = { DB: database() } as Env;
});

describe("repairs", () => {
	it("is off until it is turned on", async () => {
		expect(await isOn(e)).toBe(false);
		await turn(e, true);
		expect(await isOn(e)).toBe(true);
		await turn(e, false);
		expect(await isOn(e)).toBe(false);
	});
	it("repairs one failure once", async () => {
		const first = await begin(e, { key: "k1", issue: 7, alert: "a1" }, 100);
		expect(first).toMatchObject({ state: "fired", issue: 7, fired_at: 100 });
		expect(first!.id).toMatch(/^[0-9a-f-]{36}$/);
		expect(
			await begin(e, { key: "k1", issue: 9, alert: "a2" }, 200),
		).toBeNull();
		expect((await byKey(e, "k1"))!.issue).toBe(7);
	});
	it("starts afresh when the owner fires by hand", async () => {
		const first = await begin(e, { key: "k1", issue: 7, alert: "a1" }, 100);
		const again = await restart(e, { key: "k1", issue: 9, alert: "a2" }, 200);
		expect(again.id).not.toBe(first!.id);
		expect(await byId(e, first!.id)).toBeNull();
		expect(again).toMatchObject({ issue: 9, state: "fired" });
	});
	it("clears what the earlier repair kept when the owner fires by hand", async () => {
		const first = (await begin(e, { key: "k1", issue: 7, alert: "a1" }, 100))!;
		await move(
			e,
			first.id,
			["fired"],
			"proposed",
			{ session: "s1", pull: 12, reason: "r" },
			110,
		);
		await e.DB.prepare("UPDATE repairs SET merged_sha = 'abc' WHERE id = ?")
			.bind(first.id)
			.run();
		const again = await restart(e, { key: "k1", issue: 9, alert: "a2" }, 200);
		expect(again).toMatchObject({
			state: "fired",
			reason: "by_hand",
			session: null,
			pull: null,
			merged_sha: null,
			fired_at: 200,
			changed_at: 200,
		});
		expect(
			(await e.DB.prepare("SELECT COUNT(*) AS n FROM repairs").first<{
				n: number;
			}>())!.n,
		).toBe(1);
	});
	it("moves only from a state it was told to expect", async () => {
		const { id } = (await begin(e, { key: "k1", issue: 7, alert: "a1" }, 100))!;
		expect(await move(e, id, ["proposed"], "merged", {}, 150)).toBe(false);
		expect(await move(e, id, ["fired"], "proposed", { pull: 12 }, 150)).toBe(
			true,
		);
		expect(await byId(e, id)).toMatchObject({
			state: "proposed",
			pull: 12,
			changed_at: 150,
		});
	});
	it("keeps what an earlier move set", async () => {
		const { id } = (await begin(e, { key: "k1", issue: 7, alert: "a1" }, 100))!;
		await move(e, id, ["fired"], "waiting", { session: "s1" }, 110);
		await move(e, id, ["waiting"], "stopped", { reason: "starved" }, 120);
		expect(await byId(e, id)).toMatchObject({
			session: "s1",
			reason: "starved",
			state: "stopped",
		});
	});
	it("answers null for what it does not hold", async () => {
		expect(await byId(e, "nope")).toBeNull();
		expect(await byKey(e, "nope")).toBeNull();
	});
});

describe("finding repairs for a pull request", () => {
	it("finds the repair of a pull request, and none for another", async () => {
		const row = (await begin(e, { key: "k1", issue: 7, alert: "a1" }, 100))!;
		await move(e, row.id, ["fired"], "proposed", { pull: 12 }, 110);
		expect((await byPull(e, 12))!.id).toBe(row.id);
		expect(await byPull(e, 13)).toBeNull();
	});
	it("lists the proposed repairs only, oldest first", async () => {
		const one = (await begin(e, { key: "k1", issue: 7, alert: "a1" }, 100))!;
		const two = (await begin(e, { key: "k2", issue: 8, alert: "a2" }, 90))!;
		const three = (await begin(e, { key: "k3", issue: 9, alert: "a3" }, 95))!;
		await begin(e, { key: "k4", issue: 10, alert: "a4" }, 80);
		await move(e, one.id, ["fired"], "proposed", { pull: 12 }, 110);
		await move(e, two.id, ["fired"], "proposed", { pull: 13 }, 110);
		await move(e, three.id, ["fired"], "proposed", { pull: 14 }, 110);
		await move(e, three.id, ["proposed"], "waiting", { reason: "r" }, 120);
		expect((await proposed(e)).map((row) => row.id)).toEqual([two.id, one.id]);
	});
});
