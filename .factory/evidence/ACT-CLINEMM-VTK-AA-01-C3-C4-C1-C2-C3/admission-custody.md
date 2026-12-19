# W0 — Admission, custody and predecessor verification

ACT: ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3 (Queue, Pending and Publication Qualification)
Issued: 2026-12-19
Disposition (bounded, honest): **C3-D6** — partial progress; W0 admission + baselines only.

## Admission / custody (verified)

- Branch: `main`; active git operation: none (no MERGE/REBASE/CHERRY/BISECT in `.git/`).
- `ENTRY_HEAD` = `03beac309c0c3b7108014aa8a93131fb3878f7b9`
- `ENTRY_TREE` = `795cc7c95e9f69e66e601caa30b5cf09507cdd10`
- Tracked worktree clean (`git status --porcelain --untracked-files=no` empty).
- Protected stash preserved: `stash@{0} On main: SEP01-baseline-vscode` — untouched (no pop/reset/push).
- Two pre-existing prunable detached worktrees left intact (no global prune):
  - `/private/tmp/acos-base-0f9` @ 0f9ef44c7
  - `/private/tmp/wt-bjcc04c1` @ 1381f4118
- Predecessor commits present in history:
  - `a79237825a9a636580e60af5d1f601365625f64c` / `15c570eae5be93f21717ff9fc9c9adca8f39f93b` (W3 subject)
  - `336b5066adea3af9a8251effcb850a69b3ba54fe` (coverage-map RP-06 commit)
  - `03beac309c0c3b7108014aa8a93131fb3878f7b9` / `795cc7c95e9f69e66e601caa30b5cf09507cdd10` (evidence final)
- Predecessor evidence manifest verified: `.factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3-C1/SHA-256SUMS` = **68 entries**, `shasum -a 256 -c` all OK.
- Related C3-C3-C4-C1 evidence root manifest verified: `ACT-CLINEMM-VTK-AA-01-C3-C3-C4-C1/SHA-256SUMS` = **12 entries**, all OK.
  (Abbreviated objects db9668354/dd1b47cb3/e4d92d0d5/f29a043e2 are not resolvable by 9-hex prefix in this checkout; the actual committed evidence bytes are the two verified roots above. No retroactive settlement of the C4-C1 host ledger is claimed.)

## Frozen model (conserved)

- `tools/formal-verification/verification/aa01.auto-approval-authority.dfy`
- sha256 = `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3` (matches required). No model edit, no proof campaign.

## Actual queue / terminal / barrier / guard map (inspected source)

- Governing drain schedule guard: `sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts` `scheduleDrain` (L712–720) returns when `pendingPrompts.length===0 || aborting || drainingPendingPrompts || !agent.canStartRun()`.
- Drain guard: same file `drain` (L726–734) returns on `aborting || drainingPendingPrompts` then `!agent.canStartRun()`.
- Delivery resolution: `sdk/packages/core/src/runtime/host/local-runtime-host.ts` `runTurn` L2556–2558 `input.delivery ?? (interactive && !canStartRun ? "queue" : undefined)`; enqueue branch L2584 forwards `jobId`, `runtimeControlKind` but NOT `delivery`.
- Drain dispatch: `deps.send({sessionId, prompt, jobId, runtimeControlKind})` L805–846.
- Start-session busy guard: `local-runtime-host.ts` L806–813 rejects a prompt start while `!live.agent.canStartRun()`.
- Pending approval slot + identity-bound consume: `apps/vscode/src/sdk/sdk-interaction-coordinator.ts` slot set L883–899; `resolvePendingToolApproval` L1150–1237 (identity-bound consume/refusal); `hasMatchingPendingToolApproval` L1372–1377; `clearPending` L1416–1442.
- **Completion barrier / continuation decision** lives in `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` (`reevaluateDeferredContinuation` ~L2039, `reevaluateDeferredCompletionBarrier` ~L3161). In the current witness seam (`fixtures/aa01-c3-c3-c2-host-response-seam.ts` L430–445) the `sessionEventsStub` is OBSERVER-ONLY counters — the real decision is NOT executed. **This is the not-closed W1 gap.**

## Baseline evidence (executed, on clean ENTRY subject)

- Authentic queue suite `vitest.config.aa01c3c3c4c1.ts`: **8 passed / 0 failed / 0 pending** (Q12-1..4, Q13-1..3 + isolation).
- Canonical gate suite `bun test tools/formal-verification/gate/vtk-qualify.test.ts`: **125 pass / 0 fail**.
- Paired committed-projection + emitter runner (`run-aa01-c3c3c2-committed-projection-pair.ts`): producer+consumer PASS (4), emitter PASS (10), **5 negatives rejected for each pair** (missing/wrong-head/wrong-tree/altered-bytes/wrong-run-id).
- `bun factory/scripts/check-repository-hygiene.ts`: PASS (tracked paths, 0 ephemeral root fixtures).
- `apps/vscode bun x tsc --noEmit`: EXIT 0.
- Toolchain: bun 1.4.4, vitest 4.1.10 darwin-arm64 node-v26.3.0.
