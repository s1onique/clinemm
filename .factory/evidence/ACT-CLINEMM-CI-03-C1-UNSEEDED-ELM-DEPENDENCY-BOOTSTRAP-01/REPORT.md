# ACT-CLINEMM-CI-03-C1-UNSEEDED-ELM-DEPENDENCY-BOOTSTRAP-01 — terminal report

**Disposition: D2 — CI03_C1_BOOTSTRAP_PARTIAL**

Bounded bootstrap repair delivered and refined against evidence. The exact default-path
RED (unseeded `bash scripts/build_elm_policy_kernels.sh`) is REPRODUCED and the causal
defect is repaired in `scripts/build_elm_policy_kernels.sh`.

The exact default-path GREEN could NOT be executed on this host: the pinned Elm 0.19.2
compiler's own HTTP client cannot verify `https://package.elm-lang.org/all-packages`
through the operator host's TLS interception
(`InternalException (HandshakeFailed (Error_Protocol "certificate has unknown CA" UnknownCa))`).
Per the ACT's explicit instruction I did not alter sandbox, certificate verification,
privileges or operator host caches to manufacture readiness, and I did not present a
seeded path as the default path. **Remaining proof obligation** is one clean
network-capable run (no TLS interception) of the exact workflow step with both optional
overrides unset. Hosted GitHub run: NOT EXECUTED.

## Custody

| Fact | Value |
| --- | --- |
| Canonical checkout | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| Branch | `main` |
| ENTRY_HEAD / ENTRY_TREE | `ef17122870f284daf96f87b772ad8a8df1edaead` / `621719942be6a59043fa5038c710158bf2d6e516` |
| Entry working tree | clean (tracked + index); no active Git operation |
| Protected stash | `stash@{0}: On main: SEP01-baseline-vscode` — preserved, untouched |
| Foreign worktrees | `/private/tmp/ci03-absence`, `/private/tmp/ci03-red`, `/private/tmp/acos-base-0f9`, `/private/tmp/wt-bjcc04c1` — preserved, untouched |
| Parent CI-03 subject | `9cf98b68ac00b4e6b667dea6f2e5def3f1457628` / tree `3f16977a5d16fc2323f176b50f61c0f4423589b2` |
| Parent evidence successor | `4848a480a504a298c5e0d9b0f173baa0ce6adfc9` / tree `cc452137a2c71c3ce09c3688e79b064aeee17891` (present, verified) |
| Parent evidence integrity | `shasum -a 256 -c SHA256SUMS` in `.factory/evidence/ACT-CLINEMM-CI-03-CLEAN-RUNNER-ELM-KERNEL-ADMISSION-01/` → every entry `OK` |
| Parent evidence | left byte-for-byte untouched by this ACT |
| SUBJECT_HEAD / SUBJECT_TREE (source-bearing commit) | `fb715f24d8ffb576e9832860268645b9980f726e` / `73ab3cb2864fc45dd366812d21ef20861aecfc11` |

The source-bearing commit `fb715f24d…` carries the repaired
`scripts/build_elm_policy_kernels.sh` (blob `5ed736017b03fc8b9809a7acaf68bdafe77b928c`)
plus this evidence root. This custody paragraph is added in a follow-up evidence-only
commit whose tree differs from `73ab3cb2…` only by this report and its regenerated
`SHA256SUMS`; the production source blob is byte-identical across both.

### Ancestry reconciliation (by content, not by reset/rebase)

`9cf98b68a` is **not** an ancestor of `ef1712287`; `git merge-base` is
`580476706715f432e54e84f333623179d8fee5d9` (CI-02). The two are independent parallel
implementations of the same parent work. Content correspondence is exact:

```
git diff 9cf98b68a ef1712287 -- \
  scripts/build_elm_policy_kernels.sh scripts/elm_toolchain.sh \
  .github/workflows/ext-vscode-test.yml \
  tools/formal-verification/status/external-dependency-commitment.ts \
  apps/vscode/elm/task-work-ledger/elm-external-packages.commitment.json \
  apps/vscode/scripts/check-elm-policy-kernels.ts apps/vscode/elm
# → EMPTY
```

Parent blobs confirmed identical, not merely similar:

| Path | Parent blob | Current blob |
| --- | --- | --- |
| `scripts/build_elm_policy_kernels.sh` | `dc3b66d4dd632cdb0bbf4c1cd85452c5d9ffa079` | `dc3b66d4dd632cdb0bbf4c1cd85452c5d9ffa079` |
| `.github/workflows/ext-vscode-test.yml` | `4c32e82e650d31caae8cec6d464cf27b058c5906` | `4c32e82e650d31caae8cec6d464cf27b058c5906` |

## W0 — causal seam (observed, not assumed)

The default GitHub `quality-checks` invocation is the workflow step
`Build Elm policy kernels (pinned Elm 0.19.2)` → `run: bash scripts/build_elm_policy_kernels.sh`
with **no** `env:` block (`ELM_STEP_ENV=null`), from the repository root, and it precedes
`Run Quality Checks (Parallel)` (`bun run ci:check-all`):

```
QUALITY_CHECKS_STEPS=Checkout code -> Setup Bun -> Install workspace dependencies ->
  Build SDK packages -> Assert better-sqlite3 native binary present ->
  Build Elm policy kernels (pinned Elm 0.19.2) -> Run Quality Checks (Parallel)
ORDERING elm_prep_before_ci_check_all=true
QUALITY_CHECKS_RUNS_ON=ubuntu-latest
```
(`receipts/10-host-yaml-and-workflow-order.log`)

Observed statement order in the parent script before repair: `mktemp -d` ADMIT_ROOT →
`mkdir -p` an **empty** `ELM_HOME` → optional `ELM_DEPENDENCY_CACHE` copy → admit compiler
→ shared resolver → extract `ELM_POLICY_KERNELS` → `verify_external_dependency_content`
(requires `${ELM_HOME}/0.19.2/packages`) → per-kernel `build-elm.sh` → gate. With no
override the packages directory has never been created, so the verifier refuses and no
kernel is ever compiled. The parent's own successful `darwin-arm64` receipt used
`ELM_DEPENDENCY_CACHE=/tmp/elm-home`, so it never exercised this branch — consistent with
the reported P0 and not evidence that the default branch works.

### Dependency authority and the resource already in the repo

- Authority: `tools/formal-verification/status/external-dependency-commitment.ts`
  (`parseExternalDependencyCommitment`, `verifyExternalDependencyContents`,
  `resolvedDependencySetFromElmJson`) over the committed
  `apps/vscode/elm/task-work-ledger/elm-external-packages.commitment.json`
  (schema `cq05c2-elm-external-package-content-commitment-v1`, elmVersion `0.19.2`).
- Committed set (8): `elm/core@1.0.5`, `elm/json@1.1.4`, `elm/random@1.0.0`,
  `elm/time@1.0.0`, `elm/bytes@1.0.8`, `elm/html@1.0.1`, `elm/virtual-dom@1.0.5`,
  `elm-explorations/test@2.2.0`; set fingerprint
  `sha256:68d78be1043b4b965dda9b38db93807beb0c7aab01c2e498f701cf24d200686f`.
- All six kernel manifests were read individually. Their union is exactly the committed
  set; no manifest declares anything outside it. (`elm-explorations/test@2.2.0` is a
  `dependencies.direct` of four kernels and a `test-dependencies.direct` of
  `task-header-orchestration`.)
- Existing trusted acquisition precedent: `tools/formal-verification/status/ci-runner-bootstrap.sh`
  §4 materialises the committed `elm.json` packages with the tracked compiler and only
  afterwards relies on the canonical preflight to verify content. It is `darwin-arm64`-only,
  nix-dependent and git-archive-based, so it is not callable from the CI step; its
  **mechanism** (compiler materialises, commitment verifies) is what the repaired seam reuses.
- `apps/vscode/elm/completion-authority/scripts/fetch-elm-packages.sh` exists but is
  DISABLED (`ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-SHADOW01-CORRECTION02`); not used.

## W1 — default-path RED (exact, causal)

Fresh disposable export `/tmp/ci03c1-red` (`git archive ef1712287 | tar -x`): no
`vendor/*.js`, no `elm-stuff/`, no inherited Elm package cache. Overrides unset
(`env -u ELM_DEPENDENCY_CACHE -u ELM_ADMIT_ARCHIVE -u ELM_BIN -u ELM_HOME -u ELM_VERSION`).
Exact workflow step run from the export root:

```
bash scripts/build_elm_policy_kernels.sh   # → EXIT=1
```

Chronology actually observed (`receipts/00-w1-default-path-red.log`):

1. `ELM_COMPILER_PIN=0.19.2 (source: scripts/elm_toolchain.sh)`
2. `ELM_ADMITTED_PLATFORM=darwin-arm64`, asset `elm-0.19.2-mac-arm.gz`,
   `[admit] downloading https://github.com/elm/compiler/releases/download/0.19.2/elm-0.19.2-mac-arm.gz`
3. `ELM_ADMITTED_ARCHIVE_SHA256_OBSERVED=8b02a7fac1643b39acb87ae2a8e10f0f1534fe61940ca08ab17dfc2ac98115c8`
   (equals the pinned digest), `ELM_ADMITTED_VERSION=0.19.2`,
   `ELM_ADMITTED_BIN_SHA256=3e65ac3e2817b89530775fc6664bc20fd7e7c5cd041bbb09eba5722a1037dc8b`
4. `ELM_RESOLVER_AUTHORITY=scripts/elm_toolchain.sh`, `ELM_VERSION=0.19.2`
5. `ELM_POLICY_KERNEL_COUNT=6`, `ELM_POLICY_KERNELS=background-notify-authority
   completion-authority completion-continuation-control deferred-completion-barrier
   task-header-orchestration task-work-ledger`
6. **`HALT_ELM_KERNEL_PREPARATION: ELM_HOME has no 0.19.2/packages directory: …/elm-home/0.19.2/packages`**

No `[build-elm-policy-kernels] building …` line appears: the refusal happens **before any
policy kernel build**. Compiler admission and the resolver both succeeded, so the witness
is not an upstream-admission artifact — the object that is missing is the one verification
demands. Compiler acquisition itself was NOT blocked: the pinned archive was downloaded and
digest-verified through the production path on this host (so no `ELM_ADMIT_ARCHIVE`
override was needed or used).

## W2 — the bounded repair

One production file changed: `scripts/build_elm_policy_kernels.sh`
(parent blob `dc3b66d4dd632cdb0bbf4c1cd85452c5d9ffa079` → subject blob
`5ed736017b03fc8b9809a7acaf68bdafe77b928c`; sha256
`b994c8704238bfa0c0b0cee0f7ff2f3adb1bb748b025d4cddf711fd84c39a1f0`; +163/−2).
No workflow change was required: the existing step, trigger, check names, permissions,
reusable callers and publication boundaries are untouched. No new dependency, no new
language, no second resolver, no new compiler pin and no commitment change.

### Hydration seam and its authority

New step **5a** `hydrate_external_dependency_content()` sits **after** compiler admission
and the shared-resolver check and **after** the gate kernel-inventory extraction, and
**before** the unchanged 5b `verify_external_dependency_content`. Required order:

```
empty isolated ELM_HOME
  -> admitted compiler (+ resolver) / exact committed dependency identities
  -> reconcile commitment against the UNION of all six kernel elm.json manifests
  -> acquire required package sources + required registry data (disposable non-policy project)
  -> verifyExternalDependencyContents against the unchanged committed commitment
  -> six unchanged production kernel builders (gate order, sequential)
  -> unchanged `bun run check:elm-policy-kernels`
```

Authority rules actually implemented:

- **Identities come from the commitment, never from here.** The seam calls the existing
  `parseExternalDependencyCommitment` and `resolvedDependencySetFromElmJson` — it adds no
  digest, no version, no package name and no registry knowledge of its own.
- **Reconciliation refuses drift.** Every dependency of every gate-selected manifest must
  be committed (`MANIFEST_DEPENDENCY_UNPINNED`), and every committed package must be
  declared by at least one manifest (`COMMITTED_PACKAGE_NOT_DECLARED`). The disposable
  project's `elm.json` is emitted from the committed identities, with the
  direct/indirect partition taken from the manifests' own `direct` groups.
- **Acquisition is not an authoritative kernel build.** It runs in a disposable
  **non-policy** project at `${ADMIT_ROOT}/dependency-hydration` containing only the
  emitted `elm.json` plus a minimal `Platform.worker` `Main.elm` that imports nothing but
  `elm/core`. No kernel entrypoint is used, the disposable project's compiled output is
  deleted, and it is never published or reused as a policy artifact.
- **The authoritative build compiles from verified SOURCES.** After acquisition the
  compiler's per-package artifact cache is dropped
  (`find … -name artifacts.dat -delete`) and `packages/lock` removed, so nothing
  precompiled can stand in for the verified package sources; `docs.json`/`README.md`/
  `LICENSE`/`registry.dat` remain as the commitment's own exclusion list describes.
- **Seeded path preserved, never implicit.** When `ELM_DEPENDENCY_CACHE` is set the seam
  prints `ELM_DEPENDENCY_ACQUISITION=SEEDED_CACHE (explicit opt-in, still verified below)`
  and skips acquisition; 5b still verifies the seeded content. It is not a fallback for
  an unseeded run.
- **Fail closed before the consumer.** `set -euo pipefail` + `halt` at reconciliation,
  acquisition, verification or any builder exits nonzero before `ci:check-all` can start.
  Default TLS verification, the pinned archive digest, the resolver and the gate are
  unchanged.

### A defect found in my own repair and corrected

The first emitted disposable manifest put **all eight** packages in `dependencies.direct`
with `indirect: {}` — my `directNames` collection had read both `direct` and `indirect`
groups. Corrected to read only `dependencies.direct` and `test-dependencies.direct`;
the emitted partition is then `direct={elm-explorations/test 2.2.0, elm/core 1.0.5,
elm/json 1.1.4, elm/random 1.0.0, elm/time 1.0.0}`, `indirect={elm/bytes 1.0.8,
elm/html 1.0.1, elm/virtual-dom 1.0.5}` — the same shape as the repo's own production
`background-notify-authority/elm.json` (`receipts/01-w2-reconcile-emitted-elm.json`).

## W3 — executed qualification

### The default-path acquisition is blocked by THIS HOST, not by the source

Re-running the exact default step against the repaired script in a fresh export
(`/tmp/ci03c1-green`, no bundles, overrides unset) reached and completed reconciliation
and then failed **inside the Elm compiler's own HTTP client**
(`receipts/08-w3-default-path-acquisition-blocked.log`):

```
ELM_DEPENDENCY_AUTHORITY=RECONCILED packages=8 manifests=6 set_fingerprint=sha256:68d78be1…
ELM_DEPENDENCY_ACQUISITION=DISPOSABLE_NON_POLICY_PROJECT dir=…/dependency-hydration
ELM_DEPENDENCY_ACQUISITION_REGISTRY=package.elm-lang.org (default TLS verification)
-- PROBLEM LOADING PACKAGE LIST ------------------------------------------------
    https://package.elm-lang.org/all-packages
    InternalException (HandshakeFailed (Error_Protocol "certificate has unknown CA" UnknownCa))
HALT_ELM_KERNEL_PREPARATION: dependency acquisition failed: the admitted compiler could not materialise the committed package set into ELM_HOME
EXIT=1
```

`curl` reaches the same site (200) and github.com (302) because it trusts the host CA
store; the Elm binary does not. This is the operator-host TLS interception already recorded
in the parent line of work (`docs/acts/ACT-CLINEMM-APPLICATION-VERIFICATION-01/RECON.md` P5)
— a **host condition, not a source defect**. The failure still propagated exactly as
designed: acquisition refused and no verification, builder or consumer ran.

Per the ACT, no sandbox, TLS-verification, privilege or host-cache change was made to
manufacture readiness, and this run is **not** reported as a GREEN.

### Narrowest legitimate local witnesses actually executed

| # | Witness | Result |
| --- | --- | --- |
| 1 | Production reconciliation snippet extracted from the committed file and invoked with the production `bun -e` shape | `ELM_DEPENDENCY_AUTHORITY=RECONCILED packages=8 manifests=6 set_fingerprint=sha256:68d78be1…` (`receipts/01-w2-reconcile.out`) |
| 2 | The EXACT production-emitted disposable `elm.json` + production `Main.elm` compiled offline against an isolated copy of an ELM_HOME (seeded/synthetic input, labelled) with the pinned 0.19.2 compiler | `EXIT=0`, `Verifying dependencies (0/8)…(8/8)`, `Dependencies ready!`, `Success! Compiled 1 module` (`receipts/01-w2-reconcile-offline-manifest-compile.log`) |
| 3 | Host cache content verified against the unchanged commitment via the existing verifier | `ok=true reasons=[]`, all 8 committed digests observed |

Witness 2 validates the manifest/compile leg only; it does not claim the network
acquisition leg ran.

### Seeded-path production run (explicit opt-in — NOT the default path)

Fresh export `/tmp/ci03c1-seeded` at `ef1712287` + repaired script (sha256 `b994c870…`),
no `vendor/*.js`, `ELM_DEPENDENCY_CACHE=/tmp/elm-home`, `ELM_ADMIT_ARCHIVE`/`ELM_BIN`/
`ELM_HOME` unset. Chronological stage order observed
(`receipts/02-w3-seeded-path-production-run.log`), `EXIT=0`:

1. Compiler admission: pinned asset digest observed `8b02a7fa…`, binary sha256
   `3e65ac3e2817b89530775fc6664bc20fd7e7c5cd041bbb09eba5722a1037dc8b`, resolver
   `ELM_VERSION=0.19.2`, gate inventory 6 kernels.
2. `ELM_DEPENDENCY_ACQUISITION=SEEDED_CACHE (explicit opt-in, still verified below)`.
3. Verification BEFORE any builder: `ELM_DEPENDENCY_COMMITMENT=VERIFIED packages=8
   set_fingerprint=sha256:68d78be1…` plus all eight `ELM_DEPENDENCY_PACKAGE=… content_digest=…`
   lines equal to the commitment (`elm/core@1.0.5 15b37114…`, `elm/json@1.1.4 41ebaafe…`,
   `elm/random@1.0.0 e2b41e9d…`, `elm/time@1.0.0 03dbd489…`, `elm/bytes@1.0.8 0a558cc9…`,
   `elm/html@1.0.1 5335142a…`, `elm/virtual-dom@1.0.5 5fae586e…`,
   `elm-explorations/test@2.2.0 2afc1fbe…`).
4. All six unchanged builders ran sequentially in gate order, each reporting compiler
   sha256 `3e65ac3e…`; `task-work-ledger` emitted fresh provenance (build input digest
   `sha256:04bf014f598370af95afd4125be1a84c6fbb03a4cccdcc113bda7667a8401b5f`,
   `ELM_POLICY_KERNEL_PROVENANCE=PUBLISHED kernels=6`).
5. Unchanged gate: `Elm policy kernels: OK (6 kernels present and hash-verified)` with
   artifact digests `background-notify-authority b0fd250dcff001d1fc06f48cca5e74b039689f16978a528d048b0440aca82b40`,
   `completion-authority a65e3bc4fe84c56fb3d03933098c59907f2648ee2ff2f08b4c238709eae61dfa`,
   `completion-continuation-control 89f9a36bcf9d1206a34e12fe9a108bfe4bbb9ab16c3b194bd7eaccbac63592aa`,
   `deferred-completion-barrier 30dbf762b0ce1ba292f28fef186fac977903cc02837c457ed047dbfeb9d48bbb`,
   `task-header-orchestration f7bd1739beaf6aaeb0c51098787ff37cb9a3c1214c537d855d4c2c75a3e4eb91`,
   `task-work-ledger 79e2529c7e7def8160a84cf65e819a0c300a72c6e9cbe7bf50374f1f8c7b14cf`;
   `ELM_POLICY_KERNEL_PREPARATION=OK kernels=6 platform=darwin-arm64 elm=0.19.2`.

Direct evidence that verification precedes the builders, that all six production builders
still compile, and that the unchanged gate returns zero with a nonzero exact kernel count —
under the seeded path only.

### Negative controls (real production boundary; fixtures labelled)

| Control | Input | Observed |
| --- | --- | --- |
| Altered dependency content | copied cache, bytes appended to `elm/core/1.0.5/src/Basics.elm` | `ELM_DEPENDENCY_COMMITMENT=MISMATCH EXTERNAL_PACKAGE_CONTENT_MISMATCH committed=sha256:15b37114f98ace77 actual=sha256:fdb419c322faa11c` → HALT, `EXIT=1`, **0** builders attempted (`receipts/03-…`) |
| Missing dependency content | copied cache, `elm/html/1.0.1/src` removed | `EXTERNAL_PACKAGE_CONTENT_MISMATCH` + `EXTERNAL_PACKAGE_FILE_COUNT_MISMATCH committed=6 actual=1` → HALT, `EXIT=1` (`receipts/04-…`) |
| Unavailable acquisition input | `ELM_DEPENDENCY_CACHE` dir with no `0.19.2/packages` | `HALT … ELM_DEPENDENCY_CACHE must contain 0.19.2/packages`, `EXIT=1` (`receipts/05-…`) |
| Unpinned manifest dependency (**synthetic fixture**) | isolated export whose commitment fixture drops `elm-explorations/test` | `ELM_DEPENDENCY_AUTHORITY=REFUSED MANIFEST_DEPENDENCY_UNPINNED` ×4 → HALT, `EXIT=1`, before acquisition (`receipts/06-…`) |
| Manifest version drift (**synthetic fixture**) | isolated export with `background-notify-authority` `elm/core` → `1.0.2` | `ELM_DEPENDENCY_AUTHORITY=REFUSED MANIFEST_DEPENDENCY_UNPINNED … elm/core@1.0.2` → HALT, `EXIT=1` (`receipts/07-…`) |
| Acquisition failure stops the consumer | repaired script, default path on this host | `HALT … dependency acquisition failed`, `EXIT=1`; no `ELM_DEPENDENCY_COMMITMENT` line, no builder (`receipts/08-…`) |

## Host receipts, hygiene, production/gate conservation

| Gate | Result |
| --- | --- |
| `bash -n scripts/build_elm_policy_kernels.sh` | `SYNTAX_OK` |
| `git diff --check` (ACT-owned source) | clean (`DIFF_CHECK_CLEAN`) |
| `bun run verify:repository-hygiene` | `EXIT=0` — `repository-root hygiene gate PASS: 23327 tracked paths, 0 ephemeral root fixtures` (`receipts/09-…`) |
| `apps/vscode: bunx tsc --noEmit` | `EXIT=0` (`receipts/11-…`) — host receipt only; it does not override the differently-prepared clean-checkout typecheck failure the parent recorded |
| YAML parse of `.github/workflows/ext-vscode-test.yml` | `YAML_OK jobs=detect-changes,quality-checks,vscode-test,test-platform-integration,test,qlty` (`receipts/10-…`) |
| `shellcheck` | **NOT_AVAILABLE** on this host (recorded honestly) |
| `actionlint` | **NOT_AVAILABLE** on this host (recorded honestly) |

Conservation verified: the gate inventory is still the same six kernels read from
`ELM_POLICY_KERNELS`; `check-elm-policy-kernels.ts`, `external-dependency-commitment.ts`,
`elm-external-packages.commitment.json`, `elm_toolchain.sh`, the six `build-elm.sh`,
the workflow and the six kernel manifests are **unchanged blobs**. Compiler admission,
digest pinning, resolver precedence, commitment content verification and the publication
boundary are untouched. No `.changeset` entry, no new Python dependency, no new dependency
of any kind.

## Platform, hosted status, remaining obligations

- **Platform actually exercised: `darwin-arm64`** (macOS, this host). No Linux x64 witness
  and no GitHub-hosted run. A real network-capable macOS default-path GREEN would prove
  bounded bootstrap behaviour but would still not be Linux/hosted qualification; here even
  that was blocked by host TLS interception.
- **Hosted status: NOT EXECUTED.** No push, tag, dispatch, Marketplace, VSIX, credential or
  remote-settings change. The operator obtains a fresh hosted run on the repaired subject.
- **Precise remaining proof obligation (D2):** one clean, network-capable, non-intercepted
  run of the exact workflow step `bash scripts/build_elm_policy_kernels.sh` from the
  repository root with `ELM_DEPENDENCY_CACHE` and `ELM_ADMIT_ARCHIVE` both unset, starting
  from an empty isolated `ELM_HOME` and an absent kernel bundle, showing in order:
  acquisition (packages + registry) → `ELM_DEPENDENCY_COMMITMENT=VERIFIED packages=8` →
  six builder passes → `check:elm-policy-kernels` zero. Preferred on a Linux x64 runner
  (`ubuntu-latest`).
- **Parent CI-03 remains PARTIAL.** This ACT repairs only the bootstrap-order defect. The
  parent's separate unresolved findings are untouched and still open: the clean-checkout
  `ci:check-all` typecheck diagnostic and the bridge-suite failures (only three
  representative failing files were baseline-compared; complete baseline-relative
  attribution of all 30 failing tests and the TS2322/other aggregate diagnostics belong to
  independent ACTs). No CI-01/CI-02 reopening, no new proof gate for unrelated CQ; full
  `ci:check-all`/bridge-suite GREEN was not and is not a C1 prerequisite.
- Trailing-whitespace residue in historical frozen logs was **not** rewritten; if any is
  found it is batched separately as P2 non-blocking.
