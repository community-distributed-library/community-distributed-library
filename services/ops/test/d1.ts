/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { join } from "node:path";

const migrations = join(import.meta.dirname, "../migrations");

/** A fresh in-memory database with every migration applied, behind D1's calls. */
export function database(): D1Database {
	const sqlite = new DatabaseSync(":memory:");
	for (const file of readdirSync(migrations).sort()) {
		if (file.endsWith(".sql")) {
			sqlite.exec(readFileSync(join(migrations, file), "utf8"));
		}
	}
	const statement = (sql: string, values: unknown[] = []) => ({
		bind: (...next: unknown[]) => statement(sql, next),
		first: async () => {
			const row = sqlite.prepare(sql).get(...(values as SQLInputValue[]));
			return row === undefined ? null : { ...row };
		},
		all: async () => ({
			results: sqlite
				.prepare(sql)
				.all(...(values as SQLInputValue[]))
				.map((row: object) => ({ ...row })),
			success: true,
			meta: {},
		}),
		run: async () => {
			const { changes } = sqlite
				.prepare(sql)
				.run(...(values as SQLInputValue[]));
			return { success: true, results: [], meta: { changes: Number(changes) } };
		},
	});
	return {
		prepare: (sql: string) => statement(sql),
		batch: async (statements: { run(): Promise<unknown> }[]) => {
			const out = [];
			for (const one of statements) out.push(await one.run());
			return out;
		},
	} as unknown as D1Database;
}
