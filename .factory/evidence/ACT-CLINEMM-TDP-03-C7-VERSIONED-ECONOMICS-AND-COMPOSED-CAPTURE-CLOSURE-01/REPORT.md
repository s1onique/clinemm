# ACT-CLINEMM-TDP-03-C7 — Versioned Economics and Composed Capture Closure

- ACT_ID: ACT-CLINEMM-TDP-03-C7-VERSIONED-ECONOMICS-AND-COMPOSED-CAPTURE-CLOSURE-01
- Parent: ACT-CLINEMM-TDP-03-C6-ATTEMPT-POPULATION-CONSERVATION-AND-SCOPE-SAFE-QUALIFICATION-CLOSURE-01
- TERMINAL_DISPOSITION: **D2 TDP03_C7_COMPOSED_QUALIFICATION_PARTIAL**
- TDP03_OVERALL: the two P0 blockers (S1 schema version, S2 composed capture authority) are repaired at the production seam with executed RED/GREEN; the full W2/W3 Q01–Q09 matrix is NOT completed in this ACT cycle.
- ENTRY_HEAD: d59079b5eb5e7e8f3b17f2eb69aaa7f193a73860
- ENTRY_TREE: f25034db21aefbc8dc3ad4c978ffdadf98348163
- SUBJECT_HEAD: 3d1ce1f05139b1cdcf026ca19be2c4b23419bb8d
- SUBJECT_TREE: d333ec83110b4fcbed60c74329be544a1d85ca9e
- LIVE_QUALIFICATION: PENDING_OPERATOR
- PUSH_RELEASE_VSIX_GUI_LIVE_EXECUTION: NOT_PERFORMED

## 1. Entry custody and predecessor verification

- Repository `s1onique/clinemm`, origin `git@github.com:s1onique/clinemm.git`, branch `main`, single worktree, clean tracked status, no active git operation (only a stale `.git/AUTO_MERGE` ref file), one protected stash `stash@{0}` (SEP01-baseline-vscode) preserved.
- Predecessor C6 evidence: `manifest.json` + `SHA256SUMS` verified **11/11 OK**; C6 reviewed production blobs verified in the actual checkout: `dispatch-attribution.ts` = 852099d65a58473caec4ceb5b671d034d1175f46, `dispatch-attribution-runtime.ts` = 327f89dd830b9cca074f2f54855118e8523ba5ef.
- C2 evidence remains missing and was not reconstructed.
- C6 was D2 (Q01–Q08 partial/not witnessed; SDK artifact provenance UNOBSERVED). No C6 receipt was reused as a C7 gate.

## 2. Frozen core / proof inventory and production delta

Unchanged by C7 (verified byte-identical to C6 subject; `git hash-object` in the checkout):
- `apps/vscode/src/sdk/task-work-ledger/dispatch-attribution-runtime.ts` (C6 blob 327f89dd…)
- `tools/formal-verification/verification/tdp03.dispatch-attribution.dfy` (556a4095ce7058322faec18420897e003fa0b39f)

C7 production delta (authorized seams only):
- `apps/vscode/src/sdk/task-work-ledger/dispatch-attribution.ts` (d619eb2242442442c41c8f9fcaa5ee37c739669b) — S1: `ATTEMPT_ECONOMICS_SCHEMA_VERSION` 1 → 2, `ATTEMPT_ECONOMICS_LEGACY_SCHEMA_VERSION = 1`, closed `populationBasis` marker (`certified_physical_submission_population`), `interpretAttemptEconomicsSchemaVersion()` (version-aware, never shape-aware).
- `apps/vscode/src/sdk/task-work-ledger/allocation-evidence.ts` (f86fde9e73f2aa66ded6aae0f907672990f02077) — new allowlisted absence reason `TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_SCOPE`.
- `apps/vscode/src/sdk/task-work-ledger/session-host.ts` (d26755f45564c09d411647b7b083025b42465134) — S2: retained attempt economics is a detached bounded pair `{scope{sessionId,taskId,observationEpoch}, cut, record}`; live scope with no matching observation is explicit absence (no retained fallback); retained pair validated by `retainedAttemptEconomicsRejection` (snapshot session/task + authoritative epoch + cut); invalidation on new binding open; new testing probe `retainedAttemptEconomicsScopeForTesting`.
- `apps/vscode/src/sdk/__tests__/tdp03c7.versioned-economics-capture.test.ts` (bb430e2e5e9e685d14bb3c4979c05f04055577e6) — C7 witnesses.
- 5 files, 0 unrelated deltas.

## 3. W0 — RED/GREEN (executed)

S1 (P0) — versioned schema. Historical C5 v1 record (two submitted attempts, input 10 then no usage) vs current producer:

| Field | C5 v1 (historical) | C7 output |
|---|---|---|
| attemptEconomics.schemaVersion | 1 | **2** |
| populationBasis | (absent) | certified_physical_submission_population |
| eligibleAttempts | 1 | 2 |
| knownCount / unknownCount | 1 / 0 | 1 / 1 |
| knownSubtotal | 10 | 10 |
| interpretation | legacy_receipt_population, comparable=false | certified_submissions, comparable=true |

S2 (P0) — composed capture authority, REAL host lifecycle (SYNTHETIC_REAL / REAL_PRODUCTION_SEAM). Same session: task A epoch 0 with one real offline attempt (input 10); dispose; retained frozen at revision 2; rebind the same session at epoch 1 with NO observation — the restored ledger is at the SAME revision 2.

RED (C6/ENTRY source temporarily restored; `receipts/c7-s2-red-probe.log`):
- `live {"eligible":1,"schema":1}`
- `retained {"eligible":1,"origin":"retained"}` (positive control present on both sides)
- `rebind {"sameRevision":true,"retainedRev":2,"rebindRevision":2,"servedEligible":1,"servedOrigin":"retained","servedSchema":1,"reason":null}` — the wrong-scope retained record WAS served at an equal numeric revision.

GREEN (C7 source; `receipts/c7-s2-green-probe.log`):
- `live {"eligible":1,"schema":2}`
- `retained {"eligible":1,"origin":"retained"}` (matching-scope retained positive control preserved)
- `rebind {"sameRevision":true,"retainedRev":2,"rebindRevision":2,"servedEligible":null,"servedOrigin":null,"reason":"the capture's authoritative full scope (task and observation epoch) does not match any attempt-economics observation at this boundary, so no attempt-basis economics was emitted"}`

NOT_REPRODUCED was not needed: the structural hazard was reachable at the real capture boundary and is now refused. The temporary probe file was NOT committed (deleted after the green run); its transcripts are the receipts.

## 4. Witnesses executed in this cycle

- Real ZIP/JSONL (`evidence-twl-allocation.jsonl`; real manual capture + real operator export + real ZIP writer): the C7 real member carries `schemaVersion: 2`, `populationBasis`, and interprets as a qualified submitted-attempt denominator.
- C5 real-ZIP numeric 10 vs 100, retained-after-disposal, unknown-usage-≠-zero witnesses re-executed GREEN (4/4).
- C6 R01–R04 witnesses re-executed GREEN (4/4).
- C1/C2/C4 contract/adapter witnesses re-executed GREEN.
- Artifact/source binding: `sdk/packages/core` dist was STALE (built Dec 16; its emitted types lacked `host_mode_all_opaque_authority_indeterminate`), which made `check-types` fail on an unrelated entry-state test. The canonical build (`cd sdk/packages/core && bun run build`, exit 0) regenerated dist from current source; the extension typecheck then passed (exit 0). dist is gitignored; no tracked delta.

## 5. W3 — Q matrix (honest partial)

| Gate | Result | Class |
|---|---|---|
| Q01 source/dispatch | PARTIAL — C3/C4 witnesses GREEN (no receipt without submission, before-model STOP, delayed completion keeps original owner); SDK artifact↔source binding by canonical `sdk/packages/core` rebuild. | REAL_PRODUCTION_SEAM |
| Q02 receipt/population | PARTIAL — C6 R01 GREEN, unknown-usage real ZIP GREEN, distinct attempt ids (C4) GREEN; two-valued retry sum not newly added. | SYNTHETIC + REAL_PRODUCTION_SEAM |
| Q03 lifecycle | PARTIAL — C7 S2 live/retained scope+cut mismatch and matching positive control GREEN; bounds/eviction (C6 R02) GREEN; resume/rebind covered by predecessor TDP-02C3 witness. | REAL_PRODUCTION_SEAM |
| Q04 actual export | PARTIAL — v2 member + C5 10/100 numeric + owner basis + canonical committed accounting conserved; mixed-population real ZIP (eligible 2 / known 1 / unknown 1) NOT newly executed. | REAL_PRODUCTION_SEAM |
| Q05 timing | NOT_WITNESSED — no new controlled-monotonic endpoint/service-duration witness. | — |
| Q06 privacy/budget | PARTIAL — no raw attempt id in the real ZIP (`attempt-usage:` absent), whole-subrecord 8192 bound (C5), omission→partial (C6 R03); multibyte UTF-8 canary not newly exercised. | SYNTHETIC |
| Q07 legacy/routes | PARTIAL — legacy v1 readable + unqualified (SYNTHETIC); new v2 asserted through the real ZIP; manual route executed; legacy-record injection through the real inventory NOT executed. | SYNTHETIC + REAL_PRODUCTION_SEAM |
| Q08 noninterference | NOT_WITNESSED — no new normal/absent/throwing comparison harness in this cycle. | — |
| Q09 formal/correspondence | PARTIAL — Dafny 4.11.0: **106 verified, 0 errors, exit 0** on the committed subject (model UNCHANGED; P4 already expresses full scope + cut); TS↔Dafny correspondence NOT extended for the new S1/S2 TS seams. | PROVED_ABSTRACT_CONTRACT |

## 6. Gates on SUBJECT_HEAD 3d1ce1f0

- extension typecheck (`cd apps/vscode && bun run check-types`): **exit 0** (`receipts/c7-extension-typecheck.log`).
- repository hygiene (`bun test factory/scripts/repository-hygiene.test.ts`): **9 pass / 0 fail, exit 0** (`receipts/c7-repository-hygiene.log`).
- TDP-03 focused + predecessor + C7 (10 files): **89 passed / 0 failed, exit 0** (`receipts/c7-tdp03-focused.log`).
- Dafny: **106 verified, 0 errors, exit 0** (`receipts/c7-dafny-tdp03.log`, 4.11.0).

## 7. Limitations and EXACT_REOPEN_CONDITION

Not executed in this cycle: mixed-population real ZIP (eligible 2 / known 1 / unknown 1 / subtotal 10 / partial), adapter-loss 35-fixture and byte-budget omission real ZIP assertions, Q05 controlled timing, Q06 multibyte canary, Q08 noninterference harness, TS↔Dafny correspondence for the S1/S2 seams, legacy-v1 injection through the real inventory. Reason for **D2**. No TDP-04 consumption.

EXACT_REOPEN_CONDITION: on SUBJECT_HEAD 3d1ce1f0 (or a successor with identical source/proof bytes), execute the remaining W2/W3 witnesses against the real composition: (a) real ZIP `evidence-twl-allocation.jsonl` with eligible=2 / known=1 / unknown=1 / subtotal=10 / partial; (b) real ZIP adapter-loss (35 attempts → 3 drops) and byte-budget omission (partial coverage, explicit omission); (c) Q05 controlled-monotonic endpoint witness and Q08 noninterference harness; (d) multibyte UTF-8 canary + independent byte-count assertion; (e) TS↔Dafny correspondence for S1 version discrimination and S2 scope/cut refusal. No production source change expected; a revealed P0 returns to D4.

## 8. TDP-04 handoff ceiling

Not authorized: TDP-04 eligibility review requires an accepted D1. Only qualified v2 attempt-based subtotals, source semantics, explicit population/coverage and the original attribution basis may be consumed downstream; legacy ambiguous v1 is NOT a certified submissions denominator. TDP-01/TDP-02 remain closed; live/VSIX validation operator-owned.
