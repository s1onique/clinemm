# W2 — Cross-platform authority matrix (ACT-CLINEMM-AA-04-01)

Frozen common contract: independently established, user-authorized capabilities
with an explicit resource scope. Task authorization, admission and OS
containment remain SEPARATE invariants. A capability is never conferred from
parser success, labels, diagnostics, historic ALLOW, or sandbox presence alone.

Legend: KNOWN = established by source and executed evidence; OBSERVED =
executed this session; UNQUALIFIED = source present but coverage not proven.

| Requirement | macOS (darwin) | Linux |
|---|---|---|
| Filesystem / resource scope | OBSERVED: realpath workspace confinement (`editor-path-authority.ts`, `getCommandHostAuthorization` hostWorkspaceContext) + Seatbelt profile `writableRoots=workspace roots`, `denyReadSubpaths` credential set (`buildExperimentalReconCapability`) | UNQUALIFIED: no backend; only the framework-level realpath confinement (platform-neutral) applies; no OS profile |
| Network access | KNOWN: `network="deny"` default, widened only by explicit `CLINEMM_SAFE_YOLO_NETWORK=allow` opt-in knob | UNQUALIFIED: no OS network containment on Linux |
| Child-process containment | OBSERVED (source): Seatbelt `/usr/bin/sandbox-exec -f <profile>`; `(allow signal (target same-sandbox))` unconditional. Kernel-level live witness UNAVAILABLE_FROM_TRACE in this session (nested apply EXIT=71) | `ABSENT`: no containment; classic execution only |
| Executor / backend identity | KNOWN: `seatbelt-experimental` (`SeatbeltSandboxBackendExperimental`) resolved via `getSandboxBackend(mode, {mode})`; `no-sandbox` is the classic passthrough; `undefined` => fail-closed `spawn_failed` `sandbox-unavailable` | `ABSENT`: `resolveExperimentalSandboxMode` returns `undefined` (classic) on non-darwin; explicit `"seatbelt"` throws `InvalidSandboxConfigurationError` |
| Grant revocation | OBSERVED: composed-lifecycle L5_REVOKE admissions=0, L5_OWNER admissions=0, L6 stale replay admissions unchanged | Same admission seam (platform-neutral), UNQUALIFIED for Linux containment composition |
| Failure handling | KNOWN: fail-closed — `mandatorySeatbeltExecution` + `sandboxMode===undefined` => `spawn_failed`; `prepare()` throw => `buildSandboxUnavailableResult`; no fallback to unsandboxed execution | KNOWN: on Linux the selector yields `undefined` (classic) — this is honest (no containment claimed), not a silent downgrade from a requested containment. An explicit `seatbelt` request throws. |
| Containment obligation at executor admission | KNOWN: `mandatorySeatbeltExecution` stamped only on `mode==="all" && sandboxMode==="seatbelt-experimental"`; executor refuses host-shell fallback when true | ABSENT: no Linux obligation to preserve yet |

## Independently protecting invariants in command-policy admission

These survive composition and replay (established in AA-02 C3/C4/C4-C1 and
re-observed here via the composed-lifecycle negatives):

- `host_hard_deny` and hard-floor rules are checked BEFORE mode-based logic —
  task ALL / override does not bypass them.
- `explicitDenyRules` are structurally preserved (`resolveSessionHostAuthorization`
  composes over baseAuth via spread).
- Realpath workspace confinement: R0 path-bearing safe rules fail closed when
  host-produced realpath evidence is absent.
- Opaque/indeterminate authority stays ASK (`host_mode_all_opaque_authority_indeterminate`).
- Revocation and owner invalidation between decision and dispatch admit nothing
  (no stale admission); duplicate/stale replay adds no admission or terminal.

## What is NOT authorized by this recon

- Lowering any existing policy, permissive shell path, or sandbox relaxation.
- A new production layer.
- Claiming Linux equivalent kernel behavior from matching names / a common API.
- Claiming a Linux backend exists (it does not).
