# ACT-CLINEMM-CI-05-B-C1 — Artifact Manifest Evidence Integrity and Platform Correspondence

ACT_ID: ACT-CLINEMM-CI-05-B-C1-ARTIFACT-MANIFEST-EVIDENCE-INTEGRITY-AND-PLATFORM-CORRESPONDENCE-01
Repository: s1onique/clinemm · branch main · Epic: EPIC-CI
Terminal disposition: **D1 CI05B_C1_ARTIFACT_EVIDENCE_AND_PLATFORM_SOURCE_QUALIFIED**

## 0. Identity

| Step | HEAD | TREE |
| --- | --- | --- |
| ENTRY | `a3de37120c76083d7174bbaecfc4c71da1229c36` | `dda6aadb2532a815468cde32a309e7eb56dab391` |
| SUBJECT (bounded source correction) | `55055a5c2a816519754faf1cf7fb59557767ed17` | `ec130fef79e197ce6648994bdca0a963196f41d1` |
| FINAL (evidence-only commit) | recorded in the ACT terminal report / `git rev-parse HEAD` | — |

Entry working tree and index were clean; no active Git operation (no `MERGE_HEAD`,
`REBASE_HEAD`, `CHERRY_PICK_HEAD`, `BISECT_LOG`). A stale `.git/AUTO_MERGE` loose ref
existed at entry and is not an active operation. No stashes; single worktree; the
disposable witness worktree created for W3 was removed before closure.

Parent custody: `.factory/evidence/ACT-CLINEMM-CI-05-B-FORK-OWNED-VSIX-ARTIFACT-PIPELINE-01/`
verified `shasum -a 256 -c SHA256SUMS` → 37/37 OK. Parent bytes were read-only and are
unchanged. Parent ENTRY `a04a0a9f` is an ancestor of ENTRY; the parent's amended subject
`1c7e50fa0` and evidence head `e2fef0a8` are absent from this object store
(`git cat-file`: bad object), consistent with a local amended subject.

## 1. RED — reproduced contradictions at ENTRY

Durable RED witness: `receipts/repro-red-entry.py` → `receipts/red-entry.txt`.
It loads the ENTRY extract (`git show a3de37120:scripts/vsix_artifact.py` and
`.../scripts/tests/test_vsix_artifact.py`) and drives the REAL production
`verify_artifact` / `build_manifest_document` seam with a minimal structurally-valid
fixture VSIX. **SYNTHETIC_REAL** — synthetic fixture bytes, real verifier code. Not a
hosted run.

`RED_ALL_REPRODUCED=True`:

- **R1e** `executed_checks=[]` → manifest `qualificationScope.executed` is the full
  7-entry `DEFAULT_EXECUTED_CHECKS` (fallback `executed_checks or list(DEFAULT_EXECUTED_CHECKS)`).
- **R1a** `_cmd_verify` never passes `executed_checks` (assertion on the ENTRY source), so
  the production manifest ALWAYS asserts the static checklist, including
  `bundled better-sqlite3 native binary presence` — a check the parent local witness
  (`run-witness2.sh`, `chain.log`, `exits.txt`) never ran. The workflow assertion checks
  the **build tree** `apps/vscode/node_modules/better-sqlite3/build/Release/better_sqlite3.node`,
  which is not a VSIX member.
- **R1c** `NOT_EXECUTED_SUITES` conflates `Elm kernel build and VTK formal qualification
  (requires nix toolchain)` — the six-kernel build/admission actually ran in the parent
  local witness (`elmkernels exit=0`), while VTK formal qualification is independently absent.
- **R1d** with a SYNTHETIC hosted context `workflow.context='HOSTED_GITHUB_ACTIONS'` while
  `qualificationScope.hostedWitness` is hard-coded `'NOT_EXECUTED'` at manifest emission.

Parent manifest cross-check (`receipts/clinemm-4.1.26-1c7e50fa0-universal.manifest.json`
from the parent evidence root): it claims the native check in `executed` and reports the
conflated Elm/VTK string, i.e. the same defects in the actual parent artifact record.

## 2. Bounded correction (W2)

Files changed (subject commit `55055a5c2`), 3 files, +1085/-33:

- `scripts/vsix_artifact.py`
  - Execution-evidence receipt authority: `record_check` (subcommand `record-check`) writes
    `clinemm.vsix-artifact-checks-receipt` entries **after** a successful command, bound to
    source head/tree and to the current run/attempt (or `LOCAL_SOURCE_WITNESS`).
    `_load_checks_receipt` validates schema, subject, context, closed check registry,
    status `EXECUTED_PASS`, non-empty command, label consistency and REQUIRED check
    presence; refusals: `HALT_VERIFY_MISSING_RECEIPT`, `..._RECEIPT_EMPTY`,
    `..._RECEIPT_SUBJECT`, `..._RECEIPT_CONTEXT`, `..._RECEIPT_UNKNOWN_CHECK`,
    `..._RECEIPT_DUPLICATE`, `..._RECEIPT_STATUS`, `..._RECEIPT_CONTRADICTION`.
  - `DEFAULT_EXECUTED_CHECKS` / `HOSTED_WITNESS_STATUS` removed; `executed_checks or list(...)`
    fallback gone. Manifest schema version 2.
  - The build-tree check is registered as `build-tree-better-sqlite3` with the label
    `build-tree better-sqlite3 native binary presence (...) — build-tree assertion, NOT a
    packaged VSIX member`.
  - Explicit lifecycle block replaces `hostedWitness`; `NOT_EXECUTED_SUITES` no longer
    conflates Elm kernel build with VTK formal; the local path adds the unseeded clean-host
    Elm acquisition as not-executed.
  - Bounded platform claim: `inspect_platform_payload` magic-classifies every compiled-native
    member (ELF/Mach-O/PE, arch), classifies parser-helper binaries as
    `PLATFORM_SELECTING_RUNTIME_ASSET` and tracked vendored Elm compilers as
    `TRACKED_BUILD_TOOL_ASSET_NOT_RUNTIME_REQUIRED` (must be tracked at the admitted source
    HEAD), and fails closed on anything else (`HALT_VERIFY_PLATFORM_UNEXPECTED_NATIVE`) or on
    an unadmitted target (`HALT_VERIFY_TARGET_UNSUPPORTED`).
- `.github/workflows/ext-vscode-artifact.yml` — each step records its receipt AFTER success;
  `verify` consumes `--checks-receipt`; manual-only trigger, `contents: read`, no secrets,
  no publish path, `ref: ${{ github.sha }}`, `persist-credentials: false`,
  `if-no-files-found: error`, 14-day retention all preserved; one job, one runner
  (`ubuntu-latest`), `target` unchanged (`universal`).
- `scripts/tests/test_vsix_artifact.py` — 19 new controls (R1a, R1b, R1c, R1d, R1e x7,
  R2 x4, workflow receipt contract, native fixture helpers).

## 3. Platform correspondence (R2)

Native inventory of the new exact-subject package (`receipts/native-inventory.txt`,
read-only, no extract, no install): 425 members, `testzip None`, no duplicates.
7 compiled-native members, magic-classified:

| member | format | arch | classification |
| --- | --- | --- | --- |
| `extension/bin/parser-helper/darwin-amd64/cline-parser-helper` | Mach-O | x86_64 | PLATFORM_SELECTING_RUNTIME_ASSET |
| `extension/bin/parser-helper/darwin-arm64/cline-parser-helper` | Mach-O | arm64 | PLATFORM_SELECTING_RUNTIME_ASSET |
| `extension/bin/parser-helper/linux-amd64/cline-parser-helper` | ELF | x86_64 | PLATFORM_SELECTING_RUNTIME_ASSET |
| `extension/bin/parser-helper/linux-arm64/cline-parser-helper` | ELF | aarch64 | PLATFORM_SELECTING_RUNTIME_ASSET |
| `extension/bin/parser-helper/win32-x64/cline-parser-helper.exe` | PE | x64 | PLATFORM_SELECTING_RUNTIME_ASSET |
| `extension/elm/completion-authority/vendor/elm` | Mach-O | arm64 | TRACKED_BUILD_TOOL_ASSET_NOT_RUNTIME_REQUIRED |
| `extension/elm/task-header-orchestration/vendor/elm` | Mach-O | arm64 | TRACKED_BUILD_TOOL_ASSET_NOT_RUNTIME_REQUIRED |

Consumer evidence: `better-sqlite3` is NOT a package member (no `node_modules` member, no
`sqlite` member); the extension esbuild config externalizes only `vscode`
(`apps/vscode/esbuild.mjs`), while the sole importer `apps/vscode/src/core/locks/SqliteLockManager.ts`
is reachable only from `src/standalone/cline-core.ts` (not from `extension.ts`). It is a
build-tree dependency, not a shipped runtime native dependency. Runtime Elm consumption is
the compiled `.js` kernels (`src/sdk/deferred-completion-barrier-elm.ts` resolves
`elm/<kernel>/vendor/<kernel>.js`), not the `vendor/elm` compiler.

Disposition of the `universal` claim: **STRUCTURAL_ASSET_GRAPH** — runtime payload is the
bundled JS entry + compiled JS kernels + platform-selecting parser-helper binaries; the two
vendored Elm compilers are tracked build-tool assets, not runtime-required. `liveVerified: false`,
`installedOrLaunched: false`, `hostedPlatformWitness: NOT_EXECUTED`. Not an installed or
Linux-hosted witness; no ABI-load or live-run qualification is claimed.

## 4. Executable qualification (W3)

Focused tests on the committed subject: `receipts/test-vsix-artifact.txt` — 44 tests OK;
`receipts/test-quality-floor-workflow.txt` — 21 tests OK.

Clean exact-source witness at SUBJECT `55055a5c2` in a disposable worktree
(`receipts/run-witness.sh`, `receipts/chain.log`, `receipts/exits.txt`): all steps exit 0
and `CHAIN_COMPLETE` — admit, install, buildsdk, native (build-tree assertion),
prepublish, elmkernels, provenance, package, verify, check — with a receipt recorded after
each step (`receipts/checks-receipt.json`).

Observed host/toolchain/seed: macOS 14.7.4 arm64; bun 1.4.2 (pinned, fetched for the
witness), node v22.22.3 (pinned), python 3.12.14, vsce 3.9.2, Elm 0.19.2. The local Elm
kernel build used the admitted seed `ELM_DEPENDENCY_CACHE=$HOME/.elm`
(`receipts/checks-receipt.json` entry `elm-kernels` records
`mode: seeded_local_dependency_cache`, `elmVersion: 0.19.2`, `platform: darwin/arm64`); the
unseeded clean-host default path is recorded NOT_EXECUTED.

Produced artifact (local only, `/tmp/ci05bc1-staging`):
- filename `clinemm-4.1.26-55055a5c2-universal.vsix`
- extension `s1onique.clinemm`, version `4.1.26`, target `universal`, source `55055a5c2`
- 50,134,997 bytes, SHA-256 `b165ce56e3f9a1877110d92fe5c48a60d095da8f2269eab9e0e45aa2c00dbfcc`
- manifest SHA-256 `130936e2282198b5d1a61253f0f354d38ddbf08fd8d26ba078d8ec53aba39291`
- staged `SHA256SUMS` independently re-verified: both entries OK.

Manifest correspondence (independently checked against actual command exits and receipts):
- `executed` = 8 receipt-backed `EXECUTED_PASS` entries; `build-tree-better-sqlite3`
  carries the build-tree label; `elm-kernels` carries the seed acquisition; no fabricated
  static checklist.
- recursive lifecycle block: `localSourceWitness`/`localPackaging` =
  OBSERVED_TO_MANIFEST_EMISSION; `hostedGithubActionsRun`, `artifactUpload`,
  `downloadReadback`, `workflowFinalConclusion` = NOT_EXECUTED.
- `notExecuted` separates `VTK formal qualification (requires nix toolchain)` and the
  unseeded clean-host Elm acquisition.
- `platformClaim` records the 7 classified native members and `liveVerified: false`.
- `packagedManifestRelation` stage mutation = `vscode:prepublish` (`bun run package` -> `true`).
- embedded `build-provenance.json` binds sourceHead `55055a5c2`, sourceTree `ec130fef7`,
  `VTK_SOURCE_QUALIFICATION=ABSENT`, `LIVE_RUNTIME_QUALIFICATION=NOT_CLAIMED`.

`packaging` inherited exception: `--allow-package-secrets sendgrid` (incumbent
`build_dogfood_vsix_lib.vsce_package`) is a narrow non-credential false-positive allowance
for a package-metadata string; no credential was read and no new exception was introduced.

## 5. Gates and custody

- `receipts/gate-repository-hygiene.txt`: host gate PASS on the committed subject
  (23707 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths),
  `REPOSITORY_HYGIENE_CLI_EXIT=0`.
- `receipts/gate-extension-typecheck.txt`: `bun run check-types` -> `EXTENSION_TYPECHECK_CLI_EXIT=0`
  (run in the disposable witness worktree at the same committed subject, so the canonical
  tree was not dirtied by regenerated protobuf output).
- Workflow YAML parses (`workflow_dispatch` only, `contents: read`, one job, 14 steps).
- `git diff --check` clean at SUBJECT; evidence root committed separately.

## 6. Honest scope and remaining proof (operator-only)

Not established by this ACT: hosted GitHub Actions execution, artifact upload,
download/readback, final workflow conclusion, Linux-hosted build, VSIX installation or live
launch, byte determinism, release/publication readiness. Remaining operator steps:
push corrected source through the normal route; `gh workflow run ext-vscode-artifact.yml --ref main`;
`gh run download <run-id> -n clinemm-vsix-<version>-<short_sha>-universal-run<id>-attempt<n>`;
verify both checksums and the manifest/context against the run evidence; record
upload/download/final conclusion separately. No remote action was executed by this ACT.


