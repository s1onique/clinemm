# 01 — W0 recon + baseline, W1 identity-encoding correction

## W0 disposition — IMPLEMENT_MINIMAL

* No prior native model-facing single-document formatter tool existed at ENTRY
  (`git grep` over `apps/vscode/src/sdk` and `apps/vscode/src/hosts` for
  `format_document` / `executeFormatDocumentProvider` / `formatDocument` at `HEAD`
  returned nothing). The proposal command `vscode.executeFormatDocumentProvider`
  was not wired anywhere in the extension source.
* The guarded conditional-mutation seams (`applyRevisionConditionalVscodeEdit`,
  `RevisionConditionalOperationRegistry`, `planIdentityKey`,
  `validateRevisionConditionalProposal`, `isOrdinaryOpenWorkspaceDocument`,
  `documentIncarnationOf`) were present and reusable.
* Disposition: **IMPLEMENT_MINIMAL** — add the smallest native proposal adapter
  (pure admission/terminal relation + a dedicated VS Code host bridge) and ONE
  route (`format_document`) over the already-qualified conditional mutation/authority
  seam. No shell/disk fallback, no new grants.
* Native provider selection is host-owned: `vscode.commands.executeCommand(
  "vscode.executeFormatDocumentProvider", uri, { tabSize: 2, insertSpaces: true })`.
  Which concrete provider answered is **UNKNOWN** through the public API (recorded
  honestly, not invented). Actual provider availability in future operator dogfood
  is UNKNOWN (not a source-closure failure).

## W0 baseline RED (structural) + positive control

* Structural RED: no native formatter route existed at ENTRY (above). No invented-API
  RED is fabricated.
* Positive control: the delivered registered route admits a benign open document through
  the real `decideNativeFormatterAdmission` → guarded adapter composition (W5 focused
  suite: `format_document` end-to-end admitted effect).

## W1 — Identity encoding RED → GREEN (P0)

Prior review counterexample replicated through the real production `planIdentityKey`:

* **RED (pre-fix, UTF-8)**: two bounded plans, same operation id/baseline/ranges,
  replacement code units U+D800 vs U+D801, hashed to the SAME digest (UTF-8 transcoding
  replaces each unpaired surrogate with U+FFFD — encoding non-injectivity, not a SHA-256
  collision). Isolated reproduction preserved in `w4/nc1-encoding-utf8.mutant.ts`
  (`NC1_DEFECT_REPRODUCED`, exit 1).
* **GREEN (post-fix, UTF-16LE, domain `sdt02c2.plan.v2`)** — `w1/identity-green-probe.log`:
  - `keyA(U+D800) = 3945f5053f83e0d0cc793f5092afe6061a4e9963c202bbb02aa6a78ed7a42c48`
  - `keyB(U+D801) = 53521c467a2f27d2924b9d144f8fa4a1b781f375d2ffa5a4d2be4947428019b9`
  - `COLLISION_UNPAIRED_SURROGATE=false`, astral pair distinct, same-plan same-key `true`.
* Correction (`revision-conditional-editor-mutation.ts`):
  - domain bumped `sdt02c1c2.plan.v1` → `sdt02c2.plan.v2` (old lossy domain can never be
    confused with the new one);
  - digest input `Buffer.from(canonical, "utf16le")` — exact UTF-16 code-unit encoding;
  - shape validation: non-integer coordinate / non-string `newText` → `bounded:false`
    (fail closed, no lossy digest admitted).
  - COLLISION ASSUMPTION retained and declared: SHA-256 collision-resistance is assumed
    (bounded registry retention only); no cryptographic injectivity is claimed from Dafny.

## W1 — Immutable operation envelope conservation

`freezeRevisionConditionalEnvelope(proposal)` copies trusted `operationId`,
`documentUri`, `documentIncarnation`, `expectedVersion` and the frozen plan into a NEW
object detached from the caller BEFORE any `await`. `applyRevisionConditionalEdit` was
wired to freeze `rawProposal` first, so every post-await registry completion and result
field refers to the captured identity, never a mutable caller object. Demonstrated through
the actual entrypoint (mutable-borrow conservation witness in the focused suite).

## GREEN criterion met

Same plan replays the same operation; a distinct plan (including the surrogate
discriminator) conflicts/rejected with no second dispatch; normal Unicode/astral, differing
range/ordering/text and boundary tests pass (57/57 focused suite).
