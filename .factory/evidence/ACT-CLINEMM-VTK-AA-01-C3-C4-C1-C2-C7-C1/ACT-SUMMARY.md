# ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C1 — canonical M19 admission (first executable checkpoint)

SCOPED selection `{PM-M19}` only. This is NOT the full AA target and authorizes no D2 claim.
Parent AA01 remains `D6 AUTO_APPROVAL_QUALIFICATION_INCOMPLETE`.

## Entry / reconciliation (W0)
- ENTRY_HEAD `0cf0c6af9bb004963d080a9f7e3c4af0dd898bb4` / ENTRY_TREE `00d22516239001556ec977a2af35ceb8fc335b81`
  (descendant of expected `e073cc36d`; only delta `apps/vscode/src/sdk/build-display-identity(.test).ts`, out of scope).
- Tracked tree clean; no git operation; protected `stash@{0}: SEP01-baseline-vscode` and two foreign prunable worktrees preserved.
- Reconcile anchor: `applyStateSnapshot` stale/equal `applyTurnState` block occurs exactly once; current original digest
  `15d860abed1e99bd152eb134685a659ff1dce02183e71b20721a7edc9eef8e73`, mutant `dc08baa8334255c7f69071024115a51a24ae2a38a657f425b68ea740e7271fff`
  (equal to the predecessor's historic digests).

## W1 — canonical registration and RED/GREEN boundary
- Commit `39eae7fe7a3649fdabeacd4378c907c680ac568d` / TREE `940f68d36c12604390eaa6ce26147734004d8078`.
- Roster: `PM-M19` with families `["M19"]`, designated `QP-3`, token `stale F1_M_pending: settled revision conserved`,
  plus RP-13 webview-paired adapter constants (`AA01C3C4_RP13_*`) and `webviewAdapter` spec discriminator.
- New `apps/vscode/webview-ui/vite.config.aa01-rp13-source.ts` composes the real `vite.config.ts` and emits the loader trace.
- Producer: registered-adapter validation, gitignored webview generated mirror, `runRp13HostPhase`, `runRp13ConsumerPhase`,
  `validateRp13ConsumerOut`, `validateRp13Trace`, run-level host phase invoked once before baseline.
- `tools/formal-verification/gate/vtk-qualify.ts`: RP-13 acceptance block inside `aa01VerifyProductionDetail`
  (host 12/12 zero-skip + RP08-1/RP08-2, frame/response sha self-consistency, subject/run binding, `rp13run1` refusal,
  per-phase config/suite/reducer digests recomputed from the frozen edit, immutable host digests, consumer-out `fresh_pair`
  identity, positive 5/5 zero-skip, mutant collateral classification vs baseline titles, 5 join rows byte-equal,
  loader trace inside the owned worktree, zero escapes).
- `vtk-qualify.test.ts`: 3 new RP-13 tests (scoped positive control; variant/report omission + designated pass/skip/unrelated
  failure; host drift / reducer / config / suite / run mismatch / omitted join with rehashed detail).
- First executable checkpoint: gate suite **128 pass / 0 fail** (125 incumbent + 3 new).

## W2 — harness causal fix and one genuine canonical producer run
- Run 1 (failed, preserved, non-qualifying): `52031b005f7a8059` under `w2-pm-m19-run1/` —
  the host phase in the detached worktree timed out 7/12 cases and produced no artifact.
- Causal fix commit `6b1a89129e09c78beda6edc6756509f8dbad6205` / TREE `259a532b86d318bb26fb5aee99de11c4222873d6`:
  the registered RP-13 host phase runs in the authoritative checkout with a `mkdtempSync` scratch; consumer phases stay in the
  owned detached worktree. This is the qualifying subject.
- Qualifying run `18fb202a8325de3f` (exit 0): `KILLED 1/1`, `FAMILIES=M19`, `SUBJECT_HEAD=6b1a8912…`, `SUBJECT_TREE=259a532b…`.
- Receipt SHA-256 `d2484a021580ce884283bcf34d30ea9afc885fc91735d7d07faa828a482f343d`;
  detail SHA-256 `cd4ae5def60f65f457cbedb51d93723389038f8f98935a000f040ec96f8db03d`.
- Fresh host artifact `pm-18fb202a8325de3f-rp13-host-artifact.json` SHA-256 `fb1f270b485e3dccc41d6f669269021ee2f0bf50a8a4debb80a7d66bdb2677f0`
  (identical in all three phases); host report 12/12 passed, zero skipped.
- Baseline and restore 5/5 zero-skip PASS; mutant exit 1, designated `QP-3` failed with
  `AssertionError: stale F1_M_pending: settled revision conserved: expected 8 to be 13`; `QP-2/QP-3/QP-4` classified as
  collateral (all real baseline cases).
- Host/consumer protobuf byte join verified for all phases (`RP13_JOIN` rows, 5 per phase, byte-equal);
  loader trace shows the owned-worktree reducer (`15d860ab` baseline/restore, `dc08baa8` mutant) and the committed consumer
  suite with zero escapes; `SOURCE_CONSERVED=15d860ab…`.
- Owned worktree and scratch removed; no authoritative-tree writes; tracked tree clean after the run.

### Canonical scoped replay (`w2-pm-m19-run2/replay-scoped-subset.ts`, `replay-scoped.log`)
- Lower-level `validateAa01GateReceipt` with invocation-supplied subject/tree/run `{PM-M19}` and canonicalised scoped markers
  (`MUTANT_IDS=PM-M19`, `MUTANTS_KILLED=1/1`, `MUTANT_FAMILIES=M19`): **ACCEPTED `d2484a021580ce884283bcf34d30ea9afc885fc91735d7d07faa828a482f343d`**.
- Negative `designated-pass-rehashed` (QP-3 rewritten to PASS, artifact + detail + receipt hashes recomputed):
  **REJECTED** `AA01_DETAIL_INTEGRITY` — `VARIANT PM-M19 raw report does not support a kill: CASE_STATUS(passed)`.
- Negative `host-bytes-rehashed` (one host response byte altered, wrapper hashes recomputed): **REJECTED** `AA01_RP13_ADAPTER` —
  `RP13_HOST artifact digest does not match the actual host artifact bytes`.
- Full AA required-coverage guard on the unscoped target: **FAIL-CLOSED** `AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY`.
  Scoped acceptance authorizes no D2.

## W3 — gates on the committed code
- Gate regression: `w3-gate-regression.log` — 128 pass / 0 fail.
- Repository hygiene: `w3-repository-hygiene.log` — PASS (20657 tracked paths, 0 ephemeral root fixtures).
- Extension lint (biome + proto): `w3-extension-lint.log` — exit 0.
- Extension typecheck: `w3-extension-typecheck.log` — exit 0.

## Disposition
- Registered target roster: PM-M19 present (1 of 22 production variants added; incumbent 22 formats preserved).
- Independent RP-13 map (`aa01c3c4c1.required-coverage.ts`): `RP-13-PUBLICATION-IDENTITY` → `KILLED_CONCRETE_MUTANT`,
  `variants: ["PM-M19"]`. Static map 19/19 established; local target C1-D1 reached.
- Full AA guard remains fail-closed on RP08/RP14 guards, RP03 exclusion, independent executed coverage, and the six SP join.

