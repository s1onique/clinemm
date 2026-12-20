# ACT-CLINEMM-CHP-04-B — periodic invocation, schedule and handoff

## Local manual invocation (canonical)
Read-only detection (safe any time; never writes canonical files):
```
bun factory/scripts/harness-parity/maintain-comparison.ts --mode detect \
  --root . --opencode-repo /private/tmp/chp-opencode-stable \
  --summary-out /tmp/chp04b-drift-summary.txt \
  --out /tmp/chp04b-drift-report.json \
  --run-log /tmp/chp04b-run-log.json
```
Optional metadata observation (documented permitted endpoint; the tool never calls it):
```
# operator retrieves metadata out of band, e.g. from
# https://api.github.com/repos/anomalyco/opencode/releases?per_page=10
# writes { retrieval_time, source, tag, commit, tree, prerelease, draft }
bun factory/scripts/harness-parity/maintain-comparison.ts --mode detect \
  --release-observation /tmp/opencode-release-observation.json ...
```
Staging (private, ACT-owned, no canonical write):
```
bun factory/scripts/harness-parity/maintain-comparison.ts --mode stage \
  --root . --candidate-commit <committed-oid> \
  --stage-root .factory/tmp/ACT-CLINEMM-CHP-04-B/stage-<oid> \
  --review <review-receipt.json> --content-reviewed <reviewed-paths.json>
```
Publication (explicit operator authorization; one local Git commit):
```
bun factory/scripts/harness-parity/maintain-comparison.ts --mode publish \
  --root . --stage-root <same-stage-root> --review <same-receipt.json> \
  --authorize-publish
```
States: NO_CHANGE | DRIFT_REVIEW_REQUIRED | CANDIDATE_VALIDATED | ACCEPTED | BLOCKED.
A validated candidate is not an accepted epoch. Without `--authorize-publish` the gate reports
`NOT_PUBLISHED` and leaves the accepted Git subject unchanged.

## Workflow definition committed locally
`.github/workflows/harness-parity-drift.yml`:
- triggers: `schedule: { cron: "37 7 * * 1" }` (weekly, Monday 07:37 UTC) + `workflow_dispatch`.
- permissions: `contents: read` only; timeout 15 minutes; no secrets; no write; no publication.
- runs `bun test factory/scripts/harness-parity/` then `--mode detect` writing only into
  `${{ runner.temp }}` and uploads the report as a build artifact (transport only).
- existing repo-standard actions only (`actions/checkout@v4`, `oven-sh/setup-bun@v2`,
  `actions/upload-artifact@v4`); no new third-party action.
- Suggestion: run manually on a significant milestone (a release or a major architecture change).

## Activation status (honest)
The workflow definition is COMMITTED LOCALLY ONLY. It was NOT pushed, NOT enabled and NO hosted
job was created. A scheduled workflow observes the default-branch version, so a locally committed
definition is NOT proof of hosted activation. Activation requires an operator push and any
separate readiness decision.

## Runner / metadata limitations (honest)
- The hosted runner cannot reach the local bare OpenCode object custody
  `/private/tmp/chp-opencode-stable`; a hosted run therefore reports METADATA_UNAVAILABLE for the
  OpenCode side (freshness UNKNOWN) and still performs local ClineMM drift accounting, which is
  a first-class offline mode. No upstream fetch or credential access is performed by the workflow.
- The workflow has no publication capability by construction (read-only; detect mode only).
- No new epoch is implied by a weekly run; an unchanged upstream or unavailable metadata source
  causes no work and no false freshness.

## Handoff / exact reopen for stable-side advancement
OpenCode stable-side staging/advancement is not implemented in this ACT: the incumbent
`advance-comparison-snapshot.ts` accepts only `--clinemm-repo` and there is no concrete tested
local OpenCode candidate. Exact reopen: "a locally custody-verified newer OpenCode stable
candidate (tag + commit + tree in approved object custody) plus an OpenCode-side advance path in
the snapshot helper; until then NEW_STABLE_OBSERVED remains pending with an acquisition
requirement."
