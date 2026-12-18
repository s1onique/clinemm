# ACT-CLINEMM-VTK-AA-01-C3-C3-C4 — Source Delta and Causal Disposition

## Source delta

`git diff --stat 1a7ee51bf0dc7b67972f177404f4898970f29295 318c5b54ff0b11a1e96a9253e02d03292eb732c4`:

```
 .../run-aa01-c3c3c2-committed-projection-pair.ts   |   6 +-
 ...c3-c3-c2-c2.webview-emitter.frames.host.test.ts | 189 ++++-
 ...-c3-c3-c4.background-terminal-ingress.host.test.ts | 776 +++++++++++++++++
 .../fixtures/aa01-c3-c3-c2-host-response-seam.ts   | 273 +++++++-
 .../src/shared/aa01-c3c3c2-projection-artifact.ts  |  73 +-
 ...-vtk-aa-01-c3-c3-c2-c2.webview-emitter.test.tsx |  95 +++
```

**Production source delta: NONE.** No file under `apps/vscode/src` outside `src/sdk/__tests__/` and `src/shared/aa01-c3c3c2-projection-artifact.ts` (shared test artifact contract/validator), and no file under `apps/vscode/scripts/` other than the existing paired runner, was changed. No public proto/wire change; no new diagnostic framework/telemetry; no feature-default change; no VM/proof file change.

Changed files and why:

1. `apps/vscode/src/sdk/__tests__/fixtures/aa01-c3-c3-c2-host-response-seam.ts` — added the composed production background-terminal seam (`initBackground`: real `createVscodeExtraTools` → production `run_commands`/`command_status` → real `CommandJobManager` with controlled supervisor + postcondition probe → real `BackgroundNotifyCoordinator` with compiled-Elm default authority → real `buildSdkControllerEnqueueTerminalWake` + transport recorder → real `AgentRuntime`; real `SdkController.prototype.updateBackgroundCommandState` bound to fixture `this`; fixture wrappers around the exact exported production terminal consumer).
2. `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4.background-terminal-ingress.host.test.ts` — new W1/W2 witness (B12-1..6, B13-1..5).
3. `apps/vscode/src/shared/aa01-c3c3c2-projection-artifact.ts` — extended the existing artifact contract to the 8-frame roster and M occurrence identity (`occurrenceM`), distinctness checks and P12/P13 frame assertions.
4. `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c2-c2.webview-emitter.frames.host.test.ts` — produces the 5 new committed host frames through the same production seam.
5. `apps/vscode/webview-ui/src/components/chat/chat-view/__tests__/act-clinemm-vtk-aa-01-c3-c3-c2-c2.webview-emitter.test.tsx` — 4 new committed-state consumer cases (total 10).
6. `apps/vscode/scripts/run-aa01-c3c3c2-committed-projection-pair.ts` — frame roster/count threshold updated (emitter validated frames 3 → 8; emitter consumer threshold 6 → 10).

## Causal disposition

- **No causal RED was reproduced in this ACT.** Every mandatory P12/P13 row was exercised and produced the required authoritative outcome on the first correct seam composition (after non-production fixture/gate prerequisite fixes: sandbox flag in the W3 producer test, type annotations for check-types, and legitimate settlement of the producer's earlier E4 pending B occurrence before starting the W3 scenario — all test-harness changes only).
- **No speculative repair was made.** No production seam needed a correction; no phase clearing, auto-approval, notification swallowing, Elm bypass, fabricated receipt, or polling loop was added.
- Predecessor repairs (C3-C3-C3-C1 P09 re-admission, R11-P4b stale-owner admission) are conserved unchanged.

## Residues intentionally left for consolidated C3-C4 (not promoted here)

- R11-P5 observed macrotask ordering is not claimed as universal microtask exclusion.
- Automatic runtime-occurrence identity (independent of manual ask-row IDs) is not newly proven.
- P04/P14/A7/temp-root/Seatbelt and explicit P06 scope remain for successors.
- No standalone Dafny reproof; frozen model bytes conserved (`31a00ddc...`).
