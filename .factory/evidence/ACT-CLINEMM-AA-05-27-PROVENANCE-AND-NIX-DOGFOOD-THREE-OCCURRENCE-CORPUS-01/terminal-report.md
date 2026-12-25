# ACT-CLINEMM-AA-05-27-PROVENANCE-AND-NIX-DOGFOOD-THREE-OCCURRENCE-CORPUS-01

Terminal disposition: **D1 AA05_27_PROVENANCE_NIX_BOUNDED_SOURCE_COVERAGE_QUALIFIED**

Bounded coverage/classification, NOT all T objectives delivered. Exact remaining
OPEN sub-objectives are named below.

## W0 — corpus 85 -> 88 (custody)

- Generator: `w0/append-occurrences.py` (ACT-owned, fail-closed: wrong digest /
  count / roster, key collision, changed/reordered predecessor, cohort mismatch).
- Successor: `w0/workload-ledger.json` — 88 unique keys (T01..T03 appended),
  per_cohort I7 J7 K25 L5 M5 N6 O5 P4 Q5 R9 S7 T3 (= 88), first-85 rows
  JSON-deep-equal to the frozen AA-05-26 ledger
  (`0abef7d144097e5d2fa75ab5dbe24b2813fcb01e6fd9189f9ed870724d5c2039`).
  Successor sha256 `d25bb006d7d3b57dfcac7b5be433631a9ddf18a8002389ae1de81302608107ce`.
- Supporting observations excluded from the positive denominator: 3
  (SUP-01 tree identities for multiple revisions = not a 4th occurrence;
  SUP-02 Bun-test card = not Nix evidence, agent prose = context only;
  SUP-03 no host policy / terminal receipt / artifact binding).

## W1 — coverage discriminator at the real registered seams

Witness: `apps/vscode/src/sdk/aa0527.provenance-nix-workload.witness.test.ts`
(10 tests, GREEN), emitting `w1/observed-rows.txt` (AA0527_OBS).

- **T01** custody + bounded inventory, two independent roots: DELIVERED at the
  real `inspect_git` + `list_repository_files` seams; raw stash/worktree entry
  lists, origin URL and credentials stay a BOUNDARY (never disclosed); two-root
  authority DELIVERED (A admitted, B unbound refused, zero disclosure); bounded
  inventory DELIVERED (complete/missing/refused/cancelled/truncated distinct).
  Origin-identity COMPARISON across A and B is **OPEN** (no approved two-root
  comparison mechanism; `inspect_git` emits no origin URL).
- **T02** immutable subject lookup: DELIVERED at the real `inspect_git_history`
  mode=commit seam (HEAD/ancestor exact tree; reorder keyed by identity;
  abbrev/ref-expr/branch/malformed/untrusted never yield a tree). Exact local
  ref-NAME check and unreachable provenance object are a BOUNDARY (closed schema
  rejects a refname; no ref-verify capability).
- **T03** Nix gap: **OPEN** — the closed `TOOLCHAIN_VERIFICATION_CATALOG` and
  `TOOLCHAIN_READINESS_REQUIRED_TOOLS` contain exactly bun/bunx/node/npx;
  nixPresent=false and no launch is available for nix. A bounded Nix-only
  extension was NOT undertaken (the four-tool contract is conserved). Reopen
  condition: an operator-authorized ACT adds a single fixed `nix` identity.
- Actual production delta: **NONE.** No production source changed.

## W2 — additive Dafny qualification

- Model: `tools/formal-verification/verification/aa0527.provenance-nix-workload.dfy`
  (self-contained, additive; F1..F7 with non-vacuity witnesses).
  `dafny 4.11.0 verify` -> **89 verified, 0 errors**.
- Audit: `dafny audit` -> **0 findings**; no assume/axiom/verify-false/extern.
- Oracle harness: `aa0527.correspondence-harness.dfy` (`dafny run --target:py`)
  -> `w2/oracle-rows.txt` (15 rows: 10 matched + 5 model-only).
- Comparator: `w2/compare-rows.py` -> **CORRESPONDENCE_PASS**
  (oracle 15, observed 10, matched 10, model_only 5, mismatches 0), receipt
  `w2/receipt.json`. Selftest: 12/12 perturbation controls flip PASS->FAIL
  (SELFTEST_ALL_REJECTED=True).
- Mutation controls: `w2/make-mutants.py` -> 7/7 one-change mutants rejected at
  the intended obligation, baseline restored green (89 verified, 0 errors).

## W3 — short gates and committed handoff

- Focused regressions, focused lint, repository-hygiene and extension-typecheck
  run on the committed subject (see `w3/*.log`, `w4/final-head.txt`).

## Honest evidence classes

Installed identity **UNBOUND**; MODEL_SELECTION **NOT_EXECUTED**; LIVE
**NOT_OBSERVED**; UX_IMPROVEMENT **UNMEASURED**. Three displayed pending cards
are NOT three proven committed approvals or waits. Verified invocation (in any
future Nix repair) establishes only bounded version-probe availability, never
devshell/pin/flake/test readiness.
