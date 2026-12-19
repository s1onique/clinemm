# ACT-CLINEMM-HAA-03-04 — Composed Revision Authority Correspondence

Terminal disposition: **D1 HAA03_04_COMPOSED_REVISION_AUTHORITY_SOURCE_QUALIFIED**.

ENTRY_HEAD `4b9e13cdf452f558fface4b1a019a9e8c5e159c1` /
ENTRY_TREE `a858de561caeef0cc0516706a5bb204bab9b8c5b`; origin
`git@github.com:s1onique/clinemm.git`; branch `main`.
SUBJECT_HEAD `190ff4f808305cbf628d5f04b45db1742bab9f5d` /
SUBJECT_TREE `52a5c1ca040d5fa5cb715dfc5fcaac7467bd5f80`
(`ACT-CLINEMM-HAA-03-04: close revision integration integrity and qualify composed authority`).

## 1. What was established

The parent ACT (HAA-03-03) left the model-visible consumer delivery and the
occurrence-bound approval composition **SOURCE_MAPPED_ONLY**. This ACT closes
the three reviewed P1 items and executes the real producer → consumer →
approval → dispatch → guarded edit → result chain once, on a disposable local
fixture.

- **F1 — lossless encoding scope.** One declared policy: strict UTF-8
  (`utf-8`/`utf8`). The producer (`createFileReadExecutor`) validates the SAME
  streamed chunks with a fatal `TextDecoder` (finalized at the end of the
  observation) and mints the assertion ONLY when the observation is complete,
  the configured encoding is inside policy, and the decoding is lossless. The
  guard (`createEditorExecutor` → `replaceInFile`) independently refuses an
  unsupported configuration or a source with no lossless UTF-8 interpretation
  (`revision_unsupported_scope`) BEFORE planning or writing. Legacy replacement
  (no `expected_revision`) is unchanged. No second read, no buffering.
- **F2 — actual consumer delivery.** The real carrier was probed: through
  `read_files` → `MessageBuilder.buildForApi` → `messagesToAgentMessages` →
  `agentMessagesToMessages` (`toProviderVisibleMessages`) →
  `formatMessagesForAiSdk`, the assertion IS preserved in the serialized
  provider-facing body for an eligible complete read and is absent for an
  unqualified read. Two REAL shaping leaks were found and corrected in
  `MessageBuilder`: budget truncation and the stale-read (`outdated`) rewrite
  kept `sourceRevision` on a result whose content they had removed. Both now
  drop it.
- **F3 — refusal guidance / authority conservation.** Refusal messages no longer
  suggest omitting `expected_revision` as a recovery action; they require fresh
  supported observation / resolution or an independently intentional operation
  decision. `expected_revision` stays optional (legacy omission preserved) and
  the incumbent HAA-01 occurrence-bound approval authority is unchanged: an
  approval decision still governs dispatch, and a decline still prevents it.

## 2. The one composed route executed

`read_files` (real tool + real read executor)
→ real `ToolOperationResult.sourceRevision` on the runtime tool result
→ real `AgentRuntime` model request (the scripted transport LOOKS the
  assertion up in the delivered request — never a test-local variable)
→ ordinary `editor` tool call carrying the DELIVERED revision
→ real `createEditorTool` schema validation + real `SdkInteractionCoordinator`
  occurrence-bound ASK
→ own YES/NO through the real webview response ingress
→ effective argument observed at the real executor boundary → real guarded
  `createEditorExecutor` replacement
→ fixture read back from disk + occurrence-bound tool result.

Controlled substitutions: scripted model transport (`ScriptedModel`, inert);
fixture `this` + inert StateManager reader owned by the incumbent host seam;
the human click replaced by a canonical `AskResponseRequest` through the real
ingress. No provider call, no network.

## 3. Residual scope / non-guarantees

- External-writer atomicity, model attention, persistent occurrence identity,
  durable effect transactions, ALS spans, compaction/resume provenance, live
  qualification, formal verification, VSIX, push: **NOT ESTABLISHED /
  NOT EXECUTED / NOT PERFORMED**.
- No global strict mode: requiring revision-aware editing by default is a
  separate operator decision.
- The fixture-scoped qualification applies to ONE selected local route; other
  providers/writers are untouched.

## 4. Evidence index

- `admission.json` — entry/root/origin/HEAD/TREE, parent custody, selected
  source/test context, changed blob identities.
- `integration-contract.md` — implemented corrections, encoding/revision
  policy, real producer/consumer/approval/dispatch map, non-guarantees.
- `witness-matrix.json` — CA01–CA08 with route, identities, observations,
  grades, substitutions, execution status.
- `artifact-freshness.md` — runner resolution, loaded source/artifact closure,
  AFV receipt at SUBJECT_HEAD.
- `qualification.json` — disposition, subject, executed gates, claim scope,
  limitations.
- `raw/` — sanitized receipts (identity/hygiene, act-owned tests, incumbent
  core tests, composed witness, extension typecheck, coordinator, AFV).
- `SHA256SUMS` — every regular file in this root except itself, sorted,
  relative paths.
