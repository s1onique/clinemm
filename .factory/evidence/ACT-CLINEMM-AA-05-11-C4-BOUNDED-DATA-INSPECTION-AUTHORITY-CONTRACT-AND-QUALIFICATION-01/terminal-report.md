# TERMINAL REPORT — ACT-CLINEMM-AA-05-11-C4-BOUNDED-DATA-INSPECTION-AUTHORITY-CONTRACT-AND-QUALIFICATION-01

ACT_ID: ACT-CLINEMM-AA-05-11-C4-BOUNDED-DATA-INSPECTION-AUTHORITY-CONTRACT-AND-QUALIFICATION-01

ENTRY_HEAD/TREE: 951a327f844dea4df2c592a51c99e85483b3a6a2 / c6706895c90531a67e51cf47c15dacf74dda40c8 (clean; C3 evidence successor)

OPERATOR_CONTRACT_AND_CONSENT_BOUNDARY: Option A explicitly selected by the operator this session.
`inspect_json` — the existing pure bounded structured-data inspection over JSON text the caller
already supplies — becomes eligible under the incumbent `settings.actions.readFiles` consent gate
(auto-approve only when readFiles is enabled; ASK/fail-closed otherwise). Permitted input domain:
already-supplied JSON bytes (acquisition provenance NOT claimed). User-visible effect: with default
settings the approval card for a lawful inspection is no longer shown. No general approval policy,
no shell broadening, no credential/root expansion, no new resource authority, no default changes.

PREDECESSOR_CUSTODY: C3 witness commit 7b60403e4 / evidence successor 951a327f8 / tree c6706895c verified
as the entry subject. C1 + C2 harnesses and C1 formal artefacts preserved; C2 N2/N8 and C3 RED-1..3
updated only to the corrected contract with explicit supersession notes. Historical 25/25
CONTEXT_UNAVAILABLE untouched; parent 24 ASK / 1 ALLOW SAFE_ONLY counterfactual untouched.

REAL_RED_DISCRIMINATOR_GREEN_ABLATION: RED reproduced fresh on the exact subject before any edit (C3
4/4, C2 14/14; 1 publication, 2 raw phase writes). After the single edit the old assertions flipped.
Necessity ablation removed the one membership line → 7 tests FAIL (C3 RED-1/2/3, C4 G1/G2/G3/NECESSITY);
restore → 14/14 PASS. Focused result: C4 10/10, C3 4/4, C2 14/14 (28/28).

EXACT_ELIGIBILITY_AND_PRODUCTION_DELTA: ONE line of production source —
`apps/vscode/src/sdk/sdk-tool-policies.ts` `isReadTool()` gains `"inspect_json"`. Nothing else
in production changed.

NO_RESOURCE_AUTHORITY_AND_NON_TARGET_CONSERVATION: strict schema still refuses path/url/ref/grant
(`request_invalid`, emittedChars 0); model E5 proves the eligibility change alters no authority,
no effects and no resource readability; N-TARGET shows run_commands/write/browser/unknown decisions
unchanged and read_files refused when readFiles=false.

P1_P4_N1_N10_RESULTS: C2 harness 14/14 PASS on this subject (see w2/composed-workflow-measurement.md).

PAIRED_COMPLETE_WORKFLOW_INPUT_OUTPUT_TERMINAL_EQUIVALENCE: P3 key measured with material output
equivalence (shape keyCount=4, keys=[act_id,epoch,rows,schema_version]; count=4; rows=3; select/excerpt
bounded), same authority and same protection on both routes.

SETUP_CONSENT_PUBLICATIONS_DISTINCT_WAITS_RAW_WRITES_ADMISSIONS_TERMINALS:
before: steps=1, publications=1, raw awaiting_approval writes=2; after: steps=2, publications=0,
raw writes=0; distinct committed waits UNKNOWN on both (no occurrence identity at setTurnPhase);
elapsed UNMEASURED.

MEASURED_DELTA_OR_BLOCKER: strictDecrease=true on the synthetic complete equivalent P3 workflow
(publications 1→0, raw phase writes 2→0) with setup steps counted (1→2). No live or historical claim.

HISTORICAL_CONTEXT_CLASSIFICATION: 25/25 CONTEXT_UNAVAILABLE unchanged; parent 24/1 SAFE_ONLY remains
a counterfactual, never a reconstruction.

DAFNY_MODEL_IDENTITY_VERIFY_AUDIT_ROSTER_MUTANTS: aa0511c4.bounded-transform-eligibility.dfy
(includes C1 → includes AA-05-10 kernel). 36 verified, 0 errors; audit NO_BYPASS_MATCHES;
E1–E8 roster + 13 non-vacuity witnesses; 9/9 semantic mutants REJECTED, restore clean.

EXECUTED_COMPOSED_CORRESPONDENCE_AND_SENSITIVITY: frozen C1 campaign re-executed on this subject:
40 oracle rows, 40 observed rows, 0 missing/extra/duplicate/mismatch, perturbation controls 10/10
DETECTED, verdict AA0511C1_CORRESPONDENCE=PASS. A C4-specific observed-row campaign was NOT built
this cycle (declared NOT_CONCLUDED).

FROZEN_30_107_AND_PREDECESSOR_REGRESSIONS: NOT_CONCLUDED this cycle (not re-executed).

SDK_FRESHNESS_AND_MANDATORY_SOURCE_ADMISSION: NOT_CONCLUDED this cycle (not executed; no SDK dist change).

QUALIFYING_SUBJECT_HEAD/TREE: working-tree subject on top of 951a327f8/c6706895c (see FINAL below).

HOST_GATE_RECEIPTS: repository hygiene PASS (EXIT=0); extension typecheck PASS (EXIT=0).

EVIDENCE_SHA256SUMS: `SHA256SUMS` in this directory.

FINAL_HEAD/TREE: recorded in the commit message / ledger settlement.

LEDGER_SETTLEMENT: recorded via task_work_ledger (children + root).

TERMINAL_DISPOSITION: **D2 AA05_11_C4_QUALIFICATION_PARTIAL** — useful delivered evidence
(operator contract recorded, one-line correction with RED/necessity/GREEN, new witness, measured P3
delta, fresh Dafny model + audit + 9/9 mutants, re-executed predecessor correspondence + controls,
two host gates PASS), with the W4 regression batch, SDK freshness and a C4-specific executed
correspondence campaign left open. Reopen condition: execute the remaining W4 gates (30-row AA-05-01
roster, 107-row parser corpus, AA-05-06..09 campaigns, AA-02/AA-03 + AA-05-02-C2 batch, SDK freshness)
and a C4-specific executed correspondence/perturbation campaign over the new contract seam on the
committed subject.

PARENT_STATUS: parent AA-05-11 improvement qualification remains OPEN — no live/historical reduction
is claimed; only a synthetic complete-equivalent P3 workflow delta was measured.

ARTIFACT_IDENTITY: source/modeltests committed separately from this evidence; exact SHAs in FINAL.

LIVE_QUALIFICATION: NOT_LIVE (inert fixtures only).

OS_ENFORCEMENT_QUALIFICATION: NOT_CLAIMED (proofs cover the declared model only).

SINGLE_REOPEN_CONDITION_OR_OPERATOR_HANDOFF: see TERMINAL_DISPOSITION reopen condition.
