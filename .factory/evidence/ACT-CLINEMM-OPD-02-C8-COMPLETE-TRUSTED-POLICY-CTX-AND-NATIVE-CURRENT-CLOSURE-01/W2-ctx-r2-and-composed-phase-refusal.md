# W2 — CTX-R2 owning commands executed, 13/37/37 confirmed, composed phase refused

ACT: ACT-CLINEMM-OPD-02-C8-COMPLETE-TRUSTED-POLICY-CTX-AND-NATIVE-CURRENT-CLOSURE-01
Item: c8-w2-ctx-residual

## 1. CTX-R2 — the two outstanding owning commands are now genuinely current

The C7 reconciliation recorded these two as historical-only (shell refused). Both
were executed this session through their owning repository test routes.

| Group | Path | Cwd | Actual result |
| --- | --- | --- | --- |
| Core bridge (5) | `sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ctx01-c1-bridge.test.ts` | `sdk/packages/core` | vitest v4.1.10 — Test Files 1 passed (1), **Tests 5 passed (5)**, 3.33s; named test `R08: AgentRuntime.updateUsage carries requestOccupancy verbatim and stamps modelId + occurrenceId` |
| Webview footer (4) | `apps/vscode/webview-ui/src/components/chat/contextAccountingFooter.c1.test.tsx` | `apps/vscode/webview-ui` | vitest v3.2.7 — Test Files 1 passed (1), **Tests 4 passed (4)**, 1.85s |

9 tests discovered, 9 passed, 0 skipped, 0 failed. Command jobs
`cmd_myd9h6jzhx6f7lpp` and `cmd_myd9hb6sjdnq1al9`. The webview route also emitted
`Building webview for vscode`; `git status --porcelain=v1` afterwards showed only
this ACT's evidence directory untracked, so the build produced no tracked dirt.

## 2. No consumable accepted composed receipt exists

Read `tools/formal-verification/status/accepted-receipts.index.json` (root is a
JSON array). Actual subject roster — exactly 16 entries:

`vtk-kernel.renewal-classification`, `vtk-kernel.renewal-decision`,
`vtk-kernel.renewal-budget`, `vtk-kernel.editor-auto-approval`,
`vtk-kernel.local-receipt-gate`, `vtk-kernel.local-observed-subject`,
`vtk-kernel.multi-target-aggregation`, `vtk10.elm-obligation-eligibility`,
`sdt05.exact-content-search`, `espc02.epistemic-progress-authority`,
`sdt02.revision-safe-formatter`, `iwad01.initial-work-allocation-determinism`,
`iebc01.c9.composed`, `tdi01c3.trusted-toolchain-dependency-injection`,
`ctx01c2.bounded-context-accounting`,
`twl-tl01.terminal-liveness-and-qualification-admission`.

There is **no `ctx01c2.composed` row and no OPD02 composed row**. The
non-composed `ctx01c2.bounded-context-accounting` row must not be substituted.

## 3. Fresh composed campaign executed to completion (C7 deadline resolved)

Argument contract discovered from
`tools/formal-verification/verification/ctx01c2.composed.campaign.ts::runCtx01c2ComposedCampaign`:

- requires both `--ref <sha>` and `--out-dir <dir>` (missing either returns 2);
- `--ref` must match `^[0-9a-f]{40}$` (otherwise returns 2);
- `outDir` must not contain `..`;
- requires `git rev-parse HEAD == ref` and TRACKED porcelain empty (else returns 3);
  the untracked ACT evidence root is explicitly legitimate.

Two attempts with `--ref HEAD` returned immediately with no output and no
artifacts — explained by the 40-hex regex (usage return 2), not a CTX result.

Correct invocation: `--ref 62d1c696c4855335f8bd1c865f80fd3c2c24bbb8 --out-dir
.factory/evidence/ACT-CLINEMM-OPD-02-C8-.../w2-ctx-composed` under
`nix develop --offline --no-write-lock-file path:./tools/formal-verification` with
`NODE_PATH` and writable `XDG_CACHE_HOME`.

Terminal observation (job `cmd_myd9i9l324u8j0v2`): `state=exited`, `exitCode=0`,
`elapsedMs=305505`, `deadlineRemainingMs=294495`. It **completed inside its
~600 s budget** — the C7 penalty (terminated at the 600 s deadline, zero
artifacts) is resolved. 27 artifacts (332 KB) were materialised: campaign receipt,
dafny verify/audit logs for model+harness and C1 model+harness, both compiled
`ctx01oracle.js` / `ctx02oracle.js`, correspondence logs, c1/c2 mutants.

## 4. ctx01c2 correspondence confirmed at 13 / 37 / 37 — PASS

`correspondence-run.log` (verbatim):

```
oracleSha256: 4e540196dc47c994b91e872b29c18e64d9b9bfa602e41b0b95f37949cde588f7
registeredCases: 13
registeredRows: 37
oracleRows: 37
productionRows: 37
exactMatches: 37
CORRESPONDENCE: PASS
```

## 5. The composed phase is NOT admissible — preserved typed refusal

`campaign-receipt.json`: schema `CTX01C2_COMPOSED_PROOF_RECEIPT` v1.0.0, subject
`ctx01c2.bounded-context-accounting`, **`acceptedCurrentClaimed: false`**,
`productionRuntimeDelta: NONE`, finalPhaseId `FINAL_COMPOSED_QUALIFICATION`,
head/tree `62d1c696c4855335f8bd1c865f80fd3c2c24bbb8` /
`bce9d46c353cba548334499c207369d0d8283106`, worktree clean before and after.

`summary-correspondence-witness.json`:

```json
{ "phaseId": "CORRESPONDENCE_WITNESS", "status": "FAIL", "exitCode": 1 }
```

In-band output: `MODEL SEGMENT CONSUMPTION REFUSED — no C1 model credit:
["SEGMENT_ABSENT:seg-01" … "SEGMENT_ABSENT:seg-05",
"AGGREGATE:SEGMENT_ABSENT:seg-01" …, "AGGREGATE:AGGREGATE_MISSING:M01" …
"AGGREGATE:AGGREGATE_MISSING:M14"]`.

Driver — `c1-correspondence-run.log`:

```
subject model: ctx01c1.context-accounting.dfy sha256=4a22d936ffab152db9b57d995f9107ea1169073193f9fbf3f627ce4bb3b49c55
subject harness: ctx01c1.correspondence-harness.dfy sha256=db5dcd10c36505a6311077028094ff018d5476b7862a3d7fc498ed0020d5fc9a
subject production: apps/vscode/src/sdk/context-accounting-report.ts sha256=1b8ad2cb7406d8080e1b99c5f34257b8639ca014fa86e61675da5a097143ec02
oracle exit: 0
oracle rows: 95
correspondence: compared=95 mismatches=57
```

The model/harness hashes match the W0-bound frozen hashes exactly. Mismatch shape
is uniform: the oracle yields structured values while production returns an
all-`unavailable` projection (e.g. `Q01#1`, `Q02#0`, `Q03#3`, `Q04#2`).

## 6. Classification

This reproduces the **known documented C7 95-row state** against the current
production module. The ACT contract itself lists "4 source-proved CTX mappings /
95-row result" among the C7 committed evidence to CONSERVE, so this is treated as
the known conserved state rather than a newly discovered production divergence —
HALT_NEW_P0 is not triggered on this observation. Re-confirm against the C7
`w3-ctx-c7-predicate-mutants` evidence before W2 settles.

C7 reconciliation corroboration: the historical CTX-C2 composed receipt had
26 `sourceInputs.before` with **18 match / 8 mismatch** against current bytes, so
it is not admissible either; conserved as historical provenance only.

## 7. Still owed

- Bind the four source-proved C7 CTX mappings and the 95-row result (including the
  4 residual relations) to the C8 current subject or admissibly identical closure.
- Determine what the `SEGMENT_ABSENT:seg-01..seg-05` / `AGGREGATE_MISSING:M01..M14`
  prerequisite requires to grant C1 model credit.
- Re-bind the 58 / 29 / 19 suites and the 8/8 C1 successor against the current
  subject.

W2 is **NOT settled** and is not attested.

## 8. The four source-proved CTX residual mappings (recovered, C7 source)

Source: C7 `w2/ctx-four-field-model-binding-raw.txt` (verbatim).

**The 95-row result is zero-mismatch under the C5 successor:**
`correspondence: compared=95 mismatches=0`. The 57 mismatches measured in the
fresh composed campaign come from the OLD `ctx01oracle.js` against the current
production module; the C5 successor is the source-proved adjudication of exactly
those residual relations.

| # | Row | Field | Oracle → successor | Premise |
| --- | --- | --- | --- | --- |
| 1 | Q06#0 | field[6]=reportedInputPresent | true → false | R06-overflow |
| 2 | Q15C#0 | field[6]=reportedInputPresent | true → false | R06-overflow |
| 3 | Q14B#2 | field[6]=reportedInputPresent | true → false | R04-contested |
| 4 | Q09#1 | field[2]=coverage | complete → partial | C2-D03-unidentified |

Gated by `CTX-FIELD C5_REPORTS_FOUR_RESIDUAL_MAPPINGS:4 PASS`.

**Three model-derived premises, all `proved=true`** (`premises_parsed=3 proved=3`):

- `R06-overflow`: left[overflow=0 reportedInput=available] right[overflow=1
  reportedInput=partial] — `lostEvidence = overflow > 0`
  (context-accounting-report.ts:501)
- `R04-contested`: left[consistent reportedInput=available] right[conflicting
  reportedInput=partial] — `lostEvidence |= record.contested`
  (context-accounting-report.ts:457,501)
- `C2-D03-unidentified`: left[identified coverage=complete] right[unidentified
  coverage=partial] — overall coverage requires `unidentifiedDeliveries === 0`
  (C2 D03, :541)

Supporting executed facts (C7): `facts_verify_exit=0` — "Dafny program verifier
finished with 3 verified, 0 errors"; `facts_run_exit=0`;
`FROZEN_ORACLE_PRODUCED PASS`; `c5_exit=0`; `C5_SUCCESSOR_EXIT_0 PASS`;
`C5_CORRESPONDENCE_OK PASS`.

Per-mapping binding checks all PASS (six per mapping: `PRESENT_IN_C5`,
`MODEL_FACT_PRESENT`, `MODEL_EQUALS_C5_SUCCESSOR`, `MODEL_DIFFERS_FROM_PRIOR`,
`PRIOR_DIFFERS_FROM_SUCCESSOR`, `PREMISE_PROVED`). Four negative controls all PASS:
`NEGCTL_WRONG_OLD_VALUE_REJECTED`, `NEGCTL_MISSING_PREDICATE_REJECTED`,
`NEGCTL_WRONG_MAPPED_FIELD_REJECTED`, `NEGCTL_WRONG_CASE_IDENTITY_REJECTED`.
Aggregate: `CTX_BIND_FAILURES=0`, `CTX_BIND_ALL_PASS=true`.

## 9. CTX suite inventory freshly re-bound on the current C8 subject

Subject: HEAD `62d1c696c4855335f8bd1c865f80fd3c2c24bbb8`. Rosters rediscovered from
the C7 `w2` raw logs.

| Group | Files | Actual | Job |
| --- | --- | --- | --- |
| CTX-01-C1 owning (`apps/vscode`) | 4 | **58 passed (58)** | `cmd_myd9rfk3yenbk2y9` |
| Affected pause/TWL regressions | 4 | **29 passed (29)** | `cmd_myd9rnzktc6mfr0f` |
| CTX-C2 `apps/vscode` suites | 4 | **19 passed (19)** | `cmd_myd9rnzkfiwn68mm` |
| C1 successor `vitest.config.opd02c7c1.ts` | 2 | **8 passed (8)** | `cmd_myd9r5g1rsjlwm17` |
| Core bridge (`sdk/packages/core`) | 1 | **5 passed (5)** | `cmd_myd9h6jzhx6f7lpp` |
| Webview footer | 1 | **4 passed (4)** | `cmd_myd9hb6sjdnq1al9` |
| Incumbent OPD-02 route `vitest.config.opd02.ts` | 2 | **24 passed (24)** | `cmd_myd9rfk3e2unp7qe` |

123 tests across 16 files, 0 skipped, 0 failed, all fresh on the current subject.
The frozen `vitest.config.opd02c1.ts` route (C7 observed 3 failed / 5 passed) was
deliberately **not** used as success and was not re-run.

## 10. Exact missing prerequisite — C1 model segments

The `SEGMENT_ABSENT:seg-01..seg-05` / `AGGREGATE_MISSING:M01..M14` refusal has one
concrete cause, located in source:

- `ctx01c6.segment-writer.ts:436-457` — `ctx01c6ConsumeModelSegments` looks for
  `join(repoRoot, CTX01C6_EVIDENCE_ROOT, "segments", segmentId)` and records
  `SEGMENT_ABSENT:<segmentId>` when that directory is absent. Its own doc comment
  states the aggregate "is derived ONLY from validated segments. There is **NO
  fallback** to a synchronous full-roster run."
- `ctx01c6.segment-writer.ts:49-51` — `CTX01C6_EVIDENCE_ROOT =
  .factory/evidence/${CTX01C6_EXECUTION_OWNER_ACT}`.
- `ctx01c5.model-segments.ts:651-665` — every plan segment must be present exactly
  once (`SEGMENT_ABSENT`); every aggregate roster id must be present
  (`AGGREGATE_MISSING`); also `DUPLICATE_AGGREGATE_ID` / `AGGREGATE_UNEXPECTED`.
- `status/ctx01c2.composed.receipt.ts:239` — the receipt validator independently
  re-checks this (`CTX01C6_SEGMENT_ABSENT`), so the refusal is enforced at the
  acceptance layer too, not only in the campaign.

**Actual state:** `ls .factory/evidence/ACT-CLINEMM-CTX-01-C6*/segments` returns
"no matches found" — no C6 segment evidence directory exists in this repository.
The five segments were never written here.

**Smallest reopen prerequisite:** the `ctx01c6` segment writer must complete the
five planned C1 model segments (`seg-01..seg-05`), each with exactly one completed
validated attempt manifest and its bound re-hashed artifacts, under
`.factory/evidence/<CTX01C6_EXECUTION_OWNER_ACT>/segments/`.

I must **not** (a) weaken the validator, add a fallback, or relax the segment
requirement (the source forbids a fallback and the ACT forbids loosening
validators), nor (b) hand-write segment manifests (that would fabricate evidence).
Producing them is a separate native CTX-01-C6 phase owned by a different ACT.

Classification: **external prerequisite**, not an OPD-02-C8 qualification defect and
not a production divergence. The typed refusal is preserved.

## 11. A02 mismatch map cross-binding

C7 `w4/a02-mismatch-map.md`: `A02_OK=false`, `A02_CHECKED=56`, `A02_MISSING=0`,
`A02_EXTRA=0`, `A02_DUPLICATE=0`, `A02_MALFORMED=0`, `A02_MISSINGFILES=0`,
`A02_MISMATCHES=9`. Three of the nine are the same drifted digests observed in the
CTX-C2 composed receipt: `agent-runtime` `e9bf7c420010992c`,
`runtime-event-adapter` `ad527b55ea648ab7`, `sdk-session-event-coordinator`
`0d88673eac0c7521`; the remaining six are SdkController, message-translator,
pause-reason, turn-abort-origin, turn-state-tracker, turn-state-writer-provenance.
The map records the `runtime-event-adapter` conservation witness as "CTX-C1 core
bridge (**historical**)" — this session executed that owning route fresh (5/5), so
that witness is no longer historical-only for the C8 subject. The map also states
no production file was modified by the C7 mapping (consistent with
`PRODUCTION_DELTA=NONE`).

## 12. CTX predicate-mutant evidence (C7)

`sweep-raw.txt`: `baseline_exit=0`, "Dafny program verifier finished with 4
verified, 0 errors"; `M-C7CTX-1-threshold exit=4` (rejected),
`M-C7CTX-2-always-complete exit=4` (rejected),
`M-C7CTX-3-ignore-otherloss exit=0` (**NOT** rejected — an equivalent arm, to be
classified honestly and never tallied as a kill); `CTXC7_MUTANTS_DONE`.

## 13. Verdict

Every CTX test-inventory predicate the ACT enumerates is fresh GREEN; the
correspondence relation is 13/37/37 PASS; the four mappings and three proved
premises are bound; the composed phase was executed to completion and its typed
refusal preserved. The remaining blocker is the **external C6 segment prerequisite**
in §10. W2 is **NOT settled** and is **NOT** attested.
