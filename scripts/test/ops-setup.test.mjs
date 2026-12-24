// What scripts/ops.mjs hands the ops Worker: the routine's id, and a fixer's
// key that is never the operator's.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
	opsConfig,
	checkFixerKey,
	routineToken,
	webhookSecret,
	webhookNote,
} from "../libraries.mjs";

const setup = (ops) => {
	const config = {
		kv_namespaces: [{ binding: "OAUTH_KV" }],
		vars: {},
	};
	opsConfig(config, {
		libraries: [
			{
				slug: "our-street",
				host: "our-street.example.org",
				address: "library@our-street.example.org",
			},
		],
		owner: { email: "owner@example.org" },
		shared: { ops: { host: "ops.example.org", oauthKv: "kv", ...ops } },
	});
	return config.vars;
};

test("the routine's id reaches the Worker as ROUTINE_ID", () => {
	assert.equal(setup({ routine: "trig_1" }).ROUTINE_ID, "trig_1");
});

test("without a routine, ROUTINE_ID is empty", () => {
	assert.equal(setup({}).ROUTINE_ID, "");
});

test("the fixer's key may not be the operator's", () => {
	assert.throws(
		() => checkFixerKey("same", "same"),
		/The fixer's key must differ from the operator's key\./,
	);
	assert.doesNotThrow(() => checkFixerKey("one", "other"));
});

test("the routine's token is what the file holds, without its line ending", () => {
	assert.equal(routineToken("the-token\n"), "the-token");
});

test("an empty routine token file is refused, not set as a secret", () => {
	for (const text of ["", "\n", "  \t\n"])
		assert.throws(
			() => routineToken(text),
			/Put the routine's token in \.keys\/routine\.key\./,
		);
});

test("the webhook secret is what the file holds, without its line ending", () => {
	assert.equal(webhookSecret("the-secret\n"), "the-secret");
});

test("an empty webhook secret file is refused, not set as a secret", () => {
	for (const text of ["", "\n", "  \t\n"])
		assert.throws(
			() => webhookSecret(text),
			/The webhook secret in \.keys\/github-webhook\.key is empty\./,
		);
});

test("the line about the webhook names the file and a way to copy it unseen", () => {
	const note = webhookNote();
	assert.match(note, /\.keys\/github-webhook\.key/);
	assert.match(note, /pbcopy < \.keys\/github-webhook\.key/);
	assert.match(note, /Secret/);
});
