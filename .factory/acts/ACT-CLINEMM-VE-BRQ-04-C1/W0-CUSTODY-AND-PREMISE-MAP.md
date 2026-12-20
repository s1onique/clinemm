# ACT-CLINEMM-VE-BRQ-04-C1 — W0 custody and premise/owner map

## Literal entry state (canonical checkout, `clinemm-fourth`)
    origin        = git@github.com:s1onique/clinemm.git
    branch        = main
    ENTRY_HEAD    = 0d7fc43d4b186b3d5986f7bd5c42442a6d3c9123
    ENTRY_TREE    = a7db63f9e96da8812d9744f327c8b53e8d298f43
    tracked/staged state = clean (git status --short empty) at entry and at terminal
    protected stash       = stash@{0} "On main: SEP01-baseline-vscode" (PRESERVED, untouched)
    foreign worktrees     = /private/tmp/acos-base-0f9, /private/tmp/wt-bjcc04c1 (prunable, PRESERVED)

## Ancestry vs parent (ACT-CLINEMM-VE-BRQ-04-C)
- Parent ENTRY_HEAD 5429ab90b9d8445c347562dc431af38ed49ed20d IS an ancestor of HEAD.
- Parent SUBJECT 98f5ac3f (cross-clone merge) and C3 commits cbb5106d / 041fe860 are
  NOT literal ancestors of this checkout (the cross-clone merge line is not in this
  history). C3 CONTENT is present in the working tree and was verified directly.

## C3 content presence (verified in working tree)
- `apps/vscode/src/sdk/task-work-ledger/snapshot-store.ts` allow-list is `[2, 3, 4]`.
- `apps/vscode/elm/task-work-ledger/src/Codec.elm` `decodeItemSpecs` uses
  `decodeOptionalField "items" (Decode.list decodeItemSpec)` (fail-closed, C3 R08).
- `decodeAdmittedCriterion` still refuses `baseline_relative` on the production
  initialize/breakdown ingress (C3 R08 conserved).

## Predecessor manifest custody (verified at entry)
All 12 predecessor SHA256SUMS verified ALL_OK (shasum -a 256 -c):
BRQ-01 (9), BRQ-02 (18), BRQ-02-C1 (32), BRQ-03 (11), BRQ-03-C1 (17), BRQ-04 (8),
BRQ-04-A (16), BRQ-04-B (9), BRQ-04-B-C1 (17), BRQ-04-B-C2 (22),
BRQ-04-B-C3 (13), BRQ-04-C (3). Bytes preserved.

## Frozen sources (verified unchanged at entry)
    tools/formal-verification/verification/brq02.baseline-relative-qualification.dfy  7ae0539e52e68c453c89c118adbea8c32d5bc7cb0e75687a8e0a0b616a98a1c8 (MATCH)
    tools/formal-verification/verification/brq02.execution-harness.dfy                f6b06482bf7b331bb5d90afe060776a21405a050e42f1df15c73415f6bed04a5 (MATCH)
    apps/vscode/src/sdk/task-work-ledger/baseline-relative-decision.ts                cc4496babf2824dafa4e1b2a2c53982b6b318a2f67a34cd8ba03f963d3a2367e (MATCH)
    tools/formal-verification/verification/brq02.formal-verify.ts                     d3ed6960fe0a7e69c991309487832dba78cfea97e0cb3ca00eb3396b6a721507 (MATCH)
    tools/formal-verification/verification/brq04a.correspondence.ts                   1b10d05e78976c2837000ec36de881f8bbfa3e9757ffaf08bc036198c28cac9f (MATCH)

## Seam / owner map (confirmed against actual source, not a new route map)
| Layer | Actual symbol / file |
| --- | --- |
| Pure relation | `baseline-relative-decision.ts`: `classifyBroPair`, `admitBroRelative`, `admitBroCredit`, `admitBroAbsolute`, `broRelativeCreditGuard`, `stepBroBaselineState` |
| Producer/authority | `baseline-relative-observation.ts`: `BroPairedEvidenceAuthority` (`captureObservation`, `establishBaseline`, `replaceBaseline`, `authorizeComparison`, `launchAuthorizedCandidate`, `admitPairedEvidence`) |
| Structured Bun family | `committed-subject-qualification.ts`: `runCommittedSubjectQualification` |
| Incumbent absolute binding | `obligation-verification-binding.ts`: `bindObligationVerification`, `hasObligationVerificationBindingCapability`, `resolveObligationBoundCheck` |
| Incumbent absolute settlement | `obligation-verification-settlement.ts`: `settleObligationFromExecutableEvidence`, `runBoundObligationQualification` → `coordinator.consumeVerification` |
| Serialized commit owner | `coordinator.ts`: `TaskWorkLedgerCoordinator`, `run()` / `runExclusive()` (serialized tail + optional `preCheck`), `consumeVerification(...)` |
| Activation | `activation-policy.ts`: `resolveExecutableQualificationMandate`, `resolveExecutableQualificationProfileDefault` |
| Elm barrier | `Codec.elm` `decodeAdmittedCriterion`/`decodeItemSpecs`; `Transition.elm` `criterionGuard`/`consumeVerification`; `Domain.elm` `VerificationCriterion`/`RelativeVerificationResult`/`RelativeVerificationBinding` |

## Kernel admission gap (the first concrete blocking premise)
The production kernel refuses `baseline_relative` at initialize/breakdown
(`decodeAdmittedCriterion`), so a baseline-relative obligation cannot exist in the
committed ledger through production ingress. Implementing the W1/W2 vertical slice
requires a NEW host-owned admission path (a host-only kernel operation + rebuild of
the vendor artifact + a capability-gated coordinator method + a bounded repeat-
consistency policy + an assurance mapping + an effect-time settlement adapter that
calls `admitBroRelative`/`admitBroCredit` at the coordinator serialized boundary and
emits a typed relative receipt via `consume_verification`). That implementation was
NOT delivered in this ACT (see terminal.md, D2).

## Toolchain validation actually observed
- Elm 0.19.2 present (`/run/current-system/sw/bin/elm`, sibling
  `../completion-authority/vendor/elm`); `scripts/build-elm.sh` compiled the kernel
  cleanly and rewrote the gitignored vendor artifact + provenance.
- bun 1.4.4 (~/.bun/bin), node v26 (/opt/homebrew/bin), dafny 4.11.0 present.
- Rebuilt kernel loaded through `loadTaskWorkLedgerKernel`; BRQ-04-A (9) and
  BRQ-04-B-C3 + BRQ-04-B-C2 relative suites (24) PASS.
- `git status --short` clean (no source changes committed this ACT).
