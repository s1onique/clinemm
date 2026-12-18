# Bounded budget accounting — before / after

Incumbent bound: `MAX_INCIDENT_BYTES = 2 * 1024 * 1024` (2 MiB), measured by
`automaticIncidentPersistedByteLength` (indented JSON the persister writes). **Unchanged.**

## Before (parent HEAD `6fdf79b25`)

- `CRITICAL_MINIMUM_SOURCE_IDS = {twl_allocation_telemetry, observation_capacity_diagnostic, completion_incident_flight_recorder}`
  with `CRITICAL_MINIMUM_RESERVED_RECORDS = 1` for each.
- `background_job_liveness_authority` (per-blocker causal provenance: `containment_failure_classified`,
  `containment_terminal_state_published`, `containment_ledger_blocking_set`,
  `command_job_containment_reconciled`, `job_active_inserted`) was NOT reservation-protected.
- Under snapshot byte pressure the allocator drained the scarce causal rows while the bulk
  `model_behavior_trace` stream survived (reproduced by `F4` witness at baseline: 5 causal rows
  vs 9000 bulk rows; causal provenance evicted). Loss was reported but minimum causal evidence was
  not conserved.

## After (subject `7618a2dca`)

- Added `background_job_liveness_authority` to `CRITICAL_MINIMUM_SOURCE_IDS`.
- Bounded causal quota via `CAUSAL_MINIMUM_SOURCE_IDS = {background_job_liveness_authority}` and
  `CAUSAL_MINIMUM_RESERVED_RECORDS = 16`, applied through `reservedRecordsFor(sourceId, length)` at
  every reservation site (`trimSealedEvidenceOldestFirst`: candidate reserved count, per-entry reserved
  count, reserved floor). The quota is a deterministic constant, not unbounded retention; a source
  with ≤ 16 records is fully protected, more records are drained oldest-first beyond the quota.
- Every other critical source keeps the incumbent single-record reservation (`CRITICAL_MINIMUM_RESERVED_RECORDS = 1`).
- Bound, measurement function, determinism (inventory order, not map iteration) and explicit
  `incidentSnapshotTruncations` loss accounting are preserved.
- Witness evidence: `F4` — causal rows (`containment_ledger_blocking_set`, `containment_failure_classified`)
  survive while bulk absorbs pressure, result ≤ `MAX_INCIDENT_BYTES`; `Q11` — two blockers retained,
  identical retention across two runs, ≤ bound. Incumbent IEBC01 (9) and manual budget IEBC01 (15) PASS.
- Ablation A4 (drop the `background_job_liveness_authority` reservation) recreates the F4 failure.
