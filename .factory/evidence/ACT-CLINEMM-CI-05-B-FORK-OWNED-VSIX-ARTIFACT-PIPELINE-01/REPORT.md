# ACT-CLINEMM-CI-05-B — Fork-owned VSIX Artifact Pipeline

- **ACT_ID**: `ACT-CLINEMM-CI-05-B-FORK-OWNED-VSIX-ARTIFACT-PIPELINE-01`
- **Disposition**: `D1 CI05B_VSIX_ARTIFACT_PIPELINE_SOURCE_QUALIFIED`
  (source/local packaging qualification only — NOT a delivered hosted
  artifact, NOT a release qualification, NOT product-wide green, NOT
  byte-determinism)
- **Hosted witness status**: `NOT_EXECUTED`
- **Repository / branch**: `s1onique/clinemm` · `main`
- **ENTRY_HEAD**: `a04a0a9fb9d2d7987bbc480efbcb04829196b6ee`
- **ENTRY_TREE**: `6a87695bea5399d11ec48b2bf05ab2760c07be57`
- **SUBJECT_HEAD**: `1c7e50fa0ca134d65df87fb1d269604996c004d6` (source delta commit)
- **SUBJECT_TREE**: `6c74868522552e3ba04aa113165d2c1ae6076ba4`
- **FINAL_HEAD**: this evidence-only successor commit (adds only
  `.factory/evidence/ACT-CLINEMM-CI-05-B-FORK-OWNED-VSIX-ARTIFACT-PIPELINE-01/`;
  its own SHA is reported in the terminal report and is not a source identity
  of the VSIX — the VSIX source identity is SUBJECT_HEAD/SUBJECT_TREE)
- **Scope**: no push, no hosted dispatch, no remote workflow/setting change,
  no publish/tag/release/deploy, no VSIX install, no secret read or
  substitution, no sandbox/TLS/privilege change, no operator cache/extension
  change. Inherited publishers (`ext-vscode-publish*.yml`) were not restored,
  modified, chained to, enabled or executed.
- **Predecessor custody**: CI-05-A evidence (`ACT-CLINEMM-CI-05-A-WORKFLOW-RETIREMENT-AND-TRIGGER-ECONOMICS-01`)
  SHA256SUMS re-verified OK after settlement — `receipts/ci05a-custody-verify.txt`
  (`shasum -a 256 -c` exit 0, every line OK). CI-05-A evidence was not edited.

> **CI-05-A handoff ambiguity correction (non-blocking, without rewriting its
> evidence):** CI-05-A retired `repo-stale-issues.yml` on the premise that
> `has_issues=false` makes the schedule inert. That premise is incomplete for
> the surviving `issue_comment` path: GitHub's `issue_comment` event also
> fires for comments on pull requests, so a workflow gated only on
> "issues disabled" is not inert for PR comments. The PR-target
> badge-stripping workflow that consumes that surface therefore needs its own
> review. Nothing was disabled, restored or mutated remotely here; the
> correction is recorded only as handoff knowledge.

## 1. Source delta (one commit, 3 files)

Commit `1c7e50fa0ca134d65df87fb1d269604996c004d6` (parent `a04a0a9fb`, verified by
`git cat-file -p HEAD` — `receipts/w2-source-diff.txt`):

| file | change |
| --- | --- |
| `.github/workflows/ext-vscode-artifact.yml` | new: manual, credential-free VSIX artifact workflow (183 lines) |
| `scripts/vsix_artifact.py` | new: admit / provenance / package / verify / check helper (1488 lines) |
| `scripts/tests/test_vsix_artifact.py` | new: 25 focused tests (541 lines) |

`git diff --check HEAD~1 HEAD` exit 0 (`receipts/w2-source-diff.txt`).

**Amended subject (P1 correction, recorded honestly):** the first subject commit
was `5d982414855045153205f437bcd9efcd1f6d081c` / tree
`bdcab93537c5c81babf450291b6a46fd8835121b`. `git diff --check HEAD~1 HEAD`
flagged "new blank line at EOF" in the two new Python files (exit 2). The
trailing blank lines were trimmed and the commit amended. Because the source
identity changed, the witness artifact built at the first subject
(`clinemm-4.1.26-5d9824148-universal.vsix`, 50,134,356 bytes, sha256
`bf304f4e7cfb2427de3a54b66510ab1f308b541b8f09ad73f37ad1dcee559578`) is
**SUPERSEDED** and is NOT cited as the qualified artifact. The witness was
re-run from a fresh clean worktree at the amended subject and every receipt in
this root is from that re-run.

Rollback: `git revert 1c7e50fa0ca134d65df87fb1d269604996c004d6`.

## 2. Packaging and identity production seams (reused, not re-invented)

- **Build chain (real repository authority):** `bun install --frozen-lockfile`
  → `bun run build:sdk` → apps/vscode `CLINE_ENVIRONMENT=production bun run
  vscode:prepublish` (sync-parser-helper, protos, biome lint + proto lint,
  host/compat/webview typecheck, build:webview, esbuild --production) →
  `bash scripts/build_elm_policy_kernels.sh` (pinned Elm 0.19.2) → runtime
  build identity → package → verify.
- **Runtime build identity (existing authority):**
  `scripts/build_dogfood_vsix_lib.py::write_build_provenance` writes
  `apps/vscode/build-provenance.json` (incumbent `buildStartedAt` UTC policy,
  sourceHead/sourceTree/bundledExtensionSha256/sourceQualification). No
  parallel identity or version system was introduced.
- **Packaging authority:** lockfile-pinned `@vscode/vsce` 3.9.2
  (`apps/vscode/node_modules/.bin/vsce`), invoked through
  `scripts/build_dogfood_vsix_lib.py::vsce_package`, with
  `disable_vscode_prepublish_hook` so the canonical gate runs exactly once and
  `stage_elm_kernel_runtime_asset` staging the six Elm kernels into
  `runtime-assets/`. `scripts/vsix_artifact.py` adds only: context admission,
  provenance argument binding, pre-existing-output refusal, byte-level
  verification and manifest/checksum emission.
- **Pre-existing packaging prerequisites classified:** no upstream publisher
  credential, Marketplace/Open VSX token, signing key, registry publish or
  previous installation is required. `scripts/build_elm_policy_kernels.sh`
  needs `ELM_DEPENDENCY_CACHE` only on this host, because the sandbox
  intercepts TLS to `package.elm-lang.org`; the local witness used the script's
  own content-verified opt-in `ELM_DEPENDENCY_CACHE=/tmp/elm-home`
  (**local-witness-only accommodation — the workflow does NOT set it**; a clean
  hosted runner fetches the same pinned Elm 0.19.2 dependencies normally).
  `ext-vscode-test.yml` is a qualification gate, not a packaging dependency; it
  is deliberately NOT invoked (its qlty/coverage secrets and unrelated failing
  suites are unresolved) and the artifact is labelled manual build / not
  release-qualified.

## 3. Selected platform / target and compatibility basis

- The packaged VSIX is **target-neutral**: `extension/bin/parser-helper/`
  ships all 5 platform binaries (`darwin-amd64`, `darwin-arm64`,
  `linux-amd64`, `linux-arm64`, `win32-x64`) plus `SHA256SUMS.txt`; no
  target-specific native addon build output was produced for this VSIX and no
  `--target` was passed to vsce. Target recorded as `universal`.
- **Selected hosted runner:** `ubuntu-latest` (single runner, no matrix) — the
  simplest clean GitHub-hosted runner for a proven target-neutral artifact;
  the operator's macOS arm64 VSCodium is served by the same universal package.
- **Local witness host:** macOS 14.7.4 / Darwin arm64 — labelled
  `LOCAL_SOURCE_WITNESS` in the manifest (`runner.os=darwin`,
  `runner.arch=arm64`). A macOS local witness is not a Linux/GitHub-runner
  witness. No VSIX installation or live launch was performed.

## 4. Workflow events, ref, permissions and reachability graph

`.github/workflows/ext-vscode-artifact.yml` — name `ClineMM — Build VSIX artifact`
(`receipts/w2-workflow-structural-validation.txt`, PyYAML with boolean
resolvers disabled so `on:` parses as the event key; `actionlint` and `yamllint`
recorded `NOT_AVAILABLE`, semantic validation performed instead — residual
limitation: expression bodies and action input schemas are not deep-validated).

- **Events:** `on: workflow_dispatch:` only — no push/PR/schedule/tag/release/
  workflow_run/workflow_call; **no inputs** (no checkout-ref, command,
  credential or artifact-path input).
- **Permissions:** `contents: read` only at workflow level; no `write`, no
  `id-token`, no `packages`, no `pull-requests`/`issues`, no `releases`.
- **Jobs:** single job `package-vsix`, `runs-on: ubuntu-latest`,
  `timeout-minutes: 90`. Steps in order: checkout exact `ref: ${{ github.sha }}`
  with `persist-credentials: false`; admit context+identity (`id: admit`);
  record UTC build start; `oven-sh/setup-bun@v2` (bun 1.4.2);
  `actions/setup-node@v4` (node 22); `bun install --frozen-lockfile`;
  `bun run build:sdk`; better-sqlite3 native binary assertion;
  `bun run vscode:prepublish`; `bash scripts/build_elm_policy_kernels.sh`;
  provenance; package into `${{ runner.temp }}/vsix-artifact-<run_id>-<attempt>`;
  verify (emits manifest + SHA256SUMS + step outputs); `actions/upload-artifact@v4`.
- **Upload:** name
  `clinemm-vsix-<version>-<short_sha>-universal-run<run_id>-attempt<attempt>`,
  path = exactly `artifact_path`, `manifest_path`, `checksum_path` from the
  verify step outputs, `if-no-files-found: error`, `retention-days: 14`.
- **Failure closure:** no `continue-on-error`, no `always()`/`failure()`
  conditional, no `secrets.*` reference, no publish/release/marketplace action;
  a failed prep/verify step stops the job so the upload step cannot run.
  GitHub-side upload semantics are structurally verified only (no hosted run).
- All called local scripts were inspected: `scripts/vsix_artifact.py` and
  `scripts/build_elm_policy_kernels.sh` perform no network publish, no
  credential access, no remote mutation.

## 5. Exact witness commands, exits and receipt provenance

Clean detached worktree `/tmp/ci05b-witness2-1797846000` at SUBJECT_HEAD
(`receipts/chain.log` records `git rev-parse HEAD/HEAD^{tree}`, clean status).
Receipts: `receipts/exits.txt`, per-step logs, `receipts/run-witness2.sh`.

| step | command (cwd) | exit | receipt |
| --- | --- | --- | --- |
| admit | `python3 scripts/vsix_artifact.py admit --repo-root . --event-name workflow_dispatch --repository s1onique/clinemm --ref refs/heads/main --declared-sha 1c7e50fa0... --github-output …` | 0 | `admit.log`, `admit-outputs.txt` |
| install | `bun install --frozen-lockfile` | 0 | `install.log` |
| sdk | `bun run build:sdk` | 0 | `buildsdk.log` |
| gate | `cd apps/vscode && CLINE_ENVIRONMENT=production bun run vscode:prepublish` | 0 | `prepublish.log` |
| elm | `ELM_DEPENDENCY_CACHE=/tmp/elm-home bash scripts/build_elm_policy_kernels.sh` | 0 | `elmkernels.log` |
| provenance | `python3 scripts/vsix_artifact.py provenance --repo-root . --apps-vscode apps/vscode --source-head 1c7e50fa0... --source-tree 6c748685... --build-started-at 2026-12-21T09:44:31Z` | 0 | `provenance.log` |
| package | `python3 scripts/vsix_artifact.py package --apps-vscode apps/vscode --out /tmp/ci05b-witness2-staging/clinemm-4.1.26-1c7e50fa0-universal.vsix` | 0 | `package.log` |
| verify | `python3 scripts/vsix_artifact.py verify … --local-witness --github-output …` | 0 | `verify.log`, `verify-outputs.txt` |
| check | `python3 scripts/vsix_artifact.py check --staging-dir /tmp/ci05b-witness2-staging` | 0 | `check.log` |

`receipts/exits.txt` ends with `CHAIN_COMPLETE`.

## 6. Produced artifact (local witness, disposable host path)

- **Path (disposable, /tmp):** `/tmp/ci05b-witness2-staging/clinemm-4.1.26-1c7e50fa0-universal.vsix`
  — retained on this host only; **not** operator delivery. The operator
  obtains the artifact from the hosted run after push.
- **Filename:** `clinemm-4.1.26-1c7e50fa0-universal.vsix`
- **Size:** 50,134,365 bytes · **SHA-256:** `60c87e21244ff65ec6aaf502351ea147333242373010f631d5d7a2981a9ad805`
- **Version / extension id / target:** `4.1.26` · `s1onique.clinemm` ·
  `universal` · engines `vscode ^1.101.0` · main `./dist/extension.js`
- **Archive:** 425 members, 202,296,923 uncompressed bytes, `zipfile.testzip()`
  == None (integral), no duplicate or case-ambiguous member, no forbidden path
  hit; required members present (`extension.vsixmanifest`,
  `extension/package.json`, `extension/build-provenance.json`,
  `extension/dist/extension.js`, `extension/webview-ui/build/index.html`,
  `extension/assets/icons/icon.png`, `extension/LICENSE.txt`,
  `extension/readme.md`, `extension/bin/parser-helper/SHA256SUMS.txt`);
  `extension/runtime-assets/` carries the six Elm kernels, each matching its
  `.sha256` sidecar; 5 parser-helper binaries verified against the shipped
  `SHA256SUMS.txt`; packaged `package.json` equals the source manifest except
  the single stage-only `vscode:prepublish` neutralization (`bun run package` →
  `true`). Evidence: `receipts/archive-evidence.txt`.
- **Embedded build identity** (`extension/build-provenance.json`):
  sourceHead `1c7e50fa0ca134d65df87fb1d269604996c004d6`, sourceTree
  `6c74868522552e3ba04aa113165d2c1ae6076ba4`, extensionVersion `4.1.26`,
  bundledExtensionSha256 `7fc8c46521c469990cd3fce18499974757519eb7f47bb5f2f9d1c89bd8ffd3ac`,
  buildStartedAt `2026-12-21T09:44:31Z`, sourceQualification
  `SOURCE_QUALIFIED`, qualificationScopes `VTK_SOURCE_QUALIFICATION=ABSENT`,
  `VSIX_ARTIFACT_IDENTITY=BOUND_BY_BUILD_RECEIPT`,
  `LIVE_RUNTIME_QUALIFICATION=NOT_CLAIMED`.
- **Manifest:** `clinemm-4.1.26-1c7e50fa0-universal.manifest.json` sha256
  `3f4cef5c60ff3950d75c7e8bd977334da9fd436fc5c6cd3d08749bbdc8abc4e2`
  (schema `clinemm.vsix-artifact-manifest` v1; copy in `receipts/`).
- **Staging:** the directory contains exactly the three expected files (VSIX,
  manifest, `SHA256SUMS`); `shasum -a 256 -c SHA256SUMS` → both OK, exit 0
  (`receipts/staging-readback.txt`); `check` returns `ok: true`,
  `hostedWitness: NOT_EXECUTED`,
  `qualificationClass: MANUAL_ARTIFACT_NOT_RELEASE_QUALIFIED`
  (`receipts/check.log`).

## 7. Positive and negative controls

Positive: the freshly built VSIX above verified fork identity, expected
version, source binding, byte size/hash, ZIP integrity and real payload; the
staging directory holds exactly the verified VSIX + manifest + `SHA256SUMS`
and `shasum -a 256 -c` re-derives both digests independently; `admit` on a
clean checkout at the amended subject exits 0 and emits the admitted outputs
(`receipts/selected-sha-control.txt`).

Negative (all in disposable copies under `/tmp/ci05b-neg2-*`, never altering
the source build; `receipts/negative-controls.txt`, `receipts/selected-sha-control.txt`):

| control | result |
| --- | --- |
| N1 same-size byte flip in the real VSIX → `check` | exit 2 `HALT_CHECK_DIGEST` |
| N2 tampered manifest sha256 → `check` | exit 2 `HALT_CHECK_DIGEST` |
| N3 VSIX removed from staging → `check` | exit 2 `HALT_CHECK_MISSING_PACKAGE` |
| N4 tampered `SHA256SUMS` digest → `check` | exit 2 `HALT_VERIFY_CHECKSUMS` |
| N5 pre-existing package output → `package` | exit 2 `HALT_PACKAGE_PREEXISTING_OUTPUT` |
| N6 re-zipped VSIX with upstream publisher `saoudrizwan` → `verify` | exit 2 `HALT_VERIFY_VSIX_IDENTITY` |
| N7 re-zipped VSIX missing `extension/bin/parser-helper/SHA256SUMS.txt` → `verify` | exit 2 `HALT_VERIFY_MISSING_PAYLOAD` |
| N8 re-zipped VSIX with altered embedded `sourceHead` → `verify` | exit 2 `HALT_VERIFY_BUILD_IDENTITY` |
| N9 stale staging (manifest/checksum already present) → `verify` | exit 2 `HALT_VERIFY_STALE_STAGING` |
| N10a event `push` → `admit` | exit 2 `HALT_ADMIT_EVENT` |
| N10b ref `refs/heads/feature` → `admit` | exit 2 `HALT_ADMIT_REF` |
| N10c repository `saoudrizwan/claude-dev` → `admit` | exit 2 `HALT_ADMIT_REPOSITORY` |
| N10d wrong declared SHA → `admit` | exit 2 `HALT_ADMIT_SELECTED_SHA` (clean checkout control); on the post-build witness tree the same call is refused earlier by `HALT_ADMIT_DIRTY` (post-build residue), which also confirms admission refuses dirty trees |

Because `verify` runs before the upload step and any failure aborts the job,
every negative path prevents staging/eligible upload; the GitHub-side upload
behaviour itself is structurally verified only.

## 8. Tests, gates and honest unavailable/not-executed checks (all at the amended subject)

| check | subject result | receipt |
| --- | --- | --- |
| `python3 -m unittest discover -s scripts/tests -p test_vsix_artifact.py -v` | 25 tests OK, exit 0 | `test-vsix-artifact.txt` |
| `python3 -m unittest discover -s scripts/tests -p test_quality_floor_workflow.py -v` | 21 tests OK, exit 0 | `test-quality-floor-workflow.txt` |
| `bun run verify:repository-hygiene` | PASS, 23563 tracked paths, 0 ephemeral root fixtures, exit 0 | `gate-repository-hygiene.txt` |
| `bun test ./factory/scripts/repository-hygiene.test.ts` | 9 pass, 0 fail | `test-repository-hygiene.txt` |
| `cd apps/vscode && bun run check-types` (extension-typecheck) | exit 0 | `gate-extension-typecheck.txt` |
| `git diff --check HEAD~1 HEAD` | exit 0 | `w2-source-diff.txt` |
| `python3 -m unittest … test_build_dogfood_vsix.py` | **pre-existing** 75 tests, 1 failure + 9 errors at ENTRY_HEAD `a04a0a9fb` (`test-build-dogfood-vsix-entry.txt`) and identically at the subject (`test-build-dogfood-vsix-subject.txt`) — not ACT-owned, not reclassified | both receipts |
| `actionlint` / `yamllint` | `NOT_AVAILABLE` (not installed; no install permitted) — semantic validation used instead | `w2-workflow-structural-validation.txt` |

Not executed / not claimed: hosted GitHub Actions run, artifact upload and
download; `ext-vscode-test.yml` reusable qualification suite; E2E workflows;
`bun run ci:check-all`; formal VTK/nix qualification (recorded `ABSENT` by the
incumbent provenance writer; the local witness did build the six Elm kernels
with the pinned script and the real `check:elm-policy-kernels` gate passed
inside that build, but no formal VTK qualification run is claimed);
coverage/qlty publishing; VSIX installation and live runtime launch.

Reproducibility: **NO_BYTE_DETERMINISM_CLAIM**. Two packages were produced at
two different source heads (5d9824148 → `bf304f4e…`, 1c7e50fa0 → `60c87e21…`);
that is not a determinism experiment. What is claimed is a repeatable pinned
recipe (exact source, frozen lockfile `bun.lock` sha256
`15d38d088d70a349d593cdc978d4d1fb90ffa809c4bb41388a7d7f8f53c99c86`, bun 1.4.2,
node v22.22.3, python 3.12.14, vsce 3.9.2, production profile) plus one actual
qualified package.

## 9. Preserved interfaces, custody and cleanup

- `ext-vscode-test.yml` and `sdk-test.yml` reusable interfaces and the inherited
  publisher workflows are untouched (not in the source delta).
- Worktree status at settlement: clean tracked/index state (`git status
  --short` shows only this untracked evidence directory before the evidence
  commit); `stash@{0}` (`On main: SEP01-baseline-vscode`) preserved; foreign
  worktrees (`/private/tmp/acos-base-0f9`, `/private/tmp/ci03-absence`,
  `/private/tmp/ci03-red`, `/private/tmp/wt-bjcc04c1`) untouched. Only
  ACT-owned temporary paths and worktrees were removed
  (`/tmp/ci05b-witness-1797845556`, `/tmp/ci05b-witness2-1797846000`,
  `/tmp/ci05b-ctrl-1797846000`, `/tmp/ci05b-probe-95428`, `/tmp/ci05b-neg*`,
  `/tmp/ci05b-toolchain`, `/tmp/ci05b-witness-receipts`,
  `/tmp/ci05b-witness2-receipts`); the disposable witness artifact directory
  `/tmp/ci05b-witness2-staging` is itself disposable host temp.
- **Incident (honest report):** a misplaced edit created a stray file *outside*
  the repository at
  `/Volumes/UserData/Projects/SPbNIX/clinemm-fourth/scripts/vsix_artifact.py`.
  The sandbox cannot unlink it (`chmod`/`chflags` attempts failed). It is
  outside the repository and does not affect repository state; it is left in
  place.
- Evidence root `SHA256SUMS` covers this report and every receipt; verified
  with `shasum -a 256 -c SHA256SUMS`. The VSIX binary itself is NOT committed
  to Git. Raw tool logs are stored verbatim, so `git diff --check` reports
  trailing whitespace inside some receipt logs (tool output preserved as
  produced, not normalized); the source delta commit itself is
  `git diff --check` clean.

## 10. Operator-only hosted witness checklist

Workflow file: `.github/workflows/ext-vscode-artifact.yml`
Workflow name (Actions UI): `ClineMM — Build VSIX artifact`
Expected artifact name:
`clinemm-vsix-4.1.26-1c7e50fa0-universal-run<RUN_ID>-attempt<ATTEMPT>`
(contains `clinemm-4.1.26-1c7e50fa0-universal.vsix`,
`clinemm-4.1.26-1c7e50fa0-universal.manifest.json`, `SHA256SUMS`).

1. Review and push the source through the operator's usual route; the workflow
   must exist on the default branch `main` to be dispatchable.
2. Dispatch explicitly on main (replace `<RUN_ID>`/`<ATTEMPT>` with the values
   the run reports):
   `gh workflow run ext-vscode-artifact.yml --ref main`
3. Verify the displayed run SHA equals the intended source revision
   (`1c7e50fa0ca134d65df87fb1d269604996c004d6` or the then-current main; if main
   moved, record the actual relationship rather than treating the run as proof
   of the earlier subject).
4. Download:
   `gh run download <RUN_ID> -n clinemm-vsix-4.1.26-1c7e50fa0-universal-run<RUN_ID>-attempt<ATTEMPT>`
5. In the download directory: compare the manifest `source.head`/`source.tree`
   with the run's HEAD/TREE, then verify the VSIX bytes with
   `shasum -a 256 -c SHA256SUMS` (both lines OK) and optionally
   `python3 scripts/vsix_artifact.py check --staging-dir .`.
   A GitHub artifact archive digest is separate from the VSIX SHA-256 and
   cannot replace this readback.
6. Installation is optional and operator-owned; no installation command was
   executed by the assistant. Successful upload/download and
   operator-installed version/launch are distinct claims.

Hosted status remains `NOT_EXECUTED` until actual hosted run/download/readback
evidence exists. If hosted packaging later fails, that exact failure is the RED
evidence. Pending CI-02/CI-03/C1/CI-04/CQ witnesses remain independent of this
packaging qualification. Ledger settlement is not remote qualification.
