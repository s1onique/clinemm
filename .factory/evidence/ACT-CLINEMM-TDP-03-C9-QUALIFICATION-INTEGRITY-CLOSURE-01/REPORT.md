# ACT-CLINEMM-TDP-03-C9 — Qualification Integrity Closure

- ACT_ID: ACT-CLINEMM-TDP-03-C9-QUALIFICATION-INTEGRITY-CLOSURE-01
- Parent: ACT-CLINEMM-TDP-03-C8-FROZEN-SUBJECT-EXECUTABLE-QUALIFICATION-CLOSURE-01
- TERMINAL_DISPOSITION: **D1 TDP03_C9_QUALIFICATION_INTEGRITY_CLOSED**
- TDP03_OVERALL: qualified attempt-based economics contract complete on an exact committed subject; Q01–Q09 mandatory acceptance witnessed green; C8 stale subject declaration classified and SUPERSEDED by fresh C9 evidence (C8 evidence preserved verbatim).
- ENTRY_HEAD: e4c79db04b0badd4a262fedaa3520a2d89207506
- ENTRY_TREE: 544c58977b9cccd3c9397a2716f4954d1fc2e4d0
- SUBJECT_HEAD: 1b54aef8071ac4ba319690534cf1fbe24dfbf997
- SUBJECT_TREE: 08f6d5e2479f88044d27096c17f56917bf8f2cbb
- LIVE_QUALIFICATION: PENDING_OPERATOR
- PUSH_RELEASE_VSIX_GUI_LIVE_EXECUTION: NOT_PERFORMED

## 1. Custody (W0)

- Repository `s1onique/clinemm`, remote origin `git@github.com:s1onique/clinemm.git`, branch `main`, single worktree, tracked/staged CLEAN at entry (`git status --short --branch` → `## main...origin/main`), no active git operation (no MERGE_HEAD / REBASE_HEAD / CHERRY_PICK_HEAD; only a stale `AUTO_MERGE` marker file), protected stash `stash@{0}` (`SEP01-baseline-vscode`) PRESERVED and untouched.
- C8 evidence root verified verbatim: `SHA256SUMS` 9/9 OK. No C8 file was edited.
- **C8 stale subject declaration (P0 evidence-binding defect, reconciled without rewriting C8):**
  - C8 `REPORT.md` / `manifest.json` declare `SUBJECT_HEAD 7b5cb9c1755744c62129196844ab457d3957e0d0` / `SUBJECT_TREE 3eed63698e4c2d15fa060dec6b81852920584b4d` (its own ENTRY head/tree) while the same C8 commit changed `session-host.ts` and added `tdp03c8.frozen-subject-qualification.test.ts`. The declared entry therefore CANNOT identify the repaired executable subject → classification **STALE_SUBJECT_DECLARATION**.
  - C8-reported `FINAL_HEAD aa7d42d85fe898d4647fbd0f1a9c2472d1f4ca99` / `FINAL_TREE 0e32bae4dbaad61924349d5c2401dffb128dcadc` do NOT exist in this repository (rebased away). The actual committed C8 repaired subject in this history is `8f26dc2572caf28866a6d1f40a211386c108700d` (tree `22312a20ff560f772b675bc73411705858c1b606`), verified BY BYTES: it carries the repaired `session-host.ts` blob `c19a816f7a9d7df82f63fe443f72aaabbc2fed90` (the approved C8 deep freeze) and the C8 test file. No earlier subject commit was invented.
  - Superseded by THIS evidence root on the actual committed C9 subject.

## 2. Frozen inventory and deltas

| File | Blob | Status |
| --- | --- | --- |
| dispatch-attribution.ts | d619eb2242442442c41c8f9fcaa5ee37c739669b | UNCHANGED |
| dispatch-attribution-runtime.ts | 327f89dd830b9cca074f2f54855118e8523ba5ef | UNCHANGED |
| allocation-evidence.ts | f86fde9e73f2aa66ded6aae0f907672990f02077 | UNCHANGED |
| session-host.ts | c19a816f7a9d7df82f63fe443f72aaabbc2fed90 | UNCHANGED (approved C8 deep freeze) |
| tdp03.dispatch-attribution.dfy | 556a4095ce7058322faec18420897e003fa0b39f | UNCHANGED |

- **PRODUCTION_RUNTIME_DELTA: NONE.** No new material correctness blocker was reproduced at the frozen production seam; no production source file was modified.
- **DAFNY_MODEL_DELTA: NONE.** No theorem or model obligation was added.
- Test-only changes (authorized test-only repair of vacuous assertions + new witnesses):
  - `tdp03c5.attempt-economics.core.test.ts` → 4a783fbca0e38a64f1817ef20aaecc5f1a26f00d
  - `tdp03c8.frozen-subject-qualification.test.ts` → 7047f380f94b3bce2cb66b8e411fcafa5164c207
  - `tdp03c9.qualification-integrity.test.ts` (new) → e73c27bd4771fb318332e6acfceb80b43cc34adb
- Predecessor evidence untouched; missing C2 evidence remains missing.

## 3. SDK artifact / source binding

- `apps/vscode/node_modules/@cline/agents` → `../../../../sdk/packages/agents`; `main: dist/index.js`; entry `sdk/packages/agents/dist/index.js` exists. This is the module the witnesses import (`AgentRuntime`) and the sink composition (`TDP03_DISPATCH_ATTRIBUTION_SINK` / `composeModelBehaviorTraceSinks`).
- Committed SDK source tree at subject: `88f647d8d2eb90ec6a56d580a74f9075e7ad59b1`; **source delta since the C8 commit (8f26dc257) = 0 files.**
- Pre-existing dist before rebuild: 504214 bytes, sha256 `3824b5d1f6722b526b2dcb5efc20f282b0d26e53defc476130aeb7fc7fe57d96` — NOT byte-identical to a fresh rebuild (C8's reported `61f400a6…` / 301360 bytes was likewise NOT reproduced), so the artifact was REBUILT from the committed source to bind the executed runtime: `cd sdk/packages/agents && bun run build` (exit 0, receipt `receipts/sdk-rebuild.log`).
- Rebuilt dist actually used by the campaign: 503970 bytes, sha256 `239c42bb58789b54e8638ae071201b44dcdb4fc3895b85ad9afb81cbf21def77`; hash IDENTICAL after the campaign (module not mutated by the run). `dist/` is gitignored (no tracked delta). Receipts: `receipts/c9-sdk-resolved-module.txt`, `receipts/c9-sdk-artifact-binding.txt`.
- Verification principle: https://slsa.dev/spec/v1.2/verifying-artifacts (informative only; no SLSA build-level claim is made).

## 5. W1 (Q07) — real legacy inventory / ZIP / JSONL reader compatibility

Scenarios injected through the incumbent `adoptManualIncident ... prepareAutomaticIncidentExport ... writeAutomaticIncidentZip` route (no direct serializer call, no post-processing of the ZIP). The member carried 3 records (2323 raw bytes, sha256 `b64ecec40f943604ede437fc92ad3c8d114dd5d93248b04b7367360214ffea38`; archive 10552 bytes sha256 `b4883655f111c24e8fd307f35ee80de3ad5f12e4fa6e00b05ed855c5c4f1c7ef`), receipt `receipts/scenarios/q07-legacy-v1-inventory-zip-reader.json`:

| Record | Raw values preserved | Reader classification |
| --- | --- | --- |
| C5 v1 receipt-covered (`schemaVersion 1`, `eligibleAttempts 1`, `coverage complete_relative_to_retained`, `inputTokens 10`) | YES — deep-equal to the fixture after JSON round-trip | `declaredVersion 1`, `recognized true`, `populationSemantics legacy_receipt_population`, `comparableAsSubmittedAttemptDenominator false` |
| Ambiguous C6 legacy-v1 submission-shaped (`schemaVersion 1`, v2 marker PRESENT, `eligibleAttempts 2`, `coverage partial`) | YES — NOT promoted by shape or by the marker | `declaredVersion 1`, `populationSemantics legacy_receipt_population`, `comparableAsSubmittedAttemptDenominator false` |
| Old OUTER schema v1 record with NO `attemptEconomics` (`committed null`) | YES — no fabricated empty/zero accounting | explicit absence; `attemptEconomics` absent |

The member text contains no `"schemaVersion":2` anywhere (no promotion). Current schema v2 keeps its certified-submission basis and qualified denominator semantics (`interpretAttemptEconomicsSchemaVersion(...).comparableAsSubmittedAttemptDenominator === true`) — witnessed in the live-capture receipt above.

## 6. W2 (Q08) — noninterference with a genuine committed charge

`receipts/scenarios/q08-noninterference-charge-cardinality-persistence.json` (archive 19339 bytes sha256 `3d827feb1d2c5d81e13362812391266ba473c1eb6f590e534fd6a5262f6b542d`; raw member 9189 bytes sha256 `28ac0087f260d2f0f03ec1c8d71ae80345ca7fcc4112aafef108f522ff23205b`). Observed counters per mode:

| Counter | normal | absent (no observer) | throwing observer |
| --- | --- | --- | --- |
| provider invocations | 1 | 1 | 1 |
| tool starts (positively observed channel) | 0 | 0 | 0 (tools configured = 0) |
| committed `chargedRounds` (GENUINE charge via `feedTaskWorkLedgerRuntimeRound`) | 1 | 1 | 1 |
| committed ledger revision | 3 | 3 | 3 |
| persisted sidecar revision (`<sessionId>.work-ledger.json`) | 3 | 3 | 3 |
| `activeItemId` selection | identical | identical | identical |
| diagnostic `attemptEconomics` | valid attribution (v2, inputTokens 10, eligibleAttempts 1) | **explicit typed absence** | valid attribution (v2, inputTokens 10, eligibleAttempts 1) |

`chargedRounds` was asserted DEFINED and `> 0` BEFORE comparing (not an all-zero control). Differences are confined to diagnostic evidence; execution authority, cardinality, canonical charge, persistence and task outcome are identical.

## 7. W2 (Q09) — abstract contract ↔ executed predicates

FORMAL_QUALIFICATION = **PROVED_ABSTRACT_CONTRACT** (Dafny 4.11.0, 106 verified, 0 errors, exit 0, `receipts/c9-dafny-tdp03.log`).
RUNTIME_CORRESPONDENCE = **EXECUTED_PASS** (mapped assertions below, executed on the committed subject).

| Abstract / contract area | Executed TS predicate / witness | Receipt |
| --- | --- | --- |
| P1 prior logical-basis authority, certified submission | `tdp03c1.correspondence` I01 DispatchBindingPreserved (+ negative control: a receipt alone never creates a dispatch); `tdp03c1.dispatch-authority.discriminator` W0.2 (owner frozen across a later selection; before-model STOP = zero dispatch) | `c9-tdp03-c1-c9.log` |
| P2 receipt semantics | `tdp03c1.correspondence` (exact replay idempotent; conflict removes the known contribution but keeps the submitted attempt); `tdp03c5.attempt-economics.core` R02 (replay at a different observer instant idempotent; conflict → eligibleAttempts 1, value moved to unknown `attempt_disputed`) | `c9-tdp03-c1-c9.log` |
| P3 population / buckets / sum / coverage | `tdp03c1.correspondence` bucketSumOf (owned + ownerless + unattributed); `tdp03c5.attempt-economics.core` R01 (10 vs 100) + W2 subrecord (sum, partitions, opaque owner labels); `tdp03c6.attempt-population-scope.red`; C8 real ZIP eligible 2 / known 1 / unknown 1 / subtotal 10, adapter loss 35→3; C9 budget omission downgrade `q06-real-capture-truncation-8192` | `c9-tdp03-c1-c9.log`, `receipts/scenarios/*.json` |
| P4 full scope + cut | `tdp03c7.versioned-economics-capture` S2 (same-revision rebind rejects the old scope; matching retained positive control; live absence never served from retained); C8 mutation-isolation recapture + unchanged ZIP | `c9-tdp03-c1-c9.log` |
| Runtime-only boundaries (NOT formally proved) | exact UTF-8 bytes / raw digests (`q06-privacy-multibyte-utf8`), v1 non-comparable vs v2 certified denominator (`q07-legacy-v1-inventory-zip-reader`), legacy inventory + ZIP, time/overlap limits (C8 timing `overlapMeasured false`; service subtotal ≠ task wall time), noninterference (`q08-…`), artifact identity (SDK binding) | `receipts/scenarios/*.json`, `receipts/c9-sdk-artifact-binding.txt` |

The model `tools/formal-verification/verification/tdp03.dispatch-attribution.dfy` was NOT modified: no theorem, framework or proof-count target was added. Formal proof does NOT establish SDK transport behaviour, clocks, JSON/UTF-8, numeric runtime, storage integrity or live model efficacy.

## 8. Q matrix (D1)

| Gate | Outcome | Class |
| --- | --- | --- |
| Q01 | GREEN — source-bound SDK (rebuilt dist hash identical before/after) + production sink composition; delayed owner freeze, before-model STOP zero dispatch | REAL_PRODUCTION_SEAM / SYNTHETIC_REAL |
| Q02 | GREEN — real SDK retry + mixed denominator, known/unknown/dispute, adapter loss/bounds | SYNTHETIC_REAL |
| Q03 | GREEN — scope/cut/retained mutation isolation and lifecycle | REAL_PRODUCTION_SEAM |
| Q04 | GREEN — real ZIP numeric 10/100 + mixed/loss, original owner, canonical TEL-03/graph/timeline conservation | SYNTHETIC_REAL |
| Q05 | GREEN — controlled timing, first accepted endpoint, replay stability; service subtotal is NOT task wall time; overlap explicitly absent | REAL_PRODUCTION_SEAM |
| Q06 | GREEN — derived non-vacuous truncation discriminator + REAL capture omission at 8192 (emitted 2 / omitted 2, coverage partial) + ASCII-only multibyte canary privacy + exact UTF-8 bytes | SYNTHETIC_REAL |
| Q07 | GREEN — C5 v1 receipt-covered + ambiguous C6 legacy-v1 submission-shaped + old outer v1 record through REAL inventory / ZIP / reader; non-comparable; no promotion | SYNTHETIC_REAL |
| Q08 | GREEN — noninterference with genuine `chargedRounds > 0`, provider cardinality 1, positively observed tool starts 0, identical committed/persisted revision; diagnostic-only difference | SYNTHETIC_REAL |
| Q09 | GREEN — fresh Dafny 106/0 exit 0 + mapped executed predicates and receipts | PROVED_ABSTRACT_CONTRACT + EXECUTED_PASS |

## 9. Exact-subject gates (SUBJECT_HEAD 1b54aef8 / SUBJECT_TREE 08f6d5e2)

| Gate | Result | Receipt |
| --- | --- | --- |
| TDP-03 C1–C9 (14 files, includes C1 discriminator + C3 production composition + C9) | **107 passed / 14 files, exit 0** | `receipts/c9-tdp03-c1-c9.log` |
| Canonical TEL-03 / evolution-timeline / export / CE (9 files) | **55 passed / 9 files, exit 0** | `receipts/c9-canonical-regressions.log` |
| `cd apps/vscode && bun run check-types` | exit 0 | `receipts/c9-extension-typecheck.log` |
| `bun factory/scripts/check-repository-hygiene.ts` | PASS (exit 0) | `receipts/c9-repository-hygiene.log` |
| scoped `biome lint` (tdp03c9, tdp03c5 core, tdp03c8) | exit 0 | `receipts/c9-scoped-biome-lint.log` |
| `git diff --check` | exit 0 | `receipts/c9-git-diff-check.log` |
| `dafny verify tdp03.dispatch-attribution.dfy` (Dafny 4.11.0) | **106 verified, 0 errors, exit 0** | `receipts/c9-dafny-tdp03.log`, `receipts/c9-dafny-version.txt` |

No stale C8 receipt was promoted to a pass/fail on this subject: every receipt here was produced on SUBJECT_HEAD 1b54aef8 / SUBJECT_TREE 08f6d5e2 with the rebuilt SDK dist hash checked before and after the run.

## 10. Raw archive/member manifest

Machine-readable receipts in `receipts/scenarios/*.json`; each holds scenario ID, committed subject head/tree, archive relative path + byte size + SHA-256, the `evidence-twl-allocation.jsonl` member byte size + SHA-256 of the RAW extracted bytes (hashed before any parse), decoded asserted facts, and expected vs observed evidence class. Digests were re-verified against the artifacts while they existed; the temporary archives themselves are not committed.

| Scenario | Archive bytes / sha256 | Member bytes / sha256 |
| --- | --- | --- |
| q06-real-capture-truncation-8192 | 21140 / `64a15903b100fc56b7890dbd6314fde5da91d10ac74c51d2db7aff12e148931e` | 41778 / `e5d2885cad3dd93fac53c00eb1794089e7fc0762e2ef1dce257d8925365da0e7` |
| q06-privacy-multibyte-utf8 | 19260 / `07e2e38558f74de3d8098444b172d03a0ba69c6d57c87522836f181cae8d0125` | 8846 / `e98e3dce6481b089e8c77a71eb059f7781a644f5510780dfcd2ba5d582db1ae6` |
| q07-legacy-v1-inventory-zip-reader | 10552 / `b4883655f111c24e8fd307f35ee80de3ad5f12e4fa6e00b05ed855c5c4f1c7ef` | 2323 / `b64ecec40f943604ede437fc92ad3c8d114dd5d93248b04b7367360214ffea38` |
| q08-noninterference-charge-cardinality-persistence | 19339 / `3d827feb1d2c5d81e13362812391266ba473c1eb6f590e534fd6a5262f6b542d` | 9189 / `28ac0087f260d2f0f03ec1c8d71ae80345ca7fcc4112aafef108f522ff23205b` |

## 11. Limitations, ledger settlement and exact reopen condition

- LIVE_QUALIFICATION=PENDING_OPERATOR; PUSH_RELEASE_VSIX_GUI_LIVE_EXECUTION=NOT_PERFORMED (no live/paid provider, GUI, VSIX, release or push).
- Explicit bounded contract: optional aggregate logical usage, billed cost, whole-task wall time/overlap, graph join, full history and live model efficacy are NOT claimed and are NOT D1 obligations; their absence is explicit.
- Evidence-class honesty: all C9 scenarios are SYNTHETIC_REAL (real host/coordinator/capture/inventory/export/ZIP + deterministic offline provider); none is LIVE.
- SDK dist bytes are not reproducible across environments (pre-existing 504214 bytes ≠ rebuilt 503970 bytes); the binding is the FRESHLY REBUILT dist from the committed source, with identical hash before and after the campaign.
- LEDGER_SETTLEMENT: recorded through the task work ledger for this act (root semantic attestation + the executable-verification children `extension-typecheck` and `repository-hygiene`); host settlement is not D1.
- **EXACT_REOPEN_CONDITION:** reopen only on (a) a reproduced material correctness defect at the frozen production seam (`dispatch-attribution.ts`, `dispatch-attribution-runtime.ts`, `allocation-evidence.ts`, `session-host.ts`) or a regression of any Q01–Q09 witness on a new committed subject, (b) a change to `tdp03.dispatch-attribution.dfy` or the SDK source that invalidates the artifact binding, or (c) an operator-required live qualification.
- Next: TDP-04 eligibility review only after accepted D1. Descriptive downstream analysis may consume only qualified schema-v2 physical-attempt usage subtotals with explicit population/coverage, original-owner basis and source semantics; ambiguous v1 is NOT a certified submissions denominator. No inferred complete economic history, logical spend, graph-node join or causal/model-efficacy claim. TDP-01/TDP-02 remain closed.

## 4. W1 — non-vacuous budget controls and exact bytes

- **Canonical exporter (repair of the vacuous C5/C8 branch):** the fixed budget 700 sat BELOW the measured minimum envelope of the C5 fixture, so `if (tight.kind === "evidence")` never exercised omission (witness defect, not exporter defect). The discriminator is now DERIVED: `minimumEnvelopeBytes = tiny.bytes` (typed unavailable at budget 10), `full.bytes` (8192 export), `tightBudget = full.bytes - 1` strictly between them; asserted UNCONDITIONALLY: kind = evidence, `bytes === exactUtf8ByteLength(record)`, `bytes <= budget`, `emitted + omitted === 4`, `omitted > 0`, coverage ≠ `complete_relative_to_retained`, and each RETAINED metric keeps `knownSubtotal` / `knownCount` / `unknownCount` / `eligibleUnique` / `partitions` equal to the full record. Kept: typed-unavailable control (budget 10 → `export_budget_exceeds_minimum_envelope`) and full-budget positive control (8192 → `omitted = 0`).
- **Actual capture path at the incumbent production budget 8192 (real host/coordinator/capture/inventory/ZIP):** a committed population of **20 distinct owners** (12 children + 8 grandchildren — the kernel bounds one breakdown to `maxBreakdownFanout = 12`) with one certified submission each OVERFLOWS the subrecord at 8192: `emitted.metrics = 2`, `omitted.metrics = 2`, total 4, `coverage = partial`, exact UTF-8 bytes 6366 ≤ 8192, `eligibleAttempts = 20`, `schemaVersion = 2`, `populationBasis = certified_physical_submission_population`. Receipt `receipts/scenarios/q06-real-capture-truncation-8192.json` (archive 21140 bytes sha256 `64a15903b100fc56b7890dbd6314fde5da91d10ac74c51d2db7aff12e148931e`; raw member 41778 bytes sha256 `e5d2885cad3dd93fac53c00eb1794089e7fc0762e2ef1dce257d8925365da0e7`).
- **Positive control at the SAME production budget:** the 1-owner scenario emits `emitted = 4`, `omitted = 0`, `coverage = complete_relative_to_retained`, exact bytes 3712 ≤ 8192.
- **Privacy / exact UTF-8:** a non-sensitive MULTIBYTE structural canary (`prep-canary-Ω-测`, `attempt-Ω-测-canary`) placed in fields the subrecord intentionally omits (preparation/attempt identity) yields NO raw canary and NO raw owner identity in the emitted bytes; the emitted structure is ASCII-only (stated as an observed FACT); `exactUtf8ByteLength(record) === Buffer.byteLength(JSON.stringify(record), "utf8")` (3712) ≤ 8192; the production multibyte helper counts the serialized multibyte canary (23 bytes > 18 code units). No free-text output field was added. Receipt `receipts/scenarios/q06-privacy-multibyte-utf8.json` (archive 19260 bytes sha256 `07e2e38558f74de3d8098444b172d03a0ba69c6d57c87522836f181cae8d0125`; raw member 8846 bytes sha256 `e98e3dce6481b089e8c77a71eb059f7781a644f5510780dfcd2ba5d582db1ae6`).
