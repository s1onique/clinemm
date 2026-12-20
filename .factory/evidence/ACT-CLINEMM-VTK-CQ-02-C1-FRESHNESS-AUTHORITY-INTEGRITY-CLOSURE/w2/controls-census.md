# W2 — Frozen expected control census (37 cases) and observed results

Invocation: `bun test tools/formal-verification/status/freshness-status.test.ts`
Executed at HEAD `e6226d64dcd3988bc95c1b291a566afadeb26ad3` (tree
`33a4d4f6174fb3a2b315d80de1528d714075e802`), clean tracked worktree.
Observed: **37 pass, 0 fail, 252 expect() calls** (raw output:
`w2/controls-observed.txt`).

## Census: 27 CQ-02 guarantees preserved + 10 C1 integrity controls

### Prior CQ-02 cases (Q01–Q10, C01–C12, IT1–IT5) — 27

Adjusted assertions (rationale recorded in the test file header):

- **readiness `READY` → `REGISTERED`** in C02 and IT3: F4 semantics. `READY`
  over-claimed selected-environment EXECUTION readiness from committed
  prerequisites alone. `REGISTERED` states only registration readiness;
  `executionReadiness` is always `NOT_ESTABLISHED`.
- **synthetic kernel `act_id`** is now the EXACT subject token (was the coarse
  `SYNTH-ACT`): F2 requires exact act-id token correspondence.

### C1 integrity controls — 10 (SYNTHETIC fixtures + the genuine REAL_PRODUCTION_SEAM witness)

| ID | Control family | Observed outcome |
| --- | --- | --- |
| C1-01 | Complete matching, independently validated toolchain and environment | Every load-bearing component MATCHED (dafny, solver, pinned_environment, pinned_environment_lock, node, lemmascript), completeness COMPLETE_WHOLE_FILE, baseline valid → CURRENT. Scoped v2 receipt with `SCOPED_`-excluded composition → CURRENT with the exclusion RECORDED; an unexplained composition skip → `COMPOSITION_NOT_QUALIFIED`, UNKNOWN. |
| C1-02 | Missing/invalid/unestablished load-bearing tool/lock identity | solver version `unrecorded` → solver component INCOMPLETE, `TOOLCHAIN_IDENTITY_INCOMPLETE`, UNKNOWN. pinned env rev absent → pinned_environment INCOMPLETE, not CURRENT. Malformed `lockfile_sha256` → `RECEIPT_INPUT_DIGEST_MALFORMED`, baseline invalid, UNKNOWN. |
| C1-03 | Confirmed load-bearing identity change + another unknown observation | `flake.lock` bytes changed → pinned_environment_lock CHANGED; solver INCOMPLETE conserved at component level; `TOOLCHAIN_INPUT_CHANGED` + `INPUT_MISSING`; CHANGED/STALE, never CURRENT. |
| C1-04 | Historical path differs, effective identity agrees | `historical_tool_path` NOT_APPLICABLE; receipt `z3_path` relocated with agreeing solver version → MATCHED, no `TOOLCHAIN_INPUT_CHANGED`, CURRENT. |
| C1-05 | Invalid/ambiguous/incomplete/mismatched receipt or evidence | duplicate scope → `RECEIPT_DUPLICATE_SCOPE`; wrong scope verdict → `RECEIPT_SCOPE_MISSING`; tampered VTK-10 terminal report → `ACCEPTANCE_EVIDENCE_INTEGRITY_MISMATCH`; all UNKNOWN, never CURRENT. |
| C1-06 | Registration/selected snapshot identity differs | overridden `registrations.ts` → `registrationPolicy.established=false`, `REGISTRATION_POLICY_SNAPSHOT_MISMATCH`; zero subjects CURRENT; KERNEL UNKNOWN. |
| C1-07 | Only committed readiness prerequisites exist | readiness REGISTERED + `SELECTED_ENVIRONMENT_EXECUTION_NOT_ESTABLISHED`, `executionReadiness=NOT_ESTABLISHED`; removing `flake.nix` → BLOCKED with `READINESS_PREREQUISITE_MISSING`. |
| C1-08 | New valid accepted receipt selection | `ACCEPTED_INDEX_ENTRY` selected deterministically (`ACC-C1-SYNTH-001`), `selectedReceiptPath` = new path while `receiptPath` retains the historical path, historical bytes identical, CURRENT; selection identical across two runs. |
| C1-09 | Invalid/ambiguous/incomplete successor evidence | identity mismatch → `ACCEPTED_RECEIPT_IDENTITY_MISMATCH`; REJECTED → `ACCEPTED_RECEIPT_NOT_ACCEPTED`; duplicate ACCEPTED → `AMBIGUOUS_ACCEPTED_RECEIPT_SELECTION`; fingerprint mismatch → `ACCEPTED_RECEIPT_INPUT_FINGERPRINT_MISMATCH`; undeclared scope → `ACCEPTED_RECEIPT_SCOPE_NOT_DECLARED`; all REFUSED, never CURRENT. |
| C1-10 | Unrelated snapshot change vs relevant change | unrelated extra file → still CURRENT via accepted index entry; changed bound input (`synth/prod.ts`) → CHANGED/STALE, never CURRENT. |

## Classification

- C1-01…C1-10 and Q01–Q10, C01–C12, IT1–IT5 are SYNTHETIC fixture observations
  over in-memory snapshots (no repository mutation, no external target, no
  receipt command execution), except IT1/IT2/IT3/IT4 which read the REAL
  committed receipts at the evaluated snapshot.
- The genuine CURRENT witness (W3) is the REAL_PRODUCTION_SEAM proof and is NOT
  a unit fixture: it is produced by the incumbent `qualify.sh` entry point and
  selected by the read-only status authority (see `w3/`).

## Genuine witness controls (isolated, no mutation)

- **Changed-input negative control**: in-memory fixture over the committed
  snapshot with `apps/vscode/src/sdk/editor-auto-approval-policy.ts` changed →
  `INPUT_CHANGED`, freshness CHANGED, applicability **STALE**, baseline still
  valid, selection still `ACCEPTED_INDEX_ENTRY`. The genuine receipt was NOT
  altered (sha256 before == after).
- **Unrelated-input reuse control**: in-memory fixture with an unrelated file
  changed → applicability **CURRENT**; and the REAL evidence-only commit
  `e6226d64` (different evaluated commit vs the qualified subject `56ed9747`)
  remains CURRENT because the exact required inputs agree.
