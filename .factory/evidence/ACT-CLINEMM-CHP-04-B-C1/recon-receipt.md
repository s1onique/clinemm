# ACT-CLINEMM-CHP-04-B-C1 — W0 recon and custody receipt

## Repository custody (actual values)
- origin: `git@github.com:s1onique/clinemm.git` (expected s1onique/clinemm), branch `main`.
- `ENTRY_HEAD` = `2d3c2a0c296f1612dd134b412f9853717c6ec31e`, `ENTRY_TREE` = `d33b4d3e1ff26af310a2cf24c03f2b0d80cc8293`.
- Working tree at entry: clean. No active Git operation (no rebase/merge/cherry-pick state).
- Protected stashes preserved: `stash@{0}: On main: daf01-wip`, `stash@{1}: WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02`.
- Parent reported identity reconciliation (verified present locally, NOT assumed):
  - `bc4425f6dc3f611f87f75b630afd42993f3a14aa` (SUBJECT_HEAD) → tree `39de36f6240f568853237e34dea1f9651d903aad` — matches.
  - `ccbfe40233dbcbfe849b7ce33f0c360591aa3ed3` (FINAL_HEAD) → tree `aa2fc497e9c2eaab243d7d12fe5dc07eec9ce12a` — matches; is an ancestor of ENTRY_HEAD.
  - Independent work advanced past the parent: `ACT-CLINEMM-AA-02-...` (c22eb6759), `ACT-CLINEMM-TDP-01` (d3b526eab, 169c79000), `ACT-CLINEMM-TDP-01-C1` (2d3c2a0c2). No epoch advance was implied by that work.
- Parent evidence `.factory/evidence/ACT-CLINEMM-CHP-04-B/`: `shasum -a 256 -c SHA256SUMS` → all entries OK; predecessor bytes preserved (untouched).

## Accepted epoch (unchanged by this ACT)
- ClineMM: `2767b0f3797b2278df961dd3edd9eeefcbe8f62c` / tree `1709f3ccda1f3d06c13c1dfe2dce2ecab3a4b71a`, snapshot key `clinemm-2767b0f3797b2278df961dd3edd9eeefcbe8f62c`.
- OpenCode stable: `v2.6.6` `bd15a6c20e7fc1af357e209f5627f184e644c40c` / tree `2ecf21f6f88ff20ee383e342f582af77cd90c9a2` (snapshot `opencode-v2.6.6`); `opencode-dev` recorded separately (not pinned).
- Catalogue: 97 capabilities (1 UNQUALIFIED, 80 PARTIAL_OVERLAP, 8 CLINEMM_ONLY, 8 OPENCODE_ONLY); 22 coverage rows.
- Historical snapshots conserved: `clinemm`, `clinemm-current`, `clinemm-2767b0f...` plus both opencode snapshots.
- Local OpenCode stable custody present at `/private/tmp/chp-opencode-stable` (tag v2.6.6 → bd15a6c2...).

## Baseline test inventory (actual)
- `bun test factory/scripts/harness-parity/` at ENTRY: **56 pass / 0 fail / 204 expect() calls across 5 files**.
- `bun factory/scripts/harness-parity/validate.ts` at ENTRY: PASS (97 capabilities, 22 coverage rows, 0 failures).
- Local bun is 1.3.14 at `/opt/homebrew/bin/bun` (not on the default PATH; repository pins 1.4.2 for CI).

## Production seams inspected before choosing a repair
- `factory/scripts/harness-parity/maintain-comparison.ts` (2064 lines at ENTRY):
  - `commitCandidate()` built a temporary index, then `update-ref refs/heads/<branch> <commit> <parent>` (compare-and-swap) followed by `reset --hard <commit>`; a failure in the reset produced `BLOCKED` (WORKTREE_SYNC_FAILED) after the branch had already advanced. A preflight `git status --porcelain --untracked-files=no` did not make the subsequent hard reset safe against a concurrent actor.
  - `verifyReceiptBinding()` did not require a reviewer identity and treated a missing `candidate.snapshot_key` as acceptable.
  - `applyReviewToCatalogue()` made `disposition` optional, accepted an empty justification, overwrote duplicates (last-writer-wins), accepted invented discovery leads, and only attempted STALE handling through the incumbent validator.
  - `loadObservation()` read `target_commitish` as `commit`, and `evaluateRelease()` treated a same-name tag without a commit as `SAME_VERIFIED_STABLE`.
  - `emitResult()` wrote `--out/--summary-out/--run-log` without guarding accepted canonical destinations.
- `.github/workflows/harness-parity-drift.yml`: detect-only invocation with no release observation argument.
- Baseline RED probes were executed against this ENTRY seam before any correction (see the two RED witness JSON files).
