# ACT-CLINEMM-STQ-01-C9 — W2 CORRESPONDENCE, CONNECTED WITNESSES AND THE PRESERVED C7 RED

ACT: `ACT-CLINEMM-STQ-01-C9-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-CLOSURE-01`
Subject: `QUALIFYING_HEAD = 14fbc4322a978728d0e4cc2e497871bbaf327371`,
tree `9461f7a8f42c6729db7e8765687aa8b1cdb62e24`, clean tree.
`PRODUCTION_DELTA = NONE`, `FORMAL_MODEL_DELTA = NONE`.

## 1. W2.1 — direct fresh-row binding (C8 residual, executed)

Route (from repository root, fresh C9 rows as the ACTUAL comparator input):

```
bun tools/formal-verification/verification/stq01c1.correspondence-check.ts \
    .factory/evidence/<ACT-C9>/rows/stq01c1.oracle-rows.c9.txt --receipt <c9-receipt.json>
bun tools/formal-verification/verification/stq01c3.correspondence-check.ts \
    .factory/evidence/<ACT-C9>/rows/stq01c3.oracle-rows.c9.txt --receipt <c9-receipt.json>
```

| Comparator | Observed summary |
| --- | --- |
| `stq01c1.correspondence-check.ts` | `ok: true`, `oracleSha256 = 76ffe98770b53bd4e0d68b862c6b90cee2b68775698a93fcd88c534d9822ee5f` (= the just-generated input file hash), `denominator 54 = expectedDenominator 54`, `mismatches 0`, `missingKeys []`, `duplicateKeys []`, `extraKeys []`, `oraclePartition == productionPartition == {incumbent 27, incumbent_hold 25, terminate 1, defer_to_drain 1}`, `negativeControlDetected: true` |
| `stq01c3.correspondence-check.ts` | `ok: true`, `oracleSha256 = 8a38fb97b4ff912645be938e58407c85acd4aed8b4bfca2a9ee96c67ab17bd42` (= the just-generated input file hash), `denominator 54`, `decisionCount 36`, `releaseCount 18`, `compared 21` (real production projection rows), `mismatches 0`, `invariants 0`, `partitionOk true`, `negativeControlDetected: true`, `margins [STQ01C3_DECISIONS=36, STQ01C3_RELEASES=18, STQ01C3_TOTAL=54]` |

Receipts persisted as `stq01c1.correspondence-receipt.c9.json` and
`stq01c3.correspondence-receipt.c9.json`, each carrying the bound
`oracleSha256` of the fresh input. No old row file was passed as fresh input.

Honest domain classification: the C1 denominator is the whole 54-row closed
domain; for C3 the 54 abstract rows are the abstract domain and only the
**21** real production projection rows are production correspondence — the
abstract-domain/invariant checks are reported separately and are NOT counted as
production rows.

## 2. W2.2 — byte-equality binding of every consumed row file

The C7 and C8 Vitest comparators read historical evidence paths by design. Each
fresh C9 stream was compared byte-for-byte (SHA-256) with the exact consumed
file:

| Stream | Fresh C9 SHA-256 | Consumed historical file | Equal |
| --- | --- | --- | --- |
| C1 | `76ffe987…22ee5f` | C6 `w3/stq01c1.oracle-rows.fresh.txt` | yes |
| C3 | `8a38fb97…17bd42` | C6 `w3/stq01c3.oracle-rows.fresh.txt` | yes |
| E3.1 original | `4d1e7c8e…d3eb092` | C6 `w3/stq01c5.e31.oracle-rows.fresh.txt` | yes |
| C7 realized | `1426f110…f68c366` | C7 `w1/stq01c5.e31.c7-realized-rows.fresh.txt` | yes |
| C7 composed | `7f73e190…820d9c9` | C7 `w1/stq01c5.e31.c7-composed-rows.fresh.txt` | yes |
| Epilogue (12 rows) | `1fee52bd…2b7f2e` | C5 `w3/stq01c5.c4-epilogue.oracle-rows.fresh.txt` | yes |

All six pairs are byte-identical, so the tests reading those historical paths
execute on the SAME bytes that this ACT freshly generated. No historical receipt
was edited, no expected value overridden, and no qualification-only selector was
needed.

## 3. W2.3 — executed witness suites (incumbent explicit route)

`env -C apps/vscode ~/.bun/bin/bun x vitest run --config vitest.config.stq01c3.ts <exact files>`
(no default suite selection, no unfiltered include).

### 3.1 GREEN — C8 connected pending-result and denial publication

| File | Observed |
| --- | --- |
| `task-work-ledger.terminal-epilogue-conservation01.c4.w1.test.ts` | **15 passed | 1 skipped** (skipped = env-gated `STQ01C3_GATE_ABLATION`) |
| `task-work-ledger.c5.w3.2-correspondence.test.ts` | **1 passed** |
| `task-work-ledger.c8.w2.denial-publication-conservation.test.ts` | **10 passed** |
| Totals | **Test Files 3 passed (3), Tests 26 passed | 1 skipped (27)** |

Re-observed content: C8 R3 owned pending-result hold → real dispatch/read/consume
→ ordinary authorized release (`releasedPhase: completed`, `releasedCompletedWrites: 1`,
`markerAfterRelease: null`, one `completed` phase write by
`session-event-turn-complete-completed`); the 12×6 epilogue correspondence with
10 light arms + two real connected accepted-success arms (`[C8-W1.2-CONNECTED-12x6]`
`mismatches: []`, `current|accepted_success = report/payload/ledger/completed true,
resumable false, commits 1`); DP1–DP4 witness count **10** re-observed.
Composition class preserved: `REAL_PRODUCTION_SEAM`, NOT LIVE.

### 3.2 RED — C7 512-key witnesses and the incumbent E3.1 correspondence

| File | Observed |
| --- | --- |
| `task-work-ledger.c7.w1.1-two-snapshot-discriminator.test.ts` | **1 failed** |
| `task-work-ledger.c7.w1.3-snapshot-accurate-correspondence.test.ts` | **2 failed** |
| `task-work-ledger.c5.w3.3-correspondence.test.ts` (incumbent E3.1 suite) | **1 failed** |

All three fail with the same production outcome:
`enqueueCompletionContinuationIfHeld(SESSION_ID, 1, TASK_ID)` returns
`request_superseded` where the fixture requires `delivered`
(`Error: fixture requires the priming enqueue to be accepted, got request_superseded`,
C7 W1.3 line 343 and C5 W3.3 line 241). The C7 W1.1 log shows the consulted
kernel returning `kind: reject_stale_identity, reason: session_mismatch` with
`authoritySource: independent_result_drain`, `entitlement: positive`,
`heldJobCount: 1`, `liveMarkerPresent: false`, `markerEpoch: -1`.

The C7 predecessor evidence recorded **3 files / 4 tests passed** on the C7
authoring base, and C6 recorded the same priming enqueue as accepted, so this is
post-integration, not a documented pre-existing baseline.

## 4. Established cause of the RED (not a production-source regression)

1. **No tracked decision-path change.** `git log` shows the E3.1 authority last
   modified by `527748730` (C5 W2 repair) in
   `apps/vscode/src/sdk/deferred-completion-barrier-elm.ts` and
   `apps/vscode/elm/deferred-completion-barrier/src`, and by `564c67736` (C5 W3.3
   repair) in `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`. Between the
   C6 evidence subject `21e335441` and HEAD the only commit touching the
   coordinator, the kernel module, the notify coordinator or `task-work-ledger`
   is `14fbc4322` (RCT-01-C2-C1-C1), whose `evolution-timeline.ts` diff only
   reclassifies affected-evidence status (`known`/`unavailable`) and does not
   reach the admission path.
2. **The deciding authority is a gitignored build output.** The production
   loader `loadCompiledElmKernel()` reads
   `apps/vscode/elm/deferred-completion-barrier/vendor/deferred-completion-barrier.js`
   (matched by `vendor/.gitignore:*.js`, `git log` empty). Its observed SHA-256
   is `30dbf762b0ce1ba292f28fef186fac977903cc02837c457ed047dbfeb9d48bbb`; C5 and
   C6 evidence recorded the qualified artifact as
   `7ad88bd8e62c452bd423762542caf7356b1aaf6d33409149581253cad101ff13`.
3. **The observed decision is impossible under the committed Elm source.**
   `Policy.elm` `decideIndependentResultDrain` can reject only with
   `EntitlementAbsent`; `SessionIdentityMismatch` exists only in
   `decideMarkerBound` (`facts.sessionId /= facts.markerSessionId`). The failing
   runs consult with `authoritySource = independent_result_drain` and a positive
   entitlement yet receive `reject_stale_identity(session_mismatch)` — the
   signature of a pre-C5 kernel with no drain branch, where the absent marker
   collapses the identity comparison into a session mismatch.
4. **The prescribed remedy is blocked by an absent external toolchain.**
   `bash apps/vscode/elm/deferred-completion-barrier/scripts/build-elm.sh` fails
   closed with `HALT_ELM_TOOLCHAIN_VERSION_MISMATCH` (`expected elm 0.19.2, got
   0.19.1`); only `elm-0.19.1` exists on PATH and in `/nix/store`. No hand edit
   of generated authority was made.

Consequence: the C7 512-key two-snapshot correspondence (80/112/320 direct/
alias/earlier-denial partition, corrected R6 control, projection/admission/effect
correspondence, roster-swap negative control) and the incumbent C5 W3.3 E3.1
correspondence are **NOT re-established** on this subject. The RED is preserved
as observed; no assertion, oracle domain, observation or expected outcome was
changed, and no qualification-only input selector was introduced.

## 5. Narrow regressions executed

| Suite | Observed |
| --- | --- |
| STQ parent regression (G06/G10 family) and C6 actual-result R1/R2/R4 | see `W4-REGRESSION-RECEIPTS.md` |

(The regression receipt file records each executed command's observed result.)
