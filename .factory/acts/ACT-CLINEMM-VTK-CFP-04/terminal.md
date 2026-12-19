# ACT-CLINEMM-VTK-CFP-04 — TERMINAL REPORT

**ACT_ID:** ACT-CLINEMM-VTK-CFP-04
**Disposition:** **D1 — CFP04_LOCAL_CONCURRENCY_AND_RECOVERY_SOURCE_QUALIFIED** (bounded local domain only)
**Date:** 2026-12-20
**Epic:** VTK-CFP — Compaction Fact Preservation
**Parent:** ACT-CLINEMM-VTK-CFP-03 / D1 CFP03_EXACT_LOCAL_FACT_CORRESPONDENCE_SOURCE_QUALIFIED

## Custody and Git identity

- Repository root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`; origin `git@github.com:s1onique/clinemm.git`; branch `main`.
- **ENTRY_HEAD** `badd46329d626f5857bc1c660d62f394251e22a2` / **ENTRY_TREE** `1501b37016c8157f2f3feaed1f57b5a720714a1e`.
- **SUBJECT_HEAD** `928b9a50ec58f1f3bcf6efb6e1ae976c5af78ce4` / **SUBJECT_TREE** `4d39547a335b160fc4f2715c2be92a48084de582`.
  Subject commit contains only: `tools/formal-verification/verification/cfp02.compaction-fact-conservation.dfy` (modified), `tools/formal-verification/verification/cfp04.replay-correspondence.ts`, `tools/formal-verification/verification/cfp04.replay-harness.dfy`, `sdk/packages/core/src/runtime/host/cfp04.local-concurrency-recovery.witness.test.ts`.
- **FINAL_HEAD/TREE:** this evidence-only commit (the commit containing this file).
- Predecessor evidence preserved byte-for-byte; parent manifests re-verified at entry and closure (CFP-01 5/5, CFP-02 21/21, CFP-03 21/21). Protected stashes untouched. No active Git operation at entry.
- Production source changes: **NONE**.

## W1 — CFP-03 residual closures

| Residual | Status | Evidence |
| --- | --- | --- |
| C02 (both episodes exact) | CLOSED | `W1-C02F` in `cfp04.local-concurrency-recovery.witness.test.ts`: BOTH compaction episodes parsed from the durable sidecar and projected through the production projector, compared exactly against independently expected facts; episode 1 is not substituted by C01; genuinely differing narrative/boundary |
| C03 (exact consumer under contradictory/omitting narrative) | CLOSED | `W1-C03F`: named deterministic consumer over the persisted sidecar; persisted canonical transcript read through the real store (`host.readSessionMessages`); carried line does NOT contain canonical `toolUseId`; canonical identity verified independently at the transcript boundary |
| FP-09 classification | MAINTAINED | abstract PARTIAL (kernel C(s) monotonicity alone); bounded production projector result kept separate; no model-cognition or provider-visible claim |
| Artifact route | CLOSED | `dafny translate js --include-runtime` with verification ENABLED (translate_exit 0) -> artifact sha256 `e106f200e8b5c081a5875d238138e16cc09134fc5ce380b5297b563e4dea9974` (98,618 bytes); `bun` run_exit 0; 8 emitted rows equal the frozen expected rows; wrong-expectation comparator distinguished. `--include-runtime` was required (without it the emitted JS fails with `_dafny is not defined`) |

## Q01-Q05 — connected local campaign (13 tests, 13 PASS)

Command: `cd sdk/packages/core && bunx vitest run src/runtime/host/cfp04.local-concurrency-recovery.witness.test.ts` (receipt `gate-w3-connected-witness-tests.txt`; trio run includes CFP-03 4/4 and CMP06 6/6 = 23/23 PASS).
Evidence class: **SYNTHETIC_REAL_PRODUCTION_SEAM**, NOT LIVE. Real `LocalRuntimeHost`, real `FileSessionService` over a real mkdtemp directory, real `SessionManifestStore`/`writeFileAtomic`, real `createSessionCompactionState`/`projectSessionCompactionState`/`parseSessionCompactionState`, real `persistActiveSessionCompactionState`/`enqueueCompactionStateWrite`/`isIncomingCompactionStateStale`.
Injected: deterministic summarizer double; a test-only held-write gate that delegates to the real `persistSessionCompactionState`; `rejectBeforeWrite` (throws BEFORE the real write); `failAfterWrite` (real write then throw); `vi.useFakeTimers({ toFake: ["Date"] })` deterministic stamp.

- **Q01a** — stale refusal at the seam: equal cut-off, earlier `updated_at` candidate -> `installed:false` reason `stale_state`; durable sidecar readback identical to the committed winner; no `compacted` notice; consumer projection = winner. PASS.
- **Q01b** — positive valid successor after the refusal: admitted; durable readback = successor identity; projection exact. PASS.
- **Q01c** — equal cut-off + equal timestamp ADMITTED (strict `<`), strictly older at equal cut-off REFUSED `stale_state` (public `updateSessionCompactionState`); classified explicitly per actual source comparator. PASS.
- **Q02a** — authorized canonical append during a held candidate: append persisted through the real canonical path and read back; candidate ADMITTED (prefix valid — `projectSessionCompactionState` accepts `source_message_count <= |transcript|`); projection = carried facts + canonical tail; the new fact is recoverable through the real consumer. PASS.
- **Q02b** — invalid-prefix/source-revision subcase: **NOT_EXECUTED** (no safe source-authorized prefix-mutation transition exists in the real core; recorded as a source limitation).
- **Q03a** — cancellation while queued behind an in-flight writer: `installed:false` reason `cancelled`; durable readback unchanged; prior committed sidecar + consumer values exact. PASS.
- **Q03b** — cancellation AFTER the observable durable boundary: the committed work is NOT rolled back; classified as already-committed; no rollback claim. PASS.
- **Q04a** — persistence failure BEFORE replacement (`rejectBeforeWrite`): failure proven pre-write by readback equality; `persistence_failed`; previous valid projection retained; a later legal compaction succeeds. PASS.
- **Q04b** — write succeeded / acknowledgment failed (`failAfterWrite`): the state DID change on disk; characterized separately as an acknowledgment-failed window, no no-change claim. PASS.
- **Q05a** — fresh `LocalRuntimeHost` + fresh `FileSessionService` over the SAME files: read-only resume from the DISK transcript; recovered messages equal the persisted canonical transcript; parsed sidecar = the accepted winner; prefix binding valid; facts exact at the named deterministic consumer; a subsequent legal compaction also admitted. PASS.
- **Q05b** — obsolete/invalid sidecar is rejected by the real restore validator, NOT presented as authoritative; canonical source still recoverable; consumer availability checked separately. PASS.

### Failure model

- WITNESSED: **graceful IN-PROCESS host recreation** over the same persisted files (Q05).
- **NOT_EXECUTED:** independent process restart / abrupt exit.
- **NOT_CLAIMED:** power-loss crash durability, fsync durability, cross-file atomicity, general durable linearizability.

### Model-correspondence distinction (honest gap G1)

In the queued action the stale guard compares the incoming candidate against the current installed state only when the current state still projects over the candidate's own `sourceMessages`; when the installed state covers a LONGER prefix, it falls back to `Date.parse(incoming.updated_at) < Date.parse(current.updated_at)`. A shorter-cutoff candidate with a LATER `updated_at` would therefore be ADMITTED over a longer-cutoff installed state, whereas the CFP-02 kernel `FreshBoundary`/`IsStale` is count-dominant. This ACT does NOT claim that fallback as a stale refusal; recorded in `FORMAL-REPLAY-CORRESPONDENCE.json` (correspondence gap G1) and in the contract.

## Formal qualification (W4)

- Kernel: `tools/formal-verification/verification/cfp02.compaction-fact-conservation.dfy`; pinned Dafny 4.11.0.
- Baseline: `dafny verify` -> **76 verified / 0 errors** (floor 49); `dafny audit` 0 findings; no-bypass scan clean.
- Added refinement: `Cfp04CommitState`, `StepPrefix`, `Lemma_PrefixCommitConservesAuthority`, `Lemma_PrefixRefusalPreservesState`, `Lemma_PrefixCommitPreservesValid`, `Lemma_PrefixStaleRefused`, `ReplayPrefix`, `Theorem_CFP04_PrefixReplayEquivalence`, `Lemma_EventTraceAppendEvent`, `Lemma_EventTraceAppendCompaction`, positive 9-entry schedule witness `Cfp04ConcurrencyRecoveryScheduleWitness` (2 authorized appends + 7 compaction steps). K01-K06 unchanged; no new assume/axiom/verify false/bodyless proof.
- Runner: `bun tools/formal-verification/verification/cfp04.replay-correspondence.ts --out-dir .factory/acts/ACT-CLINEMM-VTK-CFP-04` -> overall **PASS**, failures `[]`.
- Evidence layers: (1) universally verified theorem over the declared model; (2) model trace replay via verified JS translation (8 rows == frozen expected); (3) production correspondence on the witnessed local histories; (4) UNPROVED: general concurrency/atomicity, all-host, crash durability, arbitrary narrative semantics.
- Adverse controls (all EXPECTED_PROPERTY_REJECTED): M01-M08 regression after the anchor fix (M02-M04, M07 mixed-with-timeout, honest); M09 at `Lemma_PrefixStaleRefused` (1 error, 0 timeouts); M10 at `Lemma_PrefixCommitConservesAuthority` (1 collateral timeout on `Theorem_CFP04_PrefixReplayEquivalence`, not credited).

## FP-01..FP-10 dual status

| FP | Abstract | Production |
| --- | --- | --- |
| FP-01 bounded fact conservation | VERIFIED | ESTABLISHED_BOUNDED |
| FP-02 canonical identity/provenance | NOT_EXECUTED (not carried) | PARTIAL (independent check over persisted transcript) |
| FP-03 exact carried facts | VERIFIED | ESTABLISHED_BOUNDED |
| FP-04 unrelated stores | NOT_EXECUTED | OUT_OF_SCOPE |
| FP-05 stale/cancel/failure non-overwrite | VERIFIED (declared predicate) | ESTABLISHED_BOUNDED (gap G1 noted) |
| FP-06 TWL/terminal lifecycle | NOT_EXECUTED | NOT_ESTABLISHED |
| FP-07 ordered event replay | VERIFIED | ESTABLISHED_BOUNDED |
| FP-08 recovery correspondence | VERIFIED (reopen-last-committed) | ESTABLISHED_BOUNDED |
| FP-09 consumer availability | PARTIAL | ESTABLISHED_BOUNDED (separate bounded projector result) |
| FP-10 capacity/overflow | NOT_EXECUTED | OPEN (CFP-05) |

## Commands / receipts

| Gate | Command | Result |
| --- | --- | --- |
| Kernel baseline | `dafny verify --verification-time-limit:120 cfp02.compaction-fact-conservation.dfy` | exit 0, 76 verified / 0 errors |
| Runner + M09/M10 + harness | `bun tools/formal-verification/verification/cfp04.replay-correspondence.ts --out-dir .factory/acts/ACT-CLINEMM-VTK-CFP-04` | exit 0, overall PASS |
| M01-M08 regression | `bun tools/formal-verification/verification/cfp02.formal-verify.ts --out-dir <tmp>` | exit 0, PASS, 8/8 EXPECTED_PROPERTY_REJECTED |
| Connected witnesses | `cd sdk/packages/core && bunx vitest run cfp03... cfp04... cmp06...` | exit 0, 23/23 PASS (13 CFP-04) |
| Classifier regression | `bun test tools/formal-verification/verification/cfp02.result-classifier.test.ts` | exit 0, 17 tests |
| Repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | exit 0, PASS (21,274 tracked paths) |
| Extension typecheck | `cd apps/vscode && bun run check-types` | exit 0 (protos + tsc + compat + webview), `Fixed 1 file` (format no-op) |

## Required markers

- PRODUCTION_ENFORCEMENT = UNCHANGED
- NON_LOCAL_HOST_LINEARIZATION = UNPROVEN / OUT_OF_SCOPE
- POWER_LOSS_CRASH_DURABILITY = NOT_CLAIMED
- ARBITRARY_NARRATIVE_SEMANTIC_PRESERVATION = NOT_CLAIMED
- FP10_CAPACITY_OVERFLOW = CFP05_SUBJECT
- LIVE_QUALIFICATION = PENDING_OPERATOR
- VSIX_PACKAGING = NOT_AUTHORIZED / NOT_EXECUTED

## Ledger

Outstanding count settled to 0. One successor recommendation: **ACT-CLINEMM-VTK-CFP-05** (bounded-capacity / overflow and adversarial selection).
