# ACT-CLINEMM-HAA-02-02 — Admission and custody

## Repository identity (observed at entry)
- workspace / git root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`
- origin: `git@github.com:s1onique/clinemm.git` (sanitized: `s1onique/clinemm`)
- branch: `main`
- ENTRY_HEAD: `a9e8d6e88ba6a6e122113d5cf846c84134beb520`
- ENTRY_TREE: `e57f754c4d7dd90c10b74b02ed596051f2542cf2`
- worktrees: 1 (single worktree, this checkout)
- stash refs: 0 in this checkout (no protected stash to conserve here; none popped/applied/dropped/pruned)
- active git operation: none observed; benign `.git/AUTO_MERGE` present and equal to the entry tree
- tracked/staged dirt at entry: none (worktree clean)

Receipt: `raw/00-entry-custody.txt`.

## Predecessor conservation
- Parent evidence root:
  `.factory/evidence/ACT-CLINEMM-HAA-02-01-DURABLE-ADMISSION-AND-EFFECT-RECOVERY-PRODUCTION-RECON/`
- Its `SHA256SUMS` verified 12/12 OK (receipt in `raw/00-entry-custody.txt` tail).
- Parent historical anchors confirmed ancestors of ENTRY_HEAD:
  - `7867294ae6294c171a1fbb05ca33e3ae07979d6e` → ancestor = yes
  - `e043f964631b438c2367ec2013f96f387b648aca` → ancestor = yes
- Parent evidence was read-only for this ACT; no parent file was modified, moved or rewritten.

## Evidence root reservation
- Fresh root reserved (did not exist at entry):
  `.factory/evidence/ACT-CLINEMM-HAA-02-02-PERSISTED-TRANSCRIPT-READBACK-CORRESPONDENCE/`
- No evidence-root collision.

## Artifact freshness prerequisite (SDK-AFV-01 incumbent gate)
- Gate: `factory/scripts/run-sdk-qualified-witness.ts` (canonical launcher over
  `factory/scripts/sdk-artifact-freshness.ts`), route
  `apps/vscode/vitest.config.ts`, specifiers `@cline/agents,@cline/shared,@cline/llms`.
- Outcome on the entry subject: `FRESH_AFTER_REBUILD` (closure order `@cline/shared` →
  `@cline/llms` → `@cline/agents`, each build exit 0), witness exit 0, 9/9 passed,
  `postRunReverificationMismatch: null`.
- `@cline/core` is consumed via the base-route stub
  `apps/vscode/src/test/cline-core-vitest-stub.ts`, which re-exports real
  `sdk/packages/core/src` source (source-direct); `sdk/packages/core/dist` is therefore not
  consumed by this witness and was not relied on.
- Receipts: `raw/01-sdk-artifact-freshness.txt` / `.json` (and re-run on the test-only
  committed subject; see `qualification.json`).

## Constraints honoured
- No dependency installation; no production source/config/schema/protocol change.
- No ambient user-state mutation: fixture data lives under a test-created disposable
  `os.tmpdir()/cline-haa0202-*` directory; legacy-state reads are substituted empty so no
  real VS Code storage is read.
- No live tool effect, no command execution, no recovery/replay/continuation action, no
  paid model call, no external system access, no VSIX, no push.
