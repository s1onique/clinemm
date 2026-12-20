# ACT-CLINEMM-HAA-02-07 — Admission

## Entry identity
- Canonical checkout: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`
- Sanitized origin: `git@github.com:s1onique/clinemm.git` (expected `s1onique/clinemm` ✓)
- Branch: `main`
- ENTRY_HEAD: `3c4a4124b16817e3717aad8bb25703fb7d6b4825`
- ENTRY_TREE: `b10ccf652e3c3a1f19058d57caa0cc64a8a88ed2`
- Tracked/staged tree: clean at entry. No active Git operation. No stashes present. One worktree.
- Receipt: `raw/00-entry-custody.txt`.

## Predecessor custody
Immediate predecessor HAA-02-06 (`D2 HAA02_06_ADMISSION_EVIDENCE_GAP_LOCALIZED`) and the
relevant HAA-01-C2, HAA-02-01, HAA-02-02, HAA-02-03, HAA-02-05-C1 evidence roots were located
and their `SHA256SUMS` verified byte-for-byte: 67 files OK, 0 MISMATCH, 0 MISSING
(`raw/06-predecessor-custody.log`). Frozen roots were never modified. No fetch, reset,
recreate or backfill was performed for the historical identities.

HAA-02-06 stays closed at D2. Its readback evidence is not relitigated and the qualified
presentation slice (HAA-02-05-C1) is untouched. This ACT is a causal discriminator, not a
production repair.

## Authorization envelope (bounded)
Authorized and performed: source inspection; one minimal test-only witness suite; observation
of the real selected admission decision and the normal persistence/readback path; deterministic
synchronization through incumbent test facilities (deferred barrier + progressive pending-owner
wait); fresh reader construction; reads of isolated test-owned persisted artifacts; ordinary
fixture cleanup; one bounded test correction (typecheck fix); focused incumbent regression
suites; host-verifiable gates; separate subject and evidence commits.

Not authorized (and NOT performed): real shell commands, filesystem/network/MCP/provider
activity by a model or tool callback, credentials, background jobs with external effects, real
user session data, any bypass or weakening of approval/admission enforcement, replacement of
the admission predicate, process-global policy changes, fallback to a real executor, new
production hooks/diagnostics/ledger/schema/persistence/authority/policy/UI, replay/retry/
continuation/recovery/cancellation/crash injection or task resumption, live extension/provider
tests, packaging, VSIX, release or push, forced persistence or hand-written admission records.

## Selected production route (ONE route)
`apps/vscode` Vitest base route (`apps/vscode/vitest.config.ts`):

`ScriptedModel` (fixed steps; no provider/gateway)
→ REAL `AgentRuntime.executeToolCalls` / `executePreparedTool`
  (`sdk/packages/agents/src/agent-runtime.ts`: approval decision in `prepareToolExecution`
   :13383-13397; last-synchronous admission revalidation :13728; `toolExecutionInvoked`
   :13633/:13754; result formation :13968)
→ REAL `SdkInteractionCoordinator.handleRequestToolApproval`
  + REAL host authority closures (`buildSdkControllerResolveHostAuthorization`
  / `buildSdkControllerEvaluateCommandToolApproval`) + REAL webview response ingress
  (`core/controller/task/askResponse`)
→ REAL runtime `assistant-message` event (`recordAssistantMessage` :8951-8968)
  → the incumbent host persistence trigger guard (`local-runtime-host.ts:2114-2126`:
    `if (event.type !== "assistant-message") return;` → `persistSessionMessages`)
→ REAL writer `FileSessionService.persistSessionMessages`
  → `SessionManifestStore.persistSessionMessages` (`writeFileSync`)
→ REAL fresh reader: separately constructed `LocalRuntimeHost` over the SAME isolated
  storage → `readSessionMessages` → `readPersistedMessagesFile`

## Fixture eligibility (mandatory; confirmed)
- **Effect-free executor**: the executor handed to the REAL `createShellTool` is a `vi.fn`
  pure in-memory callback. It records its entry and returns the literal `out:<input>`; it
  spawns nothing, touches no filesystem/network/process and returns no session data. It
  cannot resolve to a real executor (`R0` asserts this structurally).
- **Inert provider**: `ScriptedModel` with fixed steps; zero model requests recorded at R0.
- **Test-owned storage**: one disposable `mkdtempSync` directory per history outside the
  repository; `FileSessionService(sessionsDir)` + fresh `LocalRuntimeHost` reader; ordinary
  `rmSync` cleanup in `finally`.
- **No real session**: synthetic occurrence identities, synthetic prompt, synthetic system
  prompt; no ambient user state; no host session is resumed or driven.

## Substitutions (declared)
1. OS command executor → pure in-memory counting callback.
2. Model transport → `ScriptedModel`.
3. Persistence trigger wiring → the runtime's own `hooks.onEvent` invokes the REAL writer under
   the INCUMBENT host guard (assistant-message only). Only the trigger wiring is reproduced;
   the writer, the storage and the reader are real.

## SDK artifact route (SDK-AFV)
The base route consumes compiled `@cline/shared`, `@cline/llms` and `@cline/agents` dist;
`@cline/core` resolves to the source stub which re-exports the real `createShellTool` from
`sdk/packages/core/src/extensions/tools/definitions`. The witness was therefore executed
through the canonical launcher
`bun run verify:sdk-qualified-witness -- --test <witness> --expect-passed 4`:
`qualified=true`, `outcome=FRESH_AFTER_REBUILD`, receipt digest
`e711582e3f324e690f90df6b105ad554c7e5ea66203ad39ed522ce0d15deb344`, post-run digest
identical, `postRunReverificationMismatch=null` (`raw/07-sdk-afv-qualified-witness.txt`).

## Production delta
**NONE.** The only added file is the ACT-owned test
`apps/vscode/src/sdk/__tests__/act-clinemm-haa-02-07.runtime-admission-evidence-correspondence.host.test.ts`.
No production source, schema, policy, UI or authority file was modified.
