#!/usr/bin/env bash
# What is live: the commit a target (staging, production) is running.
#
#   live.sh get <target>   prints the commit, or nothing when none is recorded
#   live.sh set <target>   records $SHA as live
#
# The record is a GitHub deployment in the environment released-<target>,
# made only after a release has deployed and answered, and marked as a
# success; the newest one so marked is what is live. It is not a tag: the
# workflow's token may not move a tag over commits that change a workflow
# file, and a release that carried one could never be recorded.
#
# The tags deployed/<target> are what the record used to be. `get` still
# reads one when there is no record yet, and nothing moves them any more.
#
# `get` prints nothing only when it knows that nothing is recorded. When
# GitHub cannot be asked (an outage, a missing right), it fails, so that
# "could not ask" is never taken for "never released".
#
# Needs GH_TOKEN, with deployments: read to get and deployments: write to set.
set -euo pipefail

action="$1"
target="$2"
repository="repos/$GITHUB_REPOSITORY"

case "$action" in
get)
	# Newest first. One that was made and never marked (the second call of
	# `set` failed) is passed over.
	records="$(gh api "$repository/deployments?environment=released-$target&per_page=100" --jq '.[] | "\(.id) \(.sha)"')"
	while read -r id sha; do
		[ -n "$id" ] || continue
		state="$(gh api "$repository/deployments/$id/statuses?per_page=1" --jq '.[0].state // empty')"
		if [ "$state" = success ]; then
			echo "$sha"
			exit 0
		fi
	done <<< "$records"
	if sha="$(gh api "$repository/git/ref/tags/deployed/$target" --jq .object.sha 2>&1)"; then
		echo "$sha"
	elif ! grep -q 'HTTP 404' <<< "$sha"; then
		echo "$sha" >&2
		exit 1
	fi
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
