# Qualification freshness status authority (ACT-CLINEMM-VTK-CQ-02 / CQ-02-C1)

DEVELOPMENT-ONLY, READ-ONLY. Deterministic qualification applicability/status
computation over the incumbent roster (`gate/kernels.ts`), the committed
acceptance receipts and evidence. It never awards a new assurance level, never
executes a receipt-supplied command, never schedules or retries requalification
and never activates CI or a default gate.

CQ-02-C1 closes five integrity boundaries without adding a second framework:

- **F1** toolchain/environment identity is observed per declared pin and per
  observed execution (dafny, z3 solver kind+version vs `GATE_PINNED_SOLVER_VERSION`,
  pinned environment rev, `flake.lock` whole-file digest, node major,
  lemmascript pin). An unavailable, unrecorded or invalid value is `INCOMPLETE`,
  never `NOT_APPLICABLE` by accident.
- **F2** receipt acceptance is strict: exact subject/scope, schema/fingerprint
  allow-list, duplicate/conflicting key rejection, malformed-digest rejection,
  per-scope required results (BWA correspondence for v2), and manifest evidence
  integrity binding of the acceptance report and verification log.
- **F3** the registration/policy sources are compared to the evaluated snapshot;
  a mismatch (e.g. a historical `--ref` evaluated with today's roster) DECLINES
  any applicability claim (`REGISTRATION_POLICY_SNAPSHOT_MISMATCH`).
- **F4** readiness is `REGISTERED` / `BLOCKED` / `UNKNOWN` over committed
  prerequisites only; `executionReadiness` is always `NOT_ESTABLISHED` from a
  read-only observation.
- **F5** a new accepted qualification receipt is selected deterministically via
  `status/accepted-receipts.index.json` bound to exact subject, scope, receipt
  sha256, input-closure fingerprint and acceptance state. No timestamp/lexicographic
  newest-file or generic PASS selection.

## Invocation

```bash
# Observation (exits 0 even when subjects are non-CURRENT)
bun tools/formal-verification/status/freshness-status.ts
bun tools/formal-verification/status/freshness-status.ts --human
bun tools/formal-verification/status/freshness-status.ts --ref <commit> --subject <id>
bun tools/formal-verification/status/freshness-status.ts --observe-host   # informational host probe
bun tools/formal-verification/status/freshness-status.ts --out <report.json>

# Opt-in strict mode (never a default gate): explicit non-empty selection only
bun tools/formal-verification/status/freshness-status.ts --strict --require <subjectId>[,<subjectId>]
```

`--strict` with no `--require` selection exits 2 (an empty selection is not
success); a required non-CURRENT/indeterminate subject exits 1. Ordinary
invocation remains a successful observation regardless of non-CURRENT subjects.

## Axes (per subject)

- **historical assurance** — unchanged historical acceptance fact (disposition,
  earned level, scope, committed receipt identity). Never erased by a missing
  current tool or artifact observation.
- **source/input freshness** — `MATCHED` / `CHANGED` / `INCOMPLETE`
  (`matched`, `changed`, `missing`, `unobservable`, `unrecordedRequired`,
  completeness `COMPLETE_WHOLE_FILE` / `LEGACY_PARTIAL` / `NONE`). `MATCHED`
  requires a complete applicable binding; a subset match stays `INCOMPLETE`.
  A proven change (digest mismatch, missing/type-changed input, or a bound
  toolchain input/version/pin change) is `CHANGED` even if other inputs are
  unknown — it is never hidden by an unknown.
- **requalification readiness** — `REGISTERED` / `BLOCKED` / `UNKNOWN`, judged by
  the registered requalification entry and its committed prerequisites for the
  *selected* qualification environment. This is a REGISTRATION-readiness
  observation only: `executionReadiness` is always `NOT_ESTABLISHED` (F4; a
  read-only check cannot establish that the pinned environment resolves or
  executes). The observer's PATH or unrelated Node installation is informational
  only.
- **overall applicability** — `CURRENT` / `STALE` / `UNKNOWN` / `NOT_QUALIFIED`
  with `policyVersion` (`cq02c1-status-policy-v1`), scope and typed reasons.
  When the registration/policy snapshot correspondence is not established the
  claim is declined to `UNKNOWN` (F3).
- **action** — `REUSE`, `REGISTERED_REQUALIFICATION_CANDIDATE`,
  `ACQUIRE_EVIDENCE`, `RECON_OR_CONTRACT_REVIEW`, `REPORT_ONLY`. Never executed.

## Aggregate applicability priority (stable, tested)

1. `NOT_QUALIFIED` — no declared qualification and no binding.
2. `UNKNOWN` (baseline gate) — no valid accepted baseline for the exact
   subject/scope. A proven source mismatch stays visible on the freshness axis
   and is named `KNOWN_INPUT_MISMATCH_BASELINE_UNAVAILABLE`; it is not reported
   as `STALE`, because a `STALE` claim requires a valid accepted baseline.
3. `STALE` — valid baseline + a proven load-bearing input/toolchain change, or
   an invalidated dependency. A proven change outranks `UNKNOWN`.
4. `UNKNOWN` — valid baseline, no proven change, but completeness/authorization
   cannot be established (legacy partial binding, unrecorded solver identity,
   unobservable artifact, unresolved/cyclic dependency).
5. `CURRENT` — valid baseline + complete binding + matching inputs + consistent
   toolchain + resolved `CURRENT` dependencies.

`CURRENT` requires an independently accepted receipt for the exact subject/scope,
valid evidence custody, complete dependency binding and matching current inputs.
A read-only status check cannot award a new assurance level.

## Registration & authority

- Gate kernels and gate targets are enumerated from the LIVE roster
  (`../gate/kernels.ts`); the supplementary module attaches receipt bindings,
  historical assurance, dependency edges and requalification entries — it does
  not duplicate the roster.
- Non-gate subjects (VTK-10-02, VTK-05, research/unregistered families) use the
  narrow supplementary registrations.
- Acceptance is derived from the receipt's actual verdict/scope/subject-token/
  model-sha/verified facts, never from a filename, a manifest's mere existence,
  a substring token or a self-declared PASS.
- Receipt-supplied command strings are never interpreted or executed; the
  registered requalification entry is reported as metadata only.

## Toolchain & artifact distinction

- Effective tool identities record versions/pins (Dafny, solver version, pinned
  environment rev, lemmascript pin). Host path relocation/absence is not a
  semantic change.
- The VTK-10 compiled Elm artifact is an explicit typed input class
  (`COMPILED_CONSUMER_ARTIFACT`) separate from committed inputs. A matching
  local artifact hash is a scoped environment observation, never commit-bound
  evidence, and cannot yield compiled-scope `CURRENT`.

## Output

JSON report schema `cq02-freshness-status-v1`: `policyVersion`,
`evaluatedCommit` / `evaluatedTree` (one pinned snapshot; reads never touch the
working tree), `summary`, `baselineReconciliation` (against the committed CQ-01
census) and `subjects[]` (all axes + typed reasons + `observerEnvironment`).
Digests are reused per path and per blob oid within one invocation; there is no
persistent cache.

## Receipt schema delta (additive, development-only)

`gate/vtk-qualify.ts` `baseReceipt` adds (backwards-compatible; historical
receipts keep their meaning and report a legacy incomplete binding):
`schema_version`, `fingerprint_algorithm`, `runner_identities`,
`declaration_closure_identities`, `effective_tool_identities` (incl. solver
version + pinned environment) and `input_classes` (typed committed vs
build-artifact). No gate semantic or acceptance change.
