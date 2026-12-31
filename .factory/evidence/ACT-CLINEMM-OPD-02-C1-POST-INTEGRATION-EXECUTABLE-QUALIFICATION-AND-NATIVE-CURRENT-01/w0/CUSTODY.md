# W0 — custody and baseline (ACT-CLINEMM-OPD-02-C1-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-AND-NATIVE-CURRENT-01)

Observed 2026-12-31 from the sponsor workspace checkout. Every identity below was
read from live Git objects or live tool output in this session; nothing inferred.

## 1. Custody

| Fact | Observed value |
| --- | --- |
| Absolute root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| `git rev-parse --show-toplevel` | same as absolute root |
| Origin | `git@github.com:s1onique/clinemm.git` (fetch + push) |
| Branch | `main`, tracks `origin/main` |
| ENTRY_HEAD | `519eba85ca267b241c1710bc6ee3c54c4a3dd6fa` |
| ENTRY_TREE | `007a5c5b5ab9cd6ffdeed5e741113ca23e92ce69` |
| `origin/main` | `519eba85ca267b241c1710bc6ee3c54c4a3dd6fa` |
| ahead/behind vs `origin/main` | `0 0` |
| `git status --porcelain=v1 --untracked-files=all` | empty (0 lines) |
| Worktrees | exactly one — the primary worktree, `refs/heads/main` |
| Stash list | empty (0 stashes) |
| `rebase-merge`, `rebase-apply` | absent |
| `.git/sequencer`, `MERGE_HEAD`, `CHERRY_PICK_HEAD`, `BISECT_LOG` | absent |
| Other ref namespaces | `.git/refs/cq-provenance`, `tags`, `remotes`, `heads/backup` |

### Stale-rebase-marker note (non-blocking, reported honestly)

`.git/REBASE_HEAD` exists and contains `1eee9bd90f3265d1c3b8d97dd63b566ee5fe8b0f`,
byte-identical to `ORIG_HEAD`. There is NO rebase state directory and `git status`
reports a clean tree, so Git does not consider a rebase in progress: this is a
leftover marker from the already-integrated rebase of the OPD-02 commit onto the
CTX integration parent. `git rev-parse --verify --quiet rebase-merge` exits 1.
No operation state was mutated or cleared.

Custody verdict: **CLEAN_INTEGRATED_SUBJECT** (the "unresolved rebase" HALT
condition is not met).

## 2. Frozen load-bearing anchors (recomputed from committed blobs)

| Path | SHA-256 observed at ENTRY_HEAD | Sponsor-frozen |
| --- | --- | --- |
| `tools/formal-verification/verification/opd02.pause-authority.dfy` | `7d42a4dba6a9d7e5c9a66e89cc763d314ff7e7c670e6d811a9bd0affea63785d` | MATCH |
| `apps/vscode/elm/pause-authority/vendor/pause-authority.js` | `1bbaef3968746c731a5a6c5c5cb71ea207949d705696b6c194e0e95adc2d0fd1` | MATCH |

## 3. Exact integration delta

### 3a. Original OPD-02 (`1eee9bd9…`) → integrated (`519eba85…`)

128 files changed, 22671 insertions(+), 451 deletions(-). Composition:

- Incoming CTX-01-C1 and IEBC-01-C9-C2 content: `context-accounting-report.ts`,
  the `runtime-event-adapter` CTX bridge, `sdk/packages/shared` agent types,
  `ExtensionMessage`, the webview footer/rows, `ctx01c1.context-accounting.dfy`
  + `ctx01c1.correspondence-harness.dfy` + `ctx01c1.correspondence.ts` +
  `ctx01c1.mutation-campaign.ts` + `ctx01c1.production-mutants.ts`,
  `iebc01c9c1.composed.campaign.ts` / `.roster.ts`, `iebc01c9c1.composed.receipt.ts`,
  `selective-requalify*.ts`, `accepted-receipts.index.json`, the IEBC evidence subtree.
- Unrelated upstream drift: `.gitleaks.toml`, `apps/vscode/tsconfig.json`,
  `apps/vscode/src/sdk/__tests__/iebc01c9c2.*`, several
  `oracle-correspondence01.*` test adjustments, `scripts/build_dogfood_vsix_lib.py`.
- `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` — the OPD-02 hold-reason
  delta and CTX occurrence-aware context accounting coexist in this file.

### 3b. Integrated parent (`cae266f8…`) → integrated (`519eba85…`)

68 files changed, 9309 insertions(+), 166 deletions(-). This is the rebased
OPD-02 landing: the Elm `pause-authority` source + `.sha256` sidecars + vendor JS,
`pause-authority-elm.ts`, `turn-abort-origin.ts`, `turn-state-tracker.ts`,
`SdkController.ts`, `pause-reason.ts`, `turn-state-writer-provenance.ts`,
`extension.ts`, `vitest.config.opd02.ts`, `vitest.config.opd02red.ts`, the OPD-02
witness / matrix / rendered tests, the affected incumbent OPD test additions,
`opd02.pause-authority.dfy`, `opd02.mutants.ts`, `opd02.formal-verify.ts`, and the
21 `opd02_m*.dfy` adverse modules.

### 3c. Coordinator coexistence (single conflicting file)

`apps/vscode/src/sdk/sdk-session-event-coordinator.ts`: per the sponsor's
preparation observation the only OPD additions relative to the integrated parent
are the optional `holdReason` argument on
`SdkSessionEventCoordinatorOptions.setTurnPhase` and its `c10HoldReason` value at
`session-event-bcb-hold-resumable`, with CTX's occurrence-aware accounting retained.
Causal proof that both semantics hold simultaneously is W1a work and is NOT
asserted here.

## 4. Closure roster

- `closure-paths.txt` — 195 paths, sorted union of both delta name rosters.
- `frozen-closure-main.txt` — `sha256  path` for all 195 paths, recomputed from
  the committed blobs at ENTRY_HEAD. 0 absent.
- `native-status-census.json` / `.stderr.txt` — read-only native census output.
- `nix-cache/` — writable per-run `XDG_CACHE_HOME` used for the pinned Nix probe.

No predecessor checksum manifest exists at
`.factory/evidence/ACT-CLINEMM-OPD-02-TOTAL-TYPED-PAUSE-AUTHORITY-01/` (exactly
the seven recorded files: `probe.ts`, `w1-red-run.txt`, `w1-red-seam.txt`,
`w4-correspondence-receipt.json`, `w4-dafny-verify.txt`, `w4-mutants-summary.json`,
`w6-live-unobservable.txt`). They are preserved byte-exact and unmodified; no
retroactive sealing claim is made for them. The C1 closure above is a separate
inventory computed in this ACT.

## 5. Native before-status inventory (read-only, unmodified)

`freshness-status.ts` (no arguments — observation mode, exit 0) at
ENTRY_HEAD/ENTRY_TREE:

- `subjectCount` 28; historical `QUALIFIED` 14 / `PARTIAL` 8 / `NOT_QUALIFIED` 2 /
  `UNKNOWN` 4; applicability `CURRENT` 0 / `STALE` 18 / `UNKNOWN` 8 /
  `NOT_QUALIFIED` 2; `inspectedInputs` 2202; elapsed 43410 ms.
- `vtk-target.opd01-canonical-adversarial-gate` (OPD-01, GATE_TARGET, scope
  `opd01-canonical-adversarial-gate`): historical `NOT_QUALIFIED`; baseline
  `valid:false` reason `NO_FRESHNESS_BINDING`; sourceFreshness `INCOMPLETE`
  with `completeness: NONE`, `requiredInputCount 0`; toolchain
  `NOT_APPLICABLE` ("no qualification binding"); readiness `REGISTERED`
  `executionReadiness: NOT_ESTABLISHED`, registeredEntry
  `tools/formal-verification/qualify.sh --target opd01-canonical-adversarial-gate`,
  reason `SELECTED_ENVIRONMENT_EXECUTION_NOT_ESTABLISHED`; applicability
  `NOT_QUALIFIED`; action `REPORT_ONLY`. **The OPD native target is unbound
  (kind:none) — a native PASS alone is not CQ CURRENT.**
- No OPD-02 subject of any kind exists in the census (no `opd02.c1.composed`).
- ACT-local / composed families present: `espc02.epistemic-progress-authority`,
  `sdt05.exact-content-search`, `sdt02.revision-safe-formatter`,
  `iwad01.initial-work-allocation-determinism`, `twl-tl01.terminal-liveness-and-qualification-admission`
  (UNKNOWN), `iebc01.c9.composed` (UNKNOWN), `vtk10.elm-obligation-eligibility`.
- Registration policy established from `LIVE_ROSTER`, all three roster sources
  matching (`freshness-status.ts`, `registrations.ts`, `gate/kernels.ts`).
- `baselineReconciliation.added` lists 7 subjects added since the 21-subject
  baseline census; none is OPD-02.

CI cohort identity: `CI_MANDATORY_COHORT_POLICY_VERSION =
"cq06-eleven-subject-mandatory-cohort-v1"` in `status/ci-qualification.ts`. No
cohort expansion is authorized by this ACT.

## 6. OPD A02 source-admission refusal, reproduced read-only on the integrated subject

`validateOpdSourceManifest()` from
`tools/formal-verification/verification/opd01c5.source-admission.ts`, executed
read-only against the committed `opd01c5c5.correspondence.manifest.json` at
ENTRY_HEAD:

- `ok: false`, `checked: 56`, `mismatched: 9`, `missing: []`, `extra: []`,
  `duplicateKeys: []`, `malformedHashes: []`.
- Mismatched participant keys (recomputed in this session — NOT an allowlist
  copied from the historical count `nine`):
  `production:SdkController`, `production:agent-runtime`,
  `production:message-translator`, `production:pause-reason`,
  `production:runtime-event-adapter`, `production:sdk-session-event-coordinator`,
  `production:turn-abort-origin`, `production:turn-state-tracker`,
  `production:turn-state-writer-provenance`.

The refusal reproduces at the `OPD_A02_SOURCE_ADMISSION` boundary that
`gate/vtk-qualify.ts` raises (lines 11351 / 11357 / 11363 / 11428 / 11433).
Versioned successor admission is W3 work.

## 7. Toolchain discovery (explicit, pinned)

Host (unpinned) tools observed: `~/.bun/bin/bun` = **1.4.4** (not 1.4.2) and
`/opt/homebrew/bin/node` = **v26.0.0** (not v22). Neither is the pinned formal
toolchain. The pinned Nix environment was resolved explicitly:

`nix develop path:./tools/formal-verification` (Nix 2.34.8) with a writable
per-run `XDG_CACHE_HOME` (the host `~/.cache` is not writable in this sandbox —
`touch ~/.cache/.c1probe` fails with Operation not permitted, and Nix's default
fetcher cache at `~/.cache/nix/fetcher-cache-v4.sqlite` is read-only):

| Tool | Resolved absolute path | Version |
| --- | --- | --- |
| dafny | `/nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny` | 4.11.0 |
| z3 | `/nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3` | Z3 version 4.16.0 - 64 bit |
| node | `/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node` | v22.22.3 |
| npm | same node store path `/bin/npm` | 10.9.8 |
| bun | absent inside the pinned shell (`BUN=none`) | — |

Pinned input digests observed at ENTRY_HEAD:

- `tools/formal-verification/flake.lock`
  `28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8`
- `tools/formal-verification/package-lock.json`
  `2cff087794adce98b917143c84d034c36b2802dc755dbf624f27ce0317dbbf7e`

The pinned environment matches the historical expectation (Dafny 4.11.0 /
Z3 4.16.0 / Node v22.22.3). The two host-shell deltas are recorded as
observations; no testbed, install or version change was made.

## 8. Scope discipline observed in W0

No production TypeScript, Elm source, shipped Elm JS, SDK runtime, schema, RPC,
UI, TWL, CTX-accounting or recovery-authority byte was modified in W0. No reset,
rebase, cherry-pick or push was performed. The historical OPD-02 scratch
directories (`apps/vscode/elm/pause-authority/elm-stuff`,
`apps/vscode/tmp-opd02`) are absent from the clean tree and are not qualification
inputs. The only writes were under this ACT-owned evidence root.
