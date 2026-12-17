# ACT-CLINEMM-VTK-TOCA-01-C2 — Terminal Report (PARTIAL)

Date: 2026-12-17. Branch `main`.

## Identity

- ENTRY_HEAD / TREE: `c84fc31b92614b93c06278c1001417131b1df955` / `ff13252b497a1d76feff5d629dc49ced446d19a9`
  (matches the reported C1 closure `c84fc31b`; ancestry linear from ENTRY — no divergence).
- Work commits on this subject:
  - `43cb407de` W0 — deterministic verifier budget + first paired actual-production/model trace
  - `26edd0c34` W1 — fail-closed correspondence gate + frozen C1 evidence root
  - FINAL_HEAD at report time: `26edd0c34` (evidence-only closure follows).
- Protected stashes (unchanged, exact identity preserved):
  - `cb839fdfc7e47df720c924c98b9ec6a744b0226d` (stash@{0} `daf01-wip`)
  - `7e501263a5a52a1793458e4d273ab29f9622461d` (stash@{1} `WIP DURABLE-JOB-OBSERVATION-CORRECTION-02`)
- Predecessor evidence roots `.factory/evidence/ACT-CLINEMM-VTK-TOCA-01/` and
  `.factory/evidence/ACT-CLINEMM-VTK-TOCA-01-C1/` preserved byte-for-byte (the C1 root has
  no SHA-256SUMS; its existing bytes were only inventoried, not rewritten).

## Model / bridge / gate identities (C2 subject)

- Corrected model `tools/formal-verification/verification/vtk_toca.terminal-authority.dfy`
  SHA-256 `fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f` (byte-conserved; NOT modified).
- Harness `vtk_toca.execution-harness.dfy` SHA-256 `0619be4c…b12ad` (byte-conserved).
- Formal gate `vtk_toca.formal-verify.ts` SHA-256 `6877824be5772d6e2017fbc477b1a2dae194cdefe90e67eec1f0279d1cab10d1`
  (C2 change: explicit `--verification-time-limit:120`; acceptance contract unchanged).
- Correspondence gate `vtk_toca.correspondence.ts` SHA-256 `449aa752…4a0`.
- Bridge `apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c2.bridge.test.ts` SHA-256 `b646f657…de0`.

## Executed fresh evidence (this subject)

- Q02/Q03 proof closure: fresh gate run `w0-inv2/formal-verify` → exit 0,
  `VTK_TOCA_FORMAL_VERIFY=PASS verified=130 rows=35`, ERRORS=0 TIMEOUTS=0 AUDIT_FINDINGS=0,
  no-bypass CLEAN, harness exact (35 rows), 9/9 semantic pairs differ.
- Run `w0-inv1/formal-verify` FAIL preserved (129 verified, 1 timeout at default 30 s).
  First discrepancy: the C1 gate invoked `dafny verify` with the toolchain DEFAULT per-lemma
  limit; `T02_UnchangedEpisodeBound` needs ~34 s here while proving sound (130/0 at 120 s).
  Classification: toolchain/gate determinism, NOT a proof error, NOT a production defect.
  Hardened by pinning the budget; timeout still fails closed.
- W0 paired trace `w0-bridge/run2/bridge.log`: model rows == production rows EXACTLY
  (`s0|held=|settlements=0` … `s3|held=|settlements=1`); resultClass `evicted_receipt`.
  Run1 FAIL preserved — classified PROJECTION OMISSION (receipt-backed observation-time
  settlement via `consumeTerminalReceipt` vs deferred-commit return); corrected projection.
- W1 correspondence gate `w1-corr-run1/corr/correspondence-receipt.txt`:
  `VTK_TOCA_CORRESPONDENCE=PASS EXACT_ORDERED_EQUALITY=EXACT STEP_COUNT=4`.
- Q11 `cd apps/vscode && bun run check-types` → TYPECHECK_EXIT=0.
- Q12 `bun run verify:repository-hygiene` → PASS (18697 tracked paths, 0 ephemeral fixtures).
- Working tree clean after the two commits.

## Not completed (honest gaps)

- W1: only ONE correspondence scenario (receipt-discharge) is bridged; the mandated
  C01–C14 roster (containment precedence, canonical ownership, multi-obligation /
  multi-generation / multi-scope composed traces, R01–R10, rejected events) is NOT implemented.
- W2: C13 necessity/ablation and C14 predecessor regression replay were NOT executed in C2;
  M01–M13 were NOT re-run fresh for C2 (C1 historical results are not C2 results).
- W3: TOCA is NOT registered in the canonical VTK registry (`kernels.ts`) / dispatch
  (`vtk-qualify.ts`); scoped/unscoped canonical gates (Q09/Q10) NOT run.
- W4: full Q01–Q15 frozen-subject closure, evidence SHA-256SUMS, board update, and terminal
  report were NOT completed.

## Disposition

**D2 — formal core qualified within explicit abstraction; correspondence/integration partial.**

First unmet boundary: the complete C01–C14 executable production correspondence through
actual seams plus canonical VTK registration/dispatch (Q09/Q10). Exact reopen: implement the
full mandatory roster correspondence and register TOCA exactly once in the canonical gate,
then re-freeze the subject and execute Q01–Q15. No production defect (D3) established; no
live or universal-refinement/liveness claim. Ledger attestation is not engineering qualification.
