# A release failed

**From:** the Deploy workflow (`.github/workflows/deploy.yml`), as a GitHub issue labelled
`release-failed`. A deploy step failed, or the libraries did not answer twice, a minute apart,
after it.

**Means:** a new release did not go out cleanly. What members see depends on the line in the issue:

| The issue says                                   | Members                                                 |
| ------------------------------------------------ | ------------------------------------------------------- |
| The earlier release is deployed again            | See the library as it was before. Nothing is urgent.    |
| The earlier release does not answer              | May not reach the library. Urgent.                      |
| The release changes a database; nothing put back | May be on the new release, in whole or in part. Urgent. |
| There was no earlier release                     | May not reach the library. Urgent.                      |
| It is not known why nothing was put back         | May not reach the library. Urgent. The run says more.   |

The newest deployment in the environment `released-staging` or `released-production` (the
repository's **Deployments** list) still names the last release that deployed and answered: the
workflow records one only after that.

## First look

- The run the issue links to: which step failed, and for which library. The repository is public,
  so the log masks every slug and host.
- `npm run probe` from your computer: which libraries answer now.
- `curl -sI https://<host>/ | grep -i server-timing`: the release each library is running.

## Safe now

- **The earlier release is back:** nothing to do for members. Find what failed, fix it on a
  branch, and let the next merge release.
- **A library does not answer:** follow [library-down.md](library-down.md). To put the last good
  release back by hand: `git checkout` the commit that deployment names, `npm ci`, then
  `npm run deploy -- shared` and `npm run deploy -- all`.
- **The release changes a database:** do not deploy older code before you have read the
  migration. If it only adds (a table, a column, an index), the earlier release works on it: put
  it back by hand as above. If it changes or removes something, fix forward: correct the code on a
  branch and release again. [restore.md](restore.md) is for data that was lost, not for this.

## Fix prompt notes

Add after step 1: "Start from the failed step in the run. A deploy step that failed is about the
release (a config, a binding, a migration that did not apply); a probe that failed after a clean
deploy is about the code. Do not release anything: say what failed and propose the change."

Close the issue when the next release has gone out.
