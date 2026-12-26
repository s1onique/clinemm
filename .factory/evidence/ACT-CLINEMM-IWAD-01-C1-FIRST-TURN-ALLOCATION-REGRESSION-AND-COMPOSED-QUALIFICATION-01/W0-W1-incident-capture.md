# IWAD-01-C1 — W0 custody + W1 incident capture (partial, capture-based)

Disposition: **D3 CAPTURE_INSUFFICIENT** (bounded partial; no production delta).

## Custody (W0)

- Work repository root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`
- Origin: `git@github.com:s1onique/clinemm.git` (branch `main`)
- ENTRY_HEAD = `34224716dcd1693bbf6366ea3dfc13c03d3de8f4`
- ENTRY_TREE = `f74bfbb6d28cbaf9fa07ba9a928adafac723d280`
- Working tree clean at entry; `git stash list` empty.
- IWAD-01 `83c8e563d74e977fec51f6a5e784f12858312ad2` verified ANCESTOR of ENTRY_HEAD.
- INCIDENT_SOURCE_HEAD `dc6427ae55869778e14916ebaa4d9ef18522b603` is **NOT present** in the
  assigned clone. It IS present in the sibling clone
  `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` (read-only `git -C` inspection only).
  Verified there: tree = `777e0072d40664f317d2b1ea9013da5a76c473ac` (matches the ACT's
  INCIDENT_SOURCE_TREE) and IWAD-01 is an ancestor of it.

## Source drift ENTRY vs INCIDENT_SOURCE (sha256 prefix of blob content)

| file (apps/vscode/src/…) | incident | ENTRY | status |
|---|---|---|---|
| sdk/dogfood-feature-profile.ts | 210b54d7 | 210b54d7 | SAME |
| sdk/dogfood-feature-activation.ts | bedbf587 | bedbf587 | SAME |
| sdk/dogfood-runtime-profile.ts | 3ebba40f | 3ebba40f | SAME |
| sdk/task-work-ledger/session-host.ts | 9189ee1a | 46eb522b | **DIFFER** |
| sdk/canonical-event-subscription.ts | c39f3cb6 | c39f3cb6 | SAME |
| sdk/task-work-ledger/before-tool-admission.ts | d5b818a0 | d5b818a0 | SAME |
| sdk/task-work-ledger/before-model-composition.ts | 24d7ee4c | 24d7ee4c | SAME |
| extension.ts | 7fb0b298 | 7fb0b298 | SAME |

## Incident session correlated to on-disk evidence

- Session dir: `/Volumes/UserData/Users/chistyakov/.vscodium-roz/cline-data/sessions/1798291318203_9ytol`
- `1798291318203_9ytol.json`: `metadata.sessionHistoryOrigin.version = 4.1.26-dc6427ae5`
  (matches the incident build label and `globalState.clineVersion` of that instance),
  `started_at = 2026-12-26T13:21:58.385Z`, provider `openai-compatible`,
  model `qwen3.8-flash-next-q2_0`, cwd `/Volumes/UserData/Users/chistyakov/Projects/Znanie/keycloak`,
  prompt begins `# ACT-QWEN-IQ3S-KEYCLOAK-ROUND-C-01`.
- First assistant turn (messages[3]) issued TWO tool_use blocks in ONE turn:
  1. `task_work_ledger{operation:"inspect"}`
  2. `inspect_git{operationId:"repo-identity-1"}`
- `task_work_ledger(inspect)` result: `ok:true, revision:1, engineeringRevision:1, activeItemId:null`.
- `inspect_git` result: `is_error:true`, `{"error":"twl_work_plane_admission_denied: no item owns the
  execution quantum, so \"inspect_git\" was not admitted. …"}`

### Decisive (capture-level) fact

At the FIRST model dispatch of this fresh ACT, committed `activeItemId` was **null** at ledger
revision 1. The deterministic initial allocation (IWAD) had therefore **not** been committed before
the first model request in the instance that produced the incident.

## Production seam (read at ENTRY; unchanged vs incident except session-host.ts)

- `resolveClineMmRuntimeProfile()` — `CLINEMM_RUNTIME_PROFILE === "dogfood"` → `"dogfood"`,
  otherwise `"public"` (exact-match, fail-closed).
- IWAD effective bit: `resolveIwadInitialAllocationEnabled()` (`dogfood-feature-activation.ts:724`)
  returns `activationState?.twl.initialAllocationDeterminism ?? false` — **fail-closed when the
  activation seam has not spoken**.
- Registry entry: `iwad-initial-allocation-determinism`, `DOGFOOD_DEFAULT_ON_QUALIFIED`,
  `stableDefault:false`, `dogfoodDefault:true`, override env var
  `CLINEMM_EXPERIMENTAL_IWAD_INITIAL_ALLOCATION` (`dogfood-feature-profile.ts:383-390`).
- Single invocation site: `session-host.ts:6628` inside `feedTaskWorkLedgerRuntimeRound()` —
  `await ensureInitialWorkAllocation(sessionId, binding)` is awaited BEFORE
  `ensureInitialSchedulingOwner(...)` and before the round charge, i.e. before the dispatched
  model request.
- `ensureInitialWorkAllocation` (`session-host.ts:6063`): returns early when
  `state.initialAllocationAttempted`, when the effective bit is false, when the ledger is
  unreadable, or when `isGenuineInitialLedgerState(model)` is false; otherwise commits through
  `binding.coordinator.selectItem(decision.itemId, { runtimeOwnedScheduling: true })`.

## Hypotheses (W2) — evidence status

| H | status | evidence |
|---|---|---|
| H1 effective activation mismatch | **UNOBSERVABLE (primary open question)** | Instance is `~/.vscodium-roz`. No launcher wrapper setting `CLINEMM_RUNTIME_PROFILE` for that data dir was found; `logs/hooks.jsonl` has no `CLINEMM_*` markers; `globalState.json` records no profile bit; no extension-host log with an IWAD activation line exists for that instance. The effective bit is **UNAVAILABLE_FROM_TRACE**. Because the resolver is fail-closed (`?? false`), a non-dogfood launch produces EXACTLY the observed behaviour with **no code defect**. |
| H2 registration / initialization ordering | NOT ESTABLISHED | No ordered trace of `turn-started` vs ledger binding for the incident turn. Capture proves only that no allocation was committed by dispatch time. |
| H3 missing synchronization | NOT ESTABLISHED | `await ensureInitialWorkAllocation(...)` is awaited on the incumbent path at ENTRY; no evidence of a skipped await for the incident source. |
| H4 committed-state eligibility mismatch | NOT ESTABLISHED | Incident rev-1 `inspect` showed `initialized`, 1 item, no charged rounds; the rev-1 snapshot bytes were not re-derived. |
| H5 coordinator/kernel refusal | UNOBSERVABLE | No kernel/coordinator refusal record for the incident turn. |
| H6 stale or foreign state | NOT ESTABLISHED | Not discriminated. |
| H7 no implementation defect | **NOT EXCLUDED — strongest live alternative** | A `public`/`stable` profile resolution (dogfood marker absent) explains the observation completely: admission guard correct, no owner, no allocation expected. |

## Not executed (explicit)

- No composed RED/GREEN witness constructed (Q01–Q12 NOT RUN).
- No ablation, no repair, no formal (Dafny/Elm) qualification, no test/typecheck/lint gate run.
- No production delta.

## Exact reopen condition

1. Establish the **effective IWAD activation bit for the incident instance** (was the extension
   host that ran session `1798291318203_9ytol` started with `CLINEMM_RUNTIME_PROFILE=dogfood`?).
   - Marker ABSENT → **D1 CONFIGURATION_CAUSE_ESTABLISHED, SOURCE CONSERVED**: no repair; operator
     remediation is to launch via the dogfood launcher (`CLINEMM_RUNTIME_PROFILE=dogfood`), or set
     `CLINEMM_EXPERIMENTAL_IWAD_INITIAL_ALLOCATION=1`, with `CLINEMM_TWL_WORK_PLANE_ADMISSION` and
     repository-inspection activation also in effect.
   - Marker PRESENT → proceed to W1: composed first-turn RED at
     `feedTaskWorkLedgerRuntimeRound` → `ensureInitialWorkAllocation` → real SDK dispatch, then
     Q01–Q12 and the mandatory formal gates.
2. Provide the incident's extension-host log (or any `[TWL] IWAD …` line) for the first turn so
   H2/H3 ordering can be discriminated rather than inferred.

