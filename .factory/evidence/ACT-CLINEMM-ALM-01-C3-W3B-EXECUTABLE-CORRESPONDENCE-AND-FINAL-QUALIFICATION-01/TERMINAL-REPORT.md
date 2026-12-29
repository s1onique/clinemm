# TERMINAL REPORT — ALM-01-C3 (W3b executable correspondence)

ACT: `ACT-CLINEMM-ALM-01-C3-W3B-EXECUTABLE-CORRESPONDENCE-AND-FINAL-QUALIFICATION-01`
Short ID: `ALM-01-C3` · Date: 2026-12-29
Authorisation: GO — execution-first, qualification-only continuation of ALM-01-C2.

## TERMINAL DECISION — **D2**

`ALM01_C3_BOUNDED_EXECUTABLE_CORRESPONDENCE_OR_QUALIFICATION_RESIDUAL`

The real-seam 21-row executable correspondence was built and executed against
the frozen compiled C2 oracle through the full normal comparator path. **104 of
105 frozen E comparisons match.** The single residual is one frozen field:

| Key | Field | Oracle (C2) | Observed (real seam) |
| --- | --- | --- | --- |
| `E5.entry` | `learnStarts` | `false` | `true` |

`previewAuthority=false`, `confirmAdmitted=true`, `learnAdmission=true`,
`cleanupRequired=false` all match. No other key, field, V relation, T constraint,
control, formal obligation or gate fails.

### Actual child status on the qualifying subject `329751d740cd1e5370257bc8bcb82498bf0b5506` (tree `108be93b5d9f803c8ee52505726d131a627ce8bd`)

| Child | Exit | Result |
| --- | --- | --- |
| `dafny verify` (frozen C2 model) | 0 | 35 verified, 0 errors |
| `dafny audit` (separate child) | 0 | 0 findings |
| `dafny run --target:py` (unchanged C2 harness) | 0 | 21 rows, byte-identical to the sealed C2 oracle |
| real-seam witness (incumbent vitest child) | 0 | 21 rows emitted, one per frozen tag |
| strict comparator (`--controls`) | 1 | **REJECTED**, single cause `e_learn_starts_drift` |

V1 (5) · V2 (21) · V3 (7) · V4 (4) · T1–T4 — all clean.
Controls 16/16 intended causes (14 frozen + 2 predeclared variants).
V3 necessity: with V3 rejected as `v3_start_after_refusal`, with ONLY V3
disabled admitted, after restore rejected again; comparator source digest
unchanged across every child.

### Exact residual and its cause

* Missing/mismatched: **`E5.entry.learnStarts`** (oracle `false`, observed `true`), 1 of 105.
* Cause, from unchanged production source: the per-command `filesystem-create-only`
  capability is produced only for a safe-rule **ALLOW** entry
  (`command-execution-plan.ts` + `command-policy.ts`), while a Learn admission is
  composed only for an aggregate **ASK** with a discretionary source
  (`alm01c1.learn-admission.ts`). In a Learn-admitted batch the discretionary ASK
  member is capability-conserved and therefore legitimately starts, so the row-level
  `learnStarts` is true; in a single-entry allow batch no Learn admission is composed
  at all (`learnAdmission=false`).
* The expanded entry itself is refused **before any prepare**
  (`learn-receiving-refused: capability is not the authorized capability`) — no
  unauthorized start was observed in any row of this ACT.
* Nearest lawful reopening step (separate operator-authorised ACT): either a
  formal-model change that models the per-entry addition inside a multi-entry
  Learn batch and emits a two-receiver row for `E5.entry` (as `E9.multi` already
  does), or a production change that lets a discretionary-ASK entry carry the
  per-command capability so the whole admitted batch is refused pre-prepare.
  No production repair was made under this authority and none is implied by this
  report: this is a correspondence-model residual, not a violated guard.

### Honest disclosure about the qualification gates

The canonical gates (`check-types`, repository hygiene) pass on the committed
subject. Because the qualifying comparator verdict is REJECTED, the ACT cannot
claim D1 and the source is **not** sealed as a qualified candidate: the
`FINAL_HEAD` commit adds ONLY this evidence directory; the bound source bytes are
the qualifying subject above.

## What was delivered (ACT-owned, additive)

| Path | Role |
| --- | --- |
| `apps/vscode/src/sdk/__tests__/alm01c2.w3.correspondence.test.ts` | real-seam 21-row witness at the frozen manifest origin |
| `tools/formal-verification/verification/alm01c3.correspondence.interpretation.json` | C3 interpretation/schema sidecar, bound to the frozen manifest digest, predeclared before capture |
| `tools/formal-verification/verification/alm01c2.correspondence.ts` | strict comparator (family-scoped assessment, fail-closed verdict, controls, V3 necessity) |
| `tools/formal-verification/verification/alm01c3.correspondence-run.ts` | separate-children runner + receipts |

Inherited and renewed, not modified: C2 W1/W2 repairs and their R/G/necessity
evidence, C2 formal verification (renewed: 35/0), C2 audit (renewed: 0 findings),
C2 oracle rows (regenerated, byte-identical), C1 formal/qualification evidence.

## Declared deltas and reporting vocabulary

* `PRODUCTION_DELTA=NONE`
* `FORMAL_MODEL_DELTA=NONE`
* `FORMAL_HARNESS_DELTA=NONE`
* `CORPUS_DELTA=NONE`
* frozen corpus denominator **108** rows (unchanged, not copied or reconstructed)
* source qualification: **NOT SEALED** (D2 residual on `E5.entry.learnStarts`)
* E2: actual approvals and delivered facts are **synthetic-inert over the real
  production seam** (fixture backend, inert supervisor, zero OS starts, zero model
  calls); the discrete operator preview+confirm setup consent is reported
  separately from the runtime fact
* `LIVE=NOT_OBSERVED` · `MODEL_ADOPTION=NOT_OBSERVED` · `OS_STARTS=NOT_OBSERVED` ·
  `WAIT_REDUCTION=NOT_MEASURED` · `INSTALLED_ARTIFACT=UNBOUND`
* `CONTAINMENT` = existing unchanged policy + the actual receiver obligation only;
  not an OS-enforcement proof
* no VSIX, no packaging, no installation, no GUI dogfood, no push, no automatic
  successor, no stash/pop/reset/prune, no foreign-file cleanup

## Evidence map

| File | Content |
| --- | --- |
| `ADMISSION.md` | admitted environment, frozen anchor digests, delta classes |
| `w2/correspondence-run.json` | runner receipt: toolchain, frozen anchors, subjects (worktree + committed blob), children, comparator receipts, necessity |
| `w2/comparator-receipt.json` | full strict comparator receipt (E/V/T families, controls, necessity) |
| `w2/capture-stdout.txt` | raw 21 tagged emissions of the real-seam witness child |
| `w2/formal-verify.stdout.txt`, `w2/formal-audit.stdout.txt` | raw formal renewal output |
| `w2/oracle-rows-regenerated.txt` | freshly compiled 21 oracle rows (equal to the sealed C2 rows) |
| `w2/control-v3-capture.txt` + `w2/comparator-v3-control-*.json` | V3 necessity control capture and the three CLI children |
| `w2/VERDICT.md` | verdict, controls, necessity, residual analysis |
| `w3/GATES.md` | committed delta, focused regressions, canonical gates, scoped lint |
| `SHA256SUMS` | durable digest seal with worktree AND Git-blob readback |

