# ACE-02-C5 W4 — terminal report

## Disposition

**D2 — `ACE02_C5_BOUNDED_EXECUTABLE_QUALIFICATION_RESIDUAL`.**
`SOURCE_QUALIFICATION = NOT_CLOSED` (D1 requirements are not met).

## Delivered with executed evidence

### W0 — admission (`../admission.md`)

- ENTRY_HEAD `1ade5a72c07c691980a359ed5e58d3074fb678eb`,
  ENTRY_TREE `ed97983f33ec2342009d161a447877689fc2c413`, branch `main`, clean tracked status.
- Frozen C4 artifacts and C4 evidence re-hashed and matching the ACT anchors; protected stash and
  four foreign worktrees preserved.
- Host gates verified on the ENTRY committed subject: `repository-hygiene`
  (`executable-evidence:cmd_my7x8u59zfwi3dt7`) and `extension-typecheck`
  (`executable-evidence:cmd_my7x8xoodmuws9e8`). These are ENTRY observations only.

### W1 — comparator totality (`../w1/report.md`)

- **W1a RED (unchanged C4 comparator, unchanged C4 inputs)**: empty oracle → exit **0** with
  `normalPass=true`, 0 comparisons (Q1); original 20-pair oracle → 12 matched / 2 mismatched of 14
  compared, exit **0** (Q2); undeclared extra oracle pair → exit **0**; missing declared oracle
  pair → exit **0**. Set inventory derived from the actual files: 23 declared keys / 107 declared
  fields, 24 runtime keys / 113 observed fields, 20 oracle pairs, 14 compared, 93 declared fields
  without oracle counterparts, 6 undeclared oracle pairs.
- **W1b total strict C5 checker** `tools/formal-verification/verification/ace02c5.strict-comparator.ts`:
  tokenizer-based strict JSON (decoded duplicate properties rejected), declared type grammar with
  ordered nested vectors and exact integers, M = R = O totality with no intersection relaxation,
  per-family counts, qualifying receipt binding (subject HEAD/TREE, manifest/checker sha, per-role
  child roster, exit/signal/error/timeout, transport decode of raw stdout, measured emission count,
  rows/stdout/stderr digests, worktree and committed-blob source hashes, selfqual-child rejection),
  exit 0 only on zero admission errors + zero mismatches + non-empty contract.
- **W1c machinery qualification**: 25 controls, `allExpectationsMet = true`; GREEN exit 0;
  24 negative controls nonzero for their intended cause (including the original C4 real panel
  rejected as incomplete); one-site totality-guard ablation reproduces the empty-oracle false
  accept at exit 0 and, after byte-identical restore, returns to exit 1.

## Not delivered — precise residuals

| Obligation | Missing executable evidence |
| --- | --- |
| `c5-runtime-capture` (W2a) | Corrected C5 row/field/arm schema; machine-checkable reconciliation of the 107 C4 declared fields, the 6 omitted `N06_foreign_binding` runtime fields and the 6 oracle-only pairs; additive real capture of the missing seam observations (N01 strict registration/validator through the AgentRuntime input boundary, N06/Q3 foreign/stale/revoked receipt & occurrence identity at the receiving seam, N08 declined vs approved ASK settlement and at-most-once, F02 both arms, F04 consistent incomplete-prepare/output arms, F03 separation, typed vectors/operands for N02/P02/P04/Q1/Q2/N10, V1 and the three V2 promotion paths). |
| `c5-formal` (W2b/W2c) | Versioned additive `ace02c5.*.dfy` adapter/harness encoding the actual V1 final reason/disposition and the three production V2 promotion paths (parser-proven promotion, mode-ALL opaque authority, structure-caused promotion) plus receiving identity/phase; fresh `dafny verify` and separate `dafny audit` (none executed in this session); renewal of the 13 frozen C2 semantic mutants; new load-bearing C5 semantic mutants; compiled oracle (`dafny run --target:py`) over the complete roster with raw child receipts. |
| `c5-correspondence` (W3) | Exact committed-subject correspondence of the complete panel through the total checker; per-family expected/admitted/matched counts; the mandatory intended-cause negative control roster against the actual panel; necessity ablations at the value-compare and receipt guards. |
| `c5-final-qualification` (W4) | Focused regression roster, scoped Biome on ACT-owned paths, renewed `repository-hygiene` / `extension-typecheck` host gates on the qualifying subject, evidence `SHA256SUMS` with independent worktree + committed-blob readback. |

## Final subject of this session

- W1 code+evidence commit: `2a4efebbb7fc738788e1bd75548a3bf477645f15`
  (tree `97d7b7d31d6f2737fc34a2abd200a12abc669304`).
- Followed by an evidence-only commit recording the excluded derived copies.

## Delta and scope

- Additive only: `tools/formal-verification/verification/ace02c5.strict-comparator.ts`,
  `ace02c5.selfqual.child.ts`, `ace02c5.selfqual.runner.ts`, and the C5 evidence root.
- PRODUCTION_DELTA = NONE, CORPUS_DELTA = NONE, EXISTING_FORMAL_MODEL_DELTA = NONE.
- C4 artifacts, C4 evidence, C2/C3 evidence and the C2/C3 formal models were not modified.
- No gate, permission, scanner allowlist, architecture or instrumentation change was made.

## Evidence classification

- Actual executable observations: the RED exit codes/summaries, the 25 W1c control outcomes, the
  ablation pair, the two ENTRY host-gate verifications.
- `EFFECTIVENESS` remains `MEASURED_STRICT_REDUCTION` inherited/reconfirmed only for the narrow
  C2/C4 synthetic-real F01 case; nothing in this session re-measured it.
- `LIVE = NOT_OBSERVED`, `MODEL_ADOPTION = NOT_OBSERVED`, `INSTALLED_ARTIFACT = UNBOUND`,
  `OS_STARTS = NOT_OBSERVED`, `WAIT_REDUCTION = NOT_MEASURED`, `CONTAINMENT` = actual observation
  class only (no OS containment claim).
- No full correspondence and no D1 claim is made.
