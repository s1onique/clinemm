# ACT-CLINEMM-OPD-01-C9-C2-C4-P-INTERACTION-OWNERSHIP-EXECUTABLE-FORMAL-CLOSURE-01

**BOUNDED_P_DISPOSITION = D2 (partial; exact reopen required).**
**PRODUCTION_DELTA = NONE.**
**OVERALL_C9C2_AND_OPD_DISPOSITION = NOT_PROMOTED.**
**ARTIFACT_QUALIFICATION = NOT_EXECUTED_OPERATOR_OWNED.**
**LIVE_QUALIFICATION = PENDING_OPERATOR.**

## W0 — custody (established)

* Integrated checkout `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`.
* HEAD `de83db8f1619adadd10144f95648852e0193eeba`, tree
  `1bf3984103dc0bee05bb4f043dff91ce1c2148d8` — matches preparation exactly.
* `git status --short` empty; no stash; single worktree on `main`; no
  merge/rebase/cherry-pick/bisect operation state.
* C3 frozen evidence directory manifest `SHA256SUMS` =
  `207b850f2fe35943a8a0bd8acec22c23db854a579ac607c67fbb8fe8ac958207`
  (24 entries, `sha256sum -c` OK for all 24).
* All 10 frozen preparation anchors verified byte-exact (receipt-admission,
  receipt-admission-controls, rh-receipt-runner, SdkController,
  sdk-followup-coordinator, sdk-interaction-coordinator,
  approval-request-identity, sdk-session-event-coordinator, c2.rh-resume,
  c1c10.composed-owner-lifecycle).

## W1 — first compile-and-compare milestone (achieved)

* **Qualification-only model** `tools/formal-verification/verification/opd01c9c2c4.p-interaction.dfy`:
  a bounded decision/observation relation composed over the FROZEN C10
  composed-owner lifecycle (`include "opd01c9c1c10.composed-owner-lifecycle.dfy"`,
  never edited). Source-mapped premises S1 (Controller entry bound-decision
  guard), S2 (`performCanonicalTurnStart` streaming write, writer
  `controller-ask-response`), S3 (`SdkFollowupCoordinator.askResponse` ordered
  resolution), S4 (pure `hasMatchingPendingToolApproval` observation).
  Approval-request identity (`approvalSlot`) and the runtime accepted-owner
  occurrence (`comp.base.owner/generation/displaced`) are distinct identities.
* **Harness** `opd01c9c2c4.p-interaction.harness.dfy`: 7 P cases as 19 frozen row
  IDs; `EmitRow` prints `ID|k=v|...` in the frozen order; `Main` emits expected
  rows by EXECUTING the verified model (no hand-written outcome table).
* Dafny 4.11.0 (Z3 4.16.0) in `nix develop path:./tools/formal-verification`:
  `dafny verify` → **21 verified, 0 errors**.
* `dafny build --target:js` (requires `NODE_PATH=<repo>/tools/formal-verification/node_modules`
  for `bignumber.js`) → oracle.js; executed under the pinned node v22.22.3 →
  19 raw expected rows.
* **Real-seam witness** `apps/vscode/src/sdk/__tests__/opd01c9c2c4.p-interaction-correspondence.test.ts`
  drives the ACTUAL `SdkController.prototype.askResponse` (real
  `performCanonicalTurnStart`, real `writerIdentity`) bound to the incumbent
  `aa01-c3-c3-c2-host-response-seam.ts` fixture (real SdkInteractionCoordinator,
  TaskProxy, SdkFollowupCoordinator, TurnStateTracker, MessageIdMinter,
  AgentRuntime with counted executor). PASSES and emits raw observed rows.

### First executed comparison (GREEN, P+)

| field | expected (compiled oracle) | observed (real seam) |
| --- | --- | --- |
| P_PLUS_00 phase | awaiting_approval | awaiting_approval |
| P_PLUS_00 writer | unknown-legacy-writer | unknown-legacy-writer |
| P_PLUS_00 execPos | 0 | 0 |
| P_PLUS_00 dispatch | 0 | 0 |
| P_PLUS_00 aSlotPresent | true | true |
| P_PLUS_01 phase | streaming | streaming |
| P_PLUS_01 writer | interaction-resolve-tool-approval-yes-no | interaction-resolve-tool-approval-yes-no |
| P_PLUS_01 execPos | 1 | 1 |
| P_PLUS_01 dispatch | 0 | 0 |
| P_PLUS_01 aSlotPresent | false | false |

Two qualification-premise corrections were made from source evidence, with the
identical trace re-run: (a) the approval-ASK publication writer is the legacy
alias `unknown-legacy-writer`; (b) the P+ settlement boundary is read after the
runtime continuation from the authoritative `TurnStateTracker` snapshot.

## NOT ACHIEVED (exact unmet predicates — reopen conditions)

1. **W2 roster incomplete.** Only P+ is executed and compared. P-, Pq, Ps-live,
   Ps-none, Ps-question, Pm are modelled and emitted by the compiled oracle but
   have NO real-seam witness rows yet.
2. **W3 receipt adapter not implemented.** No pre-admission-order control
   (comparator non-invocation), no actual compiled `@cline/core` executable-core
   identity roster, no fresh per-run scratch provenance / outer-nix / inner
   Dafny-and-Node exit verification, no source-subject binding.
3. **W4 not executed.** No `dafny audit`; no semantic model/transition mutants;
   no comparator/admission controls (wrong field, duplicate row/field, missing/
   extra/order/type/enum/zero, malformed, stale subject/hash, failed outer
   process with stale artifact); no exact baseline restore; no fresh replay; no
   unfiltered R/H regression run.
4. **W5 not executed.** No SHA256SUMS manifest for this ACT; no host-verified
   `repository-hygiene` / `extension-typecheck` receipts on the final committed
   subject.

Overall C9-C2 / OPD is NOT promoted by this partial result. No claim of live
qualification is made.
