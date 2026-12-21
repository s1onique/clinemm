# ACT-CLINEMM-TDP-03-C5 — Attempt-Based Economics and Incident Export Closure

ACT_ID: ACT-CLINEMM-TDP-03-C5-ATTEMPT-BASED-ECONOMICS-AND-INCIDENT-EXPORT-CLOSURE-01
Parent: ACT-CLINEMM-TDP-03-C4-USAGE-RECEIPT-PROVENANCE-AND-BOUNDED-RUNTIME-COMPOSITION-CLOSURE-01

## Terminal disposition

TERMINAL_DISPOSITION = **D2 TDP03_C5_ATTEMPT_ECONOMICS_PARTIAL**

TDP03_OVERALL = TDP-01-C1 closed; TDP-02-C3 closed; TDP-03-C4 stays D2 historically;
TDP-03-C5 delivers the **principal executable milestone** (paired 10 vs 100 provider input
produces distinguishable, correct attempt-basis numeric subtotals inside a REAL incident
ZIP/JSONL member, with immutable original ownership, source-qualified attempt semantics
and truthful coverage) plus a fresh abstract proof (A1–A5) and executable correspondence.
It remains **D2** because several mandatory Q-matrix rows are only partially witnessed
(precise gaps and reopen conditions in "Remaining gaps"). D1 is NOT claimed.

LIVE_QUALIFICATION=PENDING_OPERATOR (unchanged; no live/paid model used).

## Custody

- Repository: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`, branch `main`.
- ENTRY_HEAD = `206f3e6234a32a7a5b2483df1be741220e605bed` (C4 evidence successor).
- ENTRY_TREE = `1e62ae7768f3de85dc7f4758962474a325057033` (verified locally).
- Clean working tree at entry; no active Git operation; **no stashes** (`git stash list` empty).
- Predecessor C4 subject `6db9fc0bc3f98433c6a072507913f6737dc00466`, tree
  `19710d3a42f54d118f1412de7cd1e3f3fe3c9996` — verified locally.
- C4 evidence `SHA256SUMS` re-verified with `shasum -a 256 -c`: 8/8 OK. C4 evidence
  preserved; no earlier manifest invented; the missing C2 evidence root remains missing.
- Predecessor blob identities verified in this checkout: C2 accounting core
  `b8b975f919cc63b101c998349464cc403ab35b52` (`dispatch-attribution.ts` at the C4 subject);
  C2 Dafny proof `65c5a0e759feda2df6e2791fba6181de494207bb`. Governed blobs of THIS subject
  are listed in `manifest.json`.

### Subject commits (code) — SUBJECT_HEAD

- `2e7f6a0d9e268e7973925f6e854173da9187f436` — production + test + proof delta
  (9 files, +1990/−37).
- `dc1a838f842ab8b331e66358a0638be351b80434` — correspondence-test type narrowing only
  (no production byte change).
- **SUBJECT_HEAD = `dc1a838f842ab8b331e66358a0638be351b80434`**
- **SUBJECT_TREE = `7714f0ac73cd2a4648105f964f23614b88eb3e20`**

The evidence-only successor commit is recorded in the terminal addendum and does not alter
any qualified source byte.

## ACTUAL_PRODUCTION_DISPATCH_AND_USAGE_SEAM

- Submission: `sdk/packages/agents/src/agent-runtime.ts` immediately before the provider
  stream → `modelBehaviorTraceSink` (`TDP03_DISPATCH_ATTRIBUTION_SINK`) →
  `observeDispatchFromProviderSubmission` in
  `apps/vscode/src/sdk/task-work-ledger/dispatch-attribution-runtime.ts`; freezes the
  original committed scope, the logical `LogicalInvocationKey`
  (`sessionId/taskId/observationEpoch/runId/iteration/preparationRequestId`), owner
  classification/item and the committed ledger revision at the first actual dispatch.
- Completion: `modelBehaviorTraceIdentity()` + `modelRequestFinishPayload` →
  `observeProviderRequestEndpoint`; `modelRequestId` is the physical attempt id;
  `usageAvailable` + input/output/cache-read/cache-write tokens are the certified metrics.
  Input = complete prompt tokens INCLUDING the cache-read subset
  (`complete_prompt_tokens_including_cache_read_subset`); cache read is reported separately
  as `cache_read_tokens_inclusive_subset_of_input` and is never re-added to input.
- Binding: real TWL session host / coordinator / Elm kernel (`session-host.ts`,
  `attachTaskWorkLedgerForStartedSession`, `setTaskWorkLedgerSessionEpochResolver`).
- Capture/export: REAL manual capture (`captureManualIncident`), REAL operator export
  (`prepareAutomaticIncidentExport`) and REAL archive (`writeAutomaticIncidentZip`), with
  the `evidence-twl-allocation.jsonl` member extracted from the produced ZIP.

## SDK_ARTIFACT_IDENTITY

- `@cline/agents` resolves through the workspace package (`@cline/agents: "workspace:*"`) to
  `sdk/packages/agents/dist/index.js` (`main` / `exports.import`); byte size 504214, sha256
  `3824b5d1f6722b526b2dcb5efc20f282b0d26e53defc476130aeb7fc7fe57d96`, mtime 2026-12-20 16:29
  (newer than `src/agent-runtime.ts`, mtime 2026-12-19 10:00).
- Provenance caveat (honest): the witness imports the workspace package's built `dist`
  entry. `buildIdentity.provenanceVerification` in the incident fixture is `UNOBSERVED`
  with an explicit `verificationNote`; no build-provenance artifact was present and no
  rebuild was required because `dist` postdates the source.

## R01–R04 (RED on the C4 predecessor → GREEN on this subject)

RED class = REVIEW_PROBE_SYNTHETIC on the C4 subject/adapter (recorded as the ACT review
probes; the source cause was re-inspected in this checkout with
`git show 6db9fc0b:apps/vscode/src/sdk/task-work-ledger/dispatch-attribution.ts`:
`AttemptEntry` had NO `metrics` field; the receipt fingerprint included the observer-derived
`serviceDurationMs`; `findRetainedDispatch` returned a first-match tuple across states; and
per-logical attempt maps were unbounded). GREEN = executed on SUBJECT_HEAD.

| ID | RED (predecessor) | GREEN (this subject) |
| --- | --- | --- |
| R01 (P0) | attempt `metrics` not retained in the canonical entry → identical projections for input 10 vs 100 | `AttemptEntry.metrics` retained; `summarizeAttemptAttribution` → `AttemptEconomicsReport` emits attempt-basis known/unknown counts, an independent known subtotal, per-owner buckets with `dispatchRevisions` + `revisionUnknownCount`, a service-duration sum, coverage, and `logicalBasisIncluded:false`. 10 vs 100 distinguished in memory and in the exported JSONL member. |
| R02 (P0) | fingerprint contained `serviceDurationMs` → identical content observed at a different observer instant became a CONFLICT | `attemptSourceFingerprint` excludes observer-arrival duration; exact replay = `duplicate`; genuinely different content = `conflict`, the affected attempt leaves the certified known subtotal (`attemptsDisputed`), and `coverage:"unavailable"` when no certified attempt remains. |
| R03 (P0) | completion matched by logical tuple alone could create an attempted dispatch/receipt | completion for an unsubmitted attempt is REFUSED (`unsubmittedCompletions`); an ambiguous logical match across epochs is REFUSED (`ambiguousCompletions`); `findRetainedDispatch` returns `unique|ambiguous|none`; the first accepted endpoint is preserved. |
| R04 (P1) | 40 attempts under one logical entry grew nested adapter sets without bound | `MAX_ADAPTER_ATTEMPTS_PER_LOGICAL = 32`; `attemptObservationDrops` disclosed (41 attempts → 9 drops, retained index 32); eviction/replay never re-certifies by guessing. |

## OWNER_BASIS / USAGE_BASIS / POPULATION

- OWNER_BASIS = `original_logical_dispatch_owner` — frozen at the first actual dispatch
  (scope + logical identity + owner classification/item + committed revision). Later item
  selection never relabels the dispatch: the export witness dispatches under `root`,
  selects `item-B`, and asserts owner `root` and the dispatch-time revision unchanged.
  Owned / ownerless / unattributed are distinct classes.
- USAGE_BASIS = `physical_attempt`; the exported subrecord version 1 carries
  `attributionBasis:"original_logical_dispatch_owner"`, `usageBasis:"physical_attempt"`,
  `logicalBasisIncluded:false`.
- CERTIFIED_ATTEMPT_POPULATION = unique certified retained physical attempts, including
  attempts whose usage is unknown. These namespaces are kept separate: attempted dispatches,
  unique certified attempt population, observed usage receipts, duplicates, conflicts,
  disputes, refused uncertain identities, retention drops, omissions.

## Numeric evidence (core and export)

- Paired real-producer witness (W1, REAL_PRODUCTION_SEAM / SYNTHETIC_REAL): provider input
  10 vs 100, fixed output 5, cacheRead 2, cacheWrite 1 → input `knownSubtotal` 10 vs 100,
  `knownCount` 1, `basis:"attempt"`, output 5, cacheRead 2, owner bucket `root` subtotal
  10 vs 100, and logical `effective` NULL (no fabricated logical total).
- True zero vs unknown: input `knownMetric(0)` → `knownSubtotal` 0, `knownCount` 1; unknown
  cacheRead → `knownCount` 0, `unknownCount` 1, `eligibleUnique` 1,
  `unknownReason:"attempt_metric_unknown"` — never zero.
- Producer reports no usage → exported subrecord has `eligibleAttempts: 0`,
  `coverage:"unavailable"`, input `knownCount: 0` — never an empty/zero accounting record.
- Dispute: a conflict removes the known amount (`eligibleAttempts` 0, `knownCount` 0,
  `coverage:"unavailable"`, `omitted.attemptsDisputed` 1).
- Bucket conservation: 10 + 40 = 50 global == owner bucket sum == `populationSubtotal`;
  `dispatchRevisions:[7]`, `revisionUnknownCount:0`.

## NUMERIC_EXPORT_DISCRIMINATOR

- Artifacts: real incident ZIPs `incident-ten.zip`, `incident-hundred.zip`,
  `incident-retained.zip`, `incident-unknown.zip` produced by `writeAutomaticIncidentZip`
  from `prepareAutomaticIncidentExport` over `captureManualIncident`; extracted member:
  `evidence-twl-allocation.jsonl` (one record per incident).
- Extracted live values: input `knownSubtotal` **10** vs **100** (difference **90**),
  `knownCount` 1, `basis:"attempt"`,
  `normalization:"complete_prompt_tokens_including_cache_read_subset"`;
  `attributionBasis:"original_logical_dispatch_owner"`, `usageBasis:"physical_attempt"`,
  `eligibleAttempts:1`, `logicalBasisIncluded:false`, `capture.origin:"live"`; owner bucket
  `subtotal:10`, `ownerRef:"owner-1"`; output `knownSubtotal:5`; cacheRead `knownSubtotal:2`.
- Retained path: dispose the TWL binding, then capture/export → the same member with input
  `knownSubtotal:10` and `capture.origin:"retained"`.
- Privacy: the serialized record contains no raw `attempt-usage:` ids and no raw item ids
  (`ownerRef` is an opaque alias). TEL-03 canonical committed accounting is conserved
  (`committed.chargedRounds` present).
- Routes: manual capture (`captureManualIncident`) + operator export
  (`prepareAutomaticIncidentExport`) + archive (`writeAutomaticIncidentZip`); the serializer
  is shared (one archive writer). A fully distinct manual-only serializer entry path was
  NOT independently executed — recorded as a Q07 partial.
- ZIP artifact hashes: the witness builds the ZIPs in a per-test `mkdtemp` and deletes them
  in `afterEach`; the reproducible receipt is the executed test transcript
  (`receipts/c5-focused-and-predecessor.log`, 9 files / 84 tests passed), not committed
  binary ZIPs. No preconstructed export member is used.

## Schema / legacy / privacy

- Outer TWL allocation-evidence schema bumped `3 → 4`
  (`TWL_ALLOCATION_EVIDENCE_SCHEMA_VERSION = 4`); the outer record carries an optional
  `attemptEconomics` (subrecord v1) and an allowlisted `attemptEconomicsUnavailableReason`
  (`NO_OBSERVATION | BUDGET | PROJECTION_FAILED | CUT`). Legacy records remain readable:
  they simply carry no `attemptEconomics` member (absence ≠ zero accounting).
- `TWL_ATTEMPT_ECONOMICS_EXPORT_BUDGET = 8192` bytes; the WHOLE serialized subrecord
  (envelope, counts, omissions, scope, reasons) is budgeted in exact UTF-8 bytes;
  degradation is deterministic with disclosed `emitted`/`omitted` counts; a budget below
  the minimum envelope and a non-finite budget are typed `unavailable`
  (`export_budget_exceeds_minimum_envelope`).
- Existing TEL-03 canonical totals, TDP-01 graph, TDP-02 timeline and incident privacy
  semantics are unchanged (tdp02c3 suite green with the schema-constant update).

## Formal (W4)

- FORMAL_QUALIFICATION = **PROVED_ABSTRACT_CONTRACT**.
- `dafny verify tools/formal-verification/verification/tdp03.dispatch-attribution.dfy`:
  `Dafny program verifier finished with 83 verified, 0 errors`, EXIT=0, Dafny **4.11.0**
  (`receipts/dafny-version.txt`, `receipts/dafny-tdp03.log`). No assume/axiom/extern bypass.
- Extension: datatype `PhysicalAttempt`; A1 `AttemptExists`/`AddAttempt`; A2
  `AttemptReplayIdempotent`/`NewAttemptAddsOne`; A3 `AttemptPartition`; A4
  `AttemptBucketCons`/`AttemptSumThree` (three disjoint owner buckets); A5
  `NonVacuousAttemptEconomics` (10 vs 100, equal counts ≠ equal economics, known zero,
  unknown, retry, removal). Prior I01–I08 logical invariants preserved and re-verified.
- RUNTIME_CORRESPONDENCE = **EXECUTED_PASS**: `tdp03c5.attempt-correspondence.test.ts` (5/5)
  maps A1–A5 onto the canonical store/projection/`exportAttemptEconomicsEvidence`
  (replay idempotence; known+unknown partition; bucket sum == population subtotal; 10 vs 100
  equal counts unequal economics; dispute removes the known amount; the exported subrecord
  carries the same predicates).
- Proof limitations: operational clocks, actual producer semantics, JSON/UTF-8 encoding,
  numeric runtime, storage integrity, alias confidentiality and real transport/model
  behaviour are NOT inferred from the abstract proof. Deployed TypeScript is NOT formally
  verified.

## Source gates on SUBJECT_HEAD/TREE (executed after the final code commit)

| Gate | Command | Result |
| --- | --- | --- |
| Focused C5 + predecessor | `bunx vitest run --config vitest.config.ts` (9 files) | **9 files / 84 tests passed** |
| Extension typecheck | `cd apps/vscode && bun run check-types` | **EXIT=0** |
| Repository hygiene | `bun test factory/scripts/repository-hygiene.test.ts` | **9 pass / 0 fail** |
| Dafny | `dafny verify …tdp03.dispatch-attribution.dfy` | **83 verified, 0 errors, EXIT=0** |
| `git diff --check HEAD` | — | clean |

Focused file set: `tdp03c5.attempt-correspondence` (5), `tdp03c5.attempt-economics.core` (9),
`tdp03c5.attempt-economics-export` (4), `tdp03c1.correspondence` (13),
`tdp03c1.dispatch-attribution.contract` (25), `tdp03c2.accounting-integrity.contract` (17),
`tdp03c3.production-dispatch-composition` (3), `tdp03c4.adapter-lifecycle` (5),
`tdp03c4.usage-receipt-provenance` (3). Receipts: `receipts/c5-focused-and-predecessor.log`,
`receipts/extension-typecheck.log`, `receipts/repository-hygiene.log`,
`receipts/dafny-tdp03.log`, `receipts/dafny-version.txt`, `receipts/subject-head.txt`,
`receipts/subject-tree.txt`.

## Q matrix outcomes (honest)

| Gate | Outcome | Evidence class |
| --- | --- | --- |
| Q01 Dispatch authority | PASS — original owner/revision frozen at dispatch; later selection of `item-B` does not relabel; before-model STOP performs no provider dispatch/attempt (C3 witness) | REAL_PRODUCTION_SEAM / SYNTHETIC_REAL |
| Q02 Identity, retry, receipt integrity | PARTIAL — duplicate/conflict/unsubmitted/ambiguous/unknown-usage and retry-adds-one witnessed at core+adapter; no real-producer retry with two distinct `modelRequestId`s in one pairing | SYNTHETIC + REAL_PRODUCTION_SEAM |
| Q03 Lifecycle and retention | PARTIAL — per-logical bound 32 with disclosed drops; live→retained frozen pair after disposal; stale/mismatched pair refusal NOT separately re-witnessed for the C5 subrecord | SYNTHETIC + REAL_PRODUCTION_SEAM |
| Q04 Numerical economics | PASS (bounded) — paired 10/100 exported through the real route, output/cache, true zero/unknown, disputed exclusion, retry subtotals (correspondence), bucket conservation; canonical CE parity NOT_COMPARABLE (not claimed) | REAL_PRODUCTION_SEAM / SYNTHETIC_REAL |
| Q05 Timing | PARTIAL — observer-arrival duration excluded from receipt identity (replay-invariant); service-duration sum with `clockDomain:"monotonic_process_clock"`, `aggregation:"sum_of_attempt_service_intervals"`, `overlapMeasured:false` (explicit absence); no logical-terminal inference (`effective` null); no intersecting-interval sum-vs-union test | SYNTHETIC |
| Q06 Privacy and bounds | PARTIAL — whole-subrecord UTF-8 budget, deterministic degradation, minimum-envelope failure, non-finite budget, opaque `ownerRef` alias, no raw ids; NO multibyte structural canary / exact byte-count assertion | SYNTHETIC |
| Q07 Composed export | PARTIAL — live + retained REAL ZIP/JSONL, same-cut capture provenance, legacy absence by omission, canonical TEL-03 conserved; legacy schema-3 readability not asserted in a test and a distinct manual-only serializer entry path not executed | REAL_PRODUCTION_SEAM |
| Q08 Noninterference | PARTIAL — a throwing observer alongside the production adapter does not change dispatch/attribution (C3 witness); full absent/disabled comparison of provider cardinality, committed revisions, persistence ops and round charging for the C5 path NOT executed | REAL_PRODUCTION_SEAM |
| Q09 Formal + correspondence | PASS — fresh Dafny 83 verified / 0 errors on SUBJECT_HEAD + executed TS correspondence mapping to the real exported member | PROVED_ABSTRACT_CONTRACT + EXECUTED_PASS |

## Optional-authority absences (typed)

- Logical-basis aggregate: **UNAVAILABLE** (`summarizeAttribution` unchanged; logical
  `effective` null; `logicalBasisIncluded:false`). Attempt values are never synthesized into
  a logical total.
- Cost / rate / currency provenance: **UNAVAILABLE** (no pricing engine; tokens only).
- Cross-projection graph join: **UNAVAILABLE** (opaque aliases; no join asserted from
  matching aliases).
- Task wall time / attempt overlap union: **UNAVAILABLE** (`overlapMeasured:false`; service
  sums are not wall time).
- Logical terminal time: **UNKNOWN** (a snapshot containing one attempt does not prove the
  logical invocation has ended).

## Remaining gaps and exact reopen conditions

1. Q02 real-producer retry: add a deterministic fixture where the SAME
   `preparationRequestId` yields two distinct `modelRequestId` completions through the real
   `AgentRuntime`, asserting two eligible attempts and a summed subtotal. Reopen when that
   witness executes green.
2. Q05 timing: add a controlled same-clock submit/endpoint witness for two attempts with
   intersecting intervals asserting the explicit `overlapMeasured:false` / sum semantics.
3. Q06 multibyte: add a structural canary containing multibyte characters asserting the
   exact serialized UTF-8 byte length ≤ budget and the absence of the raw canary string.
4. Q07 legacy: assert an incumbent schema-3 record remains readable with no
   `attemptEconomics` member, and execute the distinct manual export entry path (if it is
   not the shared serializer).
5. Q08 noninterference: run the same deterministic fixture with attribution normal, absent
   and observer-throwing, comparing provider/tool cardinality, committed revisions, owner
   view, persistence operations, canonical usage/round charging and task outcome.

D1 is reserved until all five reopen conditions pass on a new exact subject with fresh
gates. **No TDP-04 consumption of this attribution until then.**

## TDP-04 handoff ceiling

After a future D1 acceptance, descriptive analysis may consume only explicitly qualified
attempt-based subtotals with their coverage and immutable attribution basis; no inferred
full logical spend, complete historical usage, particular decomposition-node join, or
causal/model-efficacy claim without independent evidence. TDP-01/TDP-02 remain closed.

## LEDGER_SETTLEMENT

Host ledger in this session: the decomposed root obligation is settled by
`attest_completion` (semantic attestation, D2 — NOT D1); the two
executable-verification children (`repository-hygiene`, `extension-typecheck`) are
submitted for host verification against the committed working copy.

## Limitations

- LIVE_QUALIFICATION = PENDING_OPERATOR.
- PUSH_RELEASE_VSIX_GUI_LIVE_EXECUTION = NOT_PERFORMED (no push, no release, no VSIX, no
  GUI, no live/paid provider).
- ZIP artifacts are per-test temporaries; the committed receipt is the executed test
  transcript, not a binary archive.
