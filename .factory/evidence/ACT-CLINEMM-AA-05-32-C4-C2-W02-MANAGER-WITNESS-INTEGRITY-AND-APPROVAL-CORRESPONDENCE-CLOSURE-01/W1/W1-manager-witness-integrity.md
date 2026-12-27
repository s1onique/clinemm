# W1 — manager witness integrity (W1a discriminators + W1b direct panel)

New additive witness: `apps/vscode/src/sdk/aa0532c4c2.w02-manager-integrity.witness.test.ts`
The historical C4-C1 witness `apps/vscode/src/sdk/aa0532c4c1.w02-residual-manager.witness.test.ts`
(SHA-256 `a9fe8424a28819ce150b58b157936c982e336bbabf9e114b710bd3d0fff3783c`) is preserved unchanged.

EVIDENCE CLASS: **SYNTHETIC_REAL**. A genuine `CommandJobManager` driven through its DOCUMENTED
constructor lifecycle callback `onCommandJobLifecycle`, its documented test-only `spawnFactory`
supervisor seam and the admitted `sandboxBackendResolver` fixture DI seam. The fixture supervisor
never spawns; the fixture backend performs no containment. The sandbox policy is NOT disabled
(`CLINEMM_EXPERIMENTAL_SANDBOX=seatbelt` in the test). `NATIVE_ENFORCEMENT=NOT_EXECUTED`.

## Run

```
AA0532C4C2_W1_ROWS_DIR=<ACT>/W1 /opt/homebrew/bin/node apps/vscode/node_modules/vitest/dist/cli.js \
  run --root apps/vscode src/sdk/aa0532c4c2.w02-manager-integrity.witness.test.ts
```

`Test Files 1 passed (1) / Tests 9 passed (9)` (vitest 4.1.10, node v26.0.0).
Raw measured rows: `W1/rows-manager-integrity.jsonl` (10 lines: 3 discriminators + 7 panel rows).

## Frozen per-key schema (declared before the panel run)

Panel keys: `M01_OWNER_PROPAGATION`, `M02_RETAINED_CONTENT`, `M03_FOREIGN_FIRST`,
`M04_RIGHTFUL_RECEIPT`, `M05_ABSENT_RECEIPT`, `M05_MISSING_OWNER_PROVENANCE`, `M06_REPEAT_STATUS`.
Discriminator keys: `DQ1_OWNER_PROVENANCE`, `DQ2_EMPTY_PAYLOAD`, `DQ3_RECEIPT_CONSUMED_BEFORE_FOREIGN`.

Every row: `key: string`, `probe: enum(corrected_panel,old_c4c1_arrangement)`, `evidenceClass:
enum(SYNTHETIC_REAL)`, `jobId(s): string`, plus the measured fields below. Measured values are the
operation's own outputs (snapshot / tool payload / coordinator readback / fixture launch counter) —
never prefilled expectations.

## W1a — necessity discriminators (OLD arrangement, disposable in-test fixture)

| Key | Measured under the OLD arrangement | Verdict |
| --- | --- | --- |
| `DQ1_OWNER_PROVENANCE` | `propagatedOwnerSessionId: null` — the manager start carried no owner context, so the real `command_job_terminal_committed` event has **no** `ownerSessionId`; the compact receipt exists only because the C4-C1 recorder patched `?? SESSION` / `?? TASK` (`receiptCount: 1`) | strengthened precondition (owner propagated from a lawful start context) **FAILS** — Q1 reproduced |
| `DQ2_EMPTY_PAYLOAD` | `preEvictionStdout: ""`, `preEvictionStderr: ""`, `preEvictionChars: 0`, `launches: 2` | strengthened precondition (nonempty distinct content observed before eviction) **FAILS** — Q2 reproduced |
| `DQ3_RECEIPT_CONSUMED_BEFORE_FOREIGN` | `receiptsBeforeOwnerRead: 2 → receiptsAfterOwnerRead: 1`; `unconsumedBefore` contains job A, `unconsumedAfterOwnerRead` does NOT; the foreign read then answers `ok:false` with **no** receipt present | strengthened precondition (receipt present before the foreign read) **FAILS** — Q3 reproduced |

All three gaps reproduce against the incumbent receiving seam; none was manufactured by changing an
expected constant. No production failure is claimed: these are witness defects only.

## W1b — corrected direct panel (measured values)

| Key | Observed |
| --- | --- |
| `M01_OWNER_PROPAGATION` | `propagatedOwnerSessionId: session-aa0532c4c2` — the owner arrives from the ACTUAL start context with the raw event recorded (no patch); `receiptCountAfterTerminal: 1`; the task joins through the incumbent `registerMarker` authority (`wrongTaskConsumeKind: owner_mismatch`, `lawfulConsumeKind: resolved`); `launches: 1` |
| `M02_RETAINED_CONTENT` | A: stdout `M02-A-OUT-AA0532C4C2`, stderr `M02-A-ERR-AA0532C4C2`, state `cancelled` observed **before** eviction; after B terminates (cap=1) A is evicted (`aEvictedAfterB: true`, `aEvictedCode: unknown_job`) and B's streams are conserved (`M02-B-OUT-AA0532C4C2` / `M02-B-ERR-AA0532C4C2`, state `cancelled`); `launches: 2` |
| `M03_FOREIGN_FIRST` | receipt **present** before the foreign read (`receiptsBeforeForeign: 2`, job in `unconsumedBeforeForeign`); foreign tool read `ok:false`; wrong-task consume `owner_mismatch`; conservation: `receiptsAfterForeign: 2` (unchanged), `unconsumedAfterForeign` unchanged, launch count equal before/after |
| `M04_RIGHTFUL_RECEIPT` | same still-present receipt: `observation: evicted_receipt`, `outputRetained: false`, `state: cancelled`, `stdout: ""`, `stderr: ""`, `outputTruncated: false`; settlement effect `receiptsBeforeOwnerRead: 2 → receiptsAfterOwnerRead: 1`, the job leaves `unconsumedOwnedTerminalJobIdsForOwner`; launches unchanged |
| `M05_ABSENT_RECEIPT` | unknown job `cmd_absent_aa0532c4c2`: `ok:false`, `receiptsBefore/After: 0/0`, `launchesAfter: 0` |
| `M05_MISSING_OWNER_PROVENANCE` | start without owner context, raw event: `propagatedOwnerSessionId: null`, `receiptCount: 0`, `capacityDroppedReceiptCount: 0`, unconsumed list `[]`; the read is answered from the retained manager snapshot only (`readOk: true`, `readState: cancelled`, `readObservation: null`) and manufactures no receipt (`receiptCountAfterRead: 0`); `launches: 1` |
| `M06_REPEAT_STATUS` | three real reads (manager `status` + two `command_status` tool reads): `statesDistinct: 1`, `stdoutsDistinct: 1`, `stderrsDistinct: 1`, `exitCodesDistinct: 1`, `state: cancelled`, both streams conserved, `launches: 1` |

## Honest scope

- The evidenced seam is the fixture-supervisor + fixture-backend route at SOURCE level. No OS child
  was launched; no native containment was exercised or claimed (`NATIVE_ENFORCEMENT=NOT_EXECUTED`).
- `M05_MISSING_OWNER_PROVENANCE` records the truthful production behaviour: with no owner provenance
  and no held obligation, the manager's retained snapshot still answers a plain `command_status`
  read, but NO compact receipt is manufactured and no owner authority is borrowed.
- `eventOwnerTaskId` is `null` on the manager's own terminal event (the manager threads the session
  only); the task identity genuinely joins through the incumbent marker — exactly the join the real
  host composition uses (`SdkController` → `recordTerminalReceiptFromLifecycle` →
  `recordTerminalReceipt` marker resolution). No parallel ownership implementation was added, and the
  private callback was NOT replaced (the documented constructor option was used).
- No genuine new production defect was exposed; no production edit was made (PRODUCTION_DELTA=NONE).
