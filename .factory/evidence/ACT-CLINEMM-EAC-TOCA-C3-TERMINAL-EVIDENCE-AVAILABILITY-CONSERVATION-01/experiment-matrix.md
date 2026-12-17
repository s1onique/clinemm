# ACT-CLINEMM-EAC-TOCA-C3 — experiment matrix

Subject (qualification): SUBJECT_HEAD `1530691e3ed552939d6308afcdfc5cdff428e88a`,
tree `b2500d7a8394025ca6f0b499ddca83bbe338bc8b`.
Test patch: `apps/vscode/src/sdk/__tests__/terminal-observation-evidence-availability-c3.probe.test.ts`
(new, 6 tests) + evolved `terminal-observation-discharge-c2.probe.test.ts` (A09) +
production repair in `apps/vscode/src/sdk/background-notify-coordinator.ts`.

Runner: `apps/vscode` — `./node_modules/.bin/vitest run --config vitest.config.ts <file>`
(bun 1.4.2 / node runtime; `PATH=/opt/homebrew/bin:$PATH`).

Evidence class: **REAL_PRODUCTION_SEAM** with **SYNTHETIC_REAL** setup
populations (128 setup identities through the real production APIs, never
private map padding). Measured job J and delayed victim V are REAL
`CommandJobManager` subprocesses. Delivery uses the real `createCommandStatusTool`
(`deferCanonicalObservationSettlement: true`) and real
`commitDeferredCanonicalObservations`. NOT live incident evidence.

## Desired-contract RED (UNCHANGED source; receipt-c3-red-prefix.log, exit 1)

| ID | Change from control | Observed pre-repair | Status |
| --- | --- | --- | --- |
| RED-U | All-backed primary exhaustion (128 obligation-backed) + fact-before-obligation + snapshot eviction (`maxTerminalJobs:1`) | `command_status` returned plain `unknown_job` (ok:false, observation undefined) for an owned outstanding blocker; commit settled 0 | FAIL (desired contract violated) |
| RED-U forced no-evidence | Both primary AND secondary at cap (128+128) + fact-before-obligation + eviction | `record.observation` undefined (plain `unknown_job`), NOT exact typed `observation_unavailable` | FAIL |
| RED-R | 128 UNBACKED retained facts + inverse ordering measured on J + eviction | J got plain `unknown_job` (isPlainUnknownJob true) | FAIL |
| RED-X | Pending-handoff victim V retained, reclaimed under pressure (newcomer obligation), later obligation registered for V, V snapshot evicted | V got plain `unknown_job` after reclaim+eviction | FAIL |
| control (below cap) | 127 backed + fact-before-obligation, snapshot present | fact retained; obligation discharges (settled 1) | PASS (positive control) |

## GREEN (after bounded repair; receipt-c3-green-vitest.log + receipt-c3-gates.log, exit 0)

| ID | Observed post-repair | Status |
| --- | --- | --- |
| RED-U | J owned/outstanding, snapshot truly absent (`manager.status.ok === false`); `observation_unavailable` (containment): ok:false, state/exitCode undefined, obligation held, commit settled 0; NOT plain unknown_job | PASS |
| RED-U forced no-evidence | EXACT `observation === "observation_unavailable"`, ok:false, no fabricated state/exitCode, obligation held, commit settled 0 | PASS |
| RED-R | J gets honest outcome (`observation_unavailable`); not plain unknown_job; obligation held | PASS |
| RED-X | V gets honest outcome (`observation_unavailable`) after reclaim+eviction; not plain unknown_job; V remains owned blocker | PASS |
| control (below cap) | retained + discharge settled 1; outstanding no longer contains J | PASS |
| K09/K10-lite | repeated observation on same J yields `observation_unavailable` twice (idempotent, disposition not consumed); commit settles 0 twice; foreign owner does NOT receive `observation_unavailable` (no cross-owner oracle); obligation held | PASS |

C3 probe: 6/6 PASS. C2 probe (A09 evolved to repaired contract): 7/7 PASS.
Combined C2+C3 subject run: 13/13 PASS.

## Causal discrimination / necessity (source-derived, matched controls)

- N02 (obligation-before-fact vs fact-before-obligation): the obligation-backed
  `recordTerminalReceipt` path already calls `reclaimRetainedUnbackedFact` at cap
  and, when both stores are full, records a job-specific `capacity_refused`
  disposition (A04-L at-cap still discharges via secondary). The
  fact-before-obligation path (`retainTerminalFactForLaterObligation`) refused
  SILENTLY at primary cap and recorded nothing — the necessary condition for the
  plain `unknown_job`.
- N03 (snapshot present vs evicted): with the snapshot present the canonical Path
  C observation discharges (C2 A04-drop, C3 below-cap control). The plain
  `unknown_job` surfaced only after the snapshot was evicted, because
  `consumeTerminalReceipt` then ran `orphanedObligationDisposition`, which found
  NO `terminalDispositions` entry for J → `not_present` → plain `unknown_job`.
- N04 (all-backed vs unbacked vs pending-handoff): reclamation reuses the
  incumbent bounded policy (oldest unbacked fact); the repair does NOT protect
  pending handoffs from reclaim (accepted C09b/C09c unchanged) — instead it
  records `terminal_fact_unretained` before deleting the reclaimed receipt so the
  unavoidable loss is represented truthfully.
- Mechanistic necessity: the `terminal_fact_unretained` disposition + its
  consumption in `orphanedObligationDisposition` is what converts plain
  `unknown_job` into typed `observation_unavailable`; removing that branch
  re-opens RED-U/R/X.

## Incumbent regression suites (on the committed subject)

| Suite | Result |
| --- | --- |
| resource-retention-vcc03.c08-c09 | 7/7 PASS |
| resource-reclamation-kernel-vcc04a.correspondence | 6/6 PASS |
| orphaned-observation-authority01.ooa01 | 4/4 PASS |
| orphaned-observation-authority02.ooa02 | 4/4 PASS |
| observation-capacity-correction01.{runtime,discriminators,settlement} | PASS |
| observation-capacity-conservation01 + htec01/htec02 + observation-resource-conservation-vcc02c1.w2 | 115 passed / 3 failed (PRE-EXISTING) |
| terminal-observation-* + command-status-tool.* + bcb-observation-unavailable-capture.bcapt01 | 160 passed / 1 failed (PRE-EXISTING registry-string; unrelated) |
| Branch B accepted: eac-toca (2) + eac02 (7) + delayed-verdict (4) + post-terminal-lifecycle-liveness01 (11) + bcb01 (14) | 38/38 PASS |

## Pre-existing failures (NOT caused by the repair)

- HTEC01 (`held-terminal-eviction-conservation01`) line 323 + CAP-CONSERVATION
  `at_capacity`, and HTEC02 `integration-02` — reproduced IDENTICALLY (3 failed |
  43 passed) on pristine HEAD source via controlled backup/restore diagnostic;
  classified PRE-EXISTING, unrelated.
- `bcb-observation-unavailable-capture.bcapt01` registry-string assertion (1 test)
  — test does not import `background-notify-coordinator`; PRE-EXISTING/unrelated.
- `command-job-manager.test.ts` spawn_failed failures — environment/sandbox
  process-spawn failures; suite does not exercise the receipt store; unrelated.
- HBOP/CTQC nine pre-existing failures from the C2 baseline — not re-run (scope
  unchanged); preserved as C2 evidence.


