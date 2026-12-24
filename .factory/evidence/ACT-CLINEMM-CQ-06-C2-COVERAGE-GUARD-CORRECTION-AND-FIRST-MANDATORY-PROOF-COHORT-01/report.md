# ACT-CLINEMM-CQ-06-C2 — coverage-guard correction and first mandatory proof cohort

TERMINAL_DISPOSITION: D2 CQ06_C2_GUARD_OR_FIRST_COHORT_PARTIAL

## Entry custody (W0)

- root /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review
- origin git@github.com:s1onique/clinemm.git, branch main
- ENTRY_HEAD e0e12dcf82731a1933a96467c51246be6f00bce7 / TREE 38fcdce6c1e46dbc879c230e78b8949e78a3bee3
- tracked/staged tree clean, no stash, single worktree, no in-progress git operation
- predecessor manifests: C1 10/10 OK; ESPC-02 parent all OK; ESPC-02-C1 child 11/11 from its own directory (+6/6 repo-root paths)
- historical renewal-budget acceptance subject b0108faa… is NOT a valid commit object here (cannot establish current provenance)

## Toolchain admission (W0)

Pinned flake `path:./tools/formal-verification` (flake.lock nixpkgs rev 8c91a71d13451abc40eb9dae8910f972f979852f) admitted:
Dafny 4.11.0 (n51w75qr…), Z3 4.16.0 (0zi7hwq…), Node v22.22.3 (k1yy2d1…), host bun 1.3.14.
`~/.cache/nix` is read-only in this sandbox; the SAME pinned shell was entered with
`XDG_CACHE_HOME=/tmp/chistyakov-nixcache`. No toolchain substitution, no dependency change.

## Entry real proof preflight (EXECUTED, pinned devShell)

| model | sha256 | result |
| --- | --- | --- |
| espc02.epistemic-progress-authority.dfy | 7404175515bab372… | 43 verified / 0 errors |
| espc02c1.bounded-observation-history.dfy | 85bf34e126a4ad9a… | 55 verified / 0 errors |
| espc02c1.terminal-absorption.dfy | fe0d87f07ce4bae5… | 42 verified / 0 errors |

## W1 coverage-guard correction (COMMITTED 6f1aefdcd44791a507ba36191c0f8558709aa61d)

CG-RED-01..04 reproduced on the C1 guard BEFORE the edit (cg-red-probe.baseline.log):
all four returned ok=true with no gaps (docs mention + fabricated edge; unobservable
census with hidden stray; archived input blanket-FROZEN; basename-token alias).

Corrected seam (tools/formal-verification/status/proof-coverage.ts):
1. whole-revision census only; a null whole-tree listing is a typed
   POPULATION_UNOBSERVABLE refusal, the known-root listing is diagnostic only;
2. executable route authority is DERIVED from the incumbent registrations
   intersected with the gate roster (KERNELS/OVERLAYS) — selector, symbol, overlay,
   declared scope, non-empty phase roster; manifest-only/unbound/mismatched scopes
   are REFUSED (ROUTE_UNSUPPORTED); text mentions are diagnostics only;
3. consumed-by-route precedence over archive-path classification, with exact-byte
   sha256 bound into the consuming scope; an archived mutant consumed by a route
   with an adverse role stays NEGATIVE_CONTROL;
4. family/scope identity comes from the consuming registration; two declared scopes
   consuming one path are refused (CONSUMING_SCOPE_AMBIGUOUS); pending out-of-cohort
   paths are reported explicitly, never auto-aliased.
Added bounded evaluateCohortCoverage (cohort verdict never implies full coverage).

Executable results: proof-coverage.test.ts 15 pass / 0 fail (incl. CG-RED-01..04 GREEN,
real-gate-derived positive edge, negative-support conservation, historical exclusion,
bounded cohort cases); freshness-status + ci-qualification 58 pass / 0 fail (C1 C03/C05/IT3 repairs stay green).

## Measured census after correction (real HEAD, read-only)

trackedDfy 389 = ACTIVE_MODEL 174 + NEGATIVE_CONTROL 111 + FROZEN_HISTORICAL 104 + UNCLASSIFIED 0.
ok=false. gaps: PROOF_ROUTE_MISSING 158, CQ_ENROLLMENT_MISSING 158, CONSUMING_SCOPE_AMBIGUOUS 2,
ROUTE_UNSUPPORTED 8. Supported routes: 7 kernels + 6 gate targets + VTK-10 canonical artifact.
Pending out-of-cohort 158 canonical proof inputs (AA-02..AA-05, HAA, DHP, CCC, CFP, SDT, TDP, VCC,
BRQ, VTK-CA, ESPC and others) remain explicitly PENDING — not historical, not enrolled, not claimed.

## W2 renewal-budget (PARTIAL: genuine gate PASS, no accepted CURRENT)

`nix develop path:./tools/formal-verification --command bash tools/formal-verification/qualify.sh --kernel renewal-budget`
on the committed W1 subject: EXIT 0, QUALIFICATION_VERDICT=PASS, receipts
EXECUTABLE_QUALIFICATION PASS and FINAL_COMPOSED_QUALIFICATION PASS
(steps 1–7 base proof incl. Dafny verify + audit, 8 differential 504/504 unique keys,
9 domain, 10 authority, 11 conservation 9000/0 mismatches, 11b normalization 3/3,
then correspondence/composition/adversarial).
Attempt 1 failed at DIFFERENTIAL 512 vs 504; cause proven to be a FORCE_COLOR=1/NO_COLOR=0
environment artifact in the bun warning stream (env -u NO_COLOR -u FORCE_COLOR yields exactly 504 rows).
NOT DONE: no successor receipt was accepted into accepted-receipts.index.json, so
`ci-qualification.ts --mode check --ref HEAD` still exits 1 (committedAcceptance=false).
The run also predates the evidence commit, so final-subject re-observation is still required.

## W3 ESPC-02 composed route — NOT IMPLEMENTED

No typed ESPC gate/registration/selective-requalify route was introduced; parent and F02/F08
correspondence/mutant harnesses were NOT re-executed. Only the three model verifications above ran.

## W4 bounded mandatory cohort policy — NOT IMPLEMENTED

The mandatory CI consumer still enforces the single frozen scope vtk-kernel.renewal-budget /
RENEWAL_BUDGET_PROOF_RECEIPT; the bounded first-cohort policy and its rejection tests are not implemented.

## Tests / hygiene / typecheck (on 6f1aefdcd)

repository-hygiene PASS (26307 tracked paths), @cline/vscode typecheck EXIT 0,
proof-coverage 15/0, freshness-status + ci-qualification 58/0.

## Production runtime delta

NONE. Only tools/formal-verification/status/proof-coverage.ts(+test) and ACT-owned evidence changed.

## Reopen condition

1. accept a freshly executed renewal-budget receipt for the FINAL subject (not an obsolete HEAD);
2. implement and execute the ESPC-02 composed route (parent + F02 + F08 positive verification,
   fresh ESR-01/host witnesses, designated mutants) through the incumbent gate/selective requalification;
3. implement the bounded mandatory cohort policy with missing/unsupported/stale/candidate-only refusals;
4. re-run strict CQ + ci-qualification --mode check at the final HEAD and re-attest.
