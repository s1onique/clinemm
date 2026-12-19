# ACT-CLINEMM-HAA-02-04 — Admission and custody (W0)

## Repository identity (observed)
- Checkout / git root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`
- Origin (sanitized): `git@github.com:s1onique/clinemm.git` → `s1onique/clinemm`
- Branch: `main`
- **ENTRY_HEAD**: `4f502dd84d8b290e484e2f49d0bb48fbebadfdeb`
- **ENTRY_TREE**: `e72d9423fc10f151daf2928202177297a2fedd06`
- Tracked/staged dirt at entry: **none** (no modified, staged, or deleted tracked path).
- Foreign worktrees: **none** (1 worktree). Protected stashes: **none** (0 stash refs). Left untouched.
- Active git operation: **none**.
- Receipt: `raw/00-entry-custody.txt`.

## Predecessor custody
Manifest verification (`shasum -a 256 -c SHA256SUMS`) at this ACT's entry:
- `ACT-CLINEMM-HAA-02-01-DURABLE-ADMISSION-AND-EFFECT-RECOVERY-PRODUCTION-RECON`: 12 OK / 0 non-OK
- `ACT-CLINEMM-HAA-02-02-PERSISTED-TRANSCRIPT-READBACK-CORRESPONDENCE`: 13 OK / 0 non-OK
- `ACT-CLINEMM-HAA-02-03-RUNTIME-PRODUCED-TRANSCRIPT-PERSISTENCE-CORRESPONDENCE`: 12 OK / 0 non-OK

Predecessor evidence roots were read-only for this ACT; no predecessor file was modified, moved or rewritten. No historical object was fetched, recreated or backfilled.

### Ancestry comparison limitation (recorded, not repaired)
Compared against ENTRY_HEAD (`4f502dd844…`):
- `f0cd7605873be407ec9d3155fc5fc2798b92474a` (HAA-02-03 reported FINAL_HEAD) — present, **NOT an ancestor**.
- `74b28793c35dceb7da2fbe781fe3c63d7f5cf89f` (HAA-02-03 reported SUBJECT_HEAD) — present, **NOT an ancestor**.
- `01f650fda708ad0ff25940f4fcda8112f8615e56` (HAA-02-02 reported SUBJECT_HEAD) — present, **NOT an ancestor**.
- `93142c7998e8a8ab670dc93cbc27f047d58855fc` (HAA-02-03 ENTRY_HEAD) — ancestor = yes.
- `a9e8d6e88ba6a6e122113d5cf846c84134beb520` (HAA-02-02 ENTRY_HEAD) — ancestor = yes.
- `e043f964631b438c2367ec2013f96f387b648aca` (HAA-02-01 ENTRY_HEAD) — ancestor = yes.

The HAA-02-03 delivered commits visible in this checkout's history are `f619bc111` and `4f502dd84` (the current
ENTRY_HEAD, message `ACT-CLINEMM-HAA-02-03: seal producer-to-readback correspondence evidence`). The reported
predecessor *SUBJECT/FINAL* identities are therefore **comparison anchors only**; they are not ancestry floors.
Correspondence was instead established by **current source blob identity** (below) and by an unchanged-diff check.

### Source blob correspondence (current selected source)
| Path | Blob (current) | Correspondence note |
| --- | --- | --- |
| `sdk/packages/agents/src/agent-runtime.ts` | `634872152c588a79d0102ec1bce587827b069327` | **identical** to the blob cited by HAA-02-01 SI-01/SI-02/SI-04/SI-05/SI-06 → the admission boundary, `toolExecutionInvoked` and `tool-result` emission lines are the same objects HAA-02-01 pinned. |
| `apps/vscode/src/sdk/message-translator.ts` | `3ebe2162427248a8558a5e87ba05f11b2650f6c3` | `git diff` empty across `93142c799..HEAD` and `01f650fda..HEAD`. |
| `apps/vscode/src/sdk/sdk-task-history.ts` | `c897d540460ee55f90d671c88bd7c9541e861bce` | `git diff` empty across `93142c799..HEAD` and `01f650fda..HEAD`. |
| `sdk/packages/core/src/runtime/host/local-runtime-host.ts` | `6e384ec40c0687aa219bbcf72500bddc24b0e51f` | `git diff` empty across `93142c799..HEAD` and `01f650fda..HEAD`. |
| `sdk/packages/core/src/session/stores/session-manifest-store.ts` | `8b30876781ad132153e388cf3d99ffc8b57f75ac` | `git diff` empty across `01f650fda..HEAD`. |
| `sdk/packages/core/src/session/services/file-session-service.ts` | `6928965f1afcf3d694b9196066e8cf84935dd62e` | `git diff` empty across `01f650fda..HEAD`. |
| `sdk/packages/shared/src/session/records.ts` | `047f8fc45942a3b1d1939aaea1f2bf0bbde2add2` | status vocabulary verbatim at HEAD lines 1–24. |

## Evidence-root reservation
Fresh root reserved at entry (did not exist): `.factory/evidence/ACT-CLINEMM-HAA-02-04-INDETERMINATE-EFFECT-EVIDENCE-AND-CONTAINMENT-CONTRACT/`. No collision.

## W0a — parent test-hygiene correction (bounded, subordinate)
Defect **remained present** at entry in
`sdk/packages/core/src/runtime/host/act-clinemm-haa-02-03.runtime-transcript-persistence-correspondence.test.ts`:
`process.env.HOME = envSnapshot.HOME` / `process.env.CLINE_DIR = envSnapshot.CLINE_DIR` restored a possibly-`undefined`
snapshot by assignment (Node stores the literal string `"undefined"`), and
`setHomeDir(envSnapshot.HOME ?? "~")` / `setClineDir(envSnapshot.CLINE_DIR ?? join("~", ".cline"))` substituted a `"~"`
guess for the SDK's effective configuration.

Correction (test-only; committed separately as `a259d95e99cc3e2bd82310c6f86f76f98c7c6020`,
`ACT-CLINEMM-HAA-02-04: conserve fixture isolation`):
- environment slots captured with **presence** (`Map<string, string|undefined>`) and restored by **deletion** when
  originally absent;
- the SDK's effective storage/home configuration captured through the incumbent path getters
  (`resolveClineDir()`, `resolveDocumentsClineDirectoryPath()` → `dirname(dirname(...))` — the same getter pattern as
  incumbent `sdk/packages/core/src/hooks/hook-file-hooks.test.ts:120-124`) and restored from those captured values;
- the fixture's real writer/readback assertions and isolation are unchanged.

**Remaining limitation (recorded, not papered over):** `sdk/packages/shared/src/storage/paths.ts:112-156` keeps
module-local `HOME_DIR_SET_EXPLICITLY` / `CLINE_DIR_SET_EXPLICITLY` flags with **no exported reset**. The *effective*
resolved paths are restored; the internal "explicitly set" state remains set after the suite. No production API or
global implementation was changed to invent a reset.

Verification: `cd sdk/packages/core && bun x vitest run …/act-clinemm-haa-02-03.….test.ts` → exit 0, **4 passed (4)**;
and `env -u CLINE_DIR …` → exit 0, **4 passed (4)** (absent-key restoration path). Receipt:
`raw/01-haa0203-fixture-rerun.txt`.

## Artifact freshness prerequisites
- **HAA-02-03 focused re-run (source-direct)**: `sdk/packages/core/vitest.config.ts` aliases `@cline/{agents,llms,shared}`
  to their **source** entrypoints. No compiled `dist` was consumed → SDK-AFV compiled-artifact freshness is
  **not applicable / not consumed** on that route.
- **apps/vscode parent readback/projection witness (compiled-artifact route, re-executed here)**:
  `factory/scripts/run-sdk-qualified-witness.ts` (SDK-AFV-01), profile `vscode-vitest-base-sdk-route`,
  outcome **`FRESH_AFTER_REBUILD`**, `receiptDigest = postRunReceiptDigest =
  46ee656105fe6e36766d233daa1631231b4aee1176b40c3b8de02717819b4e2a`, `postRunReverificationMismatch: null`,
  witness exit 0, **9 passed / 0 failed**. `@cline/core` stays source-direct through
  `apps/vscode/src/test/cline-core-vitest-stub.ts`; rebuilt closure `@cline/shared → @cline/llms → @cline/agents`.
  Receipt: `raw/02-parent-afv-witness-summary.txt`. No AFV production change was made.

## Authorization / scope honoured
Evidence-only. No production source/config/schema/public-protocol/default change, no journal or storage service, no
execution capability, no external system interaction, no provider call, no job, no automated retry/replay, no formal
kernel, no deployment, no VSIX, no release, no push. All fixtures are inert synthetic data in disposable temp or
test-created directories; no real user session, credential, workspace or service was touched. No attack was simulated
and no execution path was forced.

