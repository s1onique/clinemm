# ACT-CLINEMM-ALM-04-DETERMINISTIC-LEARN-TELEMETRY-AND-CORPUS-CANDIDATE-EXPORT-01

## Terminal disposition: **D2 — ALM04_BOUNDED_IMPLEMENTATION_OR_EXECUTABLE_QUALIFICATION_RESIDUAL**

Date: 2026-12-30
ENTRY HEAD: `3dd43fcf2e39810a79652b5d7dd3b24e048f2da0` (tree `19dbb86deca27ff2a57d342c5ca2bf976387c89a`)
Branch: `main`. Protected stashes `stash@{0}` / `stash@{1}` preserved.

### What was delivered and is source-qualified

- W1 (commit `4b1763a1d`): host-owned, observation-only Learn-mode corpus
  discovery telemetry. New module `apps/vscode/src/sdk/alm04.learn-corpus-telemetry.ts`
  (strict allowlist safe projection, fail-closed frozen-corpus verification,
  pure classifier MATCH / NEW_FACTS / DIVERGENCE / INCOMPARABLE, bounded 512-entry
  capture store with occurrence identity `scope+generation+occurrenceId`, disjoint
  partition reducer, review-only candidate artifact + confined atomic export,
  host-generated terminal Learn section), shipped read-only index
  `apps/vscode/src/sdk/alm04.learn-corpus-index.json`, capture hook in
  `SdkController.ts` (observation only, try/catch, no return value),
  terminal section attached in `sdk-session-event-coordinator.ts`
  `promoteCompletionAuthorityMarker`, and `ClineLearnCorpusReport` on the
  completion message type. RED proven first (`alm04.w0.host-learn-section.red.test.ts`
  failed on the real seam), then GREEN. 17 focused tests; ALM-03 regression
  conserved (11 files / 83 tests).
- W2 (commit `5a1a6517d`): additive bounded Dafny model
  `tools/formal-verification/verification/alm04.learn-corpus-telemetry.dfy`
  (sha256 `437c989828049f074827298be32b51aa9a74247b2531792d4fc0a62e721b9e92`),
  executable oracle `...oracle.dfy`
  (sha256 `7ff8c78b223b29e65518860e3ba9f147e454288c53227ffea626822f5e3dae36`) and
  16-mutant campaign `tools/formal-verification/verification/alm04.mutants.py`.
  dafny 4.11.0: `dafny verify` model **45 verified, 0 errors**; oracle **1 verified,
  0 errors**; separate `dafny audit` on both **0 findings**; 16/16 declared ALM-04
  semantic mutants KILLED by their intended obligations; baseline restored
  byte-identically (`437c9898…` unchanged before/after).
- W3 (commit `b74173fd8`): parent-owned correspondence runner
  `tools/formal-verification/verification/alm04.correspondence-run.ts`.
  D arm = freshly executed `dafny run --target:py` oracle; E arm = the real
  production `classifyLearnOccurrence`; V arm = independently declared expected
  relation; T arm = the alm04 w0+w1 suites. Result **CORRESPONDENT**: 9/9 vectors
  agree across D and E and match the declared expectation, mismatches 0, T-arm
  17/17 passed. Evidence in `w3/correspondence-report.json`.

### Frozen corpus

`.factory/evidence/ACT-CLINEMM-AA-05-34-…/w0/frozen-AA05-34-workload-ledger-108.json`
196249 bytes, sha256 `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad`,
schema `aa0531.workload-occurrence-ledger.v1`, 108 rows — unchanged at entry and
at this readback. No corpus write, no auto-import, no label repair.

### MISSING / FAILED PREMISES (why this is D2, not D1)

1. **W3 roster incomplete**: the D/E/V runner covers 9 of the Q01–Q22 keys
   (Q04, Q05, Q06, Q13×3, Q14×3). Q01–Q03, Q07–Q12 and Q15–Q22 have no D/E vector
   row (they are exercised only by the vitest suites).
2. **Independent discriminator controls not built**: no separate weakened-runtime
   controls (bypass mode filter, foreign occurrence substitution, counter
   partition change, artifact/receipt replacement, footer suppression, loosened
   safe projection, index absent, replay, writer failure).
3. **Canonical host gates not obtained**: `check-repository-hygiene.ts` and
   `bun run --cwd apps/vscode check-types` were NOT run for the qualifying
   subject; the ledger children `repository-hygiene` and `extension-typecheck`
   remain open.
4. **W4 seal not completed**: no immutable evidence manifest, no SHA256SUMS,
   no final HEAD/tree/status manifest, no ledger settlement of the root.
5. **LIVE_BEHAVIOR_NOT_OBSERVED**: no live extension-host/dogfood run; coverage
   in the production seam is honestly `OBSERVED_LOWER_BOUND` (the completion seam
   supplies no full-interval witness), never `COMPLETE`.

### Custody notes

- Local commits only; PUSH=NONE. No merge, no VSIX build/install, no GUI dogfood,
  no new testbed.
- ALM-03-C6 remains **D2** with its direct-argv residual; this ACT does not
  reinterpret it and performs no live qualification.
- This evidence-only commit advances HEAD; all load-bearing production/model bytes
  are unchanged from `b74173fd8`.
