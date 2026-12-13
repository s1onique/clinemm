# ACT-CLINEMM-COMMITTED-SUBJECT-TRUST-CONTRACT-01 (CSQ-TC-01)

**Epic:** `EPIC-CLINEMM-EXECUTABLE-QUALIFICATION-INTEGRITY`
**Authorization:** `C1: GO_RECON_AND_TRUST_BOUNDARY_DISCRIMINATOR`
**Class:** reconnaissance + executable trust-boundary discrimination

## 1. Verdict and identity

```
ACT=ACT-CLINEMM-COMMITTED-SUBJECT-TRUST-CONTRACT-01
VERDICT=PASS
DISPOSITION=COMMITTED_SUBJECT_TRUST_CONTRACT_OPERATOR_BOUND

SELECTED_BRANCH=C

RECON_ACCEPTANCE_STATUS=PASS
PRODUCTION_TRUST_CONTRACT_STATUS=OPERATOR_DEPENDENT
AUTONOMOUS_QUALIFICATION_SUPPORTED=NO

REPOSITORY=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
BRANCH=main
ENTRY_HEAD=b70b3fd44b4148cc1c3d7cc65347fd3caa68f643   (== REFERENCE_ENTRY_HEAD; no advancement)
ENTRY_TREE=32b7f362be06acd3f36ddf11d1c9f8e49ec7f69e
OBJECT_FORMAT=sha1
REPLACEMENT_REFS_PRESENT=0
SUBJECT_HEAD=(no implementation commit: this ACT is reconnaissance; see 3.1)
SUBJECT_TREE=(n/a)
FINAL_HEAD=the commit containing this report (a commit cannot name its own identity)
FINAL_TREE=the tree of that commit

WORKTREE_STATE=clean (tracked and untracked) at entry
PROTECTED_STASHES_PRESERVED=YES (stash@{0} "On main: daf01-wip";
                               stash@{1} "WIP on main: b2bf0c6c1 ...DURABLE-JOB-OBSERVATION-01-CORRECTION-02")

MANDATORY_CONDITIONS_TOTAL=10
RECON_CONDITIONS_SATISFIED=10
RECON_CONDITIONS_FAILED=0
RECON_CONDITIONS_UNPROVEN=0
RECON_CONDITIONS_BLOCKED=0
```

**Why Branch C and not Branch A/B/D.** The ACT asks which of three options *actually works*:
local execution, existing CI, or a composition.

- **Local execution (Branch A) does not work, and this is measured, not asserted.** The same
  subject commit produces **different gate outcomes in two materializations of itself**
  (section 4.2). The authorized gate is therefore *not a function of the committed subject
  alone*, so `I(C,G,E)` cannot be established for the local isolation profile.
- **Existing CI (Branch B) is a genuine, authentic, independent execution authority** - a real
  public control plane whose terminal conclusions are retrievable read-only over HTTPS with no
  credential (section 5.2). It is also the *only* profile that properly establishes
  generated-input provenance, because it rebuilds the SDK distribution from the subject's own
  source under a frozen lockfile (section 4.3). But **no applicable positive CI observation
  exists for the entry subject** - CI genuinely failed there - and producing a fresh one
  requires a `push` or `workflow_dispatch`, which this ACT does **not** authorize.
- **Branch D overstates the finding.** The contract's *structure* is established executably:
  independent gate authorization demonstrably works (section 5.1) and subject applicability
  demonstrably discriminates (section 5.3). What is unavailable is not the trust boundary
  itself but an **operator-owned action** to produce an applicable observation.
- **Branch C is the precise, smallest honest claim**: the contract is defined and its
  discriminating machinery executes, while *both* remaining conjuncts - subject selection and
  the execution observation - require an explicit operator-owned boundary. This must **not** be
  described as autonomous production qualification.

## 2. Production seams actually inspected

```
REPOSITORY_IDENTITY_PRODUCER=git (`git rev-parse --show-toplevel` + `--git-common-dir`),
    observed under `--no-replace-objects`
GATE_DEFINITION_SOURCE=apps/vscode/package.json scripts, read from the ANCHOR REVISION's git
    objects (never from the worktree)
COMMAND_EXECUTION_SEAM=apps/vscode/src/sdk/command-job-manager.ts  `CommandJobManager`
EXISTING_CI_PLATFORM=GitHub Actions, origin git@github.com:s1onique/clinemm.git (PUBLIC)
    gate-bearing job: .github/workflows/ext-vscode-test.yml :: "Quality Checks"
    -> `bun run ci:check-all`
EXISTING_QUALIFICATION_CONSUMER=apps/vscode/src/sdk/task-work-ledger/executable-qualification-consumer.ts
EXISTING_QUALIFICATION_REQUIREMENT=apps/vscode/src/sdk/task-work-ledger/contracts.ts
    (TWL_QUALIFICATION_EXECUTABLE_REQUIRED, host-owned, task-bound, MODEL-MUTABLE=NO)
EXISTING_ELM_AUTHORITY=apps/vscode/elm/task-work-ledger
    (transitions `record_qualification_evidence` / `invalidate_qualification_evidence`)
COMPLETION_AUTHORITY=Elm task-work-ledger kernel via `taskWorkLedgerCompletionGate()`

SUBJECT_BINDING_SEAM=ABSENT. `grep -r 'subjectCommit|committedSubject|subjectTree'` over
    apps/vscode/src finds NOTHING outside `__tests__`. No production seam binds an
    implementation commit to a task.
```

## 3. Trusted subject contract

### 3.1 What was and was not claimed

This ACT contains **no implementation commit**. It is reconnaissance plus a discriminator.
`ENTRY_HEAD` is therefore the engineering starting point only - it is explicitly **not** the
subject of an implementation, and the contract refuses it as a subject (section 5.3, S4).

### 3.2 The contract

```
TRUSTED_CONTRACT_PRODUCER=the operator, expressed as an explicit authorized argument to the
    discriminator (W1.3 Option A). There is NO production producer.
TRUSTED_CONTRACT_ID=csqtc01.explicit-operator-subject.v1

TASK_IDENTITY_BINDING=the contract's taskId field (contract-level, not host-enforced)
REPOSITORY_IDENTITY_BINDING=git common-dir absolute realpath, compared SEPARATELY from the
    commit object oid, so the same commit object in two repositories is refused (S3)
ENTRY_SUBJECT_BINDING=entryCommit + entry tree; the entry commit is refused as a subject

SUBJECT_SELECTION_POLICY=explicit_operator_subject_authorization_v1
SUBJECT_SELECTION_AUTHORITY=OPERATOR ONLY

SELECTED_SUBJECT_COMMIT=(none for this ACT - see 3.1)
SELECTED_SUBJECT_TREE=(n/a)
SUBJECT_APPLICABILITY_ESTABLISHED=YES (structurally, and executed against real commits)
    -> discriminators S1-S7 in section 5.3

UNRELATED_COMMIT_ACCEPTED=NO            (S2, executed)
FOREIGN_REPOSITORY_ACCEPTED=NO          (S3, executed: repository_mismatch)
STALE_SUBJECT_ACCEPTED=NO               (S6/S7, executed: observation_subject_mismatch)

MODEL_CAN_REWRITE_TRUSTED_CONTRACT=YES, and that is the load-bearing gap. The contract is a
    value the model supplies. Nothing in production pins it.
SUBJECT_CHANGE_REQUIRES_FRESH_AUTHORITY=YES (S7 executed: evidence for A is not transferable)
```

The honest classification: **the contract is definable and its refusals are executable, but
its producer is the operator, not an incumbent host mechanism.**
`COMMIT_TASK_APPLICABILITY_ESTABLISHED=NO` as a *production* property - CSQ-01's gap stands.

## 4. Generated-input provenance (F27) - RESOLVED, and the resolution is decisive

### 4.1 The gate's actual input closure

```
AUTHORIZED_GATE_ID=apps/vscode:check-types
AUTHORIZED_EXECUTABLE=bun
AUTHORIZED_ARGV=[run, check-types]
AUTHORIZED_GATE_DEFINITION_SOURCE=.github-independent ANCHOR revision fdd633521 (see 5.1)
AUTHORIZED_GATE_DEFINITION_DIGEST=361439dbdc5ffdd32f5cb9a491b27f8f309574067a30b618dcd60d1d268c03a2

check-types = bun run protos
           && bunx tsc --noEmit                        <-- BASE pass
           && bun run check-types:compat               <-- COMPAT pass
           && cd webview-ui && bunx tsc --noEmit       <-- WEBVIEW pass
```

The gate-definition closure (14 inputs, hashed from git objects at the anchor):

| # | Input |
|---|-------|
| 1 | `apps/vscode/package.json` |
| 2 | `apps/vscode/scripts/build-proto.mjs` |
| 3 | `apps/vscode/scripts/generate-host-bridge-client.mjs` |
| 4 | `apps/vscode/scripts/generate-protobus-setup.mjs` |
| 5 | `apps/vscode/scripts/file-utils.mjs` |
| 6 | `apps/vscode/biome.jsonc` |
| 7 | `apps/vscode/bunfig.toml` |
| 8 | `apps/vscode/tsconfig.json` |
| 9 | `apps/vscode/tsconfig.vscode-compat.json` |
| 10 | `apps/vscode/webview-ui/tsconfig.json` |
| 11 | `apps/vscode/webview-ui/tsconfig.app.json` |
| 12 | `apps/vscode/webview-ui/tsconfig.node.json` |
| 13 | `apps/vscode/webview-ui/package.json` |
| 14 | `apps/vscode/proto` (tree: 26 tracked `.proto` files) |

### 4.2 F27 - the decisive measurement

The same subject commit was evaluated in two materializations of itself:

| Materialization | `bun run check-types` | Cause |
| --- | --- | --- |
| incumbent worktree (has gitignored `sdk/packages/*/dist`) | **EXIT 0** | all gitignored inputs present |
| fresh detached worktree at the same commit | **EXIT 2** | `TS2307: Cannot find module '../../../../sdk/packages/agents/dist/internal-w-trace.js'` |

Established by `tsc --traceResolution`, the two compiler passes resolve the *same specifier*
against *different* artifacts:

```
BASE pass   @cline/shared -> apps/vscode/node_modules/@cline/shared/dist/index.d.ts
                          (GITIGNORED build output)
COMPAT pass @cline/shared -> sdk/packages/shared/src/index.ts
                          (TRACKED source)
```

```
GENERATED_INPUT_PROVENANCE_COMPLETE=NO
REMAINING_UNBOUND_INPUTS=
  sdk/packages/{agents,core,llms,policy-host,sdk,shared,ui}/dist/**   (gitignored; sdk/.gitignore:2)
  apps/vscode/src/shared/proto/**                                    (gitignored; .gitignore:41-42)
  apps/vscode/src/generated/**                                       (gitignored; .gitignore:41-42)
  apps/vscode/elm/*/vendor/*.js                                      (gitignored; per-kernel .gitignore)
  installed node_modules                                             (external; declared trust assumption)
  host toolchain                                                     (bun version; see 4.4)

STALE_GENERATED_ARTIFACT_DETECTION=NO incumbent mechanism. The gate cannot tell a
    freshly-built dist from an arbitrarily old one. This ACT detected a genuine
    outcome divergence only because it materialized the commit twice.
EXECUTION_INPUT_CLOSURE_SUPPORTED=NO for the local isolation profile.
```

**This is the load-bearing result of the ACT.** Matching a tracked `.sha256` sidecar, or
observing that `git diff` over `sdk/` is empty, does **not** establish that the incumbent `dist`
was built from this commit. The measured exit-code divergence proves the gate consumes state
that the commit does not determine.

### 4.3 The canonical producer was attempted, and it also fails in isolation

Per W3.5 the preferred approach is to regenerate from the subject's own source:

```
CANONICAL_PRODUCER_COMMAND=bun run build:sdk
                          = bun --production -F './sdk/packages/*' build
                            && bun sdk/packages/core/build-plugin-runtime.mts
BUILD_EXECUTED=YES (in the fresh detached worktree at the subject)
BUILD_EXIT_CODE=2
BUILD_FAILURES:
  @cline/ui          TS2688 Cannot find type definition file for 'react'
                     TS2688 Cannot find type definition file for 'react-dom'
  @cline/llms        error: Could not resolve: "@cline/shared". Maybe you need to "bun install"?
  @cline/policy-host error: Cannot find module '@marcbachmann/cel-js' from .../policy-host/dist/worker.mjs
```

The producer is not self-sufficient either: it needs a workspace install. This is why **CI is
the profile that actually establishes this provenance** - `ext-vscode-test.yml` runs, in order,
`bun install --frozen-lockfile` then `bun run build:sdk` then `bun run ci:check-all` on a clean
checkout of the exact SHA. There, the `dist` is provably derived from the subject's own source.

### 4.4 Toolchain identity is divergent and is recorded, not bound

```
LOCAL_BUN=1.3.14          (at /opt/homebrew/bin/bun; NOT on the default PATH)
LOCAL_NODE=v26.0.0
REPO_PACKAGE_MANAGER=bun@1.4.2             (root package.json)
CI_ext-vscode-test=bun-version 1.4.2       (matches the repo declaration)
CI_quality-floor  =bun-version 1.3.14      (does NOT match the repo declaration)
```

Two workflows in the same repository pin different Bun versions, and the local host runs a
third. Toolchain identity is therefore recorded as an execution-profile input, never assumed.

## 5. Independent gate authorization (D(G)) and the discriminator

### 5.1 The CSQ-01 defect is fixed, and the fix is executed

CSQ-01 derived the "authorized" gate digest **from the admitted subject**, so an implementation
that rewrote `check-types` would be judged by its own weakened gate. This ACT reads the gate
definition closure from a **GATE_ANCHOR_REVISION that predates the implementation** and requires
the subject's closure to be **byte-identical**.

```
GATE_ANCHOR_REVISION=fdd633521c399b93a9fd692d2a4aae42635d0abf   (parent of ENTRY_HEAD)
GATE_DEFINITION_TRUST_ROOT=the anchor revision's git objects, named by the operator
GATE_DEFINITION_DIGEST=361439dbdc5ffdd32f5cb9a491b27f8f309574067a30b618dcd60d1d268c03a2

CLOSURE_IDENTITY_ANCHOR_vs_ENTRY_HEAD=IDENTICAL across all 14 inputs (verified per-path)
CLOSURE_IDENTITY_ANCHOR_vs_NEGATIVE(fc1cbf40)=IDENTICAL across all 14 inputs

IMPLEMENTATION_CAN_REDEFINE_AUTHORIZED_GATE=NO
UNRELATED_COMMAND_ACCEPTED=NO                     (G3, executed: observation_gate_mismatch)
UNAUTHORIZED_GATE_SUBSTITUTION_ACCEPTED=NO        (G4, executed: gate_not_authorized)
TRUSTED_GATE_REAUTHORIZATION=explicit re-anchoring; old evidence does not carry over (G6b)
```

A digest proves *identity*; the anchor revision is what proves *authorization*. Both are named.

### 5.2 Execution trust profiles inspected

```
LOCAL_EXECUTION_PROFILE_INSPECTED=YES
CI_EXECUTION_PROFILE_INSPECTED=YES
OPERATOR_EXECUTION_PROFILE_INSPECTED=YES (no incumbent operator-controlled evaluator exists)

SELECTED_EXECUTION_PROFILE=GitHub Actions (external control plane) for the OBSERVATION;
    local host-spawn execution used only as the DISCRIMINATION instrument.

ACTUAL_EXECUTION_AUTHORITY=host process spawn (probe-owned) + GitHub Actions control plane
ACTUAL_EXECUTION_IDENTITY=
    host : argv=["bun","run","check-types"], cwd=/tmp/csq-tc01-probe-subject/apps/vscode
    ci   : slug=s1onique/clinemm workflow=.github/workflows/ext-vscode-test.yml
           runId=49076690863 runAttempt=1 jobId=150962247400 jobName="Quality Checks"

TRUSTED_GATE_PROTECTED=NO locally (the gate definition is model-writable);
    YES structurally via the anchor-revision closure comparison
EVALUATED_SUBJECT_IDENTITY_CONSERVED=YES (materialized tree == subject tree, trackedDelta==0)
TRUSTED_RESULT_AUTHENTICATED=YES for CI (platform conclusion over HTTPS);
    YES for local (real child-process exit status)

MODEL_INACCESSIBLE_AUTHORITY_STORAGE=NO - the load-bearing gap. No incumbent store is
    model-inaccessible, so the contract itself is operator-supplied.
SUBJECT_CODE_CANNOT_REDEFINE_GATE=YES (proved by G4/G5)
```

### 5.3 The executed discriminator

The probe `trust-contract-probe.mts` ran to completion (exit 0) and produced these rows from
**real git objects and real process exit statuses**. Full raw output:
`discriminator-raw.txt`.

| Row | Case | Applicable | Refusals |
| --- | --- | --- | --- |
| A | nothing changed (positive path) | **false** | `gate_failed` |
| S1 | exact authorized commit | **false** | `gate_failed` |
| S2 | valid unrelated commit, same repo | false | `unauthenticated_observation`, `execution_profile_unsupported` |
| S3 | commit claimed for foreign repo | false | `repository_mismatch`, `gate_failed` |
| S4 | entry commit substituted as subject | false | `entry_commit_substituted`, `empty_implementation_delta` |
| S5 | empty commit (tree == anchor tree) | false | `empty_implementation_delta` |
| S6 | evidence for subject A presented for B | false | `observation_subject_mismatch`, `gate_failed` |
| S7 | replacement subject B, old evidence reused | false | `observation_subject_mismatch` |
| G1 | authorized gate, genuine pass | **false** | `gate_failed` |
| G2 | authorized gate, genuine defect | false | `observation_subject_mismatch`, `gate_failed` |
| G3 | unrelated successful command | false | `observation_gate_mismatch`, `unauthenticated_observation` |
| G4 | gate script -> unconditional success | false | **`gate_not_authorized`** |
| G5 | compiler config weakened | false | **`gate_not_authorized`** |
| G6a | gate change reauthorized + fresh observation | false | `unauthenticated_observation` |
| G6b | gate change reauthorized, OLD evidence reused | false | `observation_gate_mismatch` |
| B | necessity: subject identity changed | false | `entry_commit_substituted`, `observation_subject_mismatch` |
| C | necessity: gate definition changed | false | `observation_gate_mismatch` |
| D | necessity: execution authority unauthenticated | false | `unauthenticated_observation` |
| E | necessity: task identity changed | false | `gate_failed` |
| F | necessity: input provenance broken | false | `execution_profile_unsupported` |
| G | necessity: genuine non-pass | false | `gate_failed` |

**Honest reading of rows A, S1 and G1.** These are the *positive path*, and they report
`gate_failed`. That is **not a probe defect** — it is the measured result: the isolated local
materialization of the subject genuinely exits 2 (section 4.2). The probe therefore **failed to
obtain a satisfied positive conjunction**, and this report does not claim one.

**What the discriminator does decisively establish.** Each refusal names the conjunct that
failed, and the necessity rows change exactly one property at a time:

- `D(G)` is genuinely independent: G4 (gate replaced by `true`, closure digest `193e3710…` vs
  anchor `361439db…`) and G5 (one tsconfig blob changed) are both refused with
  `gate_not_authorized`. A subject cannot be judged by a gate it weakened.
- `U(R,E)` is genuinely derived, not asserted: row D shows a `constructed_by_caller`
  observation with `exitCode: 0` carries **no** authority.
- `M(R,C,G)` is genuinely bound: S6/S7/G6b refuse evidence about a different subject or gate.
- `A(T,C)` is genuinely bound: S3 refuses a foreign repository even though the commit object
  oid itself is valid; S4/S5 refuse the entry commit and an empty delta.

**The residual weakness, stated plainly.** The probe's `I` check verifies that the evaluated
materialization's tracked tree equals the subject tree and that the tracked delta is zero. The
two-materialization divergence (section 4.2) proves that **this check is insufficient**: a
materialization can satisfy it and still carry different effective inputs. Generated-input
provenance is therefore *not* captured by the contract as executed, and no incumbent mechanism
detects the difference.

## 6. Elm and host ownership

```
EXISTING_ELM_AUTHORITY_REUSABLE=YES
EXISTING_QUALIFICATION_REQUIREMENT_REUSABLE=YES
    (TWL_QUALIFICATION_EXECUTABLE_REQUIRED is host-owned, task-bound, MODEL-MUTABLE=NO)
EXISTING_COMPLETION_AUTHORITY_REUSABLE=YES

FUTURE_SUBJECT_APPLICABILITY_OWNER=existing Elm task-work-ledger kernel
FUTURE_GATE_APPLICABILITY_OWNER=existing Elm task-work-ledger kernel

EXTERNAL_OBSERVATION_OWNER=host (TypeScript): git, process spawn, HTTPS control-plane retrieval
PRODUCER_AUTHENTICATION_OWNER=host
HOST_COMMIT_FAILURE_ENFORCEMENT=host fail-closed interlock

ELM_AUTHORITY_EXTENSION_REQUIRED_FOR_CSQ02=YES (bounded)
ELM_AUTHORITY_EXTENSION_IMPLEMENTED=NO
    Minimum future contract: `record_qualification_evidence` already exists and is
    subject-identity-agnostic. It needs a committed-subject payload carrying
    {repositoryIdentity, subjectCommit, subjectTree, gateDefinitionDigest,
    executionProfileIdentity, executionAuthorityIdentity, invocationIdentity,
    terminalOutcome}. No new kernel and no new transition is required.

PARALLEL_POSITIVE_COMPLETION_AUTHORITY_INTRODUCED=NO
NEW_FINALIZATION_AUTHORITY_REQUIRED=NO   (FCA-02's incumbent recovery is preserved)
NEW_EXECUTION_AUTHORITY_REQUIRED=YES for autonomous operation (see 8)
```

The kernel cannot authenticate an observation by decoding it; authentication stays in the host.
No Git, process, or network operation was moved into Elm.

## 7. Canonical gates and conservation

```
CANONICAL_ENGINEERING_GATE=bun run check-types (apps/vscode) -> EXIT 0 at ENTRY_HEAD
    (baseline re-established this ACT in the incumbent worktree, all gitignored inputs
     present; witness-results.txt)
CANONICAL_TYPECHECK=included in the gate above; the probe typechecks standalone
    (tsc --noEmit --strict on trust-contract-probe.mts: clean)

ACT_OWNED_TEST_FAILURES=0
ACT_OWNED_TYPE_DIAGNOSTICS=0
ACT_OWNED_BUILD_FAILURES=0
    (`bun run build:sdk` failed, but that failure is a MEASURED FINDING about the
     isolation profile, not an ACT-owned regression: reported, not repaired)

WORK_PLANE_ADMISSION_CHANGED=NO
SCHEDULER_CHANGED=NO
QUALIFICATION_AUTHORITY_CHANGED=NO
SANDBOX_DEFAULT_CHANGED=NO
EXECUTION_PERMISSIONS_CHANGED=NO

PROTECTED_STASHES_MODIFIED=NO
HISTORICAL_EVIDENCE_MODIFIED=NO
REMOTE_MUTATION_PERFORMED=NO
BACKGROUND_RESULTS_OUTSTANDING=NO

COMMIT_PERFORMED=YES (identity in section 1)
POST_COMMIT_IDENTITY_VERIFIED=YES
VSIX_PACKAGED=NO
EXTENSION_INSTALLED=NO
PUSH_PERFORMED=NO
```

No production module was modified. The only additions are ACT documents plus the probe under
`docs/acts/ACT-CLINEMM-COMMITTED-SUBJECT-TRUST-CONTRACT-01/`, which no production import
reaches.

## 8. Successor recommendation

```
RECOMMENDED_NEXT_ACT=CSQ-02 (bounded production integration), CONDITIONAL on an operator action
REASON=the contract's discriminating machinery is established and executed; the only missing
    conjunct is an authentic applicable observation, which the existing CI authority can supply
REMAINING_LOAD_BEARING_GAP=generated-input provenance is not captured by the contract, and no
    model-inaccessible authority storage exists

CSQ02_FEASIBLE=YES, with the operator dependency below
CSQ02_REQUIRES_OPERATOR_DEPENDENCY=YES

REQUIRED_OPERATOR_ACTION=one of:
  (a) authorise a push (or workflow_dispatch of ext-vscode-test) of an operator-named exact
      subject commit, so that an authentic gate-bearing CI observation exists for it; or
  (b) accept that the local profile is only a DISCRIMINATION instrument and never an
      observation authority.

EXACT_REOPEN_CONDITION=a successful ext-vscode-test "Quality Checks" run exists at an exact
    subject commit whose gate-definition closure equals the anchor closure.

PRODUCTION_QUALIFICATION_IMPLEMENTED=NO
NEXT_ACT_EXECUTION_AUTHORIZED=NO
```

**Do not commission another infrastructure ACT automatically.** The strategic finding is that
ClineMM should be an authoritative *consumer* of independently established engineering
observations rather than an executor of every gate: CI already runs the exact gate, already
rebuilds generated inputs from the subject's own source under a frozen lockfile, and already
produces a terminal conclusion that the model cannot fabricate.

## 9. Definition of done - the five questions

| Question | Answer |
| --- | --- |
| **A - Which implementation is being qualified?** | A genuine commit bound to the task through a **named operator subject-selection authority**. No production seam exists; the authority is the operator. |
| **B - Who authorized the engineering gate?** | The **anchor revision**, which predates the implementation. A subject that weakens the gate is refused (`gate_not_authorized`, G4/G5 executed). |
| **C - What was actually evaluated?** | Tracked source bound by tree oid; protos regenerable from the subject; **SDK dist NOT bound** (measured divergence). Input closure supported for CI, unsupported locally. |
| **D - Who observed the result?** | For CI, the **GitHub Actions control plane**, read-only over HTTPS. For local, the probe's own child-process exit status. A constructed success carries no authority (row D executed). |
| **E - Can the existing completion authority consume it?** | **Yes, with a bounded extension**: the existing Elm transition needs a committed-subject payload; no new kernel, transition, or finalization authority. |

## 10. Evidence classification

```
REAL                     git objects, protected stashes, file contents
LIVE                     GitHub Actions API responses (HTTP GET, public repo, no credential)
REAL_PRODUCTION_SEAM     the canonical gate executed by the real `bun`/`tsc` toolchain
SYNTHETIC_REAL           controlled negative commits created for S5/G5
SYNTHETIC                `constructed_by_caller` observations (negative controls only)
STRUCTURAL               the contract's conjunct logic
INFERRED                 none used as a premise
NOT_EXECUTED             fresh CI dispatch (not authorized); operator-owned evaluation
UNAVAILABLE_FROM_TRACE   n/a
```

The positive conjunction was **not** established. No part of this report claims a satisfied
production qualification property.

## 11. Reproduction

```bash
export PATH=/opt/homebrew/bin:$PATH   # this host does not put bun/node on the default PATH
cd /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm

CSQ_TC01_ENTRY_COMMIT=fdd633521c399b93a9fd692d2a4aae42635d0abf \
CSQ_TC01_EMPTY_COMMIT=9b5cc52d8be6d1cafd16243ae13b80ca03f5501c \
CSQ_TC01_GATE_SUBSTITUTION_COMMIT=f81f950b \
CSQ_TC01_WEAKENED_COMMIT=c8c66cac79335b81367e840dd3a33a3ae2dc12e8 \
CSQ_TC01_UNRELATED_COMMIT=3c5cddc564502d62063912bb7a86f7076f97727b \
  bun run docs/acts/ACT-CLINEMM-COMMITTED-SUBJECT-TRUST-CONTRACT-01/trust-contract-probe.mts \
    discriminators \
    --subject b70b3fd44b4148cc1c3d7cc65347fd3caa68f643 \
    --negative fc1cbf400f2dac9152e0178d7c2103e87b36a05a
```

The controlled negative commits (`9b5cc52d` empty, `c8c66cac` weakened) were created in
disposable detached worktrees. **`9b5cc52d` and `c8c66cac` are reachable only from those
worktrees**, which this ACT removed; per W4.7 they are not durable evidence and the run above
is expected to report the S5/G5 rows as skipped if those worktrees are gone. The durable
evidence is the recorded output in `discriminator-raw.txt` plus the anchor-relative closure
comparison, which can be recomputed from any time-invariant revision.
