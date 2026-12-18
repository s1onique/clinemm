# 04 — Source delta, RED/GREEN, and fresh emitter/projection artifact binding

ACT: ACT-CLINEMM-VTK-AA-01-C3-C3-C3-C1
Qualification subject commit: `5c7aba76fd626c3e5538cb78416bc11208e8abf7`
Subject tree: `548ed39325967a9f7848d44bc53bfb8a10837e29`

## Source delta (one production repair; everything else is witness/artifact plumbing)

| Path | Change | Class |
| --- | --- | --- |
| `apps/vscode/src/sdk/sdk-interaction-coordinator.ts` | `runRequestToolApproval`: after `evaluateCommandToolApproval` await, revalidate owner identity (`getSessionId() === approvalOwnerSessionId && getMinter().epoch === approvalOwnerEpoch`); on mismatch return `{approved:false, reason:"The task changed while the approval was being evaluated; the operation did not happen."}`. Manual branch already had equivalent check. | PRODUCTION REPAIR (minimal, justified by named RED) |
| `apps/vscode/src/shared/aa01-c3c3c2-projection-artifact.ts` | Extension of the incumbent artifact contract: `EMITTER_FRAME_LABELS`, `EmitterOccurrence`, `EmitterFramesArtifact`, `validateEmitterFramesArtifact` (runId, source head/tree/trackedClean, per-frame sha256, A/B distinctness, ask-row + trailing-row joins). | Witness/artifact contract (narrow extension of incumbent) |
| `apps/vscode/src/sdk/__tests__/fixtures/aa01-c3-c3-c2-host-response-seam.ts` | Fixture fidelity: per-seam `structuredClone(DEFAULT_AUTO_APPROVAL_SETTINGS)` (prevents cross-seam leakage of `executeSafeCommands=true`); `cancel_command` registered with its own `cancelInvocations` counter; `hostCancelTask` mirrors production `SdkController.cancelTask` by calling `store.clearActiveOverride()` before `taskControl.cancelTask()`. | Witness fixture |
| `apps/vscode/scripts/run-aa01-c3c3c2-committed-projection-pair.ts` | Runner extended with emitter pair (requires passed>=6, skipped=0) and emitter negatives (missing, wrong-subject-head, wrong-subject-tree, altered-bytes, wrong-run-id), plus a new projection `wrong-subject-head` negative. | Artifact runner |
| `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c3-c1.p09-readmission.host.test.ts` | New W1 P09 witnesses A09-1..A09-8 (incl. 2b). | Witness (new) |
| `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c3-c1.r11p-parser-boundary.host.test.ts` | New W2 R11-P1/P1b/P2/P3/P3b/P4/P4b/P5 witnesses. | Witness (new) |
| `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c2-c2.webview-emitter.frames.host.test.ts` | Producer stamps `source: testedSourceIdentity()` (git rev-parse HEAD / HEAD^{tree} + `status --porcelain --untracked-files=no`) and self-validates before write. | Producer binding |
| `apps/vscode/webview-ui/src/components/chat/chat-view/__tests__/act-clinemm-vtk-aa-01-c3-c3-c2-c2.webview-emitter.test.tsx` | Consumer validates artifact against current git identity BEFORE any assertion. | Consumer binding |

Removed throwaway debug tests: `tmpdebug-frame.test.ts`, `tmpdebug-r11p.test.ts` (never committed).
Regenerated gitignored proto `apps/vscode/src/shared/proto/cline/task.ts` (not tracked).

## Causal RED/GREEN

- RED log: `w2-red-r11p4b.log` — R11-P4b failed `expected 1 to be +0` (cancelled occurrence re-admitted by re-enabling ALL).
- GREEN log: `w2-green-r11p.log` — 8/8 PASS.
- W1 + predecessor C3 witness log: `w1-p09-and-predecessor-c3.log` — P09 9/9 + `host-authority-revocation` 12/12 = 21/21 GREEN.

## Fresh source-bound emitter + projection artifacts (paired runner)

Runner executed against the clean frozen subject `5c7aba76…` / tree `548ed393…`, `trackedClean=true` (log `w3-paired-runner.log`).

- Projection pair: producer status=0 passed=1; artifact validated against frozen source + run id: true; consumer status=0 passed=4 skipped=0; negatives rejected: missing, wrong-subject-tree, wrong-subject-head, altered-bytes, wrong-run-id (each status=1 passed=0). `QUALIFIED ... negativesRejected=5`.
- Emitter pair: runId `aa01c3c3c2-emitter-1797618910770-75660`; producer status=0 passed=1; artifact validated against frozen source + run id: true; consumer status=0 passed=6 skipped=0; negatives rejected: missing, wrong-subject-head, wrong-subject-tree, altered-bytes, wrong-run-id (each status=1 passed=0). `EMITTER QUALIFIED ... negativesRejected=5`.

No-artifact default behavior retained (no skip counted as qualification PASS; consumer rejects an untrusted/stale artifact before assertions). Exact artifact bytes do not make the split test LIVE. No unrelated UI changes.
