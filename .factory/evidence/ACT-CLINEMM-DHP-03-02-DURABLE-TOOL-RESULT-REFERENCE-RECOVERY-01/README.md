# ACT-CLINEMM-DHP-03-02 — durable tool-result reference recovery

Terminal disposition: **D1 DHP03_02_REFERENCE_RECOVERY_SOURCE_QUALIFIED** (scope: source qualification, not live/OS restart).
Parent: `ACT-CLINEMM-DHP-03-01-DURABLE-TOOL-RESULT-RECOVERY-WITNESS-01` (D1, MATERIAL_GAP).

## Purpose

Repair the proven loss of model-facing recoverability for oversized tool results across a
supported reconstructed-service session re-entry, reusing the authoritative persisted canonical
result and keeping the bounded in-memory cache as an optimization only. No second durable payload
store, no DSH runtime, no provider request, no network.

## Entry custody (W0)

- ENTRY_HEAD `82a9667413413df1d4df75f7363716085e81f81a` / ENTRY_TREE
  `e0230024ffb6f8e61781a82366cf38cbb41b67ec`, branch `main`; protected stash `stash@{0}`
  (`SEP01-baseline-vscode`) preserved; foreign prunable tmp worktrees untouched.
  (`raw/w0-custody.txt`)
- Predecessor evidence root `.factory/evidence/ACT-CLINEMM-DHP-03-01-.../` verified **10/10 OK**.
- Parent C6 evidence root verified **16/16 OK**; canonical snapshot
  `factory/inventories/harness-parity/dsh/semantic.dsh02c6.json` SHA-256
  `88399856484b7443d68310271631dd7d9d57bb257d8f61992be8d47abd15ac0a` conserved.
- Parent identities verified: DHP-03-01 subject `57cbaad0…`/`dadf1563…`, final evidence
  settlement `8cb4d7dd…`/`2a7315fc…`, DHP-02-C6 final `6e794628…`/`82a546ec…`.
- Predecessor witness bytes identical at subject and ENTRY (blob `6c691dd0…`).
- Load-bearing seam files at ENTRY are byte-identical to the frozen ClineMM pin `f53b976a…`
  (all seven breadcrumb files; no entry drift in the seam).

## Real seam and repair contract (W1/W2)

Repair seam: `sdk/packages/core/src/session/services/tool-result-cache.ts` +
`sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts` (full diff in
`raw/production-seam-diff.patch`, stat in `raw/source-drift-stat.txt`).

- **Occurrence binding**: a recovery reference id is the deterministic SHA-256 of
  `(sessionId, toolUseId, canonicalContent)` with `"string\0"` / `"json\0"` domain separation
  (`toolResultReferenceId`). It denotes exactly one canonical tool-result occurrence in its owning
  session; equal-content distinct occurrences with distinct tool-use ids never alias; a
  duplicated occurrence discriminator is resolved as unavailable, not by convenient selection.
- **Durable availability vs residency**: `ToolResultCache` remains a bounded, idle/byte-capped
  in-memory read-through optimization (existing 5-idle-iteration and 16 MiB semantics preserved).
  A reference is claimed durably only when the canonical result retained in the owning session
  reconstructs the same approved recovery text (`prepareToolResultRecovery(canonical).text ===
  issued text`); otherwise the reference is not published/claimed. No recovery after authoritative
  removal. Structured-JSON content keeps its existing randomUUID path.
- **Publication**: notice emission is bound to the durable availability condition, so an
  uncommitted or partially saved result never yields a durable-success claim.
- **Compatibility**: historical sessions without durable metadata still load; newly issued
  post-repair references are deterministic and exact; old random-UUID references remain
  unavailable unless a real persisted mapping exists.


## Executable qualification (W3)

Label: **SYNTHETIC_REAL / REAL_PRODUCTION_SEAM** (deterministic model double, real
`SessionRuntime`, `ToolResultCache`, `MessageBuilder`, `read_files` executor and
`FileSessionService` over a real `mkdtemp` session directory; never LIVE).

Fixture: `sdk/packages/core/src/runtime/orchestration/session-runtime-result-cache.durable-recovery.dhp0302.witness.test.ts`
— **7 tests / 7 passed** (`raw/r1-r8-dhp0302-witness-vitest.log`, observations embedded):

| ID | Observed |
|---|---|
| R1/R2 | 43 199-byte synthetic result (SHA-256 `aa85fb35…e309`) emits an 8 495-byte bounded projection with `cline://cache/dhp0302-durable-recovery-reference/99f22947….result.txt`; lines 700–701 resolve exact bytes (range digest `7a2bcc63…9b1`); fresh `FileSessionService` + fresh `SessionRuntime` over on-disk artifacts resume with the **same reference**, notice present, exact range digest `7a2bcc63…9b1`, producer calls **1 → 1**. |
| R3 | Two eligible occurrences including repeated content keep **2 distinct** references across re-entry, each resolving exact bytes; ambiguous duplicate occurrence emits no notice and read returns honest cache miss with no fabricated range. |
| R4 | Owning-session isolation rejects foreign-session read; same-session unavailable control returns cache miss; no fabricated range. |
| R5 | After idle eviction/clear, reference still resolves (authoritative canonical content retained); after authoritative removal, reference returns cache miss with no fabricated range; producer calls 1. |
| R6 | Historical session data with no new metadata opens normally; old-style reference unavailable; newly issued reference matches the derived binding exactly and resolves; producer calls 0. |
| R7 | Projection bounded (8 482 bytes), middle omitted, reference present; durable payload appears in exactly **1** of 3 scanned session files, total occurrences 1; producer calls 1. |
| R8 | Unsupported canonical persistence is rejected (manifest absent); partially saved canonical content yields **no reference** and honest cache miss; no fabricated range. |

Lifecycle: **RECONSTRUCTED_SERVICE_ONLY** — fresh service/runtime in one process reading real
on-disk artifacts. No OS process restart, VS Code host reload, hub restart, power-loss durability
or compaction interplay was executed; R8 crash-mid-write/power-loss atomicity is untested (no
incumbent failure injection exists).

### Necessity ablation

`raw/necessity-ablation.log` (`DHP0302_NECESSITY_ABLATION=PASS`): repaired binding resolves
(digest `aa85fb35…e309`, notice equals issued reference); authority ablation at the same seam
returns `TOOL_RESULT_CACHE_MISS` with no notice; identity ablation shows a random-UUID identity
differs from the derived identity and its original reference misses while the notice carries the
derived identity.

### Incumbent suites and gates

- Incumbent 4 files / **20 tests passed** (`raw/incumbent-suites-vitest.log`).
- `verify:repository-hygiene`: PASS (`raw/gate-repository-hygiene.log`).
- Extension typecheck `cd apps/vscode && bun run check-types`: EXIT=0
  (`raw/gate-extension-typecheck.log`).
- Core package: `typecheck:barrel-witness` exits 0 (`raw/core-typecheck-barrel.log`);
  `tsc -p tsconfig.dev.json --noEmit` exits 2 with **60 pre-existing errors** unrelated to the
  ACT files (none in `tool-result-cache.ts`, `session-runtime-orchestrator.ts`, or any added
  file; log at `raw/core-typecheck.log`); `typecheck:smoke` exits 2 on the same pre-existing
  errors (`raw/core-typecheck-smoke.log`).

## Formal qualification (W2F, mandatory)

- Model: `tools/formal-verification/verification/dhp0302.durable-reference.model.dfy`
  (SHA-256 `74ea0f9f…174a`), Dafny **4.11.0** — F1–F6 lemmas, nonvacuity and composition
  verified with **61 verified / 0 errors** across model+harness (model alone: 55 verified /
  0 errors; receipt `raw/formal-correspondence/dhp0302-correspondence-receipt.txt`,
  `VERIFY_EXIT=0`, `VERIFY_ERRORS=0`).
- Assumptions made explicit in the model: A2 digest collision resistance (digest identified
  with content only under A2); `RefOf` keeps `(sessionId, toolUseId, content, digest)` distinct
  from occurrence identity; `WellFormed` constrains resident entries to retained occurrences.
- Executable oracle: `tools/formal-verification/verification/dhp0302.correspondence-harness.dfy`
  (SHA-256 `cc2745b9…d781`), translated and run under bun (`HARNESS_RUN_EXIT=0`,
  artifact SHA-256 `7809c8c1…e0ab`), emitting **17 `DHP0302_ROW|` rows**
  (`raw/formal-correspondence/model-oracle-rows.txt`).
- Production correspondence: `sdk/packages/core/src/session/services/dhp0302.formal-correspondence.test.ts`
  — **5 tests passed, 0 failed, 0 skipped** against the real `ToolResultCache` /
  `toolResultReferenceId` seam (`raw/formal-correspondence/raw/03-correspondence-vitest.json`).
- Roster: 17 model rows normalised and compared exactly with the real seam; **17 matched, 0
  missing, 0 mismatched**; negative controls distinguish comparator disagreement, equal-content
  reference aliasing, and absent-retention unavailability.
- Known correspondence normalisation (disclosed, not a mismatch): `normalizeModelReason`
  collapses the model's `NoCanonicalMatch` and `AmbiguousCanonicalMatch` into `canonical_miss`
  because the real seam returns `TOOL_RESULT_CACHE_MISS` for both; `owner_mismatch` and `none`
  map 1:1.
- Formal scope limits: does not prove filesystem writes, fsync, corruption immunity, native
  process restart, live host behaviour, UTF-8/line-range implementation correspondence or
  producer-invocation counts; those are established by real-seam tests only.

## Evidence files

| File | Content |
|---|---|
| `subjects.json` | entry/subject identity, parent custody, seam map, formal identities |
| `qualification.json` | executed receipts, R1–R8, ablation, formal correspondence, gates, limits |
| `raw/w0-custody.txt` | ENTRY identity, parent/evidence custody, snapshot hash, seam drift |
| `raw/entry-status-observed.txt` | observed working-tree status during ACT |
| `raw/source-drift-stat.txt` | diff stat of the production seam |
| `raw/production-seam-diff.patch` | full production diff |
| `raw/r1-r8-dhp0302-witness-vitest.log` | 1 file / 7 tests passed with observations |
| `raw/incumbent-suites-vitest.log` | 4 files / 20 tests passed |
| `raw/necessity-ablation.log` | ablation receipt PASS |
| `raw/formal-correspondence/` | receipt, oracle rows, dafny verify/translate/run logs, vitest JSON |
| `raw/gate-repository-hygiene.log` | hygiene gate PASS |
| `raw/gate-extension-typecheck.log` | extension `check-types` EXIT=0 |
| `raw/core-typecheck*.log` | core typecheck / smoke (pre-existing errors) and barrel witness |
| `SHA256SUMS` | manifest over this evidence root |

## Limits

RECONSTRUCTED_SERVICE_ONLY lifecycle; deterministic synthetic text only; no live provider,
no DSH runtime, no network, no OS process restart/GUI/power-loss claim; historical unmapped
references are not retroactively recoverable; R8 covers the real rejection + partial-save
boundary, not crash atomicity; core `tsc` retains 60 pre-existing unrelated errors.

