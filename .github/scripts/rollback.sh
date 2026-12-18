#!/usr/bin/env bash
# Puts back the release that was live before a failed one.
#
#   rollback.sh <staging|production>
#
# The release that was live is the commit .github/scripts/live.sh names: it
# is recorded only after a release has deployed and answered. This checks
# that commit out beside the failed one, and deploys it the way any release
# is deployed, then asks the libraries whether they work.
#
# It does not go back when the failed release carries a database change: the
# change may already be applied, and code from before it is not known to work
# on the database after it. A person decides then.
#
# Writes `outcome` to $GITHUB_OUTPUT:
#   back       the earlier release is deployed again and answers
#   failed     the earlier release was deployed again and does not answer,
#              or could not be deployed
#   migration  not tried: the failed release changes a database, or what it
#              changes could not be read
#   nothing    not tried: there is no earlier release to go back to
#
# Needs SHA (the failed release), GH_TOKEN (deployments: read),
# CLOUDFLARE_API_TOKEN, and what .github/scripts/manifest.sh exports.
set -uo pipefail

target="$1"
say() { echo "outcome=$1" >> "$GITHUB_OUTPUT"; }

here="$(cd "$(dirname "$0")" && pwd)"
if ! earlier="$(bash "$here/live.sh" get "$target")"; then
	# No outcome: the issue then says that it is not known why.
	echo "What was live could not be asked for, so nothing is put back."
	exit 0
fi
if [ -z "$earlier" ] || [ "$earlier" = "$SHA" ]; then
	echo "There is no earlier release of $target to go back to."
	say nothing
	exit 0
fi

# The checkout may hold the failed commit alone, so the earlier one is
# fetched, and the two are compared whole, file by file. When that cannot be
# done, a database change is not ruled out, and nothing is put back.
if ! git fetch -q --depth=1 origin "$earlier" ||
	! changed="$(git diff --name-only "$earlier" "$SHA")" ||
	grep -qE '^services/[^/]+/migrations/' <<< "$changed"; then
	echo "This release changes a database, so the earlier one is not put back by itself."
	say migration
	exit 0
fi

echo "Going back to $earlier."
previous="$RUNNER_TEMP/previous"
ask() {
	node scripts/probe.mjs && return 0
	sleep 60
	node scripts/probe.mjs
}
if git worktree add -q --detach "$previous" "$earlier" &&
	cd "$previous" &&
	npm ci &&
	npm run types; then
	if [ "$target" = staging ]; then
		npm run deploy -- "$STAGING" && CDL_LIBRARY_HOSTS="$STAGING_HOST" ask && say back && exit 0
	else
		npm run deploy -- shared && npm run deploy -- all && ask && say back && exit 0
	fi
fi
say failed
