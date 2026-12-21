# ACT-CLINEMM-TDP-03-C3 — Frozen Accounting Core and Production Composition Closure

ACT_ID: ACT-CLINEMM-TDP-03-C3-FROZEN-ACCOUNTING-CORE-AND-PRODUCTION-COMPOSITION-CLOSURE-01
Parent: ACT-CLINEMM-TDP-03-C2-ACCOUNTING-INTEGRITY-AND-PRODUCTION-COMPOSITION-CLOSURE-01

## TERMINAL DISPOSITION: D2 TDP03_C3_COMPOSITION_PARTIAL

This ACT is NOT source-qualified (D1 not earned). It delivered a real,
executed W1 production seam witness and nothing more that D1 requires.

## W0 — custody reconciliation (observed)

- Repository: `s1onique/clinemm`, branch `main`, single worktree, clean tracked state, no protected stashes.
- ENTRY_HEAD: `3f0db2cada19759c38c385e993b53e9d4c916bac`
- ENTRY_TREE: `6ef65240d708d2a0ee62583713052cdd87c8fc95`
- Frozen C2 core/proof/test blobs verified byte-identical to the ACT inventory:
  - `dispatch-attribution.ts` `b8b975f919cc63b101c998349464cc403ab35b52`
  - `tdp03.dispatch-attribution.dfy` `65c5a0e759feda2df6e2791fba6181de494207bb`
  - `tdp03c1.correspondence.test.ts` `748ed8fc6c28a30696b5f02e3c5607ee5f07f809`
  - `tdp03c1.dispatch-attribution.contract.test.ts` `b7f5044d7ca116aab7be65808928120153882ac1`
  - `tdp03c2.accounting-integrity.contract.test.ts` `dc7a8220b77ab5777da44e70606997022d6e72d0`
  - `tdp03c1.dispatch-authority.discriminator.test.ts` `a7f31856f483cf6a01b19e2a7d4cbdd78d01f5a2`
- The C2 evidence root does NOT exist in the working tree (only C1 and earlier roots). No C2 transcript was reconstructed or implied.
- Frozen core/proof/test delta: NONE. No material incompatibility was demonstrated, so no RED exception exists.

## W1 — production dispatch composition (DELIVERED, EXECUTED)

Source subject: commit `7031c136ac29b44500d152aa0ee16ff9752e9b2e`, tree
`c735c17326fd4d24aa159406cdb3b0571ec44523`.

- New adapter: `apps/vscode/src/sdk/task-work-ledger/dispatch-attribution-runtime.ts`.
  Observes the SDK runtime's own `modelBehaviorTraceSink.onProviderRequestSubmitted`
  / `onProviderRequestCompleted` boundary, resolves scope + committed cut
  synchronously through a host-registered resolver, owns one
  `DispatchAttributionStore` per `(sessionId, taskId, observationEpoch)` at the
  binding lifecycle, and is exception-isolated. No fallback identity literals.
- Wiring: `session-host.ts` registers the production binding resolver from the
  live registry + coordinator and releases the session's stores in
  `disposeTaskWorkLedgerBinding`; `vscode-session-host.ts` composes
  `TDP03_DISPATCH_ATTRIBUTION_SINK` into the production `modelBehaviorTraceSink`.
- Executed witness (3/3 pass, vitest 4.1.10, exit 0):
  `receipts/w1-production-dispatch-witness.log`.
  Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL (deterministic offline
  provider transport).
  Witnessed: frozen dispatch under committed owner `root` at the real dispatch
  seam; the later REAL selection of `item-B` did not relabel it; committed
  revision equals the pre-dispatch coordinator revision; monotonic
  dispatch/endpoint timing observed; usage stays UNKNOWN (not zero); a
  before-model STOP produced no certified dispatch; a throwing observer
  composed alongside changed neither dispatch cardinality nor attribution.
- Gate: `tsc --noEmit` in `apps/vscode` exit 0 — `receipts/extension-typecheck.log`.

## NOT DELIVERED (exact reopen)

1. **Usage receipt association (W1 3.2) — BLOCKED at the incumbent producer.**
   `apps/vscode/src/sdk/message-translator.ts` (~L2845–2907) mints
   `receiptId: usage-${state.nextTs()}` and explicitly discloses that the usage
   event carries NO provider request identity, no physical-attempt identity and
   no replay-stable receipt. It therefore cannot supply the authoritative
   logical invocation key (`runId`/`iteration`/`preparationRequestId`) or a
   source-certified revision ordinal the corrected C2 core requires.
   Reopen: a usage producer that binds the runtime's `preparationRequestId` /
   `modelRequestId` onto the usage receipt.
2. **W2 real exported evidence member** — not implemented.
3. **W3 composed Q01–Q09 matrix** — not executed (only W1 Q01-partial and a
   non-interference smoke).
4. **W4 fresh exact-subject Dafny run** — not executed in this ACT.
5. **Ledger settlement** — no host verification requested/settled here; source
   qualification and host settlement are distinct claims.

## LIMITATIONS

- No live/paid invocation, GUI, VSIX, push or release was performed.
- `LIVE_QUALIFICATION=PENDING_OPERATOR`.

## NEXT

`NEXT=TDP04_ELIGIBILITY_REVIEW_ONLY_AFTER_D1_ACCEPTANCE` — D1 was NOT earned, so
TDP-04 eligibility review must not start.
