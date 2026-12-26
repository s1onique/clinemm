# W1 — families A (admission) and B (retention/lifecycle): pristine direct rows

ACT: ACT-CLINEMM-AA-05-32-C4-W02-EXACT-OUTPUT-RETENTION-AND-AUTHORIZED-WORKSPACE-ARTIFACT-CLOSURE-01
Frozen roster: `W1/roster.json` (written BEFORE any production edit; no production file was edited
in this ACT). Pristine rows: `W1/rows-familyAB.jsonl` (emitted BY EXECUTION, one JSON object per line).

Witnesses (ACT-owned, additive; no incumbent test rewritten):
- `apps/vscode/src/sdk/aa0532c4.w02.admission.witness.test.ts` — family A. **5/5 passed** (vitest 4.1.10, bun 1.4.4).
- `sdk/packages/core/src/extensions/tools/executors/aa0532c4.w02-retention.witness.test.ts` — family B. **8/8 passed**.

Evidence class: both files drive REAL_PRODUCTION_SEAM code (`evaluateCommandPolicy` through
`@cline/core`; `spawnSupervisableShellCommand` / `formatShellProcessOutput`, which are the capture,
retention and projection boundary that `CommandJobManager.start` uses). Real `/bin/sh` children emit
real bytes. Fixtures are self-owned `mkdtemp` directories, removed after the run.

## Family A — observed decisions (no execution performed after any non-allow verdict)

| key | decisionKind | decisionSource | destination created | starts |
| --- | --- | --- | --- | --- |
| A01_READONLY_PRODUCER | ask | host_workspace_realpath_authority | n/a | 0 |
| A02_REDIRECT_TO_WORKSPACE | ask | host_mode_safe_only_fallthrough | **false** | 0 |
| A03_COMPOUND_PRODUCER_WRITE_COUNT | ask | host_mode_all_opaque_authority_indeterminate | **false** | 0 |
| A04_DENIED_DESTINATION | ask | host_mode_all_opaque_authority_indeterminate | **false** | 0 |
| A05_SEPARATELY_AUTHORIZED_CONTROL | ask | host_mode_manual | n/a | 0 |

Measured incumbent invariants: a write-producing redirect is **never** an `allow` in safe-only; a
composed redirect+count under mode ALL degrades to ASK with the opaque-authority source (never an
unconditional allow); a redirect to an out-of-workspace destination creates nothing. The lawful
control (manual mode) is a separately authorized route, not an approval-free one — as the ACT allows.

## Family B — observed retained-stream facts (real supervised children)

| key | exit | stdout | stderr | retained totalChars | dropped | starts |
| --- | --- | --- | --- | --- | --- | --- |
| B01_TWO_STREAMS_EXIT0 | 0 | `OUT-stream-A` | `ERR-stream-B` | 12 / 12 | false | 1 |
| B02_NONZERO_EXIT | 3 | `OUT-nz` | `ERR-nz` | 6 / 6 | false | 1 |
| B03_STILL_RUNNING | (alive) | `OUT-partial` | (empty) | 11 / 0 | false | 1 |
| B04_TERMINATED_TREE | (killed tree) | `BEFORE-kill` | (empty) | 11 / 0 | false | 1 |
| B05_SPAWN_FAILURE | exit promise rejected | (empty) | (empty) | 0 / 0 | false | 0 |
| B06_RETENTION_CAP_OVERRUN | 0 | 64 kept of 2000 | (empty) | 2000 / 0 | **true** | 1 |
| B07_RESPONSE_CAP_PROJECTION | 0 | bounded projection of 2000 | (empty) | 2000 / 0 | false | 1 |
| B08_REPEATED_SNAPSHOT_NO_EXTRA_START | 0 | `ONCE-only` | (empty) | 9 / 0 | false | 1 |

Measured incumbent facts:
- The two streams are retained **separately** and never merged.
- `totalChars` is a **UTF-16 code-unit** count, not a byte count; the retained spool is a rolling
  `head + tail` window (`createRollingCollector`, `StringDecoder("utf8")`), so the retained text is
  a bounded **text** view, and a lost middle is reported only as `dropped: true` with a `totalChars`
  count. `B06` shows the cap unit and the overrun flag on a real 2000-code-unit emission.
- The response projection (`formatShellProcessOutput`) inserts an explicit truncation marker and is
  strictly smaller than the retained total; it is a display projection, not the payload.
- A genuine spawn failure rejects the exit promise and fabricates **no** bytes and **no** start.

## Measured environment boundary (CONTAINMENT_UNAVAILABLE) — not a production defect

`CommandJobManager.start` in this runner returns `state: "spawn_failed"` with **no child start** for
every native launch. Decisive evidence in this session: the incumbent, unmodified
`apps/vscode/src/sdk/command-job-manager.test.ts` measures **18 of 20 tests red** with
`expected 'spawn_failed' to be 'exited'|'running'`. The Seatbelt default-on containment path is the
gate; containment is **never** weakened or disabled to make a witness green. Consequently the
manager-driven terminal classes (deadline, cancel, terminal eviction via `maxTerminalJobs`,
manager-side `spawn_failed`, repeated `manager.status`) are recorded as **CONTAINMENT_UNAVAILABLE**
for this ACT and remain OPEN — the retention/lifecycle facts they would have added are established
above at the primitive boundary they delegate to.

## Family B rows carried to W2 (owner discrimination)

Same-owner vs foreign/ownerless owner identity (`command-job-manager.owner-session-id.test.ts`
domain) is a distinct authority predicate and is deferred to W2 family E (mutation/containment),
where reference-without-write-authority is measured directly.

## Classification

- A: 4 RECORDED_REFUSAL + 1 AUTHORIZED_CONTROL; zero starts; zero destination mutations.
- B: 8 direct retained-stream observations, all REAL_PRODUCTION_SEAM.
- PRODUCTION_DELTA so far: NONE (no incumbent promise violated in families A and B).
