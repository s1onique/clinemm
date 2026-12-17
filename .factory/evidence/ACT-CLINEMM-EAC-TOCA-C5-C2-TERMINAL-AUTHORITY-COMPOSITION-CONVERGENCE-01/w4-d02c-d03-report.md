# W4 — Pending-handoff ordering conservation and containment field/reconciliation conservation

ACT: `ACT-CLINEMM-EAC-TOCA-C5-C2-TERMINAL-AUTHORITY-COMPOSITION-CONVERGENCE-01`
Subject (working tree, uncommitted witness delta): HEAD `4358585fe7bb8e1cceef92bcf031cd64f9724946`, tree `c4aa24eb1e4b5cf780823020e74cec77acdcc4ae`
Witness file: `apps/vscode/src/sdk/__tests__/terminal-disposition-pressure-c4.probe.test.ts` (extended: `D02-C2 / F02`, `D03 / F06`)
Receipt: `receipt-c5c2-w4-c4pressure-vitest.full.log` (SHA-256 `e4b08e48c1ed2a7eec07dfe669b97bb5c0f672034e303a3946f2c2bee0d01414`)
Command: `cd apps/vscode && bun run test:vitest -- src/sdk/__tests__/terminal-disposition-pressure-c4.probe.test.ts` (exit 0, 8/8 tests)
Evidence class: `REAL_PRODUCTION_SEAM` (real `BackgroundNotifyCoordinator`, real `CommandJobManager` subprocesses, real `recordTerminalReceiptFromLifecycle`, real reservation/attachment API, real bounded disposition store; synthetic pressure populations through the production refusal seam).

## D02-C2 / F02 — pressure window BEFORE obligation registration

Order: reserve → attach → ingest terminal lifecycle fact → disposition pressure below/at/above cap → register observation with the SAME permit → evict readable snapshot → observe.

- Negative controls: invalid owner reservation `invalid_owner`; foreign-owner attach `owner_mismatch`; unknown permit `invalid_permit`; idempotent `permitId` reuse `reserved`; duplicate attach `already_attached`; single-use permit refused for another job `invalid_permit`.
- Pressure window: V holds NO observation obligation (`ownedOutstanding()` excludes V; `unconsumedTerminalCountForOwner = MAX_TERMINAL_RECEIPTS`).
- Below cap (11 dispositions), at cap (128), and above cap (2×128+6 turnover): the reserved pending handoff's `terminal_fact_unretained` disposition is CONSERVED with exact owner (`sessionId`/`taskId`). At above-cap turnover an unprotected victim (unbacked pressure marker `cmd_f02_p_0` / `cmd_f02_q_0`) IS evicted — actual eviction demonstrated.
- Registration: `recordNonNotifyTerminalObservation` with `permitId` → `recorded`, V outstanding; duplicate registration returns `recorded` (idempotent) and grants no extra credit (exactly one occurrence).
- Eviction: bounded-FIFO evictor removes V's readable snapshot (`manager.status` not ok).
- Observation: `{ok:false, observation:"observation_unavailable"}`; deferred commit settles `0`; obligation still held. Foreign observer gets a plain `unknown_job` (no cross-owner oracle). Evidence: `F02_EVIDENCE` line in the receipt.

## D03 / F06 — containment field and reconciliation conservation

- `command_job_containment_failed` retains `kind: "containment_failed"` with exact `sessionId`, `taskId`, `containmentFailed: "substrate_alive"`, `pgid: 4321`.
- Weaker-after-stronger: a later `command_job_terminal_committed` evidence-loss write (`no_obligation`) does NOT downgrade: kind, reason, PGID and owner all conserved (precedence rule at `background-notify-coordinator.ts:5805-5808`).
- Repeated containment fact conserves the authority.
- Obligation: registered non-notify observation is reported as irrecoverable (`irrecoverableObservationJobIdsForOwner`) and held.
- Non-mutating reconciliation controls: foreign owner → `owner_mismatch`; wrong PGID (9999) → `stale_evidence`; missing PGID → `insufficient_evidence`; disposition (`containment_failed`, `pgid 4321`) and held obligation unchanged.
- Stronger-after-weaker: `containment_failed` after a `terminal_fact_unretained` marker wins (`substrate_unknown`, `pgid 4322`).
- Owner identity resolved from the held obligation, never the caller claim: a foreign-named containment fact after registration leaves `sessionId`/`taskId` at the launch-time identity (AGP fields in `F06_EVIDENCE`: `pgid: 4323`, `reason: substrate_eperm`, owner unchanged).
- Valid same-owner/original-PGID reconciliation (`command_job_containment_reconciled`, owner `SESSION/TASK`, `pgid 4321`) → `containmentResolution.kind = "resolved"`; the containment disposition is retired (`terminalDispositionFor` undefined; no longer irrecoverable) while the observation obligation stays HELD and a subsequent observation commits `0` with `ok:false` (observation discharge remains distinct from containment resolution).

## Limitations / representation

- Containment facts are produced through the real `recordTerminalReceiptFromLifecycle` ingestion seam from a real owned subprocess, but the `substrate_alive`/`substrate_unknown`/`substrate_eperm` verdicts are supplied values (synthetic lifecycle backing), not a live kernel process-group probe: the actual `gone`/`alive` postcondition probe is not observed in this witness (`CAPTURE_INSUFFICIENT` for live PGID postcondition; no destructive live process operations were attempted). No fields were invented.
- No production repair required; no RED observed at an admissible schedule. No host ledger oracle authorized (`executable_evidence_unavailable:oracle_not_authorized`).

## Decision-block inputs

- `D02C_PENDING_HANDOFF`: reservation-backed pending handoff conserved through below/at/above-cap disposition pressure with no observation obligation during the window; unprotected marker evicted; registration + permit re-use + negative controls qualified.
- `D03_CONTAINMENT_FIELDS_AND_RECONCILIATION`: exact PGID/reason/complete owner identity conserved across weaker/repeated/foreign-claim facts; foreign/wrong-PGID/missing-PGID reconciliation non-mutating; valid original-PGID reconciliation resolves containment only, observation obligation remains distinct and held.
