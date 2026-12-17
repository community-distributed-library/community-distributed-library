#!/usr/bin/env bash
# Writes the manifest from the CDL_MANIFEST secret, masks every slug and host
# in it (the repository's Action logs are public), and exports CDL_LIBRARIES
# for the steps after it, with STAGING and STAGING_HOST when CDL_STAGING names
# the staging library.
set -euo pipefail

if [ -z "${CDL_MANIFEST:-}" ]; then
	echo "::error::The CDL_MANIFEST secret is not set on this environment."
	exit 1
fi

path="$RUNNER_TEMP/libraries.json"
umask 077
printf '%s' "$CDL_MANIFEST" > "$path"

node - "$path" <<'EOF'
const data = JSON.parse(require("node:fs").readFileSync(process.argv[2], "utf8"));
const secret = new Set();
const add = (value) => typeof value === "string" && value.length > 2 && secret.add(value);
for (const lib of data.libraries ?? []) {
	add(lib.slug);
	add(lib.host);
	add(lib.address);
	add(lib.fromName);
	if (lib.host) add(`mcp.${lib.host}`);
	add(lib.oauthKv);
	add(lib.backups);
	for (const id of Object.values(lib.databases ?? {})) add(id);
}
for (const part of Object.values(data.shared ?? {})) {
	add(part?.host);
	add(part?.zone);
	add(part?.databaseId);
}
add(data.accountId);
add(data.owner?.email);
add(data.owner?.name);
for (const value of secret) console.log(`::add-mask::${value}`);
EOF

echo "CDL_LIBRARIES=$path" >> "$GITHUB_ENV"

# The staging library is the one CDL_STAGING names, never a guess: its
# database is copied to this machine, and only test accounts may be.
slug="${CDL_STAGING:-}"
if [ -z "$slug" ]; then exit 0; fi
host="$(node -e '
const d = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
const lib = d.libraries.find((l) => l.slug === process.argv[2]);
if (!lib) { console.error("The staging library is not in the manifest."); process.exit(1); }
console.log(lib.host);
' "$path" "$slug")"

{
	echo "STAGING=$slug"
	echo "STAGING_HOST=$host"
} >> "$GITHUB_ENV"
