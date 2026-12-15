# ACT-CLINEMM-DEV-02-RELEASE-PREFLIGHT-01 — release-preflight record

```text
MODE=TERMINAL_PREFLIGHT_ONLY
ARCHITECTURAL_DEVELOPMENT=FROZEN
PLANNED_SOURCE_DEVELOPMENT=FROZEN
TERMINAL_DISPOSITION=D1 — DEV02_RELEASE_PREFLIGHT_QUALIFIED
```

No source, test, predicate, ledger, receipt or protocol change was made. The only
tracked delta this ACT delivers is this evidence record.

## W0 — Integrated-source reconciliation

```text
ENTRY_HEAD=1a7889ffdbdd25f26e41fc5f666c901b53d3a142
ENTRY_TREE=abf3d20bacc07b8729494c25abccdb185f7023f7
QUALIFIED_SOURCE_HEAD=da5adc698cd37dded7b86aa14215f72dd2416393
QUALIFIED_SOURCE_TREE=f7467610307862cfd573f4d234d15e61d59a5586
FINAL_HEAD=RECORDED_BY_THE_DELIVERY_COMMIT_DO_NOT_SELF_REFERENCE
ENTRY_BRANCH=main
ENTRY_WORKTREE_STATUS=CLEAN (tracked; `git status --short` empty)
ENTRY_PROTECTED_STASHES=2 CONSERVED (stash@{0} "On main: daf01-wip",
  stash@{1} "WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02")
OPERATOR_WORK_CONSERVED=true (no reset, rebase, revert or history rewrite performed)
```

The `ACCEPTED_EVIDENCE_ANCHOR` equals `ENTRY_HEAD`: the repository had **not**
moved since the reported qualification evidence, so the accepted source and
evidence anchors were reconciled rather than assumed.

Source delta `da5adc698..ENTRY_HEAD` is **exactly one commit** and is
**evidence-only**:

```text
DELTA_COMMITS=1  (1a7889ffd "…commit the terminal qualification evidence (D1)")
DELTA_FILES=15   (+852 / -0)
DELTA_SCOPE=.factory/evidence/ACT-CLINEMM-DEV-02C-04-C7-FINALIZATION/** only
PRODUCTION_SOURCE_FILES_CHANGED=0
TEST_FILES_CHANGED=0
```

### C7 replayed test patch — verified against its original identity

The operator-initiated `git pull --rebase` (reflog: `cc5a9bedc` → `5fd52351f`
→ `ae7c949ce`) replayed the C7 W2 commit. Identity is **equal**, not merely
similar:

```text
ORIGINAL_TEST_PATCH_ID=0537c369efd9ef1e55d8aecc2a5a44e943d3054e  (cc5a9bedc)
REPLAYED_TEST_PATCH_ID=0537c369efd9ef1e55d8aecc2a5a44e943d3054e  (ae7c949ce)
PATCH_IDENTITY=IDENTICAL
BLOB_IDENTITY (original == replayed == HEAD):
  task-work-ledger.applicability-authority-closure.dev03c1.w2-completion-pair.test.ts
    =2cb272e05016b12b0ca100e72d439d173413a031
  task-work-ledger.dev02c03.task-level-policy-composition.test.ts
    =adc51ca4df288d51d068715df72971e29d081bb9
  task-work-ledger.dev02c04c6.provenance-and-oracle-driver-protection.test.ts
    =2b1fc60135a4d0acac833bbd92d3daf990751a69
```

Both historical commits remain resolvable; nothing was rewritten.

## W1 — Inherited qualification uncertainty closed

The four previously reconciled core suites were re-executed **on the current
clean committed subject** in one incumbent `vitest` runner invocation:

```text
INHERITED_CORE_POPULATION=15 (4 files, 15 tests)
INHERITED_CORE_PASS=15
INHERITED_CORE_FAIL=0
INHERITED_CORE_EXIT=0
```

| suite | tests | result |
| --- | --- | --- |
| DEV02C01 execution-substrate controls | 5 | PASS |
| DEV02C02 subject applicability | 3 | PASS |
| DEV02C02 trusted predicate policy | 4 | PASS |
| DEV02C04 trusted policy authority | 3 | PASS |

```text
CANONICAL_EXTENSION_CHECK_TYPES=PASS (exit 0)
CANONICAL_EXTENSION_CHECK_TYPES_COMMAND=cd apps/vscode && bun run check-types
  (protos + biome + tsc + tsconfig.vscode-compat + webview app/node)
WORKTREE_AFTER_CHECK_TYPES=CLEAN (tracked)
```

No previously closed fixture investigation was reopened; no failure reproduced.

## W2 — Release-integrity preflight (six distinct boundaries)

Only incumbent mechanisms were used. Nothing new was built.

### 1. Generated Elm build-provenance production

```text
PROVENANCE_PRODUCTION=PUBLISHED (6 policy kernels)
COMMAND=bun apps/vscode/scripts/check-elm-policy-kernels.ts
RESULT=EXIT 0 — "Elm policy kernels: OK (6 kernels present and hash-verified)"
ELM_POLICY_KERNEL_PROVENANCE=PUBLISHED kernels=6
```

Per-kernel artifact digests were **published as observed values**, not inferred
from the absence of a defect:

```text
background-notify-authority     b0fd250dcff001d1fc06f48cca5e74b039689f16978a528d048b0440aca82b40
completion-authority            15c61e20468c36ac7bc3caed840c1012f5c5accbb0bcb96e0c748a00ad8d4f4c
completion-continuation-control 89f9a36bcf9d1206a34e12fe9a108bfe4bbb9ab16c3b194bd7eaccbac63592aa
deferred-completion-barrier     30dbf762b0ce1ba292f28fef186fac977903cc02837c457ed047dbfeb9d48bbb
task-header-orchestration       f7bd1739beaf6aaeb0c51098787ff37cb9a3c1214c537d855d4c2c75a3e4eb91
task-work-ledger                3df8edf81ea4003cd4f9eb6c621a635c6a803904e47304f21280ebd00eb3f15c
```

### 2 + 3. Material build-input freshness, artifact checksum and provenance validation

```text
KERNEL_BUILD_INPUT_DIGEST=sha256:ec98d3524a5ab98f58b8c6fb9cfd911ee62c464f270f225911d1cad3eee26c2e
KERNEL_ARTIFACT_SHA256=3df8edf81ea4003cd4f9eb6c621a635c6a803904e47304f21280ebd00eb3f15c
KERNEL_PROTOCOL_COMPATIBILITY=clinemm.task-work-ledger.protocol.v2
PROVENANCE_SCHEMA_VERSION=1
COMPILER_IDENTITY=elm 0.19.2 sha256:3e65ac3e2817b89530775fc6664bc20fd7e7c5cd041bbb09eba5722a1037dc8b
PROVENANCE_DOCUMENT=apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js.build.json
SIDECAR=apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js.sha256 (MATCHES)
MATERIAL_INPUTS_RECORDED=8 (elm.json, kernel-protocol.txt, scripts/build-elm.sh,
  scripts/kernel-build-inputs.mjs, src/Codec.elm, src/Domain.elm, src/Main.elm, src/Transition.elm)
```

The incumbent admission gate (`kernel-integrity.ts`) was exercised through its own
regression suites on the committed subject:

```text
SUITE=task-work-ledger.deterministic-execution-verification02a.dev02a-c3c5c1.kernel-admission
  -> 8 tests PASS
SUITE=task-work-ledger.deterministic-execution-verification02a.dev02a-c4c1.w3-kernel-compatibility
  -> 8 tests PASS
POPULATION=16/16 PASS, EXIT 0
```

### 4. Production staging consumer

```text
STAGING_CONSUMER=scripts/build_dogfood_vsix_lib.py::stage_elm_kernel_runtime_asset
  -> runtime-assets/task-work-ledger.js
WITNESS=dev02a-c3c5c1 P03 — "the REAL staging consumer emits bytes, checksum AND
  the mandatory provenance" -> PASS
```

### 5. Actual runtime-loader admission (not checksum alone)

```text
RUNTIME_LOADER_ADMISSION=ACCEPTED
SEAM=loadTaskWorkLedgerKernel(...) — the single admission seam used by both the
  source-qualification suites and the packaged extension
COMMAND=bun apps/vscode/scripts/probe-staged-kernel-capabilities.ts \
  elm/task-work-ledger/vendor/task-work-ledger.js
RESULT=EXIT 0 {"ok":true,"capabilities":["host_verification","executable_verification",
  "semantic_attestation"]}
```

### 6. Required kernel authority capability compatibility

```text
REQUIRED=host_verification, executable_verification, semantic_attestation
  (TWL_KERNEL_REQUIRED_AUTHORITY_CAPABILITIES)
DECLARED=host_verification, executable_verification, semantic_attestation
AUTHORITY_CAPABILITY_COMPATIBILITY=MATCH (3/3)
```

### Negative evidence — refuse stale / incomplete / incompatible

```text
ACCEPTANCE_OF_COMPATIBLE_ARTIFACT=PASS (loader admission + P03 staging witness)
REFUSAL_OF_INCOMPLETE_ARTIFACT=OBSERVED
  build_dogfood_vsix_lib.py:1124 BuildError "Elm kernel source missing in worktree:
  …/vendor/task-work-ledger.js — did …/build-elm.sh run?"
  build_dogfood_vsix_lib.py:1423 BuildError "extension/runtime-assets/
  task-work-ledger.js missing from VSIX (kernel=task-work-ledger)"
REFUSAL_OF_STALE_OR_INCOMPATIBLE_ARTIFACT=EXERCISED_BY_THE_INCUMBENT_SUITE
  (build_input_digest_mismatch / sidecar_digest_mismatch /
   protocol_compatibility_mismatch / authority_capability_mismatch refusals)
```

## W3 — Operator handoff

```text
ENTRY_HEAD=1a7889ffdbdd25f26e41fc5f666c901b53d3a142
QUALIFIED_SOURCE_HEAD=da5adc698cd37dded7b86aa14215f72dd2416393
QUALIFIED_SOURCE_TREE=f7467610307862cfd573f4d234d15e61d59a5586
FINAL_HEAD=RECORDED_BY_THE_DELIVERY_COMMIT_DO_NOT_SELF_REFERENCE

INHERITED_CORE_POPULATION=15 (4 files, 15 passed, 0 failed)
CANONICAL_EXTENSION_CHECK_TYPES=PASS (exit 0)

KERNEL_BUILD_INPUT_DIGEST=sha256:ec98d3524a5ab98f58b8c6fb9cfd911ee62c464f270f225911d1cad3eee26c2e
KERNEL_ARTIFACT_SHA256=3df8edf81ea4003cd4f9eb6c621a635c6a803904e47304f21280ebd00eb3f15c
PROVENANCE_PRODUCTION=PUBLISHED (6 kernels, schemaVersion 1, protocol v2)
STAGING_CONSUMER=ACCEPTED (real consumer witness P03); incomplete set REFUSED
RUNTIME_LOADER_ADMISSION=ACCEPTED (loader invoked; checksum alone not claimed)
AUTHORITY_CAPABILITY_COMPATIBILITY=MATCH (3/3 required capabilities)

RELEASE_BLOCKERS=[]
NONBLOCKING_RETAINED_DEBT=scripts/tests/test_build_dogfood_vsix.py fixture drift
RECOMMENDED_DOGFOOD_PROFILE=dogfood profile, no per-feature env override
OPERATOR_PACKAGING_READY=TRUE (for the DEV-02 verification architecture)

VSIX_PACKAGED=false
EXTENSION_INSTALLED=false
GUI_LAUNCHED=false
```

### Capability-selection configuration supported by the current product

Recorded from `apps/vscode/src/sdk/dogfood-feature-profile.ts`
(`DOGFOOD_FEATURE_REGISTRY`). **No capability was silently enabled** — the
stable/SDK default column is unchanged everywhere.

| feature id | classification | override env | stable | dogfood |
| --- | --- | --- | --- | --- |
| `task-work-ledger-enablement` | EXPLICIT_OPT_IN | `CLINEMM_TASK_WORK_LEDGER` | off | off |
| `twl-semantic-attestation` | EXPLICIT_OPT_IN | `CLINEMM_TWL_SEMANTIC_ATTESTATION` | off | off |
| `twl-executable-qualification` | DOGFOOD_DEFAULT_ON_QUALIFIED | `CLINEMM_TWL_EXECUTABLE_QUALIFICATION` | off | on |
| `twl-local-qualification-selection` | DOGFOOD_DEFAULT_ON_QUALIFIED | `CLINEMM_TWL_LOCAL_QUALIFICATION` | off | on |
| `twl-local-qualification-dogfood-default` | DOGFOOD_DEFAULT_ON_QUALIFIED | none | off | on |
| `twl-trusted-capability-set-selection` | DOGFOOD_DEFAULT_ON_QUALIFIED | `CLINEMM_TWL_LOCAL_QUALIFICATION` | off | on |
| `twl-dogfood-engineering-carrier` | DOGFOOD_DEFAULT_ON_QUALIFIED | none | off | on |
| `twl-executable-qualification-profile` | EXPLICIT_OPT_IN | `CLINEMM_TWL_QUALIFICATION_DEMONSTRATION` | off | off |
| `experimental-sandbox` | EXPLICIT_OPT_IN | `CLINEMM_EXPERIMENTAL_SANDBOX` | off | off |

```text
PRECEDENCE=explicit operator override > active profile default (frozen)
CAPABILITY_SELECTION_POLICY=EXPLICIT_TRUSTED_CAPABILITY_SELECTION
  — the profile makes the RESOLVER reachable; with no explicit
  CLINEMM_TWL_LOCAL_QUALIFICATION selection the composition delegates to the
  incumbent SINGULAR producer, so extension-typecheck stays OPT-IN
SDK_DEFAULT=NO_NEW_MANDATORY_CAPABILITY
EXCLUSIONS_JUSTIFIED=task-work-ledger-enablement (per-session/per-model operator
  authority), twl-semantic-attestation (model authority) — documented in-registry
```

### Retained debt (non-blocking) and its reopen condition

```text
DEBT=scripts/tests/test_build_dogfood_vsix.py fixture drift
MEASURED=python3 -m unittest scripts.tests.test_build_dogfood_vsix
  -> 74 tests, 1 failure + 9 errors, exit 1
PRE_EXISTING=true (no delta to scripts/** in da5adc698..ENTRY_HEAD; the suite is
  therefore identical at the accepted qualification subject)
CAUSE=the red cases build minimal staging/VSIX fixtures that predate the mandatory
  kernel + provenance requirements, so the strict helpers REFUSE an incomplete set
  (measured above). That is the required fail-closed behaviour, not a produced
  defect.
REOPEN_CONDITION=a red case failing against a COMPLETE artifact set (i.e. a
  compatible artifact being refused), or any delta to
  scripts/build_dogfood_vsix_lib.py
```

### Evidence attribution reconciliation (historical dispositions unchanged)

1. The C7 record's `auth-01` identity `dev03c1.w2-completion-pair` (3 tests) is
   the file `task-work-ledger.applicability-authority-closure.dev03c1.w2-completion-pair.test.ts`
   — the short id is the file's own suffix, not a different suite.
2. This ACT's canonical gate is `cd apps/vscode && bun run check-types` (protos +
   biome + tsc + tsconfig.vscode-compat + webview app/node), not a bare
   `bunx tsc --noEmit`. Only the canonical one is claimed here.
3. Environment fact (not a product defect): `node` (v26.0.0) and `bun` (1.3.14)
   are absent from the default non-interactive `PATH`;
   `/opt/homebrew/bin` and `/opt/homebrew/Cellar/node/26.0.0/bin` must be exported.

No historical disposition was rewritten, and no operator work was modified.
