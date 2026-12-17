# ACT-CLINEMM-VTK-BWA-02-C1 — Terminal report

Date: 2026-12-17
Subject (implementation commit): see `implementation-subject.txt` / `SHA-256SUMS`.
Parent: ACT-CLINEMM-VTK-BWA-02 (D6). Evidence anchor verified; parent evidence preserved.

**Disposition: D3 — STRUCTURED_JOIN_RUNTIME_OR_FORMAL_QUALIFICATION_INCOMPLETE**

Named mandatory missing witness:

1. **W2 (formal correspondence) NOT_EXECUTED** — no Dafny model for SJ01–SJ09, no overlay/kernel
   registered in `tools/formal-verification/gate/kernels.ts`, no differential/oracle and no mutation
   campaign for the join-decision policy. The incumbent VTK gate itself runs and PASSES
   (`receipts/vtk-gate-incumbent.log`, exit 0) with a direct PATH (node v26.0.0 at
   `/opt/homebrew/bin/node`, dafny 4.11.0, bun 1.4.4); `nix develop` is blocked by the read-only
   Nix fetcher cache on this host.
2. **W3 partial** — Q06, Q10, Q11, Q12, Q14, Q15 NOT_EXECUTED; Q01/Q03/Q07/Q08/Q09/Q13 only
   PARTIAL (see `experiment-matrix.md`). No necessity mutant was run.
3. **Production activation NOT LANDED** (HALT, per the ACT). The Dogfood Feature Profile wiring
   (`structured-command-join` registry entry, `resolveStructuredCommandJoinMode`, session-host
   pass-through) was written and then REVERTED because activation requires formal correspondence
   first; the full patch is preserved at `artifacts/activation-wiring-pending.patch`.
   Residual: `vscodeTerminal` keeps its distinct 300 s auto-proceed contract unchanged; the real
   default terminal authority (not only `legacyConsumeTerminalPolicy`) was not exercised.

## What WAS delivered (committed)

- **C03 correction** in `apps/vscode/src/sdk/vscode-run-commands-tool.ts`: a non-OK
  `manager.awaitTerminal` result in the admitted join branch no longer falls through into the
  ordinary running envelope. `unknown_job` → truthful "outcome unavailable" error; other codes
  (`await_interrupted`, `await_bound_exceeded`, structurally unreachable from this call) →
  explicit "wait ended without a terminal outcome" error. No fabricated state, success or
  cancellation; no extra launch; abort ownership retained.
- **W1 witnesses (SYNTHETIC_REAL)**: `structured-command-join01.bwa02c1.w1.test.ts` (C01, C03–C08)
  and `structured-command-join01.bwa02c1.c02.test.ts` (C02 scripted-provider runtime) — 9 tests,
  all pass (`receipts/w1-witnesses.log`).
- **Pre-existing baseline**: `vscode-run-commands-tool.background-state.test.ts` fails 6/6 on the
  current subject AND identically 6/6 with the C03 change reverted to HEAD
  (`receipts/background-state.log`, `receipts/background-state-baseline-HEAD.log`). Not caused by
  this ACT; not claimed GREEN.

## Gates on the committed subject

- repository hygiene: PASS
- extension typecheck (`bunx tsc --noEmit` in `apps/vscode`): exit 0
- W1 + C02 witnesses: 9 passed (9), exit 0
- parent BWA-02 + HOBA runtime continuation + ACA: 14 passed (14), exit 0
- dogfood feature conservation: OK (9 switches inventoried)
- VTK gate (incumbent targets): PASS
- background-state: 6 failed (6) — matched baseline failure, NOT_QUALIFIED, not claimed GREEN

## File-system note

Earlier in this task an accidentally created file exists outside the repo at
`/Volumes/UserData/Projects/chistyakov/…/apps/vscode/src/sdk/__tests__/dogfood-feature-profile.test.ts`
(wrong path). Its removal was refused with EPERM by the sandbox; it did not block any evidence
and is not part of the repository.

## Evidence classes

W1 witnesses are SYNTHETIC_REAL (real tool/manager/notification coordinator/runtime; controlled
supervisor and scripted provider transport). No LIVE evidence. VSIX build/install/GUI supervision
remains operator-owned. Historical incident causality remains CAPTURE_INSUFFICIENT.
