# ACT-CLINEMM-OPD-01-C9-C2-C18-PQ-QUESTION-ANSWER-OWNERSHIP-AND-EXECUTABLE-QUALIFICATION-01 — REPORT (D2 PARTIAL)

BOUNDED_PQ_DISPOSITION=D2_C9C2_C18_PQ_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED
OVERALL_P_C9C2_OPD_DISPOSITION=NOT_PROMOTED
PRODUCTION_DELTA=NONE
EXISTING_FORMAL_MODEL_DELTA=NONE
ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED
LIVE_QUALIFICATION=PENDING_OPERATOR
OPERATOR_HANDOFF=NO_OVERALL_OPD_QUALIFIED_HANDOFF

This record is a truthful partial. W0 (custody + executable route selection) and one
inherited conservation observation were actually executed in the session. W1–W4 were
NOT executed; nothing below claims otherwise. No C18 qualification-only model, harness,
comparator, witness test, mutant campaign, control campaign, replay or seal exists.

## W0 — custody (executed)

Observed on the authorized review checkout (`/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`):

- HEAD `c72af38fb594cd1de7bce010ad9182b23913f0bd`, tree `a0ada9b503d44618113c76a642a0633288dc9a6a`, branch `main`, origin `git@github.com:s1onique/clinemm.git`.
- `git status --porcelain=v1` EMPTY (clean subject). Zero stashes. Single worktree. No in-progress Git operation marker.
- History answer: the C17 final commit `c3c2aecf…` is NOT the ancestor of this subject; the disposition therefore rests on the frozen content anchors below, not on an ancestry claim.

### Frozen anchors re-verified on the actual subject (sha256)

| Path | Observed sha256 | Match |
| --- | --- | --- |
| tools/formal-verification/verification/opd01c9c2c4.p-interaction.dfy | 413dff0dd95b8d9810a0f4a0537f4f5f0f27ec67af27e6689b236215b8d3a519 | exact |
| tools/formal-verification/verification/opd01c9c2c4.p-interaction.harness.dfy | 11cfc77fa8eaf6de5a314d8ea8c3c996380486fb23e25c4aa2164dc9d27f089e | exact |
| tools/formal-verification/verification/opd01c9c2c17.p-minus-decision-terminal-successor.dfy | 73661e9ddd9eb0c515a97e0d763dd628f213967fbc84f4e06a161aac60d40b66 | exact |
| tools/formal-verification/verification/opd01c9c2c17.p-minus-decision-terminal-successor.harness.dfy | 5e9aa581e796e932e8fcf86675fdcfe9b0ede01295d57c3b35a69c05b59c725e | exact |
| tools/formal-verification/verification/opd01c9c2c17.p-minus-correspondence-comparator.ts | df03b764180504d4c9ba30b6d96da1cad09c8ae46803cfa21c3b1ac7aab20f13 | exact |
| apps/vscode/src/sdk/__tests__/opd01c9c2c16.p-minus-decision-terminal-correspondence.test.ts | a18c3d49424c2fe633ecdc5fa4da3594d6bd0c872b378f8dc9f8b67591621bf8 | exact (path corrected — see residue) |
| apps/vscode/vitest.config.opd01c9c2c16.ts | 021198cad9a185cded07ab35e0bdb4c1a4e70bfe62942aa15ef6c105c3a4d84f | exact |

C17 evidence directory `docs/acts/ACT-CLINEMM-OPD-01-C9-C2-C17-P-MINUS-DENIED-OUTCOME-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01/`
is present, unmodified, and its `SHA256SUMS` digest equals the observed manifest hash
`d2de80cb88421753b71604c2a05b1165525646a0526b3f9e2f89f0b207ced321`. Its
`evidence/c17_admission.py`, `evidence/run-c17.py` and `w3a/w3b/w3c/w3d/w3e` machinery
are available for thin C18 reuse.

### Production seam digests (committed bytes of the admitted subject)

- apps/vscode/src/sdk/SdkController.ts — `0899179355e4eeaff6ca12697ec6582ca6c0978f1e92c8443468c96ec5cc7310`
- apps/vscode/src/sdk/sdk-interaction-coordinator.ts — `1f63089ee40c622e98fd76192e133b29c277f93c913b371a6241b64bd7ce2e73`
- apps/vscode/src/sdk/sdk-followup-coordinator.ts — `7039c36aa0e1d05825e7a2f2b8a9f4171c03dfcbfb9b507246242ab2c8de163b`
- sdk/packages/core/src/extensions/tools/definitions.ts — `ef7ca530832232eca405976398d63e350dce21c32312860d4c87b9b5f00a479c`

### Source map confirmed by direct reading of the actual seams

- `sdk-interaction-coordinator.ts::handleAskQuestion` (line 1178): builds `ClineAskQuestion` + `ClineMessage`, installs `this.pendingAskResolve = resolveAnswer` (1199) BEFORE `setTurnPhase?.("awaiting_followup", askMessage.ts, "interaction-handle-ask-question")` (1215) and before `messages.appendAndEmit([askMessage], …)` (1217). The webview post is fire-and-forget with a rejection path at 1257 (`interaction-ask-question-delivery-failed`). Confirms the "resolver installed before observable ask publication" ordering.
- `sdk-interaction-coordinator.ts::resolvePendingAskQuestion` (1353): returns false when no pending slot; reads AND clears `pendingAskResolve` (1358–1359); for nonempty text emits `user_feedback` `say` message (1364–1378); commits `setTurnPhase?.("streaming", undefined, "interaction-resolve-ask-question")` (1381); without attachments calls `resolve(responseText)` and returns true (1382–1385). Confirms single consumption + streaming write distinct from the `awaiting_followup` write.
- `sdk-followup-coordinator.ts::askResponse` (115): first `interactions.resolvePendingToolApproval(...)` (123), then the bound-decision refusal for `isBoundApprovalDecisionResponse` (133), then `interactions.resolvePendingAskQuestion(prompt, images, files)` (140) whose consuming branch returns before queue/resume.
- `SdkController.ts`: the real `askQuestion` host binding is wired at 3067 and 3136 to `this.interactions.handleAskQuestion(question, options, context)`; the ordinary response entry `askResponse` is at 7003 with the stale/unbound approval-decision refusal at 7011–7015.
- Tool-finished / next-request consumer, terminal admission gate and effective settlement branch were NOT reached by an executed C18 witness — they remain unverified here.

### Toolchain observations (partial)

- `/run/current-system/sw/bin/nix`, `/run/current-system/sw/bin/dafny`, and `/Volumes/UserData/Users/chistyakov/.bun/bin/bun` exist. `node` is NOT on the bare PATH; it must be resolved inside the approved `nix develop path:./tools/formal-verification` environment. Dafny/Z3/Node versions were NOT verified in this session (no `dafny --version` / `node --version` observation was taken).

## Inherited executable route conservation actually executed

1. `apps/vscode` -> `bun x vitest run --config vitest.config.opd01c9c2c16.ts`
   EXIT=0; `Test Files 3 passed (3)`, `Tests 5 passed (5)` (C9 x3, C11 x1, C16 x1).
   Raw log: `evidence/c18-w3e-baseline-c16.log`.
2. `apps/vscode` -> `bun x vitest run src/sdk/sdk-interaction-coordinator.test.ts` (default base config)
   EXIT=1; `Tests 5 failed | 51 passed (56)`. The seven `ask_question` cases in that file PASS
   (`emits ask_question and resolves it with rendered user feedback`, three attachment-resolution
   cases, `accepts an ask_question response as soon as the ask is emitted`, two
   `settles ask_question during its state post ...` cases). The five failures are approval /
   edit-tool cases (`records the real approval row timestamp...`, `denies edit tools...`,
   `awaits onToolApprovalAsk before emitting...`, `still shows the approval ask when
   onToolApprovalAsk throws`, `CORRECTION04 ... non-command edit ...`) and are NOT adjudicated here:
   they are an unrelated pre-existing failure surface outside Pq scope and were neither
   bypassed nor repaired. Raw log: `evidence/c18-w3e-interaction.log`.

## NOT executed (mandatory C18 obligations)

- W1: no versioned C18 Pq witness test and no `vitest.config.opd01c9c2c18.ts`; no real scripted-model
  `ask_question` invocation, no pending-question hold control, no produced answer, no same-run
  independent consumer observation, no PQ_00...PQ_10 roster.
- W2: no `opd01c9c2c18.pq-question-answer-successor.dfy`, no C18 harness, no C18 comparator,
  no PQ-L1...PQ-L7 proofs, no compiled oracle, no strict GREEN comparison.
- W3a: no C18 trusted invocation / receipt / admission controls / module provenance.
- W3b: no transitive Dafny verify or audit, no assumption scan.
- W3c: no PQ-M1...PQ-M7 semantic mutants.
- W3d: no comparator/admission corruption controls.
- W3e: no fresh replay; only the inherited C16 route baseline above was executed.
- W4: no seal, no SHA256SUMS for C18 evidence, no targeted Biome / `git diff --check`, no
  repository-hygiene or extension-typecheck host gates, no source SUBJECT_HEAD qualification commit.

## NONBLOCKING_RESIDUE

- The ACT prose path for the frozen C16 witness (`apps/vscode/src/sdk/tests/...`) does not exist on the
  admitted subject; the file resolves to `apps/vscode/src/sdk/__tests__/...` and its digest matches the
  frozen anchor exactly. Documentary residue only.
- The frozen C17 evidence directory was not modified.

## EXACT_REOPEN_CONDITION

Reopen by executing, in order, with the same frozen anchors and admitted subject: (1) W1 - a thin
versioned C18 Pq witness `apps/vscode/src/sdk/__tests__/opd01c9c2c18.pq-question-answer-correspondence.test.ts`
+ `apps/vscode/vitest.config.opd01c9c2c18.ts` driving the real compiled `ask_question` tool through the
actual `SdkController` `askQuestion` binding, the real `handleAskQuestion` slot, a distinct nonempty
text `askResponse` with no approval identity, the real tool-finished event, an independent next
`AgentModelRequest` consumer and the real terminal admission gate, emitting the ordered PQ_00...PQ_10
roster; (2) W2 - the C18 successor model/harness plus PQ-L1...PQ-L7 proofs and the strict C18 comparator
over freshly emitted raw observations; (3) W3a-W3e - C14/C17-reused trusted invocation, full transitive
`dafny verify`+audit of the C18 closure, PQ-M1...PQ-M7 mutants, admission/comparator controls and a fresh
replay; (4) W4 - seal, local source commit with frozen SUBJECT_HEAD/TREE and the two host gates.
