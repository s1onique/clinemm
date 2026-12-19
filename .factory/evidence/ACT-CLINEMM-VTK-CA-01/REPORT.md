# ACT-CLINEMM-VTK-CA-01 — Cache and Token Accounting Formal Qualification

Terminal disposition: **D1 VTK_CA_TOKEN_ACCOUNTING_SOURCE_QUALIFIED** (source-only).

LIVE_QUALIFICATION = PENDING (operator-owned dogfood, NOT_EXECUTED by this ACT).

## 1. Custody

| Fact | Value |
| --- | --- |
| ENTRY_HEAD | `0cf0c6af9bb004963d080a9f7e3c4af0dd898bb4` |
| ENTRY_TREE | `00d22516239001556ec977a2af35ceb8fc335b81` |
| Branch | `main` |
| Tracked baseline | clean (0 tracked changes at entry) |
| Active git operation | none |
| Stashes preserved | `stash@{0}` daf01-wip, `stash@{1}` WIP (untouched) |

## 2. Seam map (actual production path)

1. Provider usage → `apps/vscode/src/sdk/message-translator.ts::normalizeUsageEvent`
   publishes `ClineApiReqInfo { tokensIn, cacheReads, cacheWrites, totalInputTokens }`
   (CE-01-C02 carries the provider inclusive total).
2. Context occupancy projection → `apps/vscode/src/shared/getApiMetrics.ts::
   getLastApiReqContextInputObservation` (defective seam, repaired).
3. UI → `apps/vscode/webview-ui/src/components/chat/ChatView.tsx:149` →
   `ContextWindow.tsx::selectContextUsageAuthority` → renders `Prv` badge
   (`authority.source === "provider"`) and `formatLargeNumber(used)`.
4. Shared CE-01 canonical accounting (separate authority, unchanged) →
   `sdk/packages/shared/src/llms/cache-economics-accounting.ts::
   normalizeCacheAccounting` + `apps/vscode/src/shared/cacheTelemetryProjection.ts`.

## 3. Root cause (source-confirmed)

OpenAI-compatible INCLUSIVE profile: `normalizeUsageEvent` produces
`tokensIn = 0` (fabricated zero because `cacheWrites` is unreported),
`cacheReads = 6965`, `totalInputTokens = 46769`. The pre-repair consumer
ignored `totalInputTokens` and summed `0 + 6965 + 0 = 6965` ⇒
`formatLargeNumber(6965) = "7.0k"` — matching the operator screenshot exactly.

## 4. Repair (W3, minimal)

`getLastApiReqContextInputObservation` now:
- prefers `totalInputTokens` when present AND finite/safe-integer/non-negative
  (inclusive total is authoritative; cache read NEVER added on top);
- skips a malformed/contradictory total (no optimistic headroom);
- keeps the legacy disjoint-bucket path when no total is carried.
Public API and receipt shape unchanged. No pricing/threshold/cache-policy/
compaction changes.

## 5. Dafny proof index (W2)

Subject: `tools/formal-verification/verification/vtk_ca.token-accounting.dfy`
Dafny 4.11.0 → **11 verified, 0 errors**.

| Obligation | Proof symbol |
| --- | --- |
| P01 Inclusive preservation | `P01_InclusivePreservation` |
| P02 Disjoint conservation | `P02_DisjointConservation` |
| P03 Cache independence | `P03_CacheIndependence` |
| P04 Provider equivalence | `P04_ProviderEquivalence` |
| P05 Unknown/invalid preservation | `P05_AbsentTotalIsUnknown`, `P05_InvalidTotalIsInvalid`, `P05_MissingBucketIsUnknown` |
| P06/P09 Selector correspondence | `Selector_PrefersInclusiveTotal`, `Selector_NoDoubleAdd`, `Incident_RepairedTotal` |

Proof mutants (all rejected, exit 4 = real verification error):
`m1_cached_only`, `m2_inclusive_double_add`, `m3_absent_to_zero`,
`m4_wrong_profile` (see `receipts/mutant_*.txt`).

External assumptions: A1 AI SDK inclusive `prompt_tokens`, A2 producer copies
inclusive total, A3 JS safe-integer domain. Not proved; production witnesses
are the seam sources above.

## 6. Correspondence strength

Dafny models the abstract normalization decision. The TypeScript production
selector is handwritten and checked by the differential test witnesses
(`apps/vscode/src/shared/__tests__/getApiMetrics.test.ts`, 35 pass). The model
is NOT claimed to be extracted/compiled into the TS; correspondence is tested,
not machine-proved.

## 7. Controls (W4)

Load-bearing controls in the test file: T01, T02, T03, T06, T07, T09, T12, T13
plus no-double-add and legacy-path preservation. Mutation controls on the
proof subject: 4/4 rejected. Gates: repository-hygiene PASS (0 ephemeral root
fixtures), extension typecheck exit 0 (`check-types` incl. webview).

## 8. Operator dogfood follow-up (NOT_EXECUTED)

Record installed build identity, provider/model, a finalized invocation's raw
and normalized usage + profile, the projected previous/current context fact and
cache detail. For the incl. tuple (46769/6965), a previous-input-only display
should round to ~46.8K, not 7.0K. No VSIX built/installed, no paid calls, no
push, by this ACT.
