# ACT-CLINEMM-OPD-01-A02-SOURCE-ADMISSION-SUCCESSOR-QUALIFICATION-01

**Terminal disposition: D2 — PARTIAL.**

The genuine OPD-owned production delta in
`apps/vscode/src/sdk/sdk-session-event-coordinator.ts` is now QUALIFIED by a
source-bound successor: the canonical source-admission validator admits the
exact current qualifying bytes over their REAL dependency scope (56/56), the
successor model (P1-P6) verifies fresh (61 verified / 0 errors) and audits clean
(0 findings), 12/12 successor semantic mutants are rejected at their intended
postconditions, the executed oracle correspondence compares 21 model-derived
rows against real production seams (21/21) with 8/8 comparator perturbation
controls rejected, gate-integration controls pass 56/56, and the executed
repository-hygiene and extension-typecheck gates PASS.

**The mandatory composed gate `tools/formal-verification/qualify.sh
--adversarial` was NOT executed to a terminal verdict in this environment**
(operator instruction: it exceeds the short command deadline here). The
composed verdict is therefore **NOT CONCLUDED — not a PASS**. That is the single
remaining reopen condition reported below.

---

## Mandatory terminal report

```
ACT_ID=ACT-CLINEMM-OPD-01-A02-SOURCE-ADMISSION-SUCCESSOR-QUALIFICATION-01
TERMINAL_DISPOSITION=D2 PARTIAL_OPD_A02_SUCCESSOR_QUALIFIED_COMPOSED_GATE_NOT_RUN
ENTRY_HEAD/TREE=a4cd7bbbd4a441ad450b338907f953cf859d7f13 / 179b89c4cb2d8a00f388df8ebe0bff227402f0a0 (tracked state clean at entry)
ADMITTED_BASELINE=predecessor manifest opd01c5c4.correspondence.manifest.json (sha256 0848a1926e55fb5f823225bb662ca47fe78aabee8483eb620872b7766f78a1d7, 40 subjects) binding coordinator bytes from commit c1a6f5e33
QUALIFYING_BASELINE_DIGEST_BINDING=production:sdk-session-event-coordinator expected d2802b7c7476914cc40927cf8082be843503319be2e2934c5711e4608c8eb2ba (admitted baseline) vs CURRENT d931e528689bfa25964ef773c183148500aeb7cf16b61f4ba1b0a4563eda89bb
CHANGED_SOURCE_OWNERSHIP=coordinator +102/-1 from commits 9cd775b25 (ACT-CLINEMM-OPD-01-C8-C1, 5ece0849…) + db7afcc55 (ACT-CLINEMM-OPD-01-C8-C1-C1, d931e528…): attribution import + private observeTerminalOccurrenceAdmission() (captureIncident stage terminal_occurrence_admission) + ONE-verdict done-branch refactor. NEW dependency consumed by those bytes: apps/vscode/src/sdk/terminal-occurrence-attribution.ts (185 lines, previously UNBOUND). Both OPD lineage. PRODUCTION_DELTA of THIS ACT = NONE (bound, not edited).
ACTUAL_ADMISSION_RED=unmodified qualify.sh --adversarial at ENTRY HEAD: "FAIL OPD_A02_SOURCE_ADMISSION: subject 'production:sdk-session-event-coordinator' hash mismatch: expected d2802b7c7476914c… actual d931e528689bfa25…", QUALIFICATION_VERDICT=FAIL boundary=OPD_A02_SOURCE_ADMISSION GATE_EXIT=1 (logs/w0-canonical-gate-red.log). Validator inventory: ok=false checked=40 mismatched=[that subject] only.
SUCCESSOR_ADMISSION_OUTCOME=validateOpdSourceManifest(opd01c5c5.correspondence.manifest.json) => ok=true checked=56 mismatched=[] missing=[] extra=[]; predecessors c5c1..c5c4 byte-exact and still refusing the changed bytes
OPD_THEOREM_ROSTER_NON_VACUITY=tools/formal-verification/verification/opd01c5c5.source-admission-successor.dfy P1..P6: P1 identity/exact subject binding + dependency scope + chronology independence; P2 append-only predecessor conservation + missing/partial evidence and missing-authority refusal; P3 PER-STATE terminal authority conservation (Idle / owner-bound foreign / owner-bound own / pending-start / unbound-owner + Deposit side-effect conservation); P4 diagnostic noninterference (verdict+state equality, accounting/ownership/generation/marker/history equality, captured-verdict equality, disarmed⇒no record, bound attribution cannot authorize a rejected terminal); P5 evidence fidelity (absent⇒UNKNOWN, free-form⇒REASON_REDACTED, indistinguishability, UNIQUE exact-occurrence binds, zero/ambiguous/absent⇒UNBOUND, absent incoming recorded absent); P6 composition (PASS⇔non-empty all-PASS, empty roster not PASS, Fail/Unavailable/Interrupted/Partial never promoted, predecessor obligations conserved). Non-vacuity witnesses for positive/negative/unavailable/mismatched/diagnostic-only cases.
DAFNY_RECEIPTS=dafny verify 61 verified 0 errors; dafny audit 0 findings (logs/w2-dafny-verify-audit.log); 12/12 mutants rejected at intended postconditions (c5c5_m1..m12; exactly-one-change generator). Proof boundary recorded: abstract digest identity ≠ filesystem hash proof, ≠ manifest authority (established by the executed validator).
EXECUTED_CORRESPONDENCE=C5C5_ROWS_EXPECTED=21 C5C5_ROWS_PASSED=21 C5C5_ROWS_RESULT=PASS (3 MODEL_ONLY rows labelled) C5C5_CONTROLS_EXPECTED=8 C5C5_CONTROLS_REJECTED=8 C5C5_CONTROLS_RESULT=PASS C5C5_RESULT=PASS CORR_EXIT=0 (logs/w2-successor-correspondence.log)
SOURCE_ADMISSION_MANIFEST=opd01c5c5.correspondence.manifest.json — 56 subjects: 4 changed (admission:c5, driver:c5, gate:kernels, production:sdk-session-event-coordinator) + 16 added (production:terminal-occurrence-attribution, model:c5c5, oracle:c5c5, driver:c5c5, mutant:c5c5_m1..m12); none removed; frozen model:c3c3/model:c8/oracle:c3c3/roster:c5/identity-sets:c5 conserved. Registry wired: kernels OPD_MANIFEST/models(+c5c5,61)/mutants(+12)/markers(+C5C5_*)/bindingFiles; driver DEFAULT_MANIFEST→c5c5 + SUCC stage.
PREDECESSOR_CUSTODY=c5c1..c5c4 manifests and frozen models untouched (c3c3 70, c8 32 verified; INCLUDED only)
ACTUAL_SOURCE_GATES=repository-hygiene EXIT=0 (logs/repository-hygiene.log); apps/vscode tsc --noEmit EXIT=0; gate-integration bun test 56 pass / 0 fail; incumbent C8-C1 + C8-C1-C1 real-seam witnesses 13/13
MANDATORY_COMPOSED_VERDICT=NOT_CONCLUDED — qualify.sh --adversarial not run to terminal verdict here (operator instruction: deadline). NOT a PASS, not claimed.
PRODUCTION_DELTA=NONE
AA-05-21-C2_BLOCKER_STATUS=OPEN with ONE prerequisite: run unmodified qualify.sh --adversarial on the committed successor subject in a host without the short deadline and require QUALIFICATION_VERDICT=PASS/RESULT=PASS exit 0. (Digest drift RESOLVED; composed verdict NOT.)
AA_DEFAULT_ACTIVATION=unchanged
ARTIFACT_IDENTITY=NOT_PRODUCED; LIVE_QUALIFICATION=NOT_PERFORMED; NATIVE_ENFORCEMENT=NOT_CLAIMED
UNRELATED_UNTRACKED= tools/formal-verification/verification/harness_vtk05_correspondence-py/ (Dafny py-compilation byproduct of the interrupted base-proof stage) left untouched and NOT committed
```

## Reopen condition

Single prerequisite: execute the unmodified canonical gate
`bash tools/formal-verification/qualify.sh --adversarial` (pinned nix shell) on
the committed successor subject and require overall `QUALIFICATION_VERDICT=PASS`
/ `RESULT=PASS`, exit 0. Everything the gate consumes is already in place and was
executed independently here (three models, 25 mutants, 56-subject admission,
correspondence rows + controls, evidence sets).
