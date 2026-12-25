import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { SERVICES, SHARED_SERVICES, root } from "../libraries.mjs";

/**
 * What two parts of the project must agree on with no import between them:
 * a list in a document and the code it describes, a name written in two
 * Workers. Each test here is the only thing holding one such pair together.
 * docs/architecture.md ("Links nothing checks") lists the pairs that have no
 * test at all.
 */
const read = (...path) => readFileSync(join(root, ...path), "utf8");
const folders = (...path) =>
	readdirSync(join(root, ...path), { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => entry.name);

describe("every Worker in the code", () => {
	test("is one the deploy knows", () => {
		const known = [...SERVICES, ...SHARED_SERVICES].map((one) => one.dir);
		const found = ["services", "apps"].flatMap((group) =>
			folders(group)
				.filter((name) => existsSync(join(root, group, name, "wrangler.jsonc")))
				.map((name) => `${group}/${name}`),
		);
		assert.deepEqual(found.sort(), known.sort());
	});
});

describe("core's schedule", () => {
	test("in its config is the one its code acts on", () => {
		const configured = [
			...read("services/core/wrangler.jsonc")
				.match(/"crons":\s*\[([^\]]+)\]/)[1]
				.matchAll(/"([^"]+)"/g),
		].map((match) => match[1]);
		const acted = [
			...read("services/core/src/index.ts").matchAll(
				/event\.cron [!=]== "([^"]+)"/g,
			),
		].map((match) => match[1]);
		assert.deepEqual([...new Set(acted)].sort(), configured.sort());
	});
});

describe("the tables that record scheduled jobs", () => {
	test("are the same in every Worker that keeps them", () => {
		// One piece of code writes them all: runJob in packages/contracts.
		const [core, ...others] = [
			"services/core/migrations/0013_job_runs.sql",
			"services/convo/migrations/0002_job_runs.sql",
			"services/ops/migrations/0002_job_runs.sql",
		].map((file) => read(file));
		for (const other of others) assert.equal(other, core);
	});
});

describe("a webhook's headers", () => {
	const sent = [
		...read("services/core/src/events.ts").matchAll(/"(x-cdl-[a-z-]+)":/g),
	].map((match) => match[1]);

	test("are found in core", () => assert.ok(sent.length >= 3));

	for (const page of [
		"apps/web/app/connect/page.tsx",
		"apps/landing/site/developers.html",
	])
		test(`are each described in ${page}`, () => {
			const text = read(page);
			assert.deepEqual(
				sent.filter((header) => !text.includes(header)),
				[],
			);
		});
});

describe("the checks", () => {
	const names = [
		...read("packages/contracts/src/checks.ts").matchAll(
			/^\t([a-z_]+): "docs\/runbooks\//gm,
		),
	].map((match) => match[1]);

	test("are found in contracts", () => assert.ok(names.length >= 17));

	test("are each in the record of expectations", () => {
		const record = read("docs/expectations.md");
		assert.deepEqual(
			names.filter((name) => !record.includes(`| \`${name}\``)),
			[],
		);
	});
});

describe("the operator skills", () => {
	for (const file of [".claude/README.md", "AGENTS.md"])
		test(`each have a row in the table of ${file}`, () => {
			const rows = read(file)
				.split("\n")
				.filter((line) => line.startsWith("|"));
			assert.deepEqual(
				folders(".claude", "skills").filter(
					(skill) => !rows.some((row) => row.includes(`\`${skill}\``)),
				),
				[],
			);
		});

	// AGENTS.md: a skill gives the person the line that gets the code, and
	// never gets it itself. open-a-library holds that line; the others send
	// the reader there, in the same words.
	test("find the libraries' folder the same way, and never fetch code", () => {
		const step = (skill) => {
			const words = read(".claude", "skills", skill, "SKILL.md").replace(
				/\s+/g,
				" ",
			);
			const from = words.indexOf("If this folder has `scripts/libraries.mjs`");
			const to = words.indexOf("`.keys/` and `.env`.", from);
			return from < 0 || to < 0 ? "" : words.slice(from, to);
		};
		const others = folders(".claude", "skills").filter(
			(skill) => skill !== "open-a-library",
		);
		const first = step(others[0]);
		assert.match(first, /community-distributed-library-main/);
		assert.match(first, /ask them to download the code/);
		assert.deepEqual(
			others.filter((skill) => step(skill) !== first),
			[],
		);
	});
});

// README.md names every tool, for people choosing what to connect. Nothing
// builds that list from packages/tools, so this holds the two together.
describe("the assistant tools the README lists", () => {
	const readme = read("README.md").replace(/\s+/g, " ");
	const listed = (from, to) =>
		[
			...readme
				.slice(readme.indexOf(from), readme.indexOf(to))
				.matchAll(/`([a-z_]+)`/g),
		]
			.map((match) => match[1])
			.sort();
	const offered = (file) =>
		[
			...new Set(
				[
					...read("packages/tools/src", file).matchAll(
						/\btool\(\s*"([a-z_]+)"/g,
					),
				].map((match) => match[1]),
			),
		].sort();

	for (const [who, file, from, to] of [
		["every member", "member.ts", "Member tools:", "Moderators also get"],
		["a moderator", "moderator.ts", "Moderators also get", "Admins also get"],
		["an admin", "admin.ts", "Admins also get", "No tool can confirm"],
	])
		test(`are the ones ${who} gets`, () => {
			assert.ok(offered(file).length > 0);
			assert.deepEqual(listed(from, to), offered(file));
		});
});

describe("the scheduled jobs", () => {
	const source = read("services/core/src/jobs.ts");
	const schedule = source.slice(
		source.indexOf("export const SCHEDULE"),
		source.indexOf("};", source.indexOf("export const SCHEDULE")),
	);
	const jobs = [...schedule.matchAll(/^\t"?([a-z-]+)"?: /gm)].map(
		(match) => match[1],
	);

	test("are found in core", () => assert.ok(jobs.length >= 9));

	// A job that runs but has no place in SCHEDULE is never reported late.
	test("are the jobs core runs, each with how long it may go unrun", () => {
		const run = [
			...read("services/core/src/index.ts").matchAll(/\bjob\(\s*"([a-z-]+)"/g),
		].map((match) => match[1]);
		assert.deepEqual([...new Set(run)].sort(), [...jobs].sort());
	});

	// An admin's assistant asks for a job's runs by the name it reads there.
	test("are each named in the job_runs tool's description", () => {
		const tool = read("packages/tools/src/admin.ts");
		assert.deepEqual(
			jobs.filter((job) => !tool.includes(job)),
			[],
		);
	});

	test("are each in the timetable of docs/architecture.md", () => {
		const page = read("docs/architecture.md");
		const table = page.slice(
			page.indexOf("## Scheduled work"),
			page.indexOf("## When something is wrong"),
		);
		assert.deepEqual(
			jobs.filter((job) => !table.includes(`\`${job}\``)),
			[],
		);
	});
});

// The prompt a person pastes (docs/runbooks/README.md) and the one the ops
// MCP fills in (explain_alert) give the same steps.
describe("the fix prompt", () => {
	const steps = (text) => {
		const lines = text.split("\n");
		const from = lines.findIndex((line) => line.includes("1. Reproduce"));
		const to = lines.findIndex((line) => line.includes("Do not guess a fix."));
		return lines.slice(from, to + 1);
	};

	test("has the same steps in the runbooks and in the ops Worker", () => {
		const written = steps(read("docs/runbooks/README.md"));
		const coded = steps(read("services/ops/src/tools.ts")).map((line) =>
			line
				.trim()
				.replace(/^["`]|["`],$/g, "")
				.replace(/\\`/g, "`")
				.replace("${fields.slug}", "{{slug}}"),
		);
		assert.ok(written.length >= 8);
		assert.deepEqual(coded, written);
	});
});

describe("the Deploy workflow", () => {
	// A release job holds the keys to every library. A cache is shared with
	// runs that hold none, so what one of them saved must never be restored
	// into a release.
	test("restores no cache into a job that releases", () => {
		const workflow = read(".github/workflows/deploy.yml");
		assert.doesNotMatch(workflow, /^\s*cache:/m);
		assert.doesNotMatch(workflow, /actions\/cache/);
		const setups = workflow.match(/uses: actions\/setup-node@/g) ?? [];
		const off = workflow.match(/package-manager-cache: false/g) ?? [];
		assert.ok(setups.length > 0);
		assert.equal(off.length, setups.length);
	});
	// A run by hand starts on any branch. Nothing of that branch is fetched
	// before the run is known to be main's.
	test("refuses a run by hand from another branch before it checks out", () => {
		const plan = read(".github/workflows/deploy.yml").split("\n  plan:")[1];
		const refusal = plan.indexOf("Releases go from main");
		const checkout = plan.indexOf("actions/checkout@");
		assert.ok(refusal > 0 && checkout > 0);
		assert.ok(refusal < checkout);
	});
});

// Main requires the checks `check` and `review` by name. A job that is
// skipped counts as passed, so neither name may also belong to a job that
// can be skipped while the real one fails or never runs.
describe("the checks main requires", () => {
	const ci = read(".github/workflows/ci.yml");
	const fork = read(".github/workflows/ci-fork.yml");
	const review = read(".github/workflows/review.yml");
	test("CI runs once for a commit of this repository, with no skipped twin", () => {
		// No pull request event here: that run's jobs would be skipped for a
		// branch of this repository, and a skipped `check` passes for a red one.
		assert.match(ci, /^on:\n  push:\n  workflow_call:\n/m);
		assert.doesNotMatch(ci, /pull_request/);
		assert.match(ci, /^  check:\n/m);
		assert.doesNotMatch(ci, /^    if:/m);
	});
	test("a pull request from a fork runs the same CI under another name", () => {
		assert.match(fork, /^on:\n  pull_request:\n/m);
		assert.match(
			fork,
			/^  fork:\n    if: github\.event\.pull_request\.head\.repo\.full_name != github\.repository\n    uses: \.\/\.github\/workflows\/ci\.yml\n/m,
		);
		// The only job there: none of its own is named `check` or `review`.
		assert.deepEqual(
			fork.slice(fork.indexOf("\njobs:\n")).match(/^  [\w-]+:\n/gm),
			["  fork:\n"],
		);
	});
	test("the review fails when nothing was read", () => {
		const last = review.slice(review.lastIndexOf("      - name: "));
		assert.match(last, /^      - name: Fail when nothing was read\n/);
		assert.match(last, /if: always\(\)\n/);
		assert.match(last, /exit 1/);
		// It judges by the reader's own answer, as the comment does.
		assert.match(last, /steps\.claude\.outputs\.structured_output/);
	});
	test("no other workflow has a job of either name, and CI never passes by leave", () => {
		const folder = join(root, ".github", "workflows");
		for (const file of readdirSync(folder)) {
			const text = readFileSync(join(folder, file), "utf8");
			// A job's id, also one in quotes or with a comment after it.
			const jobs = [
				...text
					.slice(text.indexOf("\njobs:\n"))
					.matchAll(/^  ["']?([\w-]+)["']?:(?: |$)/gm),
			].map((found) => found[1]);
			assert.ok(jobs.length > 0, file);
			if (file !== "ci.yml") assert.ok(!jobs.includes("check"), file);
			if (file !== "review.yml") assert.ok(!jobs.includes("review"), file);
		}
		assert.doesNotMatch(ci, /continue-on-error/);
	});
	// A run that is asked for belongs to the commit of the branch it is asked
	// for on: main's, unless the pull request's branch is named.
	test("a review the Claude workflow asks for runs on the pull request's branch", () => {
		assert.match(
			read(".github/workflows/claude.yml"),
			/gh workflow run review\.yml .*--ref "\$BRANCH"/,
		);
	});
	// A pull request that changes a workflow runs its own copy of it, and so
	// can make either check pass. Main asks for a code owner's review, and
	// this file says whose: GitHub's whole folder, the file itself with it.
	test("GitHub's folder has an owner, whose review main asks for", () => {
		const owners = read(".github", "CODEOWNERS")
			.split("\n")
			.filter((line) => line.trim() && !line.startsWith("#"));
		assert.equal(owners.length, 1);
		assert.match(owners[0], /^\/\.github\/ @[\w-]+(\/[\w-]+)?$/);
		assert.match(
			read("docs/runbooks/repair.md"),
			/Require review from Code\s+Owners/,
		);
		// An approval that outlived a later push would cover a change nobody read.
		assert.match(
			read("docs/runbooks/repair.md"),
			/Dismiss\s+stale\s+pull\s+request\s+approvals/,
		);
	});
	test("the runbook names the two checks", () => {
		assert.match(
			read("docs/runbooks/repair.md"),
			/requires the checks `check` and `review`/,
		);
	});
});

describe("the Review workflow", () => {
	// The Claude workflow opens a pull request with the workflow's own token,
	// which starts no workflow, so it asks for the review by number. That run's
	// actor is GitHub Actions, and the review must not refuse it.
	test("accepts a run the Claude workflow asked for", () => {
		assert.match(
			read(".github/workflows/claude.yml"),
			/gh workflow run review\.yml/,
		);
		const allowed = read(".github/workflows/review.yml")
			.match(/allowed_bots: (.+)/)[1]
			.split(",")
			.map((name) => name.trim());
		assert.ok(allowed.includes("github-actions"));
	});
	// A repair's pull request is opened by the ops Worker's GitHub App, whose
	// name differs from one operator to the next: it comes from a variable,
	// and where none is set the list still holds only names that are bots.
	test("accepts the ops App's pull requests, named by a variable", () => {
		const allowed = read(".github/workflows/review.yml")
			.match(/allowed_bots: (.+)/)[1]
			.split(",")
			.map((name) => name.trim());
		assert.ok(allowed.includes("${{ vars.OPS_APP_SLUG || 'github-actions' }}"));
		assert.match(read("docs/runbooks/repair.md"), /`OPS_APP_SLUG`/);
	});
	// A reading that asks for a person is a pending status with fixed words,
	// and the ops Worker's gate knows it by those words.
	test("asks for a person in the words the merge gate reads", () => {
		const words = read("services/ops/src/gate.ts").match(
			/READ_BEFORE_MERGING = "([^"]+)"/,
		)[1];
		assert.ok(
			read(".github/workflows/review.yml").includes(
				`read) state=pending description="${words}"`,
			),
		);
	});
});
