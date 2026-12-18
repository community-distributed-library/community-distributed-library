#!/usr/bin/env bash
# What is live: the commit a target (staging, production) is running.
#
#   live.sh get <target>   prints the commit, or nothing when none is recorded
#   live.sh set <target>   records $SHA as live
#
# The record is a GitHub deployment in the environment released-<target>,
# made only after a release has deployed and answered; the newest one is
# what is live. It is not a tag: the workflow's token may not move a tag over
# commits that change a workflow file, and a release that carried one could
# never be recorded.
#
# The tags deployed/<target> are what the record used to be. `get` still
# reads one when there is no record yet, and nothing moves them any more.
#
# Needs GH_TOKEN, with deployments: read to get and deployments: write to set.
set -euo pipefail

action="$1"
target="$2"
repository="repos/$GITHUB_REPOSITORY"

case "$action" in
get)
	sha="$(gh api "$repository/deployments?environment=released-$target&per_page=1" --jq '.[0].sha // empty')"
	if [ -z "$sha" ]; then
		sha="$(gh api "$repository/git/ref/tags/deployed/$target" --jq .object.sha 2> /dev/null || true)"
	fi
	echo "$sha"
	;;
set)
	id="$(jq -n --arg ref "$SHA" --arg environment "released-$target" \
		'{ref: $ref, environment: $environment, auto_merge: false, required_contexts: [], description: "Deployed, and it answers"}' |
		gh api "$repository/deployments" --input - --jq .id)"
	gh api "$repository/deployments/$id/statuses" -f state=success > /dev/null
	;;
*)
	echo "Usage: live.sh <get|set> <target>" >&2
	exit 2
	;;
esac
