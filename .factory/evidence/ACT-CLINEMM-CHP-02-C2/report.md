# ACT-CLINEMM-CHP-02-C2 — terminal report

ACT_ID=ACT-CLINEMM-CHP-02-C2
TERMINAL_DISPOSITION=D1 CHP02_C2_ARCHITECTURAL_COHORT_SOURCE_CLOSED (bounded to this cohort at these pins; not comprehensive parity, not live qualification)
ENTRY_HEAD=6f99a1431e72851076b008f8ab82333c95efab42
ENTRY_TREE=f017bdbfefc050df89cf786d4ee5476886bfaa61
SUBJECT_HEAD=9c5b17fa858e3f7c82b8951390ab835eb0c9c295
SUBJECT_TREE=eb0923f943c871232513e4e366b110008a3b5d0c
FINAL_HEAD=e1284f0702ccbe6a7f85f55acae9a465c3554072 (evidence-only successor for this directory) plus a later evidence-only addendum recording the post-rebase identities and refreshed gate logs
REBASE_NOTE=The two C2 commits were originally made as dd868c3438a84223ddd5fc8c367d454347b40764 (substrate) and 611612c85da0d3d7af80cc9b470b6c59d45e261f (evidence); an external `pull --rebase` inserted ACT-CLINEMM-LQA-01 df80a0049785ef2fb5c5d4d72922489242b5e181 and replayed both commits with identical trees (capabilities.json 996fbdcc…, matrix CSV 7b5436ef…) to the SHAs above. Gate logs refreshed after the rebase; both exits 0.
PRODUCTION_DELTA=none (Factory comparison catalogue + generated projections + ACT evidence only; no product source, no dependency, no upstream execution)
NO_PUSH_NO_RELEASE_NO_VSIX=true

## W0 — custody and predecessor manifests

- Branch main; remote origin git@github.com:s1onique/clinemm.git; tracked tree clean at ENTRY_HEAD; no in-progress git operation; one protected stash `stash@{0} SEP01-baseline-vscode` untouched before and after.
- Predecessor SHA256SUMS verified at their actual roots and preserved byte-identical (no file under CHP-01 / CHP-02 / CHP-02-C1 modified by this ACT):
  - `.factory/evidence/ACT-CLINEMM-CHP-01/SHA256SUMS` — all listed files OK at that root.
  - `.factory/evidence/ACT-CLINEMM-CHP-02/SHA256SUMS` — all listed files OK at that root.
  - `.factory/evidence/ACT-CLINEMM-CHP-02-C1/SHA256SUMS` — evidence files OK; the five substrate entries it records (capabilities.json + the four docs/upstream-parity projections) now differ BY DESIGN because this successor ACT corrects the claims they describe. The C1 manifest bytes are unchanged; those five digests are the C1-subject digests, not a current-state assertion.
- Baseline reconciled from canonical JSON at ENTRY_HEAD (not from prose): 95 IDs, 84 UNQUALIFIED, 7 PARTIAL_OVERLAP (incl. policy.permissions), 4 CLINEMM_ONLY. The C1 prose figure "6/5" is P2 documentary residue; not used as a promotion basis, history preserved.
- Task-listed predecessor SHAs `be67d6eb44b0758f7a8c21123e593a8286fb7665` and `9c866913487361071dce6ddaa3b49febc3389dd8` are ABSENT from the local object store (`git cat-file -t` fails). The actual local C1 subject commits are `7654669974bb76fdb3d0caa4131a5ef9dd35618a` (source/evidence subject) and `8864713f879888cd577f51a8ac90b5a965bb3be8` (SHA256SUMS subject), both ancestors of ENTRY_HEAD. Recorded as a P2 documentary discrepancy; custody unaffected.

## Pins

- clinemm-current (active comparison snapshot) `20a7e05108e92839a271618815cb31de9ea8c14a` / tree `05bc7738ff8c6b71ece1c7a8e082e0e54c1d1da9` — retained, unchanged.
- clinemm (historical) `b78983823caa3f4e56b88c8546b12292c261c82c` / tree `a6d30518e78cae3373389773d48508249c3bcab6` — conserved.
- OpenCode stable v2.6.6 `bd15a6c20e7fc1af357e209f5627f184e644c40c` / tree `2ecf21f6f88ff20ee383e342f582af77cd90c9a2` — verified by rev-parse in the preserved bare snapshot `/private/tmp/chp-opencode-stable`.
- OpenCode dev 285ae0a4… observed only, not authority, no claim.

## W1 — P0 claim-boundary corrections (verified at clinemm-current@20a7e051)

P0-A7 `cm.verification.baseline` — DOWNGRADED CLINEMM_ONLY → UNQUALIFIED; ClineMM availability REACHABLE_DEFAULT → CODE_PRESENT_UNREACHABLE.
`apps/vscode/src/sdk/task-work-ledger/baseline-relative-decision.ts` (blob c58eb6a6b7a35f9ebbdcfa18aedb3c8b14a1426f) is a PURE total relation whose own header states: NOT a verdict, NOT a host-issued capability, NOT an authenticated receipt, NOT permission to settle anything. `baseline-relative-observation.ts` (blob 9310936b…) is evidence production. In `apps/vscode/src` the only importer of the decision module is its own test (`task-work-ledger.baseline-relative-decision01.brq04a.test.ts`); observation module likewise own test only. The only non-test consumer anywhere is `tools/formal-verification/verification/brq04a.correspondence.ts` (blob 1a025234…), a correspondence harness. `activation-policy.ts` has NO baseline-relative runtime selector; `committed-subject-qualification.ts` / `obligation-verification-settlement.ts` remain the sole absolute host verdict/settlement authority. Five dimensions separated in the contract (relation calculation / observation+evidence binding / authenticated-receipt acceptance / settlement authority / activation+incumbent absolute route): first actual consumer exists only for the first two (test/correspondence), not for settlement. OpenCode side unchanged ABSENT_WITHIN_DECLARED_SCOPE (receipt negative-searches.txt Q-BASELINE-1/2).

P0-A1 `cm.completion.elm` — kept CLINEMM_ONLY, scope narrowed to COMPLETION AUTHORITY only.
`apps/vscode/src/sdk/completion-authority-elm-authority-runtime-host.ts` (blob 7baaa2ff…) is imported only by `extension.ts:59` (`dumpExtensionSideElmAuthorityCounters`) and tests — a DIAGNOSTIC counter-dump adapter; it was an ACTIVATION anchor in three rows (cm.completion.elm, cm.admission.durable, cm.continuation.cardinality) and is now STRUCTURAL in all three. Real activation: `extension.ts:856` `initializeElmAuthorityRuntime(elmAuthorityKernelPath)` in `activate()` (helper at `dogfood-diagnostic-profile.ts:2044`), armed unconditionally (the legacy CLINEMM_COMPLETION_AUTHORITY_ELM switch is removed); kernel asset `runtime-assets/completion-authority.js`. Real consumer: `sdk-session-event-coordinator.ts:2747` `checkElmCompletionAuthority`; `SdkController.ts:156` imports `completion-authority-elm-authority-runtime` (`getElmAuthorityCompletionDecision`). Claim boundary: this row is NOT Verified Execution; that is mapped separately to the new row cm.verification.verifiedexecution.

NEW ROW `cm.verification.verifiedexecution` — CLINEMM_ONLY, ClineMM REACHABLE_GATED, OpenCode ABSENT_WITHIN_DECLARED_SCOPE.
Separated from completion authority with explicit lineage (created by CHP-02-C2); binds the host-verifiable engineering qualification contract (executable evidence vs semantic attestation, authority to accept/deny completion). Negative receipt Q-VERIFIEDEXEC in negative-searches.txt.

P0-A2 `cm.continuation.cardinality` — activation corrected, diagnostic separated. Real continuation authority: Elm completion-continuation-control kernel `Policy.elm` (blob 73023ae90a…) + completion-authority `Authority.elm` (9f5d5229…), adapter `completion-continuation-control-elm.ts` (ca45fcd2…), production kernel path pinned at `extension.ts:888`; consumer `sdk-session-event-coordinator.ts`. `continuation-cardinality-authority.ts` is a DEFAULT-OFF bounded diagnostic ring — never decides.

P0-A9 `cm.admission.durable` — activation corrected, scope narrowed. `durable-job-lifecycle-store.ts` (9643b75d…), Elm `background-notify-authority/src/Policy.elm` (c0f50d0a…), `background-notify-coordinator.ts:4753-4760` `settleDurableReceipt`, `SdkController.ts:2544-2563` (store deliberately UNBOUND in production per DJO-01; containment guard and incumbent host paths never consult it). Durable store record ≠ admission receipt ≠ reconciled outcome.

P0-A11 `context.compaction.objective` — kept PARTIAL_OVERLAP; shadow reclassified STRUCTURAL (not POLICY_DECISION).
`hep-compaction-shadow.ts` (76424291…) is DEFAULT-OFF, observational, "NEVER decides anything", armed only by CLINEMM_EXPERIMENTAL_HEP_SHADOW=1. Required-fact availability at the eventual consumer is UNKNOWN (no consumer witness at this pin); C1 card statement removed. Dafny `cfp02.compaction-fact-conservation.dfy` (b647e1d5…) remains FORMAL_MODEL only — no runtime-enforcement efficacy claim. OpenCode session compaction/context compared on the same dimensions (Part COMPACTION anchors).

## W2 — A6 and A10

A6 `cm.sdk.freshness` — UNQUALIFIED → PARTIAL_OVERLAP (both sides REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH).
- ClineMM: `factory/scripts/sdk-artifact-freshness.ts` (blob 40c2b5f06e7458433808fc3ce0e381e723078f83) owns the single supported route profile and produces a fresh-only rebuild + source-input/output identity receipt; `factory/scripts/run-sdk-qualified-witness.ts` (blob a9807a795dbeeab4695a04bb63e5d09540078740) re-verifies that receipt AFTER the witness and refuses stale/unbound artifacts. Explicit FACTORY qualification path, not a product runtime gate; raw vitest is not the qualified entrypoint; source-defined only, NOT executed in this ACT.
- OpenCode: `turbo.json` (blob ba7104156bb168bd471ac4377e0fefdcf6cb3be4) hashes transitive workspace deps (`transit`) + `globalDependencies`; `.github/workflows/check-test.yml` (blob f714eb076fefbcd4552e49bcc5dd25d69cd2af98) selects affected tests by SCM diff (TURBO_SCM_BASE/HEAD) and runs a compiled-build job. No receipt-bound qualification-witness analog in that perimeter.
- Verdict PARTIAL_OVERLAP (cache invalidation vs qualification-evidence identity). Reopen: CHP-03 stale-artifact refusal witness.

A10 `tool.edit` — UNQUALIFIED → PARTIAL_OVERLAP (both sides REACHABLE_DEFAULT / STATIC_PRODUCTION_PATH).
- ClineMM `sdk/packages/core/src/extensions/tools/executors/editor.ts` (blob 53f60ff57342f8458a85a824d3bdf603b0df50c1) + `source-revision.ts` (blob 98019985d29d07f2cbfb82bedbea30335149c391): create/replace/insert; exact old_text via `countOccurrences` (0→text_not_found, >1→multiple_matches; no replace-all, no fuzzy); OPTIONAL identity-bound `expected_revision` verified against actual bytes before write (revision_mismatch/invalid_assertion/unsupported_scope) only for ordinary replace on existing lossless-UTF-8 regular file; without it the legacy route has no precondition; write is `fs.writeFile` (no atomicity/rollback).
- OpenCode `packages/core/src/tool/plugin/edit.ts` (blob 390acaeef506e9bdb76ae36665ee25aac3a5387c), registered via `packages/core/src/plugin/internal.ts:248` (blob e044377565d1567e2a556a14c0d693607c24be1a): exact match then documented normalized fallback; unique match unless `replaceAll`; NO revision/hash precondition; per-path `fileMutation.withLock`.
- Verdict PARTIAL_OVERLAP — neither gives universal preimage protection. Reopen: CHP-03 stale-observation witness.

## W3 — scoped absence receipts and cohort conservation

- A4 `cm.verification.formal`: CLINEMM_ONLY retained; ClineMM availability REACHABLE_DEFAULT → REACHABLE_GATED; receipts Q-FORMAL-1 (0 files whole tree) + Q-FORMAL-2 (1 ai-rs recording fixture).
- A5 `cm.qualification.cq`: CLINEMM_ONLY → PARTIAL_OVERLAP (C1 negative perimeter was runtime-only; turbo/check-test is a genuine developer/CI counterpart); ClineMM → REACHABLE_GATED.
- A3 `cm.verification.twl`: → REACHABLE_GATED; default grant only MiniMax-M3.1-Flash; dogfood feature EXPLICIT_OPT_IN.
- A12 `cm.resource.admission`: clarified DEFAULT_MAX_LOGICAL_REQUESTS=512 at host boundary; AER-02 grant grants nothing without operator limits; comparison unchanged.
- Receipts in `negative-searches.txt` (pinned OpenCode queries; perimeter packages+sdks+script+.github = 14047 files; packages/core/src/session = 75 files).
- Conservation: 95 baseline IDs preserved + 1 new (cm.verification.verifiedexecution); 0 deleted/split/merged. Counts: baseline 95 {84/7/4} → successor 96 {83/10/3} (claim-correspondence.md).

## W4 — validation, renders, gates

- `bun test factory/scripts/harness-parity/` → 36 pass / 0 fail (tests.txt).
- `bun factory/scripts/harness-parity/validate.ts` → PASS, capabilities 96, coverageRows 22, failureCount 0 (validation-pass.txt).
- Render determinism: render-matrix.ts run twice, byte-identical (render-hashes-run1.txt = run2, render-determinism.txt):
  - capabilities.json 996fbdcc6d48a42af074efee511379c7e30dc4f76acbb641f62c77a8f18e7615
  - chp-capability-matrix.csv 7b5436efea8304930c6ccbb404b8ff7dee492d6ec284a65ba27e2459f45285c9
  - chp-capability-matrix.md 726dbacf39be9db12d4546ae2442741fb7fecc0209575e59c295c9cbf55cd270
  - chp-decision-summary.md f3a4590ce386b01d11e6fe87c1cf14c891c0072201d9db31edfa52b55e7f4fee
  - chp-claim-cards.md 845a8192125df86c2f90a24bc32923648c0a4bcae17baff11f58bc87c1392fdf
- Mandatory host gates against committed SUBJECT_HEAD (clean tracked tree):
  - `bun run verify:repository-hygiene` → exit 0: "repository-root hygiene gate PASS: 22392 tracked paths, 0 ephemeral root fixtures" (gate-repository-hygiene.log).
  - `cd apps/vscode && bun run check-types` → exit 0 (protos + tsc --noEmit + compat + webview) (gate-extension-typecheck.log).

## Qualified operator answer boundary

Architecture-level differences are source-qualified at these two pins: ClineMM has host-owned completion/qualification authorities with an executable Elm kernel, a formal verification gate and an evidence-freshness substrate (Factory scope). OpenCode strengths recorded: composable declarative permission policy, SCM-affected build/test selection, turbo transitive cache invalidation, and a locked, ambiguity-rejecting editor. No superiority, speed or cost claim; executable witnesses are CHP-03. A record marked UNQUALIFIED is a documented evidence gap, not an absence claim.

## Unresolved dimensions and exact reopen

- A11 required-fact availability at the eventual context consumer — UNKNOWN at this pin (no consumer witness). Reopen: production witness of a required fact surviving compaction into the consumer.
- A6 qualification gate — source-defined only, not executed in this ACT. Reopen: CHP-03 stale-artifact refusal witness.
- A10 — static source only. Reopen: stale-observation edit witness.
- Predecessor SHA discrepancy (`be67d6eb…`, `9c866913…` absent locally) — P2 documentary; recorded.

## Next ACT admission

CHP-02 functional cohorts continue on the existing canonical substrate (both directions, incl. OpenCode-only); CHP-03 executable comparisons admitted selectively once static contract and route are established; pin refresh belongs to the maintenance ACT.

## Evidence manifest

This directory: report.md, tests.txt, validation-pass.txt, negative-searches.txt, source-excerpts.txt, claim-correspondence.md, render-hashes-run1.txt, render-hashes-run2.txt, render-determinism.txt, gate-repository-hygiene.log, gate-extension-typecheck.log, SHA256SUMS.
