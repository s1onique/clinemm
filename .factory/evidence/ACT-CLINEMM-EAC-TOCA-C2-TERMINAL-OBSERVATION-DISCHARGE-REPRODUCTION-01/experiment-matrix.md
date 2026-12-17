# ACT-CLINEMM-EAC-TOCA-C2 — experiment matrix

Subject (experiment): HEAD `35db068b3e6918198c52b99a9eb48abc8e2c458c`,
tree `f10b18c56c2a4bbfcd535200005289824974e265`.
Test patch: new file
`apps/vscode/src/sdk/__tests__/terminal-observation-discharge-c2.probe.test.ts`
(7 tests). No production source change.

Runner: `apps/vscode` — `./node_modules/.bin/vitest run --config vitest.config.ts <file>`
(bun 1.4.2 / node runtime; `export PATH=/opt/homebrew/bin:$PATH`).

Evidence class of every arm below: **REAL_PRODUCTION_SEAM** with
**SYNTHETIC_REAL** schedules for the setup population (128 synthetic
identities registered through the real production APIs, never by private map
padding). The measured job in every discharge arm is a real `CommandJobManager`
subprocess. NOT live incident evidence.

| ID | Change from validated control | Observed | Status |
| --- | --- | --- | --- |
| A01 | One ordinary owned terminal job (`recordNonNotifyTerminalObservation` + `recordTerminalReceiptFromLifecycle`, real `command_status` with production `deferCanonicalObservationSettlement: true`, real `commitDeferredCanonicalObservations`) | outstanding `{J}` before; foreign-observer control leaves `{J}`; owner observation defers (deferred count 1), commit settles 1; final outstanding `{}`, `pendingNonNotifyDeliveriesForOwner` `[]` | executed / PASS (green control) |
| A04-L-1 | Primary receipt store below cap (127 legitimate setup receipts) | measured receipt recorded in primary (count 128); obligation discharges (settled 1) | executed / PASS |
| A04-L | Primary receipt store at cap (128 legitimate setup receipts) | `recordTerminalReceiptFromLifecycle` returns `{kind:"at_capacity"}`, receipt retained in the SECONDARY store (secondary count 1); obligation still discharges (settled 1) | executed / PASS |
| A04-drop | At cap + terminal fact BEFORE obligation (`no_obligation` ordering) | `retainTerminalFactForLaterObligation` refuses at cap (primary 128, secondary 0); `pendingNonNotifyDeliveriesForOwner` does NOT contain J; `settleTerminalObservation` refuses; the canonical `command_status` observation still discharges (settled 1) | executed / PASS (no RED) |
| A04-drop-control | Below cap (127) + same fact-before-obligation ordering | fact RETAINED in primary; J IS deliverable via the receipt-gated host fallback; discharges (settled 1) | executed / PASS (control) |
| A09 | At cap + fact-before-obligation + manager terminal registry evicted (`CommandJobManager({maxTerminalJobs:1})`) | obligation STRANDED: no delivery, host settlement refuses, real `command_status` returns `ok:false` `unknown_job` (NOT the truthful `observation_unavailable`), commit settles 0, J remains in `unconsumedOwnedTerminalJobIdsForOwner` | executed / DEFECT (upstream delivery defect, not RED-A) |
| A04-drop-unbacked | Primary store full of 128 UNBACKED retained facts (`no_obligation` lifecycle events, zero obligations) | fact-before-obligation retention still refuses although all 128 slots are unbacked; the obligation-backed path (`recordTerminalReceipt` → `reclaimRetainedUnbackedFact`) DOES reclaim a slot in the same store (`recorded`) | executed / DEFECT (asymmetry) |

Not executed in this ACT (bounded stop after the first incident-relevant
discriminator): A02 (5-job batch `allOutstanding`), A03 (repeat invocation
idempotence), A05 (eviction around delivery/ack), A06 (successor/continuation
boundary), A07 (notify/non-notify mix, partial batch failure), A08 (closed
work ledger deferred completion). A01's real `allOutstanding` path was not
exercised here; the incumbent bjcc02 suite covers that transport.

## First authoritative divergence (A09)

1. `recordTerminalReceiptFromLifecycle` → `{kind:"no_obligation"}` (production
   ordering: the terminal lifecycle event is processed while no obligation is
   held).
2. `retainTerminalFactForLaterObligation` (`background-notify-coordinator.ts`)
   returns silently when `terminalReceipts.size >= MAX_TERMINAL_RECEIPTS` —
   primary 128 / secondary 0, so the terminal fact is LOST.
3. Obligation registered afterwards has NO receipt, so
   `pendingNonNotifyDeliveriesForOwner` skips it (`if (!receipt) continue`).
4. `settleTerminalObservation` refuses (no receipt, no `containment_failed`
   disposition).
5. Manager bounded FIFO (`MAX_TERMINAL_JOBS = 128`) evicts the heavy snapshot →
   `command_status` returns the plain `unknown_job` answer; the
   `observation_unavailable` disposition is not produced because
   `consumeTerminalReceipt` takes the `not_present` fall-through.
6. The obligation stays in `unconsumedOwnedTerminalJobIdsForOwner` permanently.

This is a defect in the DELIVERY prerequisite, not an eligible-observation
non-discharge (RED-A criterion 2 is not met), so it is preserved as a lead with
its own contract and is NOT repaired here.

## Incident correspondence (bounded)

Verified incident capacity snapshot
(`evidence-observation-capacity.jsonl`, one record, both report hashes match):
`limit 256, used 5, distinctOutstandingObligations 5, attached reservations 5,
unattached 0, notificationMarkers 0, reservedMarkers 0, heldTerminalResults 0,
nonNotifyObservations 5, primaryReceipts 128, secondaryReceipts 0, recovery
idle`. The A09 fixture reproduces that numeric shape (primary at the 128 cap,
secondary 0, obligations outstanding) but is a synthetic reconstruction of the
shape, NOT a replay of the live run. The incident's exact job identities and
per-job receipt membership are LIVE_UNOBSERVABLE from the supplied capture.
