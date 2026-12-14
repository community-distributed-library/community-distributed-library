// The outside probe runs in a public repository: its log and the issue it
// opens are read by anyone, so in public it names no library.
import { test } from "node:test";
import assert from "node:assert/strict";
import { label, lines } from "../probe.mjs";

const problems = [
	{
		host: "our-street.example.org",
		url: "https://our-street.example.org/api/v1/health",
		said: "failing: email",
	},
	{
		host: "next-door.example.org",
		url: "https://mcp.next-door.example.org/.well-known/oauth-authorization-server",
		said: "answered 502",
	},
];

test("in public, a failure names the library by its label and never by its host", () => {
	const out = lines(problems, { hidden: true }).join("\n");
	assert.doesNotMatch(out, /our-street|next-door|example\.org/);
	assert.match(
		out,
		new RegExp(
			`library ${label("our-street.example.org")}: health: failing: email`,
		),
	);
	assert.match(
		out,
		new RegExp(
			`library ${label("next-door.example.org")}: assistant sign-in: answered 502`,
		),
	);
});

test("at home, a failure gives the full address and the label, so the two can be matched", () => {
	const out = lines(problems, { hidden: false }).join("\n");
	assert.match(
		out,
		/https:\/\/our-street\.example\.org\/api\/v1\/health: failing: email/,
	);
	assert.match(out, new RegExp(`\\[${label("our-street.example.org")}\\]`));
});

test("a label is short, stable, and differs between libraries", () => {
	assert.match(label("our-street.example.org"), /^[0-9a-f]{6}$/);
	assert.equal(
		label("our-street.example.org"),
		label("our-street.example.org"),
	);
	assert.notEqual(
		label("our-street.example.org"),
		label("next-door.example.org"),
	);
});
