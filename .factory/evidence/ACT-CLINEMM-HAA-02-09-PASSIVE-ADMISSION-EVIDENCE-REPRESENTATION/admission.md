# ACT-CLINEMM-HAA-02-09 — Admission and custody

## Identities

| Field | Value |
| --- | --- |
| ACT_ID | ACT-CLINEMM-HAA-02-09 |
| Title | Passive Admission Evidence Representation |
| Epic | HAA-02 — Durable admission and effect recovery |
| Predecessor | ACT-CLINEMM-HAA-02-08, D1 HAA02_08_ADMISSION_EVIDENCE_CONTRACT_QUALIFIED (accepted closed) |
| Repository | /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review |
| Origin | git@github.com:s1onique/clinemm.git (sanitized, expected) |
| Branch | main |
| ENTRY_HEAD | 9e09ba956dd823d59a03d9699800672a7042fb2f |
| ENTRY_TREE | 89a5204c1107ae619806f0369a559281bafc8e01 |
| SUBJECT_HEAD | 4bba69afa00b5e38804b1bd70e8872cfbff4ed74 |
| SUBJECT_TREE | 521d2b46ce619aec2407ea57999ece4439785420 |

Entry custody: tracked/staged tree clean, no active Git operation
(MERGE_HEAD/REBASE/CHERRY_PICK/BISECT/REVERT/SQUASH absent), no stashes,
single worktree (main). No fetch/recreate/backfill/prune performed.
Receipt: `raw/00-entry-custody.txt`.

## Predecessor custody (preserved, frozen bytes)

Frozen evidence roots verified against their own `SHA256SUMS` (`raw/08-predecessor-custody.log`):

| Root | Files OK | MISMATCH/MISSING |
| --- | --- | --- |
| HAA-02-08 (contract + formal qualification) | 15 | 0 |
| HAA-02-07 (runtime admission evidence discriminator) | 15 | 0 |
| HAA-02-06 (durable admission evidence) | 14 | 0 |
| HAA-02-05-C1 (presentation transport/attribution conservation) | 13 | 0 |

Total 57 files OK, 0 MISMATCH, 0 MISSING. Predecessor bytes unchanged.

## Bound contract source (HAA-02-08)

- `tools/formal-verification/verification/haa0208.admission-evidence-contract.dfy`
  — SHA256 `1f376eb953f9d56ae1bd6497a9b9afefb53a44f72ee961344fbd52627433d669`
- `tools/formal-verification/verification/haa0208.admission-evidence-properties.dfy`
  — SHA256 `f021581e884e0e0de70f499018d460e0b799e9a11c7acc11f86ff9baa8ed581f`

Both are byte-identical to the HAA-02-08 subject (`674548f`); `git diff` over
that range is empty. Re-run of the properties gate with Dafny 4.11.0:
**33 verified, 0 errors** (`raw/09-formal-verification.txt`). The model is pure
and ghost-only; no production correspondence is implied.

## Selected passive boundary (W1/W2)

Incumbent passive read-only readback that already exists and was exercised:

- **Reader:** `LocalRuntimeHost.readSessionMessages`
  (`sdk/packages/core/src/runtime/host/local-runtime-host.ts:3549-3560`) →
  `readPersistedMessagesFile`
  (`sdk/packages/core/src/runtime/host/runtime-host-support.ts:53-75`).
- **Writer (used only to produce the synthetic legacy transcript):**
  `FileSessionService.persistSessionMessages` → `SessionManifestStore`
  (`writeFileSync`; ordinary write, no fsync/rename).

The incumbent persisted transcript carries only `tool-call` (intent) and
`tool-result` (outcome). **No** occurrence-correlated admission decision fact is
present (confirmed by HAA-02-06/07/08 and re-observed in P0).

Because no trusted historical producer of the needed admission fact exists, the
candidate representation is kept in **test/specification scope** and is
disconnected from every execution/control path:

- `apps/vscode/src/sdk/__tests__/fixtures/haa0209.passive-admission-evidence-representation.ts`
  (candidate passive representation + interpreter; zero imports; read-only)
- `apps/vscode/src/sdk/__tests__/act-clinemm-haa-02-09.passive-admission-evidence-representation.test.ts`
  (P0–P9 qualification suite)

## Bounded authorization (what was done / not done)

Authorized and performed: read incumbent audit/readback modules and their
tests; select ONE passive boundary; author ONE isolated passive
representation/validator in test scope; qualify roundtrip, historical
interpretation and conservation with synthetic data and disposable storage;
run focused suite + relevant incumbent regressions + mandatory gates.

**NOT done (out of scope):** no change to tool admission, dispatch,
approval/revalidation, execution gates, scheduling, agent behavior, runtime
record emission, production persistence triggers or control-plane decisions; no
recovery/retry/replay/continuation; no new journal/write-ahead/store migration;
no provider, network, real command execution, live session, crash/restart test,
VSIX or push. Production delta: **NONE** (only two new test-scope files).

## Scope freeze

Permitted files: the two new test-scope files above and the evidence root.
Fixture isolation: test-owned `mkdtempSync(tmpdir())` directories, removed on
dispose; ambient `~/.cline` hooks log not touched; no permission broadened.
