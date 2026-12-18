# ACT-CLINEMM-STABLE-LOCAL-TELEMETRY-DEFAULTS-01 — source qualification evidence

**Date:** 2026-12-18
**ENTRY_HEAD (actual):** `88fa5a0b6029bc1d7d45fba3daa8e37a529f3467`
**ENTRY tree:** `2e3be70daf11ff6f436cb0aa6db0a45c1fea80dc`
**Recon HEAD:** `a4149a3e7a27fe4a0e812b52a6b414bb4f17c15b` (verified ancestor of ENTRY_HEAD; 20+ unrelated commits since — none touched the diagnostic-profile source under qualification)
**Tracked tree at start:** clean. Two pre-existing stashes preserved untouched.

## Outcome

**D1 — LOCAL_TELEMETRY_STABLE_DEFAULT_SOURCE_QUALIFIED** for the ADMITTED durable local
diagnostic recorders, with explicit exclusions enumerated below.

- Promoted to stable absent-override defaults (stable profile now behaves like dogfood for
  these three bounded recorders):
  1. **D** — `CLINEMM_DIAG_TURNSTATE_WRITER_PROVENANCE` (turn-state writer provenance ring)
  2. **T** — central model-behavior trace recorder (`modelBehaviorTraceEnabled` workspace override)
  3. **Round C** — bounded privacy-allowlisted latency trace
- **Cohort note:** 3 of the 4 candidate controls in the ACT inventory were admitted; the
  fourth (completion-incident causal flight recorder) is NOT promoted because it is
  explicitly temporary forensic scaffolding with a named removal trigger and has NO user
  opt-out. That is an enumerated exclusion, not a failed qualification. If the cohort is
  counted as a whole this is the D2 PARTIAL shape (subset promoted).

## W0 — independent admission (producers, sinks, retention, privacy, export, consent)

| Candidate | Producer(s) | Retention / cap | Privacy projection | Export path | Opt-out / consent | Admitted? |
|---|---|---|---|---|---|---|
| D — turn-state writer provenance | `TurnStateTracker.set/setWithWriter`; also read by CIFR/AICE | bounded ring 256 records, in-memory | phase + writerId + seqs + timestamp (+ optional taskId/epoch); no prompt/tool/body | `cline.debug.dumpTurnStateWriterProvenanceDiagnostic` JSONL; CIFR `turn-state-writers.jsonl` | env `CLINEMM_DIAG_TURNSTATE_WRITER_PROVENANCE` (0/off/false) > workspace `tswpdEnabled` > profile | **YES** — durable, bounded |
| T — model-behavior trace | SDK `ModelBehaviorTraceSink` channels + `recordModelBehaviorTrace` + wire-reasoning observer | bounded by `MODEL_BEHAVIOR_TRACE_MAX_RECORDS = 8192` AND `MODEL_BEHAVIOR_TRACE_MAX_BYTES = 4 MiB`; sanitizer = type + length bucket + digest | no raw strings; truncation reported in dump summary | `cline.debug.dumpModelBehaviorTrace` → `<globalStorageUri>/model-behavior-trace.jsonl`; disk write ONLY on dump | persisted workspace override `modelBehaviorTraceEnabled` (3-state; explicit false wins) | **YES** — durable, bounded |
| Round C latency trace | `LatencyTraceSink` installed at `VscodeSessionHost.prepareStartSessionInput`, composed with MBT sink (`composeModelBehaviorTraceSinks`, failure-isolated) | `LATENCY_TRACE_MAX_EVENTS = 4096`, unavailable/integrity 256, open spans/tombstones 1024; one sink per session; `truncation` block verbatim | allowlisted metadata only; `skipReason` bounded classification; no free-form text field | `cline.debug.dumpRoundcLatencyTrace` → `<globalStorageUri>/roundc-latency-trace.json` | none (profile-only gate in the incumbent contract) | **YES** — durable, bounded; truthful stable provenance required (fixed) |
| Completion-incident causal flight recorder (CIFR) | `recordCompletionIncident` at 7 coordinator boundaries | capsule record cap 256, capsule cap 16, anomalous retention 4, global record cap 2048 | identities/predicate values/counts/phase names only | `cline.debug.dumpCompletionIncidentBundle` (CIFR bundle) | **NONE** (no env knob, no workspace toggle) | **NO — explicitly temporary.** HONEST STOP RULE removal trigger: remove resolver + recorder + bundle runtime + registration + registry entry + package.json command together once the incident class is diagnosable from a single dump AND the bundle is qualified on a LIVE incident, OR it is classified `CAPTURE_INSUFFICIENT`. Retained stable OFF. |


## W1 — source changes (incumbent production seams only)

No new env flag, no new configuration system, no `CLINEMM_RUNTIME_PROFILE=dogfood` forcing,
no SDK intrinsic default change, no change to `clineDetailedLocalDiagnosticsEnabled`.

1. `apps/vscode/src/sdk/dogfood-diagnostic-profile.ts`
   - Adds NAMED PER-PROFILE decision tables `TURN_STATE_WRITER_PROVENANCE_PROFILE_DEFAULT` and
     `ROUNDC_LATENCY_TRACE_PROFILE_DEFAULT` (each `{ stable: true, dogfood: true }`), plus
     `LocalDiagnosticProfile` and the `localDiagnosticProfileKey()` mapping (`public` → `stable`).
   - `resolveEffectiveTurnStateWriterProvenanceD` layer-3 profile default reads the named table
     (stable ON). Env layer 1 and workspace layer 2 UNCHANGED and still win.
   - `resolveEffectiveModelBehaviorTraceT` profile default reads the T table imported from the
     recorder runtime (same authority as `resolveEffectiveModelBehaviorTraceEnabled`).
   - `applyRoundcLatencyTraceDiagnosticProfile` reads the named table (stable ON) and sets the
     ACTUAL capture profile label before enabling the trace (truthful provenance).
   - CIFR activation helper unchanged — still `isDogfood` (stable OFF).
2. `apps/vscode/src/sdk/model-behavior-trace-runtime.ts`
   - Adds `MODEL_BEHAVIOR_TRACE_PROFILE_DEFAULT = { stable: true, dogfood: true }` next to the
     recorder it governs; `resolveEffectiveModelBehaviorTraceEnabled` reads it for the
     ABSENT-override case. Explicit workspace override still wins verbatim.
3. `apps/vscode/src/sdk/roundc-latency-trace-runtime.ts`
   - Adds `RoundcLatencyTraceProfile = "stable" | "dogfood"` and
     `setRoundcLatencyTraceProfile()` (called only by the activation helper).
   - `captureProfile` / `identity.runtimeProfile` typed and populated from the ACTUAL profile
     instead of a hard-coded `"dogfood"`; a stable install artefact never claims dogfood.
   - `_resetRoundcLatencyTraceForTests()` resets the profile to `"stable"` (fail-closed default).
4. Focused tests updated to pin the new contract (stable no-env ON, dogfood ON, explicit
   env/workspace OFF preserved, truthful provenance, disarmed path no-op):
   `src/sdk/dogfood-diagnostic-profile.test.ts`,
   `src/sdk/model-behavior-trace-dogfood-default.test.ts`,
   `src/sdk/__tests__/dogfood-diagnostic-profile-tswpd-activation.test.ts`,
   `src/sdk/__tests__/roundc-latency-trace-dogfood-activation.test.ts`,
   `src/sdk/__tests__/roundc-latency-trace-identity.qual01.test.ts`.

## W2 — VIAP cohort: HELD (stable OFF), P0 recorded

`apps/vscode/src/sdk/v2-capture.ts` writes with synchronous `appendFileSync` and no bounded
retention (no byte cap, no age cap, no rotation) could be established. The V auto path is hard
dogfood-gated by `dogfood-runtime-capture-path.ts` (`isDogfoodRuntime`); I/A/P are coupled to
V and hard profile-gated. **P0 for this cohort**: no verified byte/age bound, no bounded write
cost, no privacy allowlist. `CLINEMM_CAPTURE_V2_PATH` is a path, not a boolean — no safe
generic OFF token was assumed. Cohort left dogfood-only. Proposed narrow follow-up: a bounded
rotating writer with byte/age caps and an explicit override contract, then re-admission.

## W3 — remote telemetry: UNCHANGED

- `apps/vscode/src/shared/services/config/otel-config.ts` line 180 reads
  `process.env.CLINE_OTEL_TELEMETRY_ENABLED === "true"` (exact). The doc comment at line 158
  says `"1" to enable` — **discrepancy reported, no unrelated fix applied** (the build-time
  constant path at line 133 accepts `"1"` or `"true"`).
- `TelemetryProviderFactory.ts` bypass of product telemetry settings for operator-configured
  runtime OTEL preserved. No new default endpoint, credentials, exporter, bypass or PostHog
  behaviour; no insecure transport; no local incident artefact sent anywhere.

## W4 — executable evidence (`raw-*.txt`)

| Command | Result |
|---|---|
| focused vitest (5 files: diagnostic-profile, MBT default, Round C activation, Round C identity, TSWPD activation) | **125/125 pass, EXIT=0** (`raw-focused-tests.txt`) |
| incident/export/TEL identity suite (8 files: completion-incident green/red, TEL-04 loss/identity/ack/matrix, AICE capture+export) | **83/83 pass, EXIT=0** (`raw-incident-export-tests.txt`) |
| extension `bunx tsc --noEmit` (`apps/vscode`) | **EXIT=0** (`raw-check-types.txt`) |
| targeted `biome lint --diagnostic-level=error` on the 8 changed files | **EXIT=0** (`raw-gates.txt`) |
| `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts` | **EXIT=0**, 9 switches conserved (`raw-gates.txt`) |
| `bun factory/scripts/check-repository-hygiene.ts` | **PASS** (`raw-gates.txt`) |

### Pre-existing failures observed (NOT caused by this delta, NOT repaired here)

Two legacy baseline witnesses fail independently of this change; neither file was touched, and
each expectation contradicts later ACT semantics:

1. `src/sdk/__tests__/telemetry-recon01.export-baseline.test.ts` — the CIFR bundle now also
   contains `observation-capacity.json` (added by ACT-CLINEMM-TEL-05), while the TEL-01
   baseline expects the older 8-member set.
2. `src/sdk/__tests__/flight-recorder-consolidation01.tel04-w2-evidence.test.ts` — expects
   `provider_request_capture` absent from the gap report; PRX-01 made the family a canonical
   (armed/disabled) source, so it now appears as `armed:false, availability:DISABLED`.

Both are outside this ACT's scope (TEL-01..05 contracts are incumbent evidence; unrelated
fixes are forbidden); recorded as precise pre-existing limitations.

## Precise blockers and rollback semantics

- Blocker recorded (CIFR): explicit temporary status + no user opt-out. Removal trigger stated
  above.
- Blocker recorded (VIAP cohort): unbounded synchronous `appendFileSync` writer (P0).
- Rollback: revert the commit. Each changed default is expressed in one named per-profile table
  (`TURN_STATE_WRITER_PROVENANCE_PROFILE_DEFAULT`, `MODEL_BEHAVIOR_TRACE_PROFILE_DEFAULT`,
  `ROUNDC_LATENCY_TRACE_PROFILE_DEFAULT`); flipping the `stable` cell back to `false` restores
  the pre-ACT stable defaults with no configuration migration. Explicit env/workspace OFF
  overrides already win and need no rollback action.
- No claim is made that log volume, latency or retention cost is safe from code alone;
  the claims are bounded-structure and behavioural source qualification only.
- Operator-only VSIX packaging/install and live smoke are separate; no push or release.

