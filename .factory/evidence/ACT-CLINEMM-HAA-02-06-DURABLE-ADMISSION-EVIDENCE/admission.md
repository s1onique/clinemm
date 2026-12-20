# ACT-CLINEMM-HAA-02-06 — Admission

## Entry identity
- Canonical checkout: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- Sanitized origin: `git@github.com:s1onique/clinemm.git` (expected s1onique/clinemm ✓)
- Branch: `main`
- ENTRY_HEAD: `83e9307b9b09c329c5e5137c8e84aae1fdc1bbdd`
- ENTRY_TREE: `295e5a8f29001055deaad2f3e8ba8c5c920f3b69`
- Tracked/staged tree: clean at entry (only the untracked ACT evidence root appeared as it was created). No active Git operation. Protected stash `stash@{0}: On main: SEP01-baseline-vscode` preserved, never popped/pruned. No fetch/reset/recreate/backfill for historical hints.
- Receipt: `raw/00-entry-custody.txt`, `raw/05-identity.txt`.

## Predecessor custody
Predecessor evidence roots HAA-02-01, 02, 03, 05 and 05-C1 located. The immediate
C1 and the admission/persistence predecessors' `SHA256SUMS` were verified
byte-for-byte: 50 files OK, 0 MISMATCH, 0 MISSING (`raw/06-predecessor-custody.log`).
Predecessor bytes were never modified. HAA-02-01/02/03/05-C1 manifests are the
source of comparison; no historical fetch was performed.

## Authorization envelope (bounded)
Authorized: read incumbent source/schema/tests; one focused deterministic
selected-route probe with disposable test storage and synthetic inert fixtures;
observe real production writer and reader via call-through where safe; reconstruct
the reader against the same isolated storage without automatic continuation; add
one narrowly scoped passing witness test; run mandatory gates; commit ACT-owned
test and evidence files separately.

Not authorized (and not performed): any production runtime/admission policy
change, new persistent ledger, schema migration, write-ahead record, retry/replay/
recovery, real shell command or external effect, live agent/provider, fault
injection, crash simulation, VSIX/release/push.

## Selected production chain (one route)
`sdk/packages/core` source-direct route (the `@cline/{agents,llms,shared}`
packages resolve to SOURCE via `sdk/packages/core/vitest.config.ts` aliases — no
compiled dist consumed):

`LocalRuntimeHost.startSession` (seeded interactive session)
→ real `FileSessionService` writer
→ real `SessionManifestStore.persistSessionMessages` (`writeFileSync`, line 249)
→ real on-disk messages file
→ FRESH `LocalRuntimeHost` (separately constructed) `readSessionMessages`
  → `readPersistedMessagesFile`

Producer handoff is NOT executed (the runtime producer cannot represent a
tool_use/tool_result without tool dispatch, which this ACT forbids). The witness
uses the incumbent `initialMessages` seed contract. Substitutions: inert
`ScriptedModel` (throws if a turn is requested; seeded interactive sessions start
without a turn), and `@cline/llms createGateway` construction stubbed (same as
HAA-02-03). No provider, no network, no tool dispatch.

## SDK-AFV
Source-direct module consumption confirmed (`raw/07-sdk-afv-source-direct.txt`);
compiled dependencies consumed: none.
`SDK_ARTIFACT_FRESHNESS=NOT_APPLICABLE_SOURCE_DIRECT`.

## Production delta
NONE. Only `sdk/packages/core/src/runtime/host/act-clinemm-haa-02-06.durable-admission-evidence.test.ts`
was added (test-only). No production source, schema or policy file was changed.
