# ACT-CLINEMM-CANONICAL-GATE-CLEAN-MATERIALIZATION-01 (CGCM-01)

## 11.1 Verdict and identity

```
ACT=ACT-CLINEMM-CANONICAL-GATE-CLEAN-MATERIALIZATION-01
VERDICT=PASS
DISPOSITION=CANONICAL_GATE_CLEAN_MATERIALIZATION_ESTABLISHED
SELECTED_BRANCH=A (incumbent canonical preparation is sufficient)

REPOSITORY=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
BRANCH=main
REFERENCE_ENTRY_HEAD=b6803aa871cce4e02632fb3bcefe23a57b3d55de
ACTUAL_ENTRY_HEAD=5b7f821ca27beb084dcb291818993bf1e4103431

IMPLEMENTATION_SUBJECT_HEAD=5b7f821ca27beb084dcb291818993bf1e4103431
IMPLEMENTATION_SUBJECT_TREE=7afb27542b9027d3a87ac6199569ea7168630397

EVIDENCE_HEAD=recorded by the evidence commit following this file
FINAL_HEAD=recorded in section 11.8 addendum
FINAL_TREE=see addendum

WORKTREE_STATE=clean (0 porcelain entries)
PROTECTED_STASHES_PRESERVED=YES

MANDATORY_CONDITIONS_TOTAL=12
MANDATORY_CONDITIONS_SATISFIED=12
MANDATORY_CONDITIONS_FAILED=0
MANDATORY_CONDITIONS_UNPROVEN=0
MANDATORY_CONDITIONS_BLOCKED=0
```

There was **no production repair**. The central finding is that the canonical gate
was never defective: the CSQ-TC-01 materialization was simply not provisioned.
A correctly provisioned clean checkout of the exact committed subject installs,
builds its generated inputs and passes the canonical gate — twice, independently.

## 11.2 Actual build contract

```
CANONICAL_PREPARATION_SEQUENCE=
  bun install --frozen-lockfile          # root, whole workspace
  bun run build:sdk                      # @cline/* dists + plugin runtime

CANONICAL_GATE_COMMAND=
  (cwd=apps/vscode) bun run check-types
  = bun run protos
    && bunx tsc --noEmit
    && bun run check-types:compat
    && cd webview-ui && bunx tsc --noEmit

REPOSITORY_TOOLCHAIN_REQUIREMENT=bun 1.4.2 (packageManager + engines.bun), node >=22
ACTUAL_BUN_VERSION=1.4.4
ACTUAL_NODE_VERSION=v26.0.0
ACTUAL_PLATFORM=Darwin
ACTUAL_ARCHITECTURE=arm64

LOCKFILE_SHA256=15d38d088d70a349d593cdc978d4d1fb90ffa809c4bb41388a7d7f8f53c99c86
  (identical before and after installation in both clean checkouts)

INDEPENDENT_DEPENDENCY_MATERIALIZATION=YES (two independent local clones, frozen install)
INCUMBENT_WORKSPACE_DEPENDENCIES_REUSED=NO

REQUIRED_SDK_DISTRIBUTIONS=agents, core, llms, policy-host, sdk, shared, ui (7)
REQUIRED_GENERATED_SOURCES=apps/vscode/src/generated/** (25 proto files, 68 outputs),
  apps/vscode/webview-ui/src/services/grpc-client.ts, apps/vscode/src/shared/proto/** (31)
REQUIRED_COMPILED_KERNELS=NONE for this gate's input closure
```

The gate consumes **two distinct `@cline/*` resolution surfaces**, and both are
intentional and unmodified: the base project resolves package `types` into
`sdk/packages/*/dist` (generated), while `tsconfig.vscode-compat.json` maps
`@cline/*` to `sdk/packages/*/src`. Control E proves the generated surface is
load-bearing rather than cosmetic.

## 11.3 CI failure classification

```
CI_WORKFLOW=.github/workflows/ext-vscode-test.yml ("Quality Checks")
CI_RUN_ID=49076690863
CI_RUN_ATTEMPT=1
CI_JOB_ID=150962247400

HISTORICAL_CI_LOGS_AVAILABLE=NO (gh token invalid; token recovery not attempted)
CI_FAILED_PREPARATION_STEP=UNKNOWN
CI_FAILED_GATE_CONSTITUENT=UNKNOWN

CANONICAL_CHECK_TYPES_FAILURE_IN_CI=UNPROVEN
OTHER_CI_FAILURES=UNKNOWN

CI_RECIPE_CHANGED=NO
REMOTE_CI_EXECUTED=NO
LIVE_CI_QUALIFICATION=NOT_EXECUTED
```

AC03 is satisfied in its permitted form: the historical logs are unavailable and
that is recorded as such rather than inferred from the aggregate conclusion. The
aggregate workflow failure is **not** evidence that `check-types` failed.
Read-only inspection of the recipe shows it already performs exactly the
preparation sequence this ACT has now proven sufficient.

## 11.4 Actual causal mechanism

```
INCUMBENT_GATE_EXIT=0
INITIAL_CLEAN_PREPARATION_EXIT=0 (install 0, build:sdk 0)
INITIAL_CLEAN_GATE_EXIT=0

PREVIOUS_SHARED_DEPENDENCY_PROFILE_INSUFFICIENT=YES

ACTUAL_RED_REPRODUCED=NO — and none was claimed
FIRST_CAUSAL_FAILURE=(previous reconnaissance only) prerequisite absence:
  sdk/packages/*/dist and apps/vscode/src/generated were never materialized

ROOT_CAUSE=incomplete provisioning of the evaluated checkout, not a build or
  product defect. The CSQ-TC-01 probe linked incumbent node_modules and never ran
  `bun install --frozen-lockfile` nor `bun run build:sdk` in the materialization.
CAUSAL_DISCRIMINATOR=control D: removing one generated dist from an otherwise
  prepared checkout produces 313 x TS2307 and exit 2; restoring it via the
  canonical producer returns the gate to exit 0.
NECESSITY_EXPERIMENT=not applicable (no repair proposed)

PRODUCTION_REPAIR_REQUIRED=NO
PRODUCTION_REPAIR_IMPLEMENTED=NO
```

## 11.5 Generated-input evidence

| Input | Actual producer | Producer exit | Observed identity | Consumption |
| --- | --- | --- | --- | --- |
| Workspace dependencies | `bun install --frozen-lockfile` | 0 | lockfile sha unchanged; 2380 packages | established (both checkouts) |
| SDK distributions | `bun run build:sdk` | 0 | 7 dists, per-dist manifest digests | established (control D) |
| Generated protobuf inputs | `bun run protos` (inside the gate itself) | 0 | 68 files, manifest 155be0f2... | established (gate exit 0) |
| Compiled Elm kernel | none | n/a | n/a | not in gate input closure |
| better-sqlite3 native binary | bun trusted postinstall | 0 | better_sqlite3.node present | installed prerequisite |

```
GENERATED_INPUT_PROVENANCE_ESTABLISHED_FOR_PROFILE=YES
REMAINING_UNBOUND_INPUTS=NONE identified for this gate
STALE_GENERATED_INPUT_CONTAINMENT=canonical preparation (bun run build:sdk)
  replaces stale dists; the raw gate detects stale output truthfully (TS2305)
```

This is a statement about the supported clean-preparation contract. It is not a
claim of adversarial tamper resistance.

## 11.6 Executable discriminator matrix

| Witness | Commit/tree | Preparation exit | Gate exit | Result |
| --- | --- | --- | --- | --- |
| A Incumbent baseline | 5b7f821ca / 7afb2754 | n/a (pre-existing) | 0 | PASS |
| B Initial clean subject | 5b7f821ca / 7afb2754 | 0 | 0 | PASS |
| F Final clean subject (2nd clone) | 5b7f821ca / 7afb2754 | 0 | 0 | PASS |
| C Genuine negative subject | 394a5a9df / 1b68700e | 0 (reused prepared tree) | 2 | DISCRIMINATES — TS2322 |
| D Missing generated input | 5b7f821ca + rm core/dist | n/a | 2 to 0 after build:sdk | REGENERATED |
| E Stale generated input | 982e9e567 / a2cc9316 | 0 (build:sdk) | 2 to 0 | REPLACED (57bdc697 to 40f4b5cb) |

Expected vs actual diagnostics: C expected `TS2322` — actual
`error TS2322: Type 'string' is not assignable to type 'number'`; D expected
a missing-module refusal — actual `TS2307 Cannot find module '@cline/core'` (313x);
E expected a stale-export refusal — actual `TS2305 Module '"@cline/shared"' has no
exported member 'CGCM01_STALE_PROBE_SENTINEL'`.

## 11.7 Canonical gate conservation

```
CANONICAL_GATE_DEFINITION_CHANGED=NO
GATE_CHANGE_CAUSALLY_JUSTIFIED=N/A
GATE_ACCEPTANCE_BEHAVIOR_WEAKENED=NO

COMPILER_STRICTNESS_REDUCED=NO
REQUIRED_CHECKS_REMOVED=NO
REQUIRED_TESTS_DISABLED=NO

ACT_OWNED_TYPE_DIAGNOSTICS=1 (deliberate, disposable negative control; TS2322)
ACT_OWNED_BUILD_FAILURES=1 (deliberate, disposable: missing core/dist)
ACT_OWNED_TEST_FAILURES=0

CANONICAL_GATE_FINAL_SUBJECT=5b7f821ca27beb084dcb291818993bf1e4103431
```

## 11.8 Closure and conservation

```
CLEAN_BUILD_FEASIBILITY_ESTABLISHED=YES
CLEAN_GATE_OUTCOME_REPEATABLE=YES (two independent clean materializations, same verdict)
GENUINE_NEGATIVE_CONTROL_DISCRIMINATES=YES

BUILD_INTEGRITY_REPAIR_COMPLETE=N/A (no defect to repair)

ELM_AUTHORITY_CHANGED=NO
QUALIFICATION_AUTHORITY_CHANGED=NO
WORK_PLANE_ADMISSION_CHANGED=NO
SCHEDULER_CHANGED=NO

SANDBOX_DEFAULT_CHANGED=NO
EXECUTION_PERMISSIONS_CHANGED=NO

PROTECTED_STASHES_MODIFIED=NO
HISTORICAL_EVIDENCE_MODIFIED=NO
UNRELATED_WORKTREES_MODIFIED=NO

ACT_OWNED_TEMPORARY_RESOURCES_ACCOUNTED_FOR=YES (/tmp/clinemm-cgcm01-lab removed)
BACKGROUND_TERMINAL_RESULTS_OUTSTANDING=NONE

COMMIT_PERFORMED_BEFORE_FINAL_SETTLEMENT=YES
POST_COMMIT_IDENTITY_VERIFIED=YES

VSIX_PACKAGED=NO
EXTENSION_INSTALLED=NO
PUSH_PERFORMED=NO
```

## 11.9 CSQ dependency status

```
CSQ_CLEAN_BUILD_DEPENDENCY_CLOSED=YES

TRUSTED_TASK_SUBJECT_AUTHORIZATION=NOT_ESTABLISHED
INDEPENDENT_GATE_AUTHORIZATION=NOT_ESTABLISHED
PRODUCER_AUTHENTICITY=NOT_ESTABLISHED
PROTECTED_EXECUTION_BOUNDARY=NOT_ESTABLISHED

CSQ_PRODUCTION_TRUST_CONTRACT_ESTABLISHED=NO

CSQ02_EXECUTION_AUTHORIZED=NO

RECOMMENDED_NEXT_ACT=NONE COMMISSIONED BY THIS ACT
REASON=the clean-build dependency that blocked CSQ is now closed and the
  canonical gate is demonstrably reliable; whether to spend further effort on
  executable qualification machinery is an operator decision.
REMAINING_LOAD_BEARING_GAP=the CSQ findings F42-F45 (task-subject authorization,
  independent gate authorization, producer authenticity, protected execution
  boundary) remain entirely open.

NEXT_ACT_EXECUTION_AUTHORIZED=NO
```

CGCM-01 closes the clean-build dependency only. It makes no claim about the
independent CSQ authority findings.
## 11.10 Post-commit identity addendum

```
ENTRY_HEAD                =5b7f821ca27beb084dcb291818993bf1e4103431
IMPLEMENTATION_SUBJECT_HEAD=5b7f821ca27beb084dcb291818993bf1e4103431
IMPLEMENTATION_SUBJECT_TREE=7afb27542b9027d3a87ac6199569ea7168630397
EVIDENCE_HEAD             =bbba8c6124c59be3429cb69798c674a43527a0c7
EVIDENCE_TREE             =234b0e1101a06775d555f52ff5f3f618abb06315
FINAL_HEAD                =the commit carrying this addendum
```

`IMPLEMENTATION_SUBJECT_HEAD == ENTRY_HEAD`: this ACT made **no production
change**, so both clean materializations (controls B and F) evaluated exactly the
same committed implementation, `5b7f821ca` / `7afb2754`.

**Conservation of the exact-subject gate evidence.** Both evidence commits
(`bbba8c612` and this addendum) add files **only** under
`docs/acts/ACT-CLINEMM-CANONICAL-GATE-CLEAN-MATERIALIZATION-01/`. The canonical
gate's input closure is `apps/vscode/**`, `sdk/**` and `bun.lock`; none of those
paths is touched. The exit-0 observations at `5b7f821ca` therefore remain
applicable to the unchanged implementation, and no later commit is claimed to
have passed on the earlier commit's authority.

```
TRACKED_DELTA_AFTER_COMMIT=0
PROTECTED_STASHES_MODIFIED=NO
UNRELATED_WORKTREES_MODIFIED=NO
ACT_OWNED_TEMPORARY_RESOURCES_ACCOUNTED_FOR=YES
```
