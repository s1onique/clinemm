# ACT-CLINEMM-OPD-01-C9-C2-C17 — P− denied outcome and executable qualification closure

`PRODUCTION_DELTA=NONE`
`EXISTING_FORMAL_MODEL_DELTA=NONE`
`OTHER_P_R_H_Q_QA_X_GLOBAL_OPD=NOT_REOPENED`
`OVERALL_P_C9C2_OPD_DISPOSITION=NOT_PROMOTED`

## 1. Entry custody (W0)

Entry checkout `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`,
origin `git@github.com:s1onique/clinemm.git`, branch `main`. Two qualification-only
files were untracked at entry and adopted in place (never deleted or reverted);
their baseline bytes are preserved under `evidence/c16-admitted-baseline/`:

| file | SHA-256 at entry |
| --- | --- |
| `apps/vscode/src/sdk/__tests__/opd01c9c2c16.p-minus-decision-terminal-correspondence.test.ts` | `bcb636460b27503db2b16675f01d2a5a072fd09c95c755cc8f682358b0dce487` |
| `apps/vscode/vitest.config.opd01c9c2c16.ts` | `021198cad9a185cded07ab35e0bdb4c1a4e70bfe62942aa15ef6c105c3a4d84f` |

The C14 seal (`SEAL_MANIFEST.txt`, 118/118) and the C15 `SHA256SUMS` (76/76) were
conserved unchanged; no predecessor model, harness, comparator, test, config or
seal was edited.

## 2. W1 — corrected C16 capture (commit `df5b56ed0`)

The baseline RED was re-executed fresh before any edit (8/9 rows,
`C16_NEG_05_DENIED_OUTCOME` absent, `deniedOutcomes=[]`).

Bounded P1 corrections, all qualification-only:

* **P1.1** — row 05 is taken at the GENUINE producer boundary (the awaited
  `tool-finished` event inside `runtime.subscribe`, iteration 1), correlated to
  the actually-requested tool identity, `message.role=tool`, exactly one
  tool-result part, `isError===true` and the production rejection suffix. The
  CONSUMER is observed independently at the real second `AgentModelRequest`
  reading the production `AgentMessage.content` field (the predecessor read
  `request.messages[].parts`, which is always empty there).
* **P1.2** — `typeof approved === "boolean"` is required; a malformed or absent
  approval is counted in `malformedApprovals` and fails closed. NO is never
  inferred from request text, missing execution or a missing approval.
* **P1.3** — `orderedRoster()` sorting/filtering was replaced by a
  duplicate-aware, order-strict `validateChronologicalRoster` that emits the
  identical rows; settlement classification is source-mapped
  (`EFFECTIVE_TERMINAL_BRANCHES`) and bound to the actually-admitted occurrence;
  required waits fail closed with recorded timeouts; evidence is frozen before
  cleanup.

Fresh witness run: 9/9 rows, 35 fields per row, one live resolution
(`approved=false`, `approvedType=boolean`, `resolutionCount=1`),
`executorAdmissions=[]`, one authorized terminal verdict, exactly one effective
settlement, `runStatus=completed`, `timeouts=[]`.

## 3. W2 — C17 model, harness and strict comparator

New versioned files (no C16 model existed):

* `tools/formal-verification/verification/opd01c9c2c17.p-minus-decision-terminal-successor.dfy`
  — C17Resolution / C17Obs with additive counters, `ApplyC17` delegating the
  inherited P+ operations to the frozen C12 successor, a 9-row expected trace and
  adverse witnesses, lemmas L0–L6.
* `…c17.p-minus-decision-terminal-successor.harness.dfy` — executes the composed
  model and emits the expected rows from executed state (no copied constants).
* `…c17.p-minus-correspondence-comparator.ts` — schema v3, ordered 9-row roster,
  35 ordered fields, closed vocabularies, per-row invariants, raw-identity
  predicates evaluated BEFORE comparison (zero rows/fields consumed on refusal),
  never sorts.

`dafny verify`: 18 verified / 0 errors. First strict compiled comparison:
**9/9 rows, 315/315 fields, 0 mismatches, problems=[]** (commit `8ce5a0d64`).

## 4. W3 — executable qualification

**W3b** — the ACTUAL invoked closure was derived (16 files reachable from the
harness, not a prescribed number). Fresh `dafny verify` and `dafny audit` on each
module separately: 32 commands, all exit 0, 16/16 verify with 0 errors, 16/16
audit with 0 findings, no project `assume`/`axiom`/`verify-false` (commit
`a77d20ab3`, receipts under `evidence/w3b/`).

**W3a** — versioned C17 adapter/runner (`evidence/c17_admission.py`,
`evidence/run-c17.py`) reusing the SAME frozen C14 in-process trusted token
(`A.TrustedInvocation`/`A._MINT` via `A.mint_invocation`), the SAME real
`A.Dispatcher`, and the C15 strict duplicate-key refusal. Admission requires the
live token, a runner-owned outside-repo scratch with matching ownership token,
exact HEAD/TREE and clean worktree, derived==staged==committed-blob closure,
ordered step roster with true argv/cwd/exit 0, the C17 comparator in argv, raw and
ACTUAL executable identity (realpath/size/name/sha) inside admitted roots, plus a
pre/post dispatch recheck. Positives:

| run | subject | result |
| --- | --- | --- |
| `c17-positive-baseline` | `f88acecde` | admitted, closure 16, 1 dispatch, qualifyingGreen |
| module provenance | `497b39ed8` | admitted, 1 dispatch, LOADED=2 (core dist + agents dist), RESOLVED 35, TRANSFORMED 2 |
| `c17-positive-replay` | `b8c7fd98b` | admitted, closure 16, 1 dispatch, qualifyingGreen, distinct run identity |

**W3d** — 18/18 strict-comparator controls refused true mutated raw inputs
(duplicate/missing/extra row, order permutation, duplicate field key including
the same value, missing field, wrong type, undeclared field, identity collapse,
explicit YES in a NO trace, malformed approval boolean, nonzero executor, wrong
generation, wrong terminal writer, zero rows, duplicate settlement, inconsistent
raw projection) with the baseline remaining GREEN (commit `08c6380ae`).

**W3c** — all seven N-M1..N-M7 semantic mutants staged in external scratch on a
byte-exact closure, one anchor each (occurrences 1), mutated-module verify:

| id | verify exit | failing lemma(s) |
| --- | --- | --- |
| N-M1 slot-not-consumed | 4 | C17_L1, C17_L4 |
| N-M2 resolve-affirmative | 4 | C17_L1, C17_L3, C17_L4, C17_L6 |
| N-M3 executor-admitted-after-denial | 4 | C17_L2 |
| N-M4 producer-loses-resolution-gate | 4 | C17_L3, C17_L6 |
| N-M5 new-dispatch-on-continuation | 4 | C17_L4 |
| N-M6 terminal-by-accepted-owner-always | 4 | C17_L5 |
| N-M7 duplicate-settlement-allowed | 4 | C17_L6 |

Baseline verify 0; zero survivors; no parse/type/tool failure counted as a kill.
Two survivor candidates (C11 and C12 guard bypasses) were eliminated as
equivalent w.r.t. the observed contract and replaced by a reachable
non-equivalent representative rather than tallied (commit `b8c7fd98b`).

## 5. Honest classification and limitations

* Every semantic mutant kill is PROOF-level (verifier RED with a named failing
  lemma). The C17 lemmas cover each class, so no mutant reached the compiled
  stage; no compiled-mutant kill is claimed.
* `evidence/w3a-module-provenance/` establishes that the real witness process
  loaded the compiled `sdk/packages/core/dist/index.js` and
  `sdk/packages/agents/dist/index.js` (not the base-config stub).
* W3e replay was executed from the clean committed subject `b8c7fd98b`; the
  unfiltered route conservation executed afterwards on `465577600` with 3 test
  files / 5 tests passing (see `evidence/w3e-route-conservation.md`).
* This ACT qualifies a bounded P− qualification only. It does NOT promote the
  overall P/C9C2 OPD disposition, and no operator handoff is claimed.

## 6. Evidence map

`evidence/w0-*` baseline RED · `evidence/w1-*` corrected witness ·
`evidence/w2-*` model/harness/comparator receipts · `evidence/w3b/` per-file
verify+audit · `evidence/w3a-positive-baseline/`, `evidence/w3a-module-provenance/`,
`evidence/w3e-replay/` trusted-invocation receipts · `evidence/w3a-controls/`
22/22 admission refusals with zero dispatch · `evidence/w3d-controls/`
18/18 comparator controls · `evidence/w3c-mutants/` semantic mutant campaign ·
`evidence/c16-admitted-baseline/` entry bytes.

`SHA256SUMS` is the single authoritative manifest over the evidence tree.

