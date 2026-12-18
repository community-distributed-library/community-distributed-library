#!/usr/bin/env bash
# Opens, or adds to, the issue that says a release failed, so that GitHub
# emails the repository's watchers.
#
#   release-failed.sh <staging|production> <outcome of rollback.sh>
#
# The repository is public, and so is the issue: it names commits and the
# run, never a library.
set -euo pipefail

target="$1"
outcome="${2:-}"
run="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID"

case "$outcome" in
back)
	state="The release that was live before is deployed again, and it answers. Nothing is urgent; the new commit is not live."
	;;
failed)
	state="**Urgent.** The release that was live before was deployed again and does not answer, or could not be deployed. $target may not be working."
	;;
migration)
	state="**Urgent.** This release changes a database, or what it changes could not be read, so the earlier release was not put back. $target may be running the new commit, in whole or in part, and may not be working."
	;;
nothing)
	state="**Urgent.** There was no earlier release to go back to, so nothing was put back. $target may not be working."
	;;
*)
	state="**Urgent.** The release was not put back, and it is not known why: see the run. $target may not be working."
	;;
esac

body="$(printf 'The release of %s to %s failed after it began to deploy.\n\n%s\n\nRunbook: docs/runbooks/release-failed.md\n\n%s' "$SHA" "$target" "$state" "$run")"

open="$(gh issue list --label release-failed --state open --json number --jq '.[0].number')"
if [ -n "$open" ]; then
	gh issue comment "$open" --body "$body"
else
	gh label create release-failed --color B60205 --description "A release failed after it began to deploy" 2> /dev/null || true
	gh issue create --title "A release failed" --label release-failed --body "$body"
fi
