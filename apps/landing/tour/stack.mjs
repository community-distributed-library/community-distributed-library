// A clean local library for the tour's pictures: the same servers `npm run
// dev` starts, on the same ports, keeping their data in a folder of their own
// (.wrangler/tour) that is emptied first. The commands are the root
// package.json's own (db:migrate, dev:api, dev:mcp, dev:web, db:seed) with
// that folder swapped in, so a change to how the stack starts reaches here
// without an edit.
import { execSync, spawn } from "node:child_process";
import {
	mkdtempSync,
	openSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../../..", import.meta.url));
export const CORE = "http://localhost:8787";
export const WEB = "http://localhost:3000";

const DEV_STATE = ".wrangler/state";
const TOUR_STATE = ".wrangler/tour";
const scripts = JSON.parse(
	readFileSync(join(root, "package.json"), "utf8"),
).scripts;

/** A root script, keeping its data in the tour's folder. */
function own(name) {
	const script = scripts[name];
	if (!script?.includes(DEV_STATE))
		throw new Error(`package.json's ${name} no longer names ${DEV_STATE}`);
	return script.replaceAll(DEV_STATE, TOUR_STATE);
}

const env = {
	...process.env,
	// As scripts/dev.mjs: the servers find each other through one folder.
	CLOUDFLARE_DEV_REGISTRY_PATH: join(root, ".wrangler", "registry"),
};
const scratch = mkdtempSync(join(tmpdir(), "cdl-tour-"));

async function answers(url, seconds) {
	for (let i = 0; i < seconds; i++) {
		try {
			if ((await fetch(url)).ok) return true;
		} catch {
			// Not up yet.
		}
		await new Promise((resolve) => setTimeout(resolve, 1000));
	}
	return false;
}

/**
 * Run SQL on the tour library's database, as time passing or as its seed.
 * `service` is whose database: core's, or convo's for what was said on a
 * loan.
 */
export function sql(statements, service = "core") {
	const file = join(scratch, "statement.sql");
	writeFileSync(file, statements);
	const command = own("db:seed").replace(/--file \S+/, `--file ${file}`);
	if (!command.includes("cdl-core") || !command.includes("services/core/"))
		throw new Error("package.json's db:seed no longer names core's database");
	execSync(
		command
			.replace("cdl-core", `cdl-${service}`)
			.replace("services/core/", `services/${service}/`),
		{
			cwd: root,
			env,
			stdio: ["ignore", "ignore", "inherit"],
		},
	);
}

/**
 * Start the library, empty but for `seed`. Gives back how to stop it. Refuses
 * when a local stack is already up: the two would share ports.
 */
export async function start(seed) {
	if ((await answers(`${CORE}/health`, 1)) || (await answers(WEB, 1)))
		throw new Error(
			"A local library is already running. Stop `npm run dev` first: the tour starts a clean one on the same ports.",
		);
	rmSync(join(root, TOUR_STATE), { recursive: true, force: true });
	execSync(own("db:migrate"), { cwd: root, env, stdio: "ignore" });

	const log = openSync(join(scratch, "servers.log"), "a");
	const children = [];
	const serve = (command) =>
		children.push(
			spawn(command, {
				cwd: root,
				env,
				shell: true,
				detached: true,
				stdio: ["ignore", log, log],
			}),
		);
	const stop = () => {
		for (const child of children) {
			try {
				// The whole group: npm, wrangler and the runtime under them.
				process.kill(-child.pid, "SIGTERM");
			} catch {
				// Already gone.
			}
		}
	};
	process.on("exit", stop);
	process.on("SIGINT", () => process.exit(130));

	// One after the other, as scripts/dev.mjs does and for its reasons.
	serve(own("dev:api"));
	if (!(await answers(`${CORE}/health`, 120)))
		throw new Error(`The API did not start. See ${scratch}/servers.log`);
	serve(own("dev:mcp"));
	await answers("http://localhost:8788/", 60);
	serve(scripts["dev:web"]);
	if (!(await answers(`${WEB}/login`, 180)))
		throw new Error(`The web app did not start. See ${scratch}/servers.log`);

	sql(readFileSync(seed, "utf8"));
	return stop;
}
