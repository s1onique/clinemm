# ACT-CLINEMM-AA-05-33-C3-STRICT-COMPARATOR-AND-INVOCATION-BINDING-CLOSURE-01

**Terminal disposition: D1 — AA05_33_C3_STRICT_COMPARATOR_AND_INVOCATION_BINDING_CLOSED**

Date: 2026-12-27. Epic AA-05 — avoidable approval friction / authority-conserving structured execution.
PRODUCTION_DELTA = NONE. CORPUS_DELTA = NONE (103 unique entries, X01–X05 once each, six excluded
observations; original 98-row digest 3a8973b7… unchanged; no new corpus occurrences).
FORMAL_MODEL_DELTA = NONE. DEDICATED_TESTBED = FORBIDDEN (not used).
LIVE = NOT_OBSERVED. Installed artifact UNBOUND. Native AA-05-32 W02 A05 materialization
OPEN/PARKED/OPERATOR_OWNED. AA-05-29 publication OPEN/PARKED.

This ACT closes bounded SOURCE qualification. It is not a history repair and makes no live-behaviour
claim. The historical C2 report was not relabelled or rewritten.

---

## 1. Admission, custody and immutable C2 inheritance

C2 seal custody was re-verified read-only before any edit:

| Check | Result |
| --- | --- |
| C2 seal commit `4bc95a89fa7f7a7fb2c575b2811fd907f7855f5f`, tree `8e898f189358c2d541f7e1b8812fa9e23bafa5ec` | present in this clone; tree matches the admission text |
| Reviewer seal object `afe9ce92f6c6ad608619a52a4427f2b1ce093d98` | ABSENT from this clone's object database — recorded honestly, not a mismatch |
| C2 `SHA256SUMS` read-back against Git blobs at the C2 seal commit | **35/35 entries verified, 0 mismatches** |
| Six C3-ACT frozen Q items (SHA256SUMS, correspondence.py, oracle-rows.txt, panel-manifest.json, receipts.txt, terminal-report.md) | **6/6 matched their named SHA-256** |

Evidence: `w0-c2-red/custody-readback.txt` (receipts `cmd_my66v1usnw6al55x`).

Immutable inheritance: the seven original models, the five oracle harnesses, every include in their
import closure, the compiled 21-key/37-field comparison and the nine Dafny semantic mutant kills are
inherited **by exact byte identity**. Harness digests re-measured during the fresh oracle run
(`f1 9461a152…`, `f2 738dac71…`, `f3a 9f9c723a…`, `f3b 5772513d…`, `f4 f5af718a…`) match the frozen
C2 `SHA256SUMS` entries exactly, so the verified/audited proof and the 9/9 mutation receipts transfer
without a re-run. No new Dafny file, model, state machine, theorem, panel, mutation campaign or
production change was introduced.

The frozen C2 comparator `Q/w3-correspondence/correspondence.py` is **byte-identical** (still
`238b75fe6a83d4914e65f343ee08d9070aa34e677e6dadda84fb3d7ab0d6d943`). All 35 sealed C2 evidence
files were preserved; C3 writes only its own successor directory.

---

## 2. W0 — the reviewer RED reproduced on the exact C2 seam

The frozen comparator was copied to an isolated temp dir and imported as a module; its `main()`
(which overwrites the archived Q files) was **never invoked**. Archived C2 rows were used for this
RED comparator test only and are never claimed as fresh bound observations.

Baseline reproduced exactly: **21 keys, 37 fields compared, 37 matched, 0 failures** (ACCEPTED).

| RED id | Defect class | Mutation | Old comparator |
| --- | --- | --- | --- |
| RED00 | D01 UNBOUND | exact unbound-invocation baseline | **ACCEPTED** |
| RED01 | D02 DUPLICATE_OBSERVED_KEY | serialized duplicate P02 row, conflicting occurrence first | **ACCEPTED** |
| RED01b | D02 | byte-identical duplicate P02 row | **ACCEPTED** |
| RED02 | D03 TYPE_CONFUSION | A01 `prepareAttempts` `0` → JSON `false` | **ACCEPTED** |
| RED03 | D04 MISSING_OUTCOME | E02 reduced to key/panel/evidenceClass/invocationId | **ACCEPTED** |
| RED04 | D04 | E01 with no `outputTruncated` (the sealed-C2 omission) | **ACCEPTED** |
| RED04c | D04 | E01 `outputTruncated=false` explicitly | **ACCEPTED** (projects identically to absent) |
| RED05 | D05 SUBJECT/PANEL | observed P01 `panel` → `F4` + self-consistent foreign subject pairs | **ACCEPTED** |
| RED06 | D06 DUPLICATE_ORACLE_FIELD | `P01 decision=deny\|decision=ask` (deny masked) | **ACCEPTED** |

9/9 false-accept probes ACCEPTED — all six defect classes reproduced. Rejection control RED04b
(explicit `outputTruncated=true`) produced exactly 1 mismatch, proving the truncation signal exists
but is defaulted away when absent. Evidence: `w0-c2-red/red-receipt.txt` (`cmd_my66vqy91gpk252d`).

---

## 3. W1 — bounded repair: the ACT-owned strict successor comparator

New file `w1-strict/strict-correspondence.py` (sha256 `749a4379…`). The frozen C2 comparator is
untouched. Validation runs **before** any normalization or projection:

* **D01** exact predeclared run/invocation identity; placeholder labels (`unbound-invocation`,
  `unbound-run`, …) rejected by regex + denylist; the receipt's manifest digest binds the manifest.
* **D02** strict JSON parse rejecting duplicate object property names, plus duplicate observed key
  detection **in-file** (byte-identical included) and **cross-file** before any map is built.
* **D03** per-field exact typed schema: `bool` is explicitly not an integer, no string coercion,
  no Python bool/int equality, enum domains enforced.
* **D04** every projected quantity requires an explicitly present, typed measured field; missing,
  null and out-of-domain are distinct from a measured `false`; a documented explicit relation covers
  the E02 fail-closed projection from both subcontrols' measured facts.
* **D05** panel/family assignment at document and row boundary, plus a **three-way** subject check:
  predeclared manifest == capture envelope == independently recomputed file digests.
* **D06** raw oracle row field names must be unique (same-value and conflicting duplicates both
  rejected); malformed, missing, extra and out-of-domain oracle fields rejected.

**GREEN on the comparator-unit positive fixture**: 21 keys, 37 compared, 37 matched, 0 failures.
All **58 controls rejected** at the intended first failure and all **6 one-site ablations retained**
(each loses the intended rejection while the positive baseline still passes); fixture bytes re-read
with no drift and the baseline restored identically. Evidence: `w1-strict/controls-receipt.txt`
(`cmd_my66y4ldhky5fyvb`). The fixture is explicitly labelled
`SYNTHETIC_COMPARATOR_UNIT_FIXTURE` in its manifest `selection` field — it is a comparator unit
control, **not** an observation, and it is not the correspondence baseline.

---

## 4. W2 — bound capture of the same 21 rows (no new witness campaign)

Capture protocol, in order: (1) PREDECLARE the manifest before execution; (2) run the four existing
named suites through the incumbent runner with the capture context for this invocation only;
(3) build the receipt from measured facts.

Test-local capture boundary change (PRODUCTION_DELTA=NONE, test-only):

* new `apps/vscode/src/sdk/aa0533c3.capture-context.ts` — capture is **OFF by default**; when
  enabled it validates the predeclared context (run id, invocation id, family→file containment
  inside the run-owned capture root, 64-hex subject digests) and writes the single family envelope
  with **exclusive creation (`wx`)**;
* the four witness suites no longer contain any C2 evidence path; `INVOCATION_ID` derives from the
  validated context; rows accumulate within the family and **one** envelope is emitted in `afterAll`;
* **E01** now records the measured `outputTruncated` boolean from the real status seam
  (`command-status-tool.ts:1224`) with an additive assertion that the field is a boolean, plus
  `stdoutLength` — absence can never be defaulted to "not truncated".

All existing behavioural test bodies and real receiving seams are unchanged.

Bound run **`c3-w2-capture-run-0003`**, manifest digest
`3ebb33062737d35bc15d04d930979c9ebf2fd0c0d2b714f53db8227b7a3cbe5b`, subject
HEAD `2e5148ae1fd7f675ce60d687c2354f9ede0484e2` / tree `2f3a0193ad027e3434cda3979f399422528df0ab`,
18 subject files (13 frozen Dafny + capture adapter + 4 witness suites).

| Family | invocation | tests | output digest |
| --- | --- | --- | --- |
| F1 | `c3-w2-inv-F1-0003` | 5/5 | `7de477f1661a83b7742853ef123a4829646a1235e923a702bf21629ff7c101d7` |
| F2 | `c3-w2-inv-F2-0003` | 7/7 | `259ab2178a6ee41549c490c43e2cb803de4472479dad712e5647d9504d93cc2b` |
| F3 | `c3-w2-inv-F3-0003` | 5/5 | `5cbee2f7c33c46d3786b16c49abef9599116c87c7baa94120fa55c53444648b3` |
| F4 | `c3-w2-inv-F4-0003` | 5/5 | `c51e9f8d59bff458e4c07d1f167f28317b0607a1349885e54adf144145d60c2e` |

**22 tests selected, 22 passed, 0 skipped.** Emitted keys: F1 `P01..P05`; F2 `A01..A06` plus the one
declared supporting observation `A04_SENSITIVITY_SETTLEMENT` (never promoted); F3 `T01..T05`;
F4 `E01..E05` — the 21 panel keys plus exactly one supporting observation.

Two honest failures are preserved as incomplete evidence, never overwritten: run 0001
(`incomplete-run-0001-*`) where the exclusive writer correctly REFUSED the per-test re-flush in
F3/F4 with EEXIST (12/22), and run 0002 (`run-0002-*`) which passed 22/22 but reused `-0001`
invocation labels, so it was retired and run 0003 took a fresh capsule with run-qualified identities.
Evidence: `w2-capture/expected-manifest.json`, `run-receipt.json`, `family-F*-suite.log`.

---

## 5. W3 — fresh compiled oracle and strict executable correspondence

The five **frozen** harnesses were re-executed with the already-approved ordinary Dafny runtime at
the same approved target (`dafny run --target:py`), recording raw stdout/stderr/exit per harness.

| Harness | exit | rows | source digest |
| --- | --- | --- | --- |
| `aa0533c2.f1.oracle-harness.dfy` | 0 | 5 | `9461a152bc865f887b2352bd946c80d7cc4b38fd5579b85385c15d0925086233` |
| `aa0533c2.f2.oracle-harness.dfy` | 0 | 6 | `738dac7163fa746316f02f1e1d9bc8c777f9dea49a0b2f801488dbba6979f4d7` |
| `aa0533c2.f3a.oracle-harness.dfy` | 0 | 1 | `9f9c723a6f293d5ab4641343b2ce6135b4daf8f8d3718cb4d9d774f03f65cf0c` |
| `aa0533c2.f3b.oracle-harness.dfy` | 0 | 4 | `5772513d68e2e407de010c65aa96b37fb993a4130642993aecc5060271499619` |
| `aa0533c2.f4.oracle-harness.dfy` | 0 | 5 | `f5af718a1afe068bfadfdb9a9d27edb6f6e85123161efb0b1bd9b9b8a4d45b64` |

5 harnesses, 21 rows, rows digest
`e84c8c63e588a5b7080ee5397a966ba937d6bc92d8fa1a30457a09a26b565e36` — **byte-identical to the sealed C2
oracle rows**. The fresh run reproduced the sealed oracle exactly; nothing was transcribed,
hardcoded or computed from observed rows. Evidence: `w3-correspondence/oracle-receipt.json`,
`oracle-*.log` (`cmd_my672ynbk1dhbo5b`), bound into the run receipt by
`c3-correspondence-driver.py`.

### Strict correspondence on the fresh bound capture — PASS

**21 keys, 37 fields compared, 37 matched, 0 failures.**

Modeled fields (unchanged): P decision/source (10), A attempts/starts (12), T readiness (5),
E processSucceeded/observationComplete (10) = **37**. Non-modeled F1–F4 assertions and evidence
classes are not counted as additional formal correspondences. The supporting observation
`A04_SENSITIVITY_SETTLEMENT` was validated as a supporting F2 observation and excluded, never
promoted. Evidence: `w3-correspondence/correspondence-receipt.txt` (`cmd_my673a1vjamzekhq`).

### Controls executed on the NEW strict bound baseline — 58/58 rejected

Re-executed against the fresh capture (not only against the W1 fixture) through the real
`compare_strict` entry point, i.e. at the parser / loader / receipt boundaries.

| Family | count | result |
| --- | --- | --- |
| D01-UNBOUND | 5 | all rejected at `row-invocation-mismatch` / `unbound-run-id` / `subject-mismatch` / `document-run-mismatch` / `receipt-invocation-mismatch` |
| D02-DUPLICATE-OBSERVED-KEY | 4 | conflicting-first, byte-identical, cross-file, duplicate JSON object property |
| D03-TYPE-CONFUSION | 6 | bool-for-counter, string-for-bool, string-for-int, number-for-bool, invalid enum, null-for-int |
| D04-MISSING-OUTCOME | 8 | E02 metadata-only, E02 partial subcontrol, E01 missing truncation, E03/E04/E05 omissions, null exit code, string-for-bool |
| D05-SUBJECT-PANEL | 7 | row panel conflict, row moved to wrong family, manifest subject change, envelope subject conflict, document panel mismatch, document invocation mismatch, supporting row promoted |
| D06-DUPLICATE-ORACLE-FIELD | 7 | conflicting + same-value duplicates, foreign key, missing row, invalid domain, absent field, malformed field |
| RECEIPT-REPLAY | 7 | output replacement, cross-run manifest digest replay, nonzero exit, empty selection, partial failure counts, wrong runId, wrong output path |
| C2 inherited CTL01–CTL11 | 14 | all rejected |

**58 controls, 58 rejected; 6/6 one-site ablations retained** (each loses the intended rejection
while the positive baseline still passes); baseline PASS 21/37/37/0 and restore PASS.
Evidence: `w3-correspondence/controls-on-bound-baseline.txt` (`cmd_my673v4mx49z3e7h`).

The seven reviewed C2 false accepts are each eliminated by a named control:
D01a/CTL04, D02a/D02b, D03a, D04a/D04b, D04c, D05a/D05g, D06a.

---

## 6. W4 — the two missing core regression suites

Both ran under the incumbent authorised core runner (`~/.bun/bin/bun x vitest run`, vitest 4.1.10),
cwd `sdk/packages/core`, one whole file per command, no filter and no skip:

| Suite | Result | Measured |
| --- | --- | --- |
| `sdk/packages/core/src/runtime/command-policy/command-policy.test.ts` | PASS | 1 file, **47 tests passed** (47) |
| `sdk/packages/core/src/runtime/command-policy/structured-command-risk.cd-cwd-authority.test.ts` | PASS | 1 file, **23 tests passed** (23) |

**Total: 2 files selected, 2 passed, 70 tests selected, 70 passed, 0 skipped.** C1 reported 47 + 23;
those counts were not assumed and were re-measured on this subject. Neither suite appeared in the
C2 renewal receipt. Evidence: `w4-seal/r8-core-renewal.txt`, `r8-core-command-policy.log`
(`cmd_my674em62q1yz3mw`, `cmd_my674hga3equ8wv0`, `cmd_my674l8owqion5sw`).

The 22 F1–F4 assertions are already covered by the bound capture run and were not re-run
gratuitously: capture and correspondence share one execution.

---

## 7. Narrow applicable gates

| Gate | Result |
| --- | --- |
| repository hygiene | **PASS** — 29002 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths |
| constituent extension typecheck (`tsc --noEmit`) | **FAIL — 1 PRE-EXISTING out-of-scope diagnostic**, `src/sdk/slash-command-expansion.ts(203,16) TS2339` |
| scoped Biome on the 5 ACT-created/changed files | **PASS — Checked 5 files, no fixes applied** |

The typecheck failure is in a file last modified by commit `0ef43ea05` (ACT-CLINEMM-MPS-02), **not**
by this ACT; `tsc` emitted **zero** diagnostics for any C3 file. Per ACT scope that out-of-scope
production defect is not repaired and **no type PASS is claimed**. The C2 wrapper-vs-constituent
distinction is preserved: this is the constituent `tsc` result, not a wrapper result. The frozen
core witness's one pre-existing format-only P2 finding is untouched. No gate definition, lint rule,
format policy or tsconfig entry was changed. Evidence: `w4-seal/gate-receipts.txt`
(`cmd_my674uj9w2qhx55i`, `cmd_my674wlhh8ep8gw0`, `cmd_my675s8mnq0f2mex`).

---

## 8. Scope-limited diff

Source changed by this ACT — **test-local capture only**:

* `A` `apps/vscode/src/sdk/aa0533c3.capture-context.ts` (new, ACT-owned capture adapter)
* `M` `apps/vscode/src/sdk/aa0533c2.f1.task-all-admission-reformulation.witness.test.ts`
* `M` `apps/vscode/src/sdk/aa0533c2.f2.runtime-owned-approval-dispatch.witness.test.ts`
* `M` `apps/vscode/src/sdk/aa0533c2.f3.prerequisite-verification-composition.witness.test.ts`
* `M` `apps/vscode/src/sdk/aa0533c2.f4.execution-context-and-honest-output.witness.test.ts`

Per-file change is limited to: the emission boundary (no C2 evidence path, validated capture
context, exclusive single-envelope write), `INVOCATION_ID` derivation, and one additive E01
assertion + two measured E01 fields. **No behavioural test body, receiving seam or assertion was
weakened or removed.** No production module imports the adapter.

Untouched: every frozen Dafny model, harness and include; all 35 C2 evidence files; the C2
comparator; the ledger implementation; corpus rows; gate/format/tsconfig policy.
PRODUCTION_DELTA = NONE. CORPUS_DELTA = NONE. FORMAL_MODEL_DELTA = NONE.

---

## 9. Seal, read-back and final identity

`SHA256SUMS` covers the C3 comparator/driver, the exact revised qualification source, the frozen
model/harness/include hashes, the capture setup and receipt provenance with the actual output
hashes, the raw oracle outputs and receipts, the baseline/control/restore receipts, the missing
core gate receipts, the narrow applicable gates, and this report. The manifest is read back against
the qualifying committed bytes and the read-back is recorded in `w4-seal/sha-readback.txt`
(receipt `cmd_my675k8t4jfkd5dj`).

Commit-self-hash convention: the read-back is performed against the **committed** bytes at the seal
state; no future commit SHA is predicted inside the manifest. The evidence-only seal commit is
verified by exact Git object/tree identity (`w4-seal/final-identity.txt`).

Ledger settlement is not equivalent to D1; the disposition above rests on the executed receipts.

---

## 10. Historic unknowns retained (not closed by this ACT)

LIVE = NOT_OBSERVED · installed artifact UNBOUND · native AA-05-32 W02 A05 materialization
OPEN/PARKED/OPERATOR_OWNED · AA-05-29 publication OPEN/PARKED · C2's wrapper-failure vs
constituent-tsc distinction preserved · C2 R9/R10 decisions carried unchanged, no new unrelated
R9/R10 investigation performed · the frozen core witness's one format-only P2 finding untouched.

**No automatic successor is created.**
