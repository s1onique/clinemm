# ACT-CLINEMM-HAA-02-08 — Admission

## Entry identity
- Canonical checkout: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`
- Sanitized origin: `git@github.com:s1onique/clinemm.git` (expected `s1onique/clinemm` ✓)
- Branch: `main`
- ENTRY_HEAD: `c2773deec56e18edc2ce8730bddb7e801120f1e5` (= HAA-02-07 FINAL_HEAD ✓)
- ENTRY_TREE: `7a6d79c63beda42e194658a366d34884074fd00b`
- Tracked/staged tree: clean at entry (`git status --short` empty). No active Git
  operation (no MERGE_HEAD / REBASE / CHERRY_PICK_HEAD). Origin fetch/recreate was
  NOT performed. Receipt: `raw/08-identity.txt`.

## Predecessor custody
Predecessor evidence roots located and their `SHA256SUMS` verified byte-for-byte;
bytes preserved unchanged; no fetch/recreate/backfill:

| Root | Result |
| --- | --- |
| ACT-CLINEMM-HAA-02-07-RUNTIME-ADMISSION-EVIDENCE-CORRESPONDENCE | OK=15 BAD=0 |
| ACT-CLINEMM-HAA-02-06-DURABLE-ADMISSION-EVIDENCE | OK=14 BAD=0 |
| ACT-CLINEMM-HAA-02-04-INDETERMINATE-EFFECT-EVIDENCE-AND-CONTAINMENT-CONTRACT | OK=11 BAD=0 |
| ACT-CLINEMM-HAA-02-05-C1-PRESENTATION-TRANSPORT-AND-ATTRIBUTION-CONSERVATION | OK=13 BAD=0 |
| ACT-CLINEMM-HAA-02-03-RUNTIME-PRODUCED-TRANSCRIPT-PERSISTENCE-CORRESPONDENCE | OK=12 BAD=0 |
| ACT-CLINEMM-HAA-02-02-PERSISTED-TRANSCRIPT-READBACK-CORRESPONDENCE | OK=13 BAD=0 |
| ACT-CLINEMM-HAA-02-01-DURABLE-ADMISSION-AND-EFFECT-RECOVERY-PRODUCTION-RECON | OK=12 BAD=0 |
| ACT-CLINEMM-HAA-01-C2-COMPOSITE-DECLINE-STOP-AND-RESULT-CORRELATION | OK=13 BAD=0 |

Total: 103 files OK, 0 MISMATCH, 0 MISSING (`raw/05-predecessor-custody.log`).
HAA-02-06/07 and HAA-02-05/C1 stay closed. Historical identities are reconciled,
not re-imposed as new ancestry floors.

## Authorization envelope (bounded, specification/test-only)
Authorized and performed: read-only inspection of incumbent production source,
schemas, predecessor evidence and tests; candidate-record inventory; authoring ONE
pure abstract read-only evidence contract (Dafny) and ONE E0–E10 qualification
matrix; authoring isolated adversarial controls (expected proof failures); running
the incumbent Dafny 4.11.0 formal tool with test-owned isolated state; the two
mandatory gates (repository-hygiene, extension-typecheck); separate subject and
evidence commits.

Not authorized (and NOT performed): any production runtime, writer, schema,
persistence, approval, admission, execution-authority, control-plane, UI, provider
or tool semantics change; a new journal / execution state machine / pre-effect gate
/ auto-approval policy / orchestration subsystem / operational adapter / durable
recovery; automatic retry, replay, continuation, redispatch, recovery, task
resumption or any mechanism treating historical evidence as execution permission;
real effects, real command execution, live providers, network, MCP, real session
data, credentials, destructive fault injection, crash/restart tests; reopening
closed presentation work; VSIX, release or push.

## Selected route (ONE route)
The incumbent formal-verification toolchain: **Dafny 4.11.0** (pinned in
`tools/formal-verification/flake.nix`; present on PATH as `/run/current-system/sw/bin/dafny`).
`tools/formal-verification/` is development-only and NOT a runtime dependency.
No new verification stack was introduced; no unapproved dependency installed.
Evidence class: **PURE_ABSTRACT_SPECIFICATION** — a pure abstract model, NOT a
production correspondence (see `contract.md`, non-claims).

## Fixture isolation (prior ambient-log observation addressed)
All new qualification execution runs with **test-owned isolated state**: a disposable
`mktemp -d` directory supplies both `HOME` and `TMPDIR` (`raw/00-fixture-isolation.txt`).
No ambient `~/.cline` log path, no host session, no user data is read or written,
and no host permission was changed or unexpected access suppressed. The Dafny
verification consumes only synthetic in-memory records; `z3` is not on PATH and
Dafny uses its associated solver.

## Production delta
**NONE.** The only added files are the ACT-owned specification/model/control subject
under `tools/formal-verification/verification/` (a development-only, non-runtime
tree): 1 model, 1 properties gate, 7 adverse-control fixtures
(`raw/08-identity.txt`; `git show --stat SUBJECT_HEAD`).
