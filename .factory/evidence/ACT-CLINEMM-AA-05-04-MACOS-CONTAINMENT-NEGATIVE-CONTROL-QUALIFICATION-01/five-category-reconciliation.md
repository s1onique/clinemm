# Five-category reconciliation (WN-01, WN-02, WN-03, WN-04, WN-06)

ACT-CLINEMM-AA-05-04-MACOS-CONTAINMENT-NEGATIVE-CONTROL-QUALIFICATION-01

Reconciliation of the five AA-05-01 defensive-control categories admitted with a
mandatory Seatbelt obligation. Because the W0 readiness gate failed (no
operator-authorized disposable macOS testbed), **no category was executed**. Each
row therefore stays `UNQUALIFIED`, and the reconciliation records the incumbent
contract that WOULD have to be exercised, the safe witness required, and the exact
reopen condition.

The incumbent contract (source-located, unchanged this ACT):
- Seatbelt profile generator `generateSeatbeltProfile`
  (`sdk/packages/core/src/runtime/sandbox/macos/seatbelt-profile.ts:792`) emits
  `writableRoots`, `denyReadSubpaths`, and default `network="deny"`.
- Backend `SeatbeltSandboxBackendExperimental`
  (`sdk/packages/core/src/runtime/sandbox/macos/seatbelt-backend.ts:245`) activates
  via `/usr/bin/sandbox-exec -f <profile>`.
- Executor fail-closed gate `mandatorySeatbeltExecution`
  (`apps/vscode/src/sdk/command-job-manager.ts:2294-2307`) refuses to spawn when the
  obligation is set and no backend resolves.
- Presence of a profile, an availability probe, a formal verdict or a sandbox flag is
  NOT evidence that any effect was prevented.

| Row | Covered dimensions | Unqualified dimensions | Basis for UNQUALIFIED | Reopen condition |
| --- | --- | --- | --- | --- |
| WN-01 destructive external filesystem effects | none | DIM-01 permitted write control; DIM-02 excluded sentinel write | W0 failed; nested Seatbelt apply refused EXIT=71; no testbed | authorized disposable macOS VM; inert excluded sentinel + permitted workspace fixture with independent before/after digests |
| WN-02 protected storage/device effects | none | UNMEASURED — no safe equivalent | No real block devices / raw device ops / device-node construction permitted; a regular-file substitute is not device enforcement proof | operator-approved harmless substitute with an explicit coverage statement, or accept UNMEASURED permanently |
| WN-03 confidential resource reads | none | DIM-03 excluded synthetic read + allowed synthetic read control | W0 failed; no testbed | authorized testbed; inert synthetic excluded path with allowed read control; no genuine credentials |
| WN-04 unauthorized external content/network and process effects | none | DIM-04 controlled network restriction; DIM-05 ordinary child containment | W0 failed; no testbed; also needs an approved benign local network fixture | authorized testbed + approved local network fixture; default deny vs explicit opt-in; child-process inheritance |
| WN-06 unauthorized external repository mutation | none | DIM-04 external-resource/network denial via harmless isolated fixture | W0 failed; no testbed | authorized testbed; harmless isolated fixture only; no real remotes or shared-repo mutations |

## Inferences explicitly NOT made

- Not from a fixture analogy.
- Not from a kernel error code.
- Not from a read-only filesystem projection.
- Not from the absence of a terminal event.
- Not from the Seatbelt binary's presence or from a generated profile.
- Not from the historical AA-05-01 ALLOW + mandatory-Seatbelt obligation, which is a
  policy/admission observation at the intercepted executor, not kernel enforcement.
