# ACT-CLINEMM-HAA-04-01-C1 — REFUSAL AUTHORITY CONSERVATION

Bounded source qualification of the HAA-04-01 composed admission defect (D2
`REFUSAL_AUTHORITY_NOT_ESTABLISHED`). Preserves the parent ordinary-cap
projection, Dafny kernel, and canonical/recovery evidence. Does not open HAA-04-02.

## Terminal report (actual observations)

ACT_ID=ACT-CLINEMM-HAA-04-01-C1-REFUSAL-AUTHORITY-CONSERVATION-01

TERMINAL_DISPOSITION=D1 HAA04_01_C1_REFUSAL_AUTHORITY_SOURCE_QUALIFIED

HAA04_01_OVERALL=D1 (bounded ordinary eligible-text text-projection + refusal-authority contract; live NOT_EXECUTED)

ENTRY_HEAD/TREE=6b6826b555717a082103271697550785b722acc7 / cae4912e4755cb10ab3fae6e79769c67adcf08cf (origin s1onique/clinemm, branch main; clean tracked/staged state at entry)

PARENT_CUSTODY_AND_PROOF_CONSERVATION=Parent evidence `.factory/acts/ACT-CLINEMM-HAA-04-01/` preserved byte-for-byte: 15/15 evidence-dir files verify OK against parent SHA256SUMS. Parent SHA256SUMS repo-relative entries: `message-builder-shape-invariant.haa0401.test.ts` unchanged (sha 80edb878…); `message-builder.ts`, `haa0401.shape-invariant-tool-result-projection.dfy`, `haa0401.projection-harness.dfy`, `haa0401.projection-cross-check.ts` differ by design (the bounded C1 delta). Parent Dafny projection kernel preserved and extended (47 → 52 verified).

SELECTED_PRODUCTION_REFUSAL_AND_DISPATCH_AUTHORITY=Smallest real seam reused. `MessageBuilder.truncateToolResultContent`/`projectEligibleAllText` now record a projection refusal (`recordRefusedEligibleResult` → `getRefusedEligibleToolResults()`/`clearRefusedEligibleToolResults()`), and the REAL installed `SessionRuntime.createRuntimeHooks().beforeModel` hook consumes that record through the EXISTING typed admission refusal `AgentBeforeModelResult.stop`. `AgentRuntime` turns that into `ControlledStopError` (terminal `aborted`) BEFORE any provider dispatch. No new wire field, no policy engine, no duplicate ledger, no new provider request. Budget-accounting projection stays inert (fresh builder, does not consume/duplicate the refusal).

ENTRY_RED_PROVIDER_ADMISSION_AND_POSITIVE_CONTROL=`haac1-entry-red.txt` — at ENTRY_HEAD, C=10 / 100-code-unit ordinary all-text result (string and split-array) was DISPATCHED (provider spy dispatch count 1) despite helper-level refusal; positive controls admitted once (cap 8000 single-14000 and split [7000,7000]; cap 10 under-limit 5-code-unit). SYNTHETIC_REAL (non-network synthetic spy, no LIVE label).

CAUSAL_DISCRIMINATOR_AND_ABLATION=(1) Production ablation: temporarily disabling the beforeModel refusal consumption (`if(false && refused.length>0)`) makes the witness RED — 2 failed / 3 passed (cap 10 string+split dispatched count 1); file restored byte-identical (sha 87ca3261…), receipt `haa0401c1-ablation-prod-red.txt`. (2) Dafny mutation restoring refused→admitted (`ContentRefused(c) => DispatchAdmitted(LogicalText(c), c)`) fails proof — 48 verified, 4 errors, receipt `haa0401c1-dafny-mutation-refused-admitted.txt`.

BOUNDED_PRODUCTION_DELTA=`message-builder.ts` (+76) record/clear/get refused eligible results; `session-runtime-orchestrator.ts` (+20) beforeModel consumes refusal → typed stop; new witness `message-builder-refusal-authority.haa0401c1.test.ts`; model `+171` C1 admission composition; harness `+8`; cross-check `+143`. No eligible projection arithmetic or ordinary-cap semantics changed.

REFUSAL_SETTLEMENT_AND_NO_RETRY_WITNESS=cap 10 string and split: `driven.requests===0`, `driven.dispatched.length===0`, terminal `aborted` (not `completed`, not a provider failure); `stopped` correlation carried in `reason` (`eligible_tool_result_projection_refused: tool_use_ids=…; cap=10; logical_length=100; representation=…`). No fallback send, no retry loop, no orphaned active state.

ADMITTED_CASE_CONTROLS_AND_CANONICAL_EVIDENCE=cap 8000 split [7000,7000] and single 14000: admitted, bounded ≤8000, one tool-result occurrence, `toolCallId` preserved, marker present. cap 10 under-limit: admitted unchanged (5 code units, no marker). Canonical conversation bytes preserved (production builder never mutates input).

DAFNY_C1_F1_F4_AND_PARENT_CONSERVATION=`Admission` datatype + `DecideAdmission`/`MayDispatch`/`DispatchedText`. C1-F1 `Theorem_C1_F1_AdmissionBound`, C1-F2 `Theorem_C1_F2_RefusalConservation`, C1-F3 `Theorem_C1_F3_NonVacuity`, C1-F4 `Theorem_C1_F4_CanonicalIdentity`. Parent F1–F6 fragment preserved and verified.

DAFNY_VERIFY_AUDIT_AND_MUTATION_RECEIPTS=Dafny 4.11.0 (pinned). `haa0401c1-dafny-verify.txt`: 52 verified, 0 errors. `haa0401c1-dafny-audit.txt`: 0 findings (no assume/axiom/verify-false/bodyless/extern; no-bypass scan in cross-check 0 failures). Mutation receipt: 48 verified, 4 errors.

MODEL_TO_PRODUCTION_ADMISSION_CORRESPONDENCE=`haa0401c1-cross-check-rows.txt` (17 rows, 0 failures). TS outcome classified from REAL `MessageBuilder.getRefusedEligibleToolResults()` (not length inference); TS_ADMIT vs DAFNY_ADMIT match on all 17 rows; TEXT_MATCH=true all rows. `tiny_cap_refusal`: TS_CLASS=REFUSED, DAFNY_CLASS=REFUSED, TS_ADMIT=false, DAFNY_ADMIT=false, DISPATCH_COUNT=0, TERMINAL=aborted. `under_string` positive control: ADMIT=true, DISPATCH_COUNT=1, TERMINAL=completed. cap 8000 split/single omitted=6032 admitted.

PROVIDER_READY_AND_DISPATCH_WITNESS_EVIDENCE_CLASS=SYNTHETIC_REAL (real MessageBuilder + real SessionRuntime installed beforeModel + real AgentRuntime + non-network synthetic provider spy). LIVE NOT_EXECUTED.

AFFECTED_TESTS_AND_GATES=targeted 8 files / 135 tests passed (`haa0401c1-targeted-tests.txt`); extension typecheck `apps/vscode tsc --noEmit` exit 0 (`haa0401c1-extension-typecheck.txt`); core typecheck ENTRY_HEAD baseline 59 == subject 59, diagnostic diff EMPTY (`haa0401c1-core-typecheck-entry-baseline.txt` / `-subject.txt`); repository hygiene exit 0 (`haa0401c1-repository-hygiene.txt`); core dist rebuilt (symbols present in `dist/index.js`, gitignored build artifact, `haa0401c1-core-dist-rebuild.txt`); Dafny verify/audit/mutation; production ablation.

HOST_LEDGER_SETTLEMENT=Recorded at terminal settlement via task work ledger; children repository-hygiene + extension-typecheck verified on committed subject; root attested semantically.

SUBJECT_HEAD/TREE=8cc31bc5279a997547012e12dc6d507caf2b1f18 / ceb8e60393d90c6740570ee52f9b2437d60b71b9

FINAL_HEAD/TREE=(evidence commit on top of SUBJECT_HEAD 8cc31bc5…; exact hash recorded in the ledger attestation and terminal report)

EVIDENCE_ROOT_AND_MANIFEST=.factory/acts/ACT-CLINEMM-HAA-04-01-C1/ + SHA256SUMS

STRUCTURED_AND_MIXED_SCOPE=OUT_OF_SCOPE_HAA04_02
TOKEN_OR_COST_SAVINGS=NOT_ESTABLISHED
LIVE_QUALIFICATION=NOT_EXECUTED
VSIX_INSTALL=NOT_AUTHORIZED
PUSH=NOT_PERFORMED

## Substantive bullets

- A projection-level refusal of an ordinary eligible all-text tool result is now an ADMISSION refusal at the real selected boundary: the installed `beforeModel` hook consumes the recorded refusal via the existing typed `AgentBeforeModelResult.stop`, producing terminal `aborted` and provider spy dispatch count 0 — verified for both string and split-array tiny-cap shapes, with positive controls admitting once.
- Necessity is demonstrated both ways: disabling the refusal consumption restores the original RED (dispatch count 1), and mutating the Dafny model refused→admitted fails proof (4 errors).
- Dafny composed admission proof (C1-F1..F4) verified with the pinned 4.11.0 verifier: 52 verified / 0 errors, audit 0 findings, parent 47-obligation projection kernel conserved.
- Model↔runtime correspondence: 17/17 cross-check rows, 0 failures, admission decisions from real runtime outcome; tiny-cap refused (dispatch 0, aborted), under-limit admitted once, cap-8000 split/single bounded+marked (omitted 6032).
- Gates: targeted 135/135, extension typecheck exit 0, core typecheck baseline==subject (59, empty diff), repository hygiene exit 0, core dist rebuilt so the extension route includes the fix. Live NOT_EXECUTED; VSIX not installed; no push.


