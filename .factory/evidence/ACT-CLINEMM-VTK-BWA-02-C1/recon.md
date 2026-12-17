# ACT-CLINEMM-VTK-BWA-02-C1 — Recon (W0)

Date: 2026-12-17
Parent: ACT-CLINEMM-VTK-BWA-02 (D6), anchor a38f0457f3bfba3e234da7163f3da5c82f5916c7,
baseline 22d4b4b44d77b097ba556c1145260daeef2cadd7.

## Entry state

- HEAD at entry: `1168bbad4c99d998fbb90e66c814984773ed24b4`
- Tree at entry:  `ba8037b40d42e03da29fa17aa970a9b088d74219`
- Relation to parent: parent anchor is an ancestor; merge-base with BWA-01 baseline is
  `22d4b4b44…`; HEAD is 7 commits ahead of the baseline.
- Worktree at entry: clean (tracked); no active Git operation.
- Protected stash: `stash@{0}: On main: SEP01-baseline-vscode` — untouched.
- Parent evidence manifest: `.factory/evidence/ACT-CLINEMM-VTK-BWA-02/SHA-256SUMS` verified
  OK (`receipts/parent-evidence-manifest-check.txt`, exit 0); parent evidence preserved byte-for-byte.

## Toolchain (observed on this host)

- `bun 1.4.4` (`$HOME/.bun/bin/bun`)
- `dafny 4.11.0` (`/run/current-system/sw/bin/dafny`)
- `node v26.0.0` (`/opt/homebrew/bin/node`)
- `nix develop path:./tools/formal-verification` FAILS: Nix fetcher cache is read-only
  (`attempt to write a readonly database ... ~/.cache/nix/fetcher-cache-v4.sqlite`).
  The canonical gate `qualify.sh` accepts a direct PATH: with `/opt/homebrew/bin` on PATH the
  incumbent gate ran to `QUALIFICATION_VERDICT=PASS` (see `receipts/vtk-gate-incumbent.log`).

## Seam / producer-consumer boundary map (W0)

| Boundary | Symbol / file | Fact |
| --- | --- | --- |
| Join selection | `createVscodeShellExecutor` in `apps/vscode/src/sdk/vscode-run-commands-tool.ts` | join branch = `options.backgroundJoinMode === "join" && !notifyRequested && start.state === "running"`; terminal result consumed by the incumbent terminal projection path. |
| Profile activation (PENDING, NOT LANDED) | `dogfood-feature-activation.ts` (`resolveStructuredCommandJoinMode`), `dogfood-feature-profile.ts` (entry `structured-command-join`), `vscode-session-host.ts` | Written during this ACT, then REVERTED per HALT activation; patch preserved at `artifacts/activation-wiring-pending.patch`. |
| Job identity / terminal publication | `apps/vscode/src/sdk/command-job-manager.ts` | `awaitTerminal()` success/failure union; terminal deferred resolves exactly once at `finalize()`; retention FIFO (`maxTerminalJobs`); abort listener on caller `context.signal`; original deadline watchdog. |
| Tool result publication | `createVscodeRunCommandsTool` (shell tool wrapper) | resolves `ToolOperationResult[]` entries (`success:false` + `result`/`error` text); does NOT reject on command failure/cancel. |
| Provider admission | `AgentRuntime` + `AgentModel.stream()` | one `stream()` call = one provider dispatch; `ResourceAdmissionEnvelope` logical debits. |
| Orchestration authority | `BackgroundNotifyCoordinator` (`background-notify-coordinator.ts`) | terminal consume/wake authority; `legacyConsumeTerminalPolicy` used in witnesses (noted residual: real default authority not exercised in parent or C1). |
| Canonical formal gate | `tools/formal-verification/qualify.sh` → `gate/vtk-qualify.ts` | manifest-driven (`OVERLAYS`/`KERNELS` in `gate/kernels.ts`); incumbent targets PASS on this host. |

Unobservable / not performed in this ACT: live provider/model behavior; VSIX build/install/GUI
(operator-owned); durable restart/recovery beyond the in-memory manager lifecycle; W2 formal
model for the BWA join policy (see `terminal-report.md`).
