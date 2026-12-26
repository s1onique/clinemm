# ACT-CLINEMM-OPD-01-C9-C2-C11-P-PLUS-DECISION-TO-TERMINAL-EXECUTABLE-CORRESPONDENCE-01

**BOUNDED_P_PLUS_DISPOSITION = D2_C9C2_C11_PARTIAL_EXACT_REOPEN_REQUIRED**
**PRODUCTION_DELTA = NONE**
**P_MINUS = DEFERRED** · **OVERALL_P_C9C2_OPD = NOT_PROMOTED**
**OPERATOR_HANDOFF = NO_OVERALL_OPD_QUALIFIED_HANDOFF**

## Custody

| fact | value |
| --- | --- |
| entry workdir | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| branch | `main` |
| entry HEAD | `815258e08fc404a1fd861e9f53fc355bdb402dd0` |
| entry tree | `c68e3b493768ce631f2ade574abb814e018dbb80` |
| entry status | clean tracked checkout; C10 partial evidence already committed at that HEAD |
| frozen C9 hashes | all four reconfirmed byte-identical (`1755f6e1…`, `40966dbf…`, `77c0d344…`, `fa333004…`) |
| production delta | NONE — no file under `apps/`, `packages/` changed |

## W1 — the new P+ real-seam witness (COMMITTED)

`apps/vscode/src/sdk/__tests__/opd01c9c2c11.p-plus-decision-terminal-correspondence.test.ts`
— created as a copy of the frozen C9 witness (C9 untouched) and extended past
`postMint`. First focused vitest execution: **GREEN**, 1 test.

One causal chain executed over the REAL seam: genuine minted approval →
matched YES consumed by the real `resolvePendingToolApproval` → actual resolved
approval result → one executor admission → same-run continuation → authentic
terminal admission → effective committed settlement.

Observed (fresh run under W3): runId `run_U1G-e5Qd`, session
`1798303548491_gpd4n`, approvalRequestId
`apv1.1798303548491_gpd4n.1.2.tc_c9_positive`; committed write log
`controller-epoch-transition-reseed`(idle) → `task-start-init-task`(streaming) →
`interaction-handle-tool-approval`(awaiting_approval) →
`unknown-legacy-writer`(awaiting_approval) → `controller-ask-response`(streaming) →
`interaction-resolve-tool-approval-yes-no`(streaming) →
**`session-event-turn-complete-resumable-straggler-preserve`(awaiting_followup,
rawSeq 30, norm 6)** — the ordinary-yield settlement branch. One resolved
approval `{approved:true, resolutionCount:1}`, one executor admission
(`head -1 task-opd01c9c2c11-positive.txt`, iteration 1), one terminal `done`
(reason `completed`), one terminal admission verdict
`{incomingOccurrence: run_U1G-e5Qd, authorized: true}`, one effective settlement,
`runStatus: completed`, host dispatch unchanged across the YES
(`{start:1,send:1}` before and after).

## W2 — composed Dafny successor + strict comparator (COMMITTED, `4dd42487a`)

* `tools/formal-verification/verification/opd01c9c2c11.p-plus-decision-terminal-successor.dfy`
  — includes the byte-frozen C9 model; module `Opd01C9C2C11PPlusSuccessor`;
  `C11Obs`, `ApplyC11` over `OpDecisionYes/OpExecutorAdmit/OpContinuation/OpTerminal/OpSettle`,
  trace `Pos00..Pos08` plus negative controls, lemmas `C11_L0..C11_L6`.
* `…successor.harness.dfy` — executable harness; every field is read out of the
  state the verified transition produced (no expected table).
* `tools/formal-verification/verification/opd01c9c2c11.p-plus-correspondence-comparator.ts`
  — strict schema-v2 comparator: independent 9-row roster, 24-field typed schema,
  closed vocabularies, per-row floors, duplicate/missing/extra/order/type/enum/
  floor/sentinel rejection, and fail-closed raw-identity refusal **before** any
  row is consumed.

Evidence of execution:

* `dafny verify <model>` → **10 verified, 0 errors**
* `dafny build --target:js` (harness) → built; `node c11p.js` → 9 fresh expected rows
* **strict comparator: `requiredRows=9 executedRows=9 requiredFields=216 comparedFields=216 passedFields=216 problems=[] mismatches=0 status=GREEN`, exit 0**


## W3 — qualification (PARTIAL)

Run of `evidence/w3-qualification.sh` (isolated `/tmp` scratch, no tracked edit):

| class | result |
| --- | --- |
| fresh replay (new build + new real observation) | **GREEN** 216/216 |
| C9 conservation | **GREEN** 8/8 rows, 134/134 fields |
| C8 | 2/2 passed |
| C4 P+ | 1/1 passed |
| comparator controls | 13 of 14 REJECTED; **K09 (identity refusal control) did not run** — shell quoting defect in the driver, not a comparator defect |
| semantic mutants | M2, M4, M6, M7, M8 → **COMPILED_RED_REJECTED**; **M1, M3, M5 → UNREJECTED_SURVIVOR** |

### The defect found (qualification layer only)

`dafny build --target:js` on the **harness** reports "2 verified" and does **not**
verify the included model modules. The mutant driver therefore never
proof-checked a model-level mutant, so M1 (unmatched resolution), M3 (duplicate
executor admission) and M5 (wrong terminal identity admission) survived without
being challenged by either proof or comparator.

* Cause: driver omission — fixed in `evidence/w3-qualification.sh` (an explicit
  `dafny verify "$MODEL"` per mutant, `PROOF_KILL` on a non-zero exit).
* The fix was authored but **not re-executed** before capacity was exhausted, so
  the post-fix mutant classification is **not yet evidenced**.
* M3 is expected to remain an equivalent mutant in this model: the executor
  counter saturates by assignment (`executor := 1`), so dropping the `executor == 0`
  guard produces no observable difference. That needs either an honest
  `EQUIVALENT_MODEL_MUTANT` classification or a counting (not saturating)
  admission counter in a versioned successor.

## Not performed (explicitly unmet)

1. Re-run of W3 after the model-verify fix (M1/M3/M5 reclassification, K09 control).
2. `evidence/w4-proof-and-seal.sh`: fresh per-file `dafny verify` **and**
   `dafny audit` over the include-derived transitive closure, assumption scan,
   artifact seal and complete `SHA256SUMS` manifest.
3. Targeted Biome + ACT diff-check on the final subject.
4. Host `repository-hygiene` and `extension-typecheck` gates (correctly deferred:
   they are LAST gates and no D1 attestation is claimed).
5. Source commit → evidence-only seal sequencing for this report.

Independently observed during the work (not yet sealed into `evidence/proofs/`):
`dafny verify` on the successor model → 10 verified, 0 errors; `dafny audit` on
the successor model → "Dafny auditor completed with 0 findings".

## EXACT_REOPEN_CONDITION

Reopen on this committed subject, in order: (1) re-run
`evidence/w3-qualification.sh` and record the post-fix mutant classification —
M1 and M5 must be `PROOF_KILL`, and M3 must be honestly classified as either an
equivalent mutant or rejected after introducing a counting admission counter in
a versioned successor; (2) repair the K09 control so the raw-identity refusal is
evidenced with `rows=0 compared=0`; (3) run `evidence/w4-proof-and-seal.sh` and
observe zero verify errors and zero unexplained audit findings over the closure;
(4) run Biome and the ACT diff-check; (5) commit the source, then the
evidence-only seal with a complete `SHA256SUMS`; (6) run the host
`repository-hygiene` and `extension-typecheck` gates LAST on the final committed
subject. D1 only if every predicate is then genuinely satisfied.
