# ACT-CLINEMM-VE-BRQ-01 — BRQ-02 successor formal work order

Terminal disposition: D1 — BRQ01_PRODUCTION_RECON_AND_CONTRACT_READY.

## Purpose
Establish the formal Dafny specification and prove the pure classification and credit-admission
relations against the frozen BRQ-01 comparison contract, using the incumbent development-only formal
toolchain only.

## Discovered toolchain (verified on this host)
- Directory: `tools/formal-verification/` (NOT a runtime dependency; README states packaging-gate use).
- Gate entrypoint: `tools/formal-verification/gate/vtk-qualify.ts`, invoked:
  `nix develop path:./tools/formal-verification --command bash tools/formal-verification/qualify.sh`
  (and `--adversarial`). `dafny --version` → 4.11.0 on this host; Boogie/Z3 pinned by flake.
- Existing pattern to follow: overlay annotated-source + Dafny harness + differential driver +
  semantic mutation campaign + frozen contract + proof receipt (see VTK-03/06, kernel roster
  `tools/formal-verification/gate/kernels.ts`).

## Formal model target (pure core; refine during BRQ-02)
- Finite explicit Dafny domain: CaseId (file/suite/name/parameter), CaseOutcome/PASS/FAIL/SKIP/ERROR,
  bounded FailureSignature with explicit UNKNOWN, ordered roles BASELINE/SUBJECT, host-supplied
  completeness/comparability/authority/applicability booleans as explicit facts.
- Use maps/sets or validated unique sequences (duplicate keys invalid, not coalesced). Invalid encoded
  facts refused at boundary, not erased by normalization.
- Two relations: (a) total deterministic classification → PASS|BASELINE_PRESERVED|REGRESSION|
  INDETERMINATE; (b) separate total credit-admission consuming comparison result + independent
  obligation/receipt authority facts, preserving the incumbent absolute relation as its own branch.

## Theorems (must prove soundness AND useful positive non-vacuity cases)
- BRQ-P01 total/deterministic/mutually-exclusive; invalid/incomplete/incomparable ⇒ no relative credit.
- BRQ-P02 PASS ⇒ every required subject case executed/pass, nonempty scope, no subject failures.
- BRQ-P03 BASELINE_PRESERVED ⇒ conserved inventory + nonempty subject failures each independently
  equivalent to a baseline failure (never count-only).
- BRQ-P04 comparable novel/non-equivalent subject failure ⇒ REGRESSION even with unchanged/improved
  totals; unknown comparability/equivalence and coverage loss fail closed.
- BRQ-P05 absolute obligation cannot be settled by a BRQ result alone, incl. BRQ PASS; absolute-only
  behavior conserved on the incumbent accepted domain.
- BRQ-P06 non-regression credit ⇒ explicit committed relative authorization + trusted/current paired
  evidence + exact scope/binding + required assurance + current epoch + (PASS or BASELINE_PRESERVED);
  REGRESSION/INDETERMINATE cannot confer credit.
- BRQ-P07 changing any identity/epoch/role/binding or invalidating evidence precludes reuse under the
  old authority; candidate verdict cannot advance baseline; only explicit authorized transition
  changes epoch.
- BRQ-P08 reordering case observations without changing canonical map does not change classification;
  duplicate/ambiguous keys invalid; adding a newly failing required case cannot preserve debt.

## Required qualification evidence for BRQ-02
1. Machine-checked Dafny model + named theorem closure; verifier version/solver/command/exit/source ids/
   receipt. No assume/axiom/verify-false in the target closure.
2. Executable reference oracle/compiled model + real-domain differential against production pure core
   (after BRQ-04 integration); matrix includes clean, preserved, reduced debt, replaced, new, missing/
   duplicate/skipped, unknown equivalence, forged/stale/cross-role, policy change, assurance mismatch.
3. Named semantic negative controls (count-only comparison, accept incomplete inventory, confuse
   relative/absolute credit, accept stale baseline, ignore equivalence) recorded as expected theorem/
   test failure; exercised at the real producer/consumer boundary after integration.
4. Production correspondence: every normalized input/authority fact mapped to actual host observer/
   validation/consumer; execute real route through committed qualification effect; show relative
   positive control + conserved absolute pass/refusal; bounded integration into canonical gate roster.
5. Exact subject identity, proof files, scope, toolchain, logs, differential/mutation results + manifest;
   distinguish formally proved vs finitely tested vs inferred.

## Constraints
- No second formal stack; no runtime Dafny dependency; no change to incumbent absolute semantics.
- Decision owner remains the incumbent TS pure decision module (do NOT migrate to another language).
- Evidence limitation carried forward from BRQ-01: `parseCommittedSubjectCheckResult` currently
  discards per-case identity; BRQ-03/04 must extend the parser or add a validated raw-JUnit extraction
  before the production differential can consume real case data.

## Reopen / next-step conditions
- BRQ-02 may start formally on the pure contract above immediately.
- BRQ-03/04 cannot complete correspondence until the per-case extraction seam exists.
