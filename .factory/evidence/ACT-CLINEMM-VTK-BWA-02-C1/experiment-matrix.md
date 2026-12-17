# ACT-CLINEMM-VTK-BWA-02-C1 — Experiment matrix

Date: 2026-12-17. Evidence classes: SYNTHETIC_REAL (real runtime/tool/manager/notification
coordinator + controlled supervisor and scripted provider transport), STRUCTURAL, NOT_EXECUTED.
No LIVE evidence in this ACT.

## W1 — discriminator witnesses (executed)

All witnesses pass on the working subject (`receipts/w1-witnesses.log`, `receipts/w1-parent-hoba-aca.log`).
Files: `apps/vscode/src/sdk/__tests__/structured-command-join01.bwa02c1.w1.test.ts` (C01, C03–C08)
and `structured-command-join01.bwa02c1.c02.test.ts` (C02 scripted-provider).

| ID | Scenario | Result | Evidence |
| --- | --- | --- | --- |
| C01 | join vs yield with same process crossing soft threshold | PASS — join stays pending, one launch, no provider continuation; yield admits the running-envelope continuation | w1 test; C02 join arm |
| C02 | scripted provider after running result | PASS — YIELD admits a second dispatch while command running; JOIN admits none before terminal, then exactly one post-terminal continuation | c02 test (real `AgentRuntime` + scripted `AgentModel`; 1 launch each) |
| C03 | await returns non-OK / unavailable / interrupted | PASS (correction landed) — non-OK no longer falls through to running envelope: `unknown_job` → truthful unavailable error; other codes → explicit wait-ended error; no fabricated state/success/cancel | `vscode-run-commands-tool.ts` C03 branch; w1 test |
| C04 | terminal before/after wait registration, retention pressure | PASS — fast-exit joined arm returns correlated terminal result once; retention/FIFO arm truthful unavailable | w1 test |
| C05 | caller abort and hard deadline | PASS — caller `context.signal` abort yields truthful cancelled failure (not success, not running envelope), one launch, exactly one disposition | w1 test |
| C06 | production builder + wrapper ceiling | PASS — `createVscodeExtraTools` join mode sets run_commands `timeoutMs >= DEFAULT_EXECUTION_DEADLINE_MS + 60_000`; yield keeps 60_000 | w1 test |
| C07 | concurrent joined + detached invocations | PASS — distinct job ids, detached returns running envelope, joined returns own terminal result, independent completion | w1 test |
| C08 | explicit `cancel_command` | PASS — being cancelled through the model-facing tool cancels the joined invocation truthfully (`success:false`, `cancelled` text, manager state `cancelled`), no detach | w1 test |

## W2 — Dafny proof and executable correspondence: NOT_EXECUTED

- No Dafny model SJ01–SJ09 was authored; no new overlay/kernel was registered in
  `tools/formal-verification/gate/kernels.ts`; no differential/oracle; no mutation controls.
- The canonical VTK gate was run over the INCUMBENT targets only: `QUALIFICATION_VERDICT=PASS`
  (exit 0) with `/opt/homebrew/bin/node` + system `dafny 4.11.0` + bun 1.4.4
  (`receipts/vtk-gate-incumbent.log`). `nix develop` failed (read-only Nix fetcher cache).
- Mandatory missing witness: W2 SJ01–SJ09 model + correspondence + mutation campaign bound
  to the real join-decision policy.

## W3 — Conservation / activation / qualification matrix (parent Q01–Q15)

| ID | Status | Evidence |
| --- | --- | --- |
| Q01 | PARTIAL (SYNTHETIC_REAL) — provider-admission counts observed in C02 arms (yield: 2 dispatches before terminal exit; join: 1 dispatch while unresolved, 2 after terminal) | c02 test |
| Q02 | PARTIAL — explicit detach returns running envelope; output fidelity `c02-join-done` / `fast-ok` verified in C01/C04/C07 | w1, c02 tests |
| Q03 | PARTIAL — provider-admission counting as Q01 | c02 test |
| Q04 | PASSING (tool/manager seam) — same correlated job result or truthful unavailable; no duplicate wake asserted via settleCount=1 | w1 test (C04) |
| Q05 | PASSING (seam) — caller abort + cancel_command: exactly one disposition, one launch, original deadline untouched | w1 tests (C05, C08) |
| Q06 | NOT_EXECUTED — subscription race not scripted | — |
| Q07 | PARTIAL — retention/FIFO truthful-unavailable covered; stale/wrong-owner events not independently injected | w1 (C04) |
| Q08 | PARTIAL — concurrent joined+detached distinct identities covered; tool-batch scheduling not exercised | w1 (C07) |
| Q09 | PARTIAL — deadline non-extension asserted structurally in C03 message + C06 arithmetic; output truncation/retention not exercised | w1 (C06) |
| Q10 | NOT_EXECUTED — intervention/proceed not scripted | — |
| Q11 | NOT_EXECUTED — compaction not scripted | — |
| Q12 | NOT_EXECUTED — restart/recovery not scripted (manager is in-memory by design) | — |
| Q13 | PARTIAL — scripted-provider polling contrast executed (C02) | c02 test |
| Q14 | NOT_EXECUTED — necessity mutant not run | — |
| Q15 | NOT_EXECUTED — TWL/TOCA/RID/completion authority; only `legacyConsumeTerminalPolicy` used in witnesses (recorded residual) | — |

## Activation (W3 production wiring): NOT LANDED (HALT)

- The Dogfood Feature Profile wiring (`structured-command-join` registry entry,
  `resolveStructuredCommandJoinMode`, session-host pass-through) was written, then REVERTED
  because the ACT requires formal correspondence (W2) before activation. Patch kept at
  `artifacts/activation-wiring-pending.patch`. Working tree contains only the C03 correction
  and the new witnesses.

## Gates on the committed subject

| Gate | Result | Receipt |
| --- | --- | --- |
| W1 (join1) + C02 witnesses | 9 passed (9), exit 0 | `receipts/w1-witnesses.log` |
| Parent BWA-02 + HOBA runtime continuation + ACA | 14 passed (14), exit 0 | `receipts/w1-parent-hoba-aca.log` |
| `vscode-run-commands-tool.background-state.test.ts` (current subject) | 6 failed (6), exit 1 | `receipts/background-state.log` |
| Same suite, unmodified HEAD baseline source | 6 failed (6), identical failures, exit 1 | `receipts/background-state-baseline-HEAD.log` |
| Extension typecheck (`bunx tsc --noEmit`, apps/vscode) | exit 0 | `receipts/extension-typecheck.log` |
| Repository hygiene (`bun factory/scripts/check-repository-hygiene.ts`) | PASS (18612 tracked paths, 0 ephemeral root fixtures) | `receipts/repository-hygiene.log` |
| Dogfood feature conservation (`bun apps/vscode/scripts/check-dogfood-feature-conservation.ts`) | OK — 9 runtime capability switches inventoried | `receipts/dogfood-feature-conservation.log` |
| Canonical VTK gate (incumbent targets) | PASS, exit 0 | `receipts/vtk-gate-incumbent.log` |

Note: the background-state suite fails identically with the C03 source change reverted to HEAD,
so the failure is a host/environment baseline condition (`Command failed to spawn` / empty
tool result), not caused by this ACT. It is NOT claimed GREEN.
