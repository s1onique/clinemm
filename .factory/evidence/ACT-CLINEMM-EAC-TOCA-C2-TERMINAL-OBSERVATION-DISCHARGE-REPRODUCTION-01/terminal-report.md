# ACT-CLINEMM-EAC-TOCA-C2-TERMINAL-OBSERVATION-DISCHARGE-REPRODUCTION-01

TERMINAL REPORT — Branch A reproduction only.

## Identities

- ENTRY_HEAD = SUBJECT_HEAD = `35db068b3e6918198c52b99a9eb48abc8e2c458c`
  (C1_EVIDENCE_HEAD), tree `f10b18c56c2a4bbfcd535200005289824974e265`.
- FINAL_HEAD = closure commit of this report (explicit, not predicted; see
  `SHA-256SUMS` and the delivered git log). Only evidence and the new C2
  witness test are added; no production semantic change.
- ACCEPTED_B_REPAIR_HEAD = `b77ee9424a71a1e0e6f999a2353f10da6b5db6c9`, tree
  `569ac9bd6845b52501559611ff83601edbf7b698` — IS an ancestor of the subject
  (`git merge-base --is-ancestor` exit 0). `git diff --stat b77ee942..HEAD`
  lists ONLY two C1 evidence files (`terminal-report.md`, `SHA-256SUMS`), so
  production source and tests at the subject are byte-identical to the
  accepted B repair state. B repair conserved unchanged.
- INCIDENT_SOURCE_HEAD `0b8e1670b95ab1e25cf70c67865271253244c0a7` — still not
  present in the checked repository (C1 reported the same). Historical source
  availability: UNAVAILABLE; not treated as proof of non-ancestry.
- Protected stash `2419b000f533af247bce3477bbfa29118e96eb35`
  (SEP01-baseline-vscode) intact; no stash mutation. Worktree clean at
  admission.
- Incident ZIPs verified by SHA-256: `mxrelx8j` =
  `d05c23ba…e837b1`, `mxren8wb` = `bda73714…451e44d` (match the ACT table).

## Source and test delta

- Production source: NONE.
- Test delta: new file
  `apps/vscode/src/sdk/__tests__/terminal-observation-discharge-c2.probe.test.ts`
  (7 tests, all GREEN). No existing test or production file modified.
- No temporary production instrumentation was added; nothing to remove. The
  probe test is the retained, passing reproduction witness.

## Baseline HBOP/CTQC classification (W1a)

Command: `apps/vscode` → `./node_modules/.bin/vitest run --config vitest.config.ts
src/sdk/__tests__/host-blocked-outcome-publication01.hbop01.test.ts
src/sdk/__tests__/completion-terminal-queue-convergence01.ctqc01.test.ts`
Exit 1; 9 failed / 8 passed (17). Failing names: HBOP-01, HBOP-02, HBOP-10,
HBOP-11, HBOP-20, HBOP-30, HBOP-31, HBOP-60, CTQC-05 — identical to C1's
reported baseline. Classification: **not RED-A**. None of the nine reaches the
terminal-observation receipt/delivery/discharge seam; they assert
completion-continuation stalled-outcome publication (`sendLog.length`,
blocked-outcome counters, top-level hold) and one recovery-path assertion.
Not repaired. Log: `receipt-baseline-hbop-ctqc.log`.

## A01–A09 status (this ACT)

Full per-arm record: `experiment-matrix.md`.

- A01 — executed / PASS (green control; foreign-owner negative control does not
  discharge). Real `CommandJobManager` subprocess, real
  `recordNonNotifyTerminalObservation`, real
  `recordTerminalReceiptFromLifecycle`, real `createCommandStatusTool`
  (`deferCanonicalObservationSettlement: true`), real
  `commitDeferredCanonicalObservations`.
- A04 (L-1 / L / fact-before-obligation / below-cap control) — executed / PASS.
  No RED: the secondary store preserves discharge at cap, and the canonical
  observation path still discharges a receipt-less obligation while the
  registry snapshot survives.
- A09 (incident shape: cap + fact-before-obligation + registry eviction) —
  executed / **DEFECT, upstream delivery, not RED-A**. Preserved as a lead.
- A04-drop-unbacked — executed / DEFECT (retention refuses reclaimable slots).
- A02, A03, A05, A06, A07, A08 — NOT EXECUTED (bounded stop after the first
  incident-relevant discriminator).

## First authoritative divergence / outcome

The first true non-discharge boundary found is at the **delivery prerequisite**,
not at eligible-observation discharge:

1. terminal fact arrives with no obligation held → `no_obligation`;
2. `retainTerminalFactForLaterObligation` refuses because
   `terminalReceipts.size >= MAX_TERMINAL_RECEIPTS` (128) — and does not
   attempt `reclaimRetainedUnbackedFact`, so it also refuses when all 128 slots
   are UNBACKED (A04-drop-unbacked);
3. the later-registered non-notify obligation has no receipt →
   `pendingNonNotifyDeliveriesForOwner` skips it; `settleTerminalObservation`
   refuses;
4. once the manager bounded terminal registry (`MAX_TERMINAL_JOBS = 128`)
   evicts the snapshot, `command_status` falls through to `unknown_job`
   (not `observation_unavailable`), the deferred commit settles 0, and the
   identity stays in `unconsumedOwnedTerminalJobIdsForOwner`.

RED-A criterion 2 fails (the observation is not eligible: no terminal fact was
retained), so no RED-A is claimed. Terminal disposition:
**D2_C2_RED_A_NOT_REPRODUCED** for Branch A eligibility, with the delivery-side
defect and its discriminator recorded as a preserved lead.

## Minimal next action

Bounded repair ACT (separate, not authorized here): make
`retainTerminalFactForLaterObligation` apply the same
`reclaimRetainedUnbackedFact` policy the obligation-backed
`recordTerminalReceipt` path already applies (A04-drop-unbacked is the
discriminator), and verify the `observation_unavailable` disposition is
reachable for a receipt-less outstanding obligation after registry eviction.
Then run the unexecuted arms A02/A03/A05/A06/A07/A08.

## Parent outstanding obligations (deferred, not waived)

Parent Q01–Q22, FQ01–FQ08, CP01–CP10, canonical VTK exact-subject
qualification, B mandatory-generation contract and actual asynchronous caller
correspondence, Retry admission qualification, operator dogfood and live
validation remain pending. Parent EAC_AUTHORITY_COMPOSITION_PARTIAL stands;
LIVE_QUALIFICATION = OPERATOR_PENDING. No joint D1. No release authorization.
No VSIX packaging/install/GUI action.
