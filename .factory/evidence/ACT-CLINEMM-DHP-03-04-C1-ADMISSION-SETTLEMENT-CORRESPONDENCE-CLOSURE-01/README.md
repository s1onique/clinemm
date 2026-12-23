# ACT-CLINEMM-DHP-03-04-C1 — admission/settlement correspondence closure

Terminal disposition: **D1 DHP03_04_C1_ADMISSION_SETTLEMENT_CORRESPONDENCE_CLOSED**

Bounded corrective source qualification of the parent
ACT-CLINEMM-DHP-03-04-DURABLE-ADMISSION-AND-SETTLEMENT-CONSERVATION-01.
Source qualification only — NOT host activation, NOT LIVE qualification, NOT a
crash/power-loss/native-restart claim.

## W0 — custody

| Item | Value |
| --- | --- |
| ENTRY_HEAD | `b9deb78634cf680169b2e593c605c1f047e1e85a` |
| ENTRY_TREE | `f9559aaa6346032a620da918e1343bd48350bcea` |
| Branch | `main` |
| Working tree at entry | clean (0 porcelain lines) |
| Protected stash | preserved, untouched |
| Active Git mutation | none (no fetch/switch/merge/rebase) |
| SUBJECT_HEAD | `c6779b47da398c395a11fc85065f968207812d11` |
| SUBJECT_TREE | `50bb3c198077bfd7acaa46b852a24c4f819480be` |

Parent proof subject (custody reference, NOT this ACT's subject):
FINAL_HEAD `eb06c0b6b904d15a4216f0f4a7563350f94142a0`, tree
`f0d79a22fceceae8336744b9b270a16dfc9bc60a`. The parent ENTRY
`be2867fe1c2ce8764e5c5556c23ff830d6c85e22` is not the implemented proof
subject.

Canonical C6 digest reconciled: the canonical snapshot
`factory/inventories/harness-parity/dsh/semantic.dsh02c6.json` hashes to
`88399856484b7443d68310271631dd7d9d57bb257d8f61992be8d47abd15ac0a` (blob
`2fdb981aacb805f9c90e07da4072096baf6818fb`), i.e. it matches the ACT-stated
canonical digest. No digest disagreement remains.

Parent evidence manifest re-verified: `sha256sum -c SHA256SUMS` = **9/9 OK** on
`.factory/evidence/ACT-CLINEMM-DHP-03-04-DURABLE-ADMISSION-AND-SETTLEMENT-CONSERVATION-01/`.
Frozen parent bytes are conserved; nothing was rewritten.

## Seam map (real production seams exercised)

- Admission acceptance: `BackgroundNotifyCoordinator`
  `tryReserveObservationCapacity → attachReservationToJob → registerMarker`.
- Durable admission fact: `createDurableJobLifecycleStore`
  (`apps/vscode/src/sdk/durable-job-lifecycle-store.ts`) over the incumbent
  `StateManager` file-backed global state, incumbent key
  `clineDurableJobLifecycles`.
- Write path: `StateManager.setGlobalState → pendingGlobalState →
  flushPendingState → persistGlobalStateBatch → ClineFileStorage.setBatch →
  atomicWriteFileSync → <clineDir>/data/globalState.json`.
- INDEPENDENT readback: `readFileSync` of that committed
  `globalState.json` (SHA-256 64-hex + size recorded) — never a fresh store
  over the same `StateManager` singleton (that is a same-cache witness and is
  explicitly NOT used as the readback authority).
- Settlement/delivery: incumbent `settleReceiptAsync` / `markDeliveredAsync`.
- Elm authority: incumbent `defaultElmAuthority →
  invokeElmForConsumeDecision` (SEAM04). The `legacyConsumeTerminalPolicy`
  test double previously used by the parent witnesses is NOT used as
  authority evidence here.

## W2 — the three reproduced REDs and the bounded repair

All three REDs were reproduced at the real seam before any edit, and all three
were in `apps/vscode/src/sdk/durable-job-lifecycle-store.ts`:

1. **Conflicting persisted admissions adopted the last record.**
   Two admission records for one occurrence id with different owners were
   restored last-record-wins, adopting the usurper session. Repair:
   `restoreAdmissionRecord` CONSERVES the incumbent (first-committed) identity.
2. **Malformed admission records were accepted.**
   `isDurableJobAdmissionRecord` accepted records missing `admittedAtMs` /
   `reexecutionAllowed`. Repair: complete admission schema validation plus
   `isAdmissionRecordClaim`; malformed claims are dropped from BOTH the
   admission and the disposition projection.
3. **Admissions were never evicted under `maxRecords`.**
   The admissions map accumulated without bound. Repair:
   `evictExcessAdmissions` / `enforceAdmissionRetention` bound admissions by the
   incumbent `maxRecords` (default 256), never evicting pending facts or facts
   with a live obligation, and re-persisting the trimmed snapshot.

`maxRecords` was confirmed as the INCUMBENT bounded-retention policy with its
actual default (256) and eviction ordering; no new retention contract was
invented (no D2).

## Evidence of record (raw/)

| File | Meaning |
| --- | --- |
| `raw/dafny-version.log` | Dafny 4.11.0 |
| `raw/dafny-verify-model.log` | `dafny verify` model → 104 verified, 0 errors |
| `raw/dafny-verify-harness.log` | `dafny verify` harness → 2 verified, 0 errors |
| `raw/oracle-translate.log` | `dafny translate js --include-runtime` → EXIT 0 |
| `raw/oracle-artifact-sha256.txt` | compiled oracle SHA-256 `327cb8f2da830ab40335e1ea98397cf1405eb55ec561e899890e98886e081e88` |
| `raw/dafny-oracle-rows.txt` | 37 executed oracle rows (parent 22 preserved + 15 C1) |
| `raw/dhp0304c1-witnesses-vitest.log` | 23 passed (15 oracle-correspondence + 8 C1 witness) |
| `raw/gate-repository-hygiene.log` | repository-hygiene gate EXIT 0 |
| `raw/gate-extension-typecheck.log` | `bunx tsc --noEmit` EXIT 0, 0 diagnostics |

## W2F — formal model, its correction, and the executed oracle

C1 model:
`tools/formal-verification/verification/dhp0304c1.admission-settlement.model.dfy`
— 104 verified, 0 errors, 0 warnings; 0 `assume`, 0 axioms, 0 proof-disabling
flags. The parent model is untouched (its lemmas still verify), so the C1 model
is a narrowly additive successor.

Load-bearing correction made during W2F: `Evict` was restated from
whole-occurrence removal to **admission-fact-only expiry**, matching the actual
production `evictExcessAdmissions`. `F5_evict_preserves_terminal_fact` proves
the terminal/settlement fact survives expiry of the admission fact. The oracle
rows in `raw/` were regenerated AFTER that change.

What the C1 model closes relative to the parent:

- independent `AdmissionFact` and `OptReceipt` fields (not one admission
  predicate gating whole-occurrence reconstruction);
- complete `Identity` tuple with explicit `OptStr` optionality (absent vs
  present is a modeled distinction);
- `Reconstruct` restores each fact from ITS OWN evidence;
- no `Denied` state — historical absence is UNESTABLISHED;
- `Evict` expires the admission fact only.

F1–F7 (all verified):

| ID | Theorem (as verified) |
| --- | --- |
| F1 | complete occurrence identity, ownership and optionality conserved across record/ack/recover/idempotent repeat; distinct occurrences do not alias |
| F2 | an acknowledged retained admission fact requires prior incumbent acceptance of that same occurrence AND acknowledgement of that exact record generation |
| F3 | recovery reconstructs admission and terminal evidence independently; missing/expired admission destroys no terminal fact; no reconstruction-side promotion |
| F4 | settlement only via the incumbent authorized decision on the exact qualifying receipt; duplicate settlement idempotent; containment-unavailable is not success |
| F5 | write/lifetime composition: acknowledgement cannot misattribute or lose another retained fact; retention preserves unrelated facts |
| F6 | non-authority: observation, execution, settlement, delivery and TWL completion stay separated; evidence recording originates none of them |
| F7 | nonvacuity: reachable accepted-pending, acknowledged, unestablished, admission-only, terminal-only, both, missing, unavailable and retained states |

### Executed compiled oracle

Route (unchanged from the parent): `dafny translate js --include-runtime` →
`/tmp/dhp0304c1oracle/dhp0304c1oracle.js`, SHA-256
`327cb8f2da830ab40335e1ea98397cf1405eb55ec561e899890e98886e081e88`; runtime
dependency `bignumber.js` linked from the repo's already-installed
`node_modules/.bun/bignumber.js@9.3.1` (no network, no install). Executed under
bun: EXIT 0, **37 rows**, 12 normalized columns:

`tag|occ|admission|ownerSession|ownerTask|admissionIdentity|admittedAtMs|reexecutionAllowed|receipt|settled|delivered|authority`

Roster: parent 22 preserved verbatim + 15 C1 rows, frozen after W0 recon and
before repair; no row skipped.

Correspondence test:
`apps/vscode/src/sdk/__tests__/dhp0304c1.oracle-correspondence.test.ts` obtains
the rows through `DHP0304C1_ORACLE_PATH` (skips honestly when absent), compares
every roster label FIELD-EXACT against a row observed from the real production
seam, and gates exact population (12-column arity, no duplicate, no missing, no
extra label). Normalization is limited to: absent optional field = `none`;
`admittedAtMs` decimal rendering; `receipt` = OUTCOME:CONTAINMENT; `authority` =
`coordinator.hasActiveNotify`. No identity disagreement is normalized away.

Roster counts: **37 matched, 0 missing, 0 extra, 0 mismatched, 0 skipped.**

## W3 — R1–R8 results

| Case | Result | Seam | Evidence |
| --- | --- | --- | --- |
| R1 independent durable facts | PASS | real store + committed bytes | oracle R1_* rows, witness R1 |
| R2 complete identity | PASS | real coordinator + store | R2_IDENTITY_COMPLETE / _OPTIONAL_ABSENT / _CONFLICTING_IDENTITY_CONSERVED |
| R3 independent readback | PASS | `readFileSync` of committed `globalState.json` (SHA-256 + size) | R3_RECONSTRUCT_FROM_COMMITTED, witness R3 |
| R4 acknowledgement | PASS — RED reproduced then repaired | acknowledgement rejection never becomes durable | R4_ACK_REJECTED_NOT_DURABLE, witness R4 |
| R5 concurrent snapshot conservation | PASS | local writer boundary, deterministic, no sleeps | R5_CONCURRENT_PAIR_A/B, witness R5 |
| R6 Elm non-interference | PASS | incumbent Elm decision + production mapping | witness R6, R6_RECORD_NO_DELIVERY |
| R7 decode and retention | PASS — RED reproduced then repaired | malformed/conflicting decode, bounded eviction | witness R7, R7_RETENTION_* |
| R8 parent/authority conservation | PASS | parent RED→GREEN rerun + regressions | parent probe 1/1, parent witness 7/7, parent oracle 6/6, DJO 50/50, settlement/notify 32/32 |

Boundary labels: **REAL_PRODUCTION_SEAM** for store/coordinator/Elm paths;
**RECONSTRUCTED_SERVICE_ONLY** for reconstruction witnesses; **NEVER LIVE**.

## Executed gates on SUBJECT_HEAD

| Gate | Result | Receipt |
| --- | --- | --- |
| `dafny verify` C1 model | 104 verified, 0 errors | `raw/dafny-verify-model.log` |
| `dafny verify` C1 harness | 2 verified, 0 errors | `raw/dafny-verify-harness.log` |
| compiled oracle translate + execute | EXIT 0, 37 rows | `raw/oracle-translate.log`, `raw/dafny-oracle-rows.txt` |
| oracle correspondence + C1 witnesses | 23 passed / 0 failed | `raw/dhp0304c1-witnesses-vitest.log` |
| `bun run verify:repository-hygiene` | EXIT 0, PASS | `raw/gate-repository-hygiene.log` |
| `bunx tsc --noEmit` (apps/vscode) | EXIT 0, 0 diagnostics | `raw/gate-extension-typecheck.log` |

## Unobserved runtime boundaries and reopen conditions

- No crash, power-loss, fsync, native restart or live-delivery claim is made.
  "Acknowledged" means the incumbent commit acknowledgement, not OS durability.
  Reopen if a stronger durability claim is required.
- The proven retention behaviour is the incumbent `maxRecords` bound (default
  256). A different retention contract is out of scope; reopen if required.
- Delivery ordering follows the incumbent: settlement does not imply delivery,
  and delivery can be marked on an unsettled receipt. Reopen if that incumbent
  policy changes.

## No authority expansion

No new execution authority, automated replay, admission class, host binding,
scheduler, ledger, payload store, permission path, notification authority,
production switch, dogfood activation, network call, provider invocation, push,
release or VSIX packaging was introduced. No real command or background job ran.
The only production change is the bounded repair of the three reproduced REDs
in `durable-job-lifecycle-store.ts`.
