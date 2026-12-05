# ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02-CORRECTION-01 — Receipt

## Terminal disposition

`ADVERSARIAL_DEFERRED_DISCHARGE_QUALIFIED`

The adversarial discharge witness is qualified. Historical incident causality
remains UNPROVEN; live qualification remains PENDING.

## Source identity (exact head)

    SOURCE_HEAD   = 9d452aeb466fd9f481d65160931a1b059fc0c373
    working tree  = clean
    extension     = claude-dev 4.1.26 (apps/vscode)

Production source DID change, so the exact-head VSIX was regenerated (the
prior packaged subject and every other VSIX in `dist/` are preserved).

## Artifact identity (exact head)

    path          = dist/clinemm-4.1.26-9d452aeb46.vsix
    version       = 4.1.26   (extension.vsixmanifest Version="4.1.26")
    bytes         = 49,661,535
    sha256        = 44124ac022bb29b33495f7bdca287c5a597b64a8a27d0193da92f0217f4cbd5d
    members       = 389 files

    bundled extension = extension/dist/extension.js
      bytes            = 27,092,990
      sha256           = b0a1d2c29cd1fef115f1d261724aad01a7d739f8f9c473b30cd176a8cc7daadc
      (the member EXTRACTED FROM THE VSIX; the repair is present AND wired
       in this member, so the receipt binds the artifact, not the tree)

## The P0 and its repair

The adversarial witness established RETENTION after J1 settles but never
established EVENTUAL DISCHARGE after J2 settles.

Root cause: the BTCONT bridge gate
`previousRunning && !running && taskId === undefined` is derived from the
controller's LOSSY per-job projection. The dropped J2 start publication
(the documented HALT_MULTI_JOB_START_SIGNAL_DROPPED class) makes that
projection see J1 alone, so J1's settlement already flips it idle and J2's
final settlement arrives on a FALSE -> FALSE transition the gate does not
admit. The retained marker is then never re-driven: a livelock, not a
deferral.

Repair (production source; the authoritative terminal-settlement/re-drive
boundary only):

  - NEW `Controller.maybeReevaluateDeferredContinuationOnTerminalSettlement`
    in `apps/vscode/src/sdk/SdkController.ts`, triggered by the manager's OWN
    existing terminal fact `command_job_terminal_committed` (emitted
    post-delete, and only when the containment invariant was proven,
    `postcondition === "gone"`).
  - Wired into the REAL host sink `handleCommandJobLifecycle`.
  - The DECISION remains entirely with the coordinator's existing owner-scoped
    authority: rule 3 owner lookup, the EOC02-C01 unattributable-job
    fail-closed rule, the PHCF01 owner-scoped containment classifier, and the
    epoch/task/session invalidations.
  - The containment-FAILURE path is deliberately NOT a re-drive trigger: at
    that instant the controller projection does not yet carry the containment
    failure, so RETAINING the marker is the correct fail-closed posture; the
    later reconciliation publication drives the disposition.

No new state, polling, timer, forced provider request, registry or general
telemetry subsystem. No command replay. Existing notification policy,
cancellation semantics, duplicate terminal-event idempotency, current-session
ownership and known foreign-session isolation are all conserved.

## The witness

`EOC02-C01-ADVERSARIAL` (in
`apps/vscode/src/sdk/__tests__/execution-ownership-continuity02-c01.deferred-lifecycle.test.ts`)
preserves the two-job setup and the dropped J2 start-publication condition,
completes the provider turn to establish the deferred marker, settles J1,
exercises the existing terminal-idle bridge, and asserts that J2 is still
running, the marker is still present, the phase is still `streaming` and the
handoff count is zero. It then establishes that the controller projection is
ALREADY false, settles J2 through the manager's ACTUAL settlement mechanism,
and exercises the ACTUAL production notification path.

The witness wires the real `CommandJobManager`'s own `onCommandJobLifecycle`
sink to the production re-drive boundary and asserts the manager published
exactly ONE `command_job_terminal_committed` for the final job with
`activeCommandJobs === 0`. The discharge is therefore driven by the manager's
own authoritative event — NOT by a manufactured running=true transition and
NOT by a direct call to Site A. The final assertions are that the manager is
idle and the deferred responsibility reaches a valid disposition EXACTLY
once (marker cleared, phase `awaiting_followup`, handoff count 1, and a
repeated notification producing no duplicate continuation).

## Gates

| Gate | Result |
|---|---|
| Seven EOC02 / EOC02-C01 witnesses (4 EOC02 + 3 EOC02-C01) | **7 passed** |
| BTCONT01 terminal-continuation | **10 passed** |
| PHCF01 terminal-continuation | **10 passed** |
| Combined run at committed head, clean tree | **Test Files 4 passed (4), Tests 27 passed (27)** |
| Direct typecheck (`bun run check-types`: protos + tsc + compat + webview) | **exit 0** |
| `vsce package --no-dependencies` (ran `vscode:prepublish` in full: sync-parser-helper + check-types + build:webview + lint + esbuild --production) | **exit 0** |
| VSIX produced | `dist/clinemm-4.1.26-9d452aeb46.vsix`, 389 files |

RED proof: with the production change reverted, `EOC02-C01-ADVERSARIAL` FAILS
with "the retained deferred responsibility must DISCHARGE after the final
settlement ... expected { sessionId: 'session-eoc02c01', ...(2) } to be
undefined"; with the repair it PASSES. The witness is a genuine
discriminator, not a tautology.

Pre-existing-failure isolation (compared against the unmodified baseline
tree): the 4 unhandled rejections in `bctcp01-runner-controller-composition`
(`sessionEvents.reevaluateDeferredCompletionBarrier is not a function`), the
12 BCNT failures in `background-command-notify-on-terminal01.bcnt01`, the 2
RED-01/RED-03 failures in `post-terminal-lifecycle-liveness01` and the 1
AGCONT-CTL-03 failure in `background-command-agent-continuation01.agcont01`
are IDENTICAL on the baseline. This change introduces NO regression.

`gate-summary.json` was NOT regenerated.

## Environment notes (not code defects)

* `node` and `bun` are not on the default PATH in this sandbox; packaging
  used the installed `/opt/homebrew/bin/node` plus a shim directory mapping
  `npm`/`bunx` to bun (the mandated task runner). Nothing in the repo was
  changed for this.
* The host filesystem was at 100% capacity (8.0 GB free) during packaging;
  the VSIX was produced successfully regardless.
