# ACT-CLINEMM-TDP-03-C4 — Usage Receipt Provenance and Bounded Runtime Composition Closure

ACT_ID: ACT-CLINEMM-TDP-03-C4-USAGE-RECEIPT-PROVENANCE-AND-BOUNDED-RUNTIME-COMPOSITION-CLOSURE-01
Parent: ACT-CLINEMM-TDP-03-C3-FROZEN-ACCOUNTING-CORE-AND-PRODUCTION-COMPOSITION-CLOSURE-01
SUBJECT_HEAD: 6db9fc0bc3f98433c6a072507913f6737dc00466
SUBJECT_TREE: 19710d3a42f54d118f1412de7cd1e3f3fe3c9996

## TERMINAL DISPOSITION: D2 TDP03_C4_COMPOSITION_PARTIAL

Not source-qualified (D1 not earned). Real, executed W0/W1/W2 progress on the
identity-bound usage route; W3 (real incident export), the Q01–Q09 composed
matrix, fresh exact-subject Dafny, and canonical LOGICAL-basis usage authority
remain open (see EXACT REOPEN).

## W0 — source authority (LOCATED)

The authoritative upstream occurrence where actual provider usage AND actual
request/attempt identity COEXIST is the SDK runtime's provider-completion
observation, NOT the downstream message-translator usage producer.

- Path: `sdk/packages/agents/src/agent-runtime.ts`
- `observeProviderRequestCompleted(modelRequestFinishPayload)` (~L10037) emits
  `sink.onProviderRequestCompleted({ ...this.modelBehaviorTraceIdentity(), payload })`.
- Identity (`modelBehaviorTraceIdentity()`, L10413): `sessionId`, `runId`,
  `iteration`, `modelRequestId` (physical providerAttemptId),
  `preparationRequestId` (logical).
- Usage (`modelRequestFinishPayload`, L9989): `usageAvailable` (`metrics !== undefined`),
  `inputTokens`, `outputTokens`, `cacheReadTokens`, `cacheWriteTokens` from
  `metrics = usageDelta(before, state.usage)` (L9968).
- Source semantics: `inputTokens` is the COMPLETE prompt; `cacheReadTokens` is an
  INCLUSIVE subset of it (never added to the total) → `cacheBasis: "inclusive"`.
- Basis: PER PHYSICAL ATTEMPT. `streamPreparedRequest` mints a fresh
  `modelRequestId` per attempt (L9390); `preparationRequestId` is stable across
  retries. Usage is therefore ATTEMPT basis; summing attempts into a logical
  total is forbidden by producer semantics.
- The message-translator producer (`receiptId: usage-${nextTs()}`) is downstream
  and lacks identity; it is NOT the authoritative occurrence.

## W1 — identity-bound usage receipt (DELIVERED, EXECUTED)

Adapter: `apps/vscode/src/sdk/task-work-ledger/dispatch-attribution-runtime.ts`
(now blob 848b8b3b46e7a99f586373498b5f0154c1e8d177, was C3 e2d9568d…).

- The production sink `TDP03_DISPATCH_ATTRIBUTION_SINK.onProviderRequestCompleted`
  now admits an identity-bound ATTEMPT-basis `UsageReceipt` from the completion
  observation payload (basis `attempt`, `providerAttemptId`=modelRequestId,
  `cacheBasis` inclusive, semantics `provider_reported`, finality `final`,
  `receiptId: attempt-usage:<attemptId>`). NO receipt admitted when
  `usageAvailable !== true` (unknown, never a known zero).
- Receipt bound to the ORIGINAL retained dispatch via `findRetainedDispatch`
  (identity-only scan of retained stores; NEVER re-resolves the live binding).
- Witness (REAL_PRODUCTION_SEAM / SYNTHETIC_REAL, 3/3 PASS):
  `receipts/w1-usage-provenance-witness.log`
  (`tdp03c4.usage-receipt-provenance.test.ts`). Real AgentRuntime + production
  adapter + real TWL host/coordinator + offline provider emitting a `usage`
  event. Original owner A (`root`) and original committed revision survive the
  later real selection of B (`item-B`); `attemptCount` 1, `attemptsAdmitted` 1,
  logical `effective` NULL (attempt basis NOT fabricated into a logical total),
  `attemptBasisIncluded` false; provider with no usage → `attemptCount` 0 / no
  receipt; before-model STOP → 0 invocations.

## W2 — bounded adapter lifecycle R01–R04 (FIXED, EXECUTED)

Focused tests (SYNTHETIC, controlled monotonic clock, 5/5 PASS):
`receipts/w2-adapter-lifecycle-r01-r04.log`
(`tdp03c4.adapter-lifecycle.test.ts`).

- R01: two distinct attempt identities against one logical preparation are
  observed separately (adapter observed attemptCount 2) while the core
  receipt-covered attempt count stays 0 (observed vs receipt-covered distinct);
  a repeated same-attempt submission is idempotent.
- R02: with >1 attempt the logical terminal endpoint stays UNKNOWN (missing);
  a first-attempt endpoint never masquerades as logical completion; single-attempt
  exposes the logical endpoint.
- R03: 257 dispatches past the default core cap 256 → first evicted; a late
  endpoint for the evicted key is refused; adapter aux indexes pruned to the
  retained population (bounded).
- R04: session release drops the mutable projection/timing.

## Frozen baseline (verified byte-identical at ENTRY)

- dispatch-attribution.ts b8b975f919cc63b101c998349464cc403ab35b52
- tdp03.dispatch-attribution.dfy 65c5a0e759feda2df6e2791fba6181de494207bb
- tdp03c1.correspondence.test.ts 748ed8fc6c28a30696b5f02e3c5607ee5f07f809
- tdp03c1.dispatch-attribution.contract.test.ts b7f5044d7ca116aab7be65808928120153882ac1
- tdp03c2.accounting-integrity.contract.test.ts dc7a8220b77ab5777da44e70606997022d6e72d0
- tdp03c1.dispatch-authority.discriminator.test.ts a7f31856f483cf6a01b19e2a7d4cbdd78d01f5a2
- c3 test 66d7a58d1144ffcf7cf111e2b13ea678bcf8192e

Frozen core/proof delta: NONE. No frozen exception required.

## Source gates (on committed subject)

- extension-typecheck (`cd apps/vscode && bun run check-types`) exit 0 —
  `receipts/extension-typecheck.log`.
- repository-hygiene (`bun test ./factory/scripts/repository-hygiene.test.ts`)
  9 pass / 0 fail — `receipts/repository-hygiene.log`.
- C1/C2 regression 57/57 PASS — `receipts/c1-c2-regression.log`.
- C3 regression 3/3 PASS — `receipts/c3-regression.log`. `git diff --check` clean.

## EXACT REOPEN (not delivered → D2)

1. Canonical LOGICAL-basis usage authority. The source exposes only per-attempt
   usage; logical `effective` stays unknown. D1 requires a source-authorized
   final LOGICAL receipt (or a producer-certified no-retry equivalence), not
   merely attempt-basis receipts.
2. W3 real incident export: versioned allocation-evidence subrecord + real
   inventory/ZIP/JSONL, manual/automatic convergence, UTF-8 budget, privacy.
3. Q01–Q09 full composed qualification matrix (only Q01/Q02/Q04 partial here).
4. W4 fresh exact-subject Dafny + composed I01–I08 correspondence map.
5. Evidence manifest + SHA256SUMS successor verification.

## LIMITATIONS

- No live/paid invocation, GUI, VSIX, push or release.
- LIVE_QUALIFICATION=PENDING_OPERATOR.
- NEXT=TDP04_ELIGIBILITY_REVIEW_ONLY_AFTER_D1_ACCEPTANCE (D1 NOT earned).
