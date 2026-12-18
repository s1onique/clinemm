# W0 — F01/F02 projection harness corrections (predecessor C3-C3-C1 inline fixes)

Commits: `4d4e79edf` (F01/F02) + `58fee055f` (import fix).

## F01 — observe a commit, not a render

`apps/vscode/webview-ui/src/components/chat/chat-view/__tests__/act-clinemm-vtk-aa-01-c3-c3-c1.committed-projection.consumer.test.tsx`
now observes committed state from a test-only `useEffect` (bumps a `committedVersion`
counter) and `deliver()` is async awaiting the commit via `waitFor`. No writes occur during
render or inside functional state updaters. Q15-1/2/3 and Q13-1 assert from committed state.

## F02 — fresh, runnable, fail-closed split witness

- New shared contract `apps/vscode/src/shared/aa01-c3c3c2-projection-artifact.ts`
  (`validateProjectionArtifact`): runId, full-tree `head`/`tree`/`trackedClean`, per-frame
  sha256, monotonic stateVersion, A/B occurrence joins.
- Producer (`.../act-clinemm-vtk-aa-01-c3-c3-c1.committed-projection.host.test.ts`) writes to
  an isolated `mkdtemp` run dir selected by `AA01_PROJECTION_RUN_DIR` / `_RUN_ID` and
  self-validates through the same shared contract.
- Consumer reads ONLY `AA01_PROJECTION_ARTIFACT_PATH` + `AA01_PROJECTION_RUN_ID`, fail-closed;
  visibly `describe.skip` when the qualification route is not selected (so default suites stay
  runnable while the paired route is required for AA qualification).
- Paired runner `apps/vscode/scripts/run-aa01-c3c3c2-committed-projection-pair.ts`:
  fresh run dir -> producer -> shared validation -> consumer (requires pass >= 4, skipped 0)
  -> 4 negative controls (missing, wrong-subject, altered-bytes, wrong-run-id) must be rejected.

## Fresh receipt (on W1 source commit `482436dd4`)

`w0-paired-projection.log`:

- source head=`482436dd4...` tree=`fdb2936bf...` trackedClean=true
- producer status=0 passed=1
- artifact validated against frozen source + run id: true
- consumer status=0 passed=4 skipped=0
- negative[missing/wrong-subject/altered-bytes/wrong-run-id] status=1 passed=0
- QUALIFIED: producer+consumer PASS (passed=4), artifactValidated=true, negativesRejected=4
- PAIR_EXIT=0
