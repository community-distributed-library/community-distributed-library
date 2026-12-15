// Which shared Workers a deploy takes. The project's own front page is one
// of them, and nobody else's library needs it: it goes only to an operator
// whose manifest gives it an address.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SHARED_SERVICES, root, sharedReady } from "../libraries.mjs";

const names = (data, only = []) =>
	SHARED_SERVICES.filter((service) => sharedReady(data, service, only)).map(
		(service) => service.name,
	);

test("a manifest without the front page deploys no front page", () => {
	assert.deepEqual(names({ shared: {} }), ["metadata", "reports"]);
	assert.deepEqual(names({}), ["metadata", "reports"]);
});

test("the front page goes once the manifest gives it an address", () => {
	assert.deepEqual(names({ shared: { landing: { host: "example.org" } } }), [
		"metadata",
		"reports",
		"landing",
	]);
});

test("the operator's MCP goes once its database is set up", () => {
	const data = { shared: { ops: { databaseId: "0" } } };
	assert.deepEqual(names(data), ["metadata", "reports", "ops"]);
});

test("an optional Worker goes when it is named", () => {
	assert.ok(names({}, ["landing"]).includes("landing"));
});

test("the example manifest and the guide set up no front page", () => {
	const example = JSON.parse(
		readFileSync(`${root}/libraries.example.json`, "utf8"),
	);
	assert.equal(example.shared.landing, undefined);
	assert.deepEqual(names(example), ["metadata", "reports"]);
	const guide = readFileSync(`${root}/docs/self-hosting.md`, "utf8");
	assert.doesNotMatch(guide.match(/npm run deploy -- shared .*/)[0], /landing/);
});
