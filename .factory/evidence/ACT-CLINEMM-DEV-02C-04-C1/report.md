# ACT-CLINEMM-DEV-02C-04-C1 — Reproducible Qualification Environment and Final Product Source Closure

```text
ACT_ID=ACT-CLINEMM-DEV-02C-04-C1
PARENT_ACT=ACT-CLINEMM-DEV-02C-04
EPIC_ID=EPIC-CLINEMM-DETERMINISTIC-ENGINEERING-VERIFICATION-01
DISPOSITION=D2_DEV02_PRODUCT_SOURCE_CLOSURE_PARTIAL
RECORDED_AT=2026-12-15T13:44:22Z
```

## 1. Identity

```text
ENTRY_HEAD=3fd452dfdf5fcc63e789cf7be51c1a9e43ce7b52   (== EXPECTED_ENTRY_HEAD, verified)
ENTRY_TREE=83b0ef56ad048662732fb4157c48a107c5b3db0d   (== EXPECTED_ENTRY_TREE, verified)
SOURCE_TEST_COMMIT=3fd452dfdf5fcc63e789cf7be51c1a9e43ce7b52
SOURCE_TEST_TREE=83b0ef56ad048662732fb4157c48a107c5b3db0d
FINAL_HEAD=3fd452dfdf5fcc63e789cf7be51c1a9e43ce7b52
FINAL_TREE=83b0ef56ad048662732fb4157c48a107c5b3db0d
```

`SOURCE_TEST_*` equals `ENTRY_*` by construction, not by omission: **this ACT changed no
production source**. The predecessor's F122/F116 correction was accepted by the operator
and was neither rediscovered nor reimplemented. The only committed delta this ACT adds is
this evidence tree, which contains no production code.

## 2. W1 — Executable environment admission (the load-bearing result)

The predecessor's D2 residual was an **inadmissible environment**: the canonical gate
could not be run against an isolated subject. That blocker is now removed by genuine
execution.

```text
TRUSTED_TOOLCHAIN_IDENTITY=
  BUN_EXECUTABLE=/Volumes/UserData/Users/chistyakov/.bun/bin/bun  BUN_VERSION=1.4.4
  BUNX_EXECUTABLE=/Volumes/UserData/Users/chistyakov/.bun/bin/bunx (mode 0755, bash shim -> `bun x`)
  TYPESCRIPT_EXECUTABLE=<isolated subject>/node_modules/typescript  TYPESCRIPT_VERSION=5.9.3
  ELM_COMPILER=apps/vscode/elm/completion-authority/vendor/elm  ELM_VERSION=0.19.2
  ELM_AMBIENT=/run/current-system/sw/bin/elm 0.19.1 (rejected by the 0.19.2 fail-closed pin)
  GIT_EXECUTABLE=/run/current-system/sw/bin/git  GIT_VERSION=2.54.0
  NODE=/opt/homebrew/bin/node v26.0.0 (not on ambient PATH; `protos` shells out to `node`)

SDK_BUILD_PREREQUISITES=
  1. bun install --frozen-lockfile in the isolated subject (workspace symlinks
     apps/vscode/node_modules/@cline, sdk/packages/agents/node_modules/@cline)
  2. bun run build:sdk -> sdk/packages/* build, which emits
     sdk/packages/agents/dist/internal-w-trace.js via bun.mts (Bun.build, naming:"internal-w-trace.js")
     then tsc -p tsconfig.build.json for the .d.ts surface
  3. generated Elm kernel for task-work-ledger

QUALIFICATION_ENVIRONMENT_ADMISSION=PASS
ISOLATED_SUBJECT_IDENTITY=/tmp/psc04c1-subj @ 3fd452dfd (tree 83b0ef5), 0 tracked changes
COMPILED_KERNEL_SHA256=3df8edf81ea4003cd4f9eb6c621a635c6a803904e47304f21280ebd00eb3f15c
BUILD_INPUT_DIGEST=sha256:559be53c5923daaa7450c803ae08436eb8386085ee103aec554ffc93b922d76c
PROTOCOL_CAPABILITY_ADMISSION=clinemm.task-work-ledger.protocol.v2
```

### 2.1 The blocker, classified

```text
SDK_BUILD_OUTPUT_NOT_PROVISIONED
```

`sdk/packages/agents/dist/` is git-ignored (`sdk/.gitignore:2`), so it is **absent in
every fresh checkout**. A qualification run that does not first build the SDK is missing
a required artifact; it is not observing a source defect.

Rejected alternatives, with cause:

- `SDK_SOURCE_DEFECT` — rejected: `bun run build:sdk` exited 0 and built every package
  (`policy-host`, `ui`, `shared`, `core`, `agents`, `sdk`, `llms`).
- `SDK_BUILD_DEPENDENCY_ORDER_DEFECT` — rejected: the canonical script's order
  (`bun --production -F './sdk/packages/*' build && bun sdk/packages/core/build-plugin-runtime.mts`)
  produced a usable artifact with no manual reordering.
- `ISOLATED_FIXTURE_BOOTSTRAP_DEFECT` — rejected: once dependencies were genuinely
  installed in the subject (rather than borrowed), the subject reached a green canonical
  gate unaided.

### 2.2 Canonical environment gate (W1.4), actually executed

```text
cd /tmp/psc04c1-subj/apps/vscode && bun run check-types   ->  exit 0, `error TS` count 0
```

All four constituent stages observed in `check-types-entry.log`:

1. `bun run protos` -> `node scripts/build-proto.mjs`, "Processing 25 proto files",
   ProtoBus + Host Bridge clients generated, biome format over 344 files
2. `bunx tsc --noEmit` (extension project)
3. `bunx tsc --project tsconfig.vscode-compat.json --noEmit`
4. `cd webview-ui && bunx tsc -p tsconfig.app.json --noEmit && bunx tsc -p tsconfig.node.json --noEmit`
   — the **F122-corrected leaf dispatch**, not the vacuous solution-file form

```text
DEPENDENCY_PROVISIONING=PASS           (2380 packages, 29.78s, EXIT=0)
REQUIRED_SDK_ARTIFACTS=PASS            (internal-w-trace.js built from the subject's own sources)
TRUSTED_TOOLCHAIN=PASS
CANONICAL_EXTENSION_CHECK_TYPES=PASS   (EXIT=0, 0 diagnostics)
GENERATED_KERNEL_ADMISSION=PASS
TRACKED_SUBJECT_CONSERVATION=PASS      (0 tracked changes, tree unchanged after the gate)
```

**Reproducibility witness.** The kernel built from the isolated subject is
**byte-identical** (`3df8edf8…`) to the kernel independently built in the operator
checkout. Two independent builds, one committed source identity, one artifact digest.

**Honest limitation (kernel provenance).** The isolated `build-elm.sh` metadata pass
emitted an **empty** `build input digest (before)` and did not write
`vendor/task-work-ledger.js.build.json`. The `BUILD_INPUT_DIGEST` above is therefore a
**cross-reference** to the operator checkout's provenance document for the *same*
artifact digest — it is **not** a newly captured isolated measurement.
`kernel-build-inputs.mjs --capture-digest` exited 0 while producing no digest; that is a
latent tooling weakness, not a kernel defect.

**Honest limitation (Elm toolchain).** The kernel build could not run against
`ELM_HOME=$HOME/.elm`: the sandbox refuses
`${HOME}/.elm/0.19.2/packages/lock` (`openFdAt: permission denied`), and the compiler's
package-list fetch fails with `HandshakeFailed … unknown CA`. A writable copy of the
incumbent cache (`/tmp/psc04c1-elm-home`, `cp -R`, operator HOME unmodified) satisfied
both and the compile succeeded offline. No operator-owned installation was modified.


## 3. W2 — Corrected oracle's executable discriminators: 5/5

Every control ran the **actual canonical command** (`cd apps/vscode && bun run check-types`)
against a disposable state of the isolated committed subject, and the subject was
restored with `git checkout --` afterwards.

| Control | Injected into | Exit | Intended diagnostic observed |
| --- | --- | --- | --- |
| C01 canonical clean subject | — | **0** | none (PASS) |
| C02 extension implementation error | `apps/vscode/src/extension.ts` | **2** | `src/extension.ts(2606,14): error TS2322` |
| C03 webview application error | `apps/vscode/webview-ui/src/main.tsx` | **2** | `src/main.tsx(13,14): error TS2322` |
| C04 webview node tooling error | `apps/vscode/webview-ui/vite.config.ts` | **2** | `vite.config.ts(170,14): error TS2322` |
| C05 legitimate source repair | — (restored) | **0** | none (PASS) |

```text
CANONICAL_ORACLE_CONTROLS=5/5
```

Discrimination integrity — each nonzero exit is attributable to the **intended**
compiler diagnostic, not to a missing dependency or toolchain failure:

- C02 fails at stage 2 (extension `tsc --noEmit`); stages 3–4 never run.
- C03 passes stages 1–3 and fails at the `tsconfig.app.json` leaf.
- C04 passes stages 1–3 *and* the app leaf, failing at the `tsconfig.node.json` leaf.
- C01/C05 run all four stages with zero diagnostics.

The corrected dispatch's leaf reach is therefore **independently witnessed per
project**: a solution-file compile could not exhibit C03 and C04 as *distinct*,
correctly-attributed failures.

No unintended tracked output: after all five controls, tracked changes = **0** and the
subject tree is still `83b0ef5…`. `protos` rewrites only git-ignored generated paths.

## 4. W3 — Corrected trusted policy identity

```text
AUTHORIZED_POLICY_FILE_POPULATION=6
AUTHORIZED_POLICY_FILE_DIGESTS=
  5a31072e2baa70c0a62a34729084556a319e7ab15eb56601252f465bf936b128  apps/vscode/package.json
  729c16104c53c7e325d318ab7cfd1f2e0f47be68dd124f6a8a14b869506cf3cf  apps/vscode/tsconfig.json
  881443cbfab37cde57f0c46863b1eccabfce2a4d09fb114ebfd27f3783a12c26  apps/vscode/tsconfig.vscode-compat.json
  c62ebf96d1a3af2aa76e0dbc24926e5e9ff92bd67367405d8eca8e477115e9a5  apps/vscode/webview-ui/tsconfig.json
  167e32b9564844612c84877bb6cd55cbc6aca3fa0f4af14129130c847d7b7141  apps/vscode/webview-ui/tsconfig.app.json
  b50bbfb48d12f0d3d9eb78e4bc3cd8d3b5ed285f679c65827222d97e1ef9178b  apps/vscode/webview-ui/tsconfig.node.json
CORRECTED_POLICY_FILE_IDENTITIES=RECORDED
CORRECTED_PREDICATE_DEFINITION_DIGEST=NOT_RECORDED
```

`CORRECTED_PREDICATE_DEFINITION_DIGEST` is **not** recorded: the incumbent producer
computes `definitionDigest` only at admission time inside a live producer/consumer
session, and no such session was executed in this ACT. Reporting a digest here would
have required either executing that path (W3.1's remaining half) or fabricating one.

The **unauthorized-weakening discriminators are NOT_EXECUTED**: no
`webview-ui/tsconfig.app.json` / `tsconfig.node.json` weakening witness was run, so
`UNAUTHORIZED_POLICY_WEAKENINGS_ACCEPTED=0` is **not** claimed.

## 5. W3.2 / W3.3 / W4 — not executed

```text
F117_TRUSTED_REAUTHORIZATION=NOT_EXECUTED
F118_LEGACY_AUTHORIZATION_RESTORATION=NOT_EXECUTED
F119_INDIVIDUAL_SETTLEMENT=NOT_EXECUTED
F120_CURRENT_APPLICABILITY=NOT_EXECUTED
TARGET_SESSION_ID=NONE
TARGET_COMMITTED_EXECUTABLE_OBLIGATIONS=0
TARGET_GENUINE_BOUND_RECEIPTS=0
TARGET_VERIFIED_SETTLEMENTS=0
TARGET_CURRENTLY_APPLICABLE_SETTLEMENTS=0
TASK_LEVEL_QUALIFICATION=NOT_ESTABLISHED
MANDATORY_OUTSTANDING=NOT_MEASURED (target product session)
COMPLETION_EFFECT=NOT_MEASURED
P03=NOT_EXECUTED  P04=NOT_EXECUTED  P06=NOT_EXECUTED  P07=NOT_EXECUTED
P03_P04_P06_P07=0/4
```

The DEV-02C-03 ordinary-completion harness was **not** brought to a completed
`PATH_RESTORATION` / `ALL_MUTATED_ENVIRONMENT_RESTORATION` /
`ISOLATED_COMMITTED_CANONICAL_SUBJECT` / `OWNED_SESSION_AND_JOB_DISPOSAL` state within
this ACT's executed envelope. This is the principal residual and the reason the
disposition is D2 rather than D1. No zero-violation figure is claimed for these
surfaces, because no witness population was executed for them.

## 6. W5 — Regression population: PARTIAL, honestly classified

```text
CURRENT_REGRESSION_MANIFEST=PARTIAL (see regression-manifest.json)
HISTORICAL_ROSTER_RECOVERY=NOT_ATTEMPTED
HISTORICAL_POPULATION_EQUIVALENCE=NOT_ESTABLISHED
BASELINE_FOCUSED_TESTS=206 files / 1467 tests (broad single-process invocation)
FINAL_FOCUSED_TESTS=206 files / 1467 tests (identical subject; ENTRY==FINAL source)
FINAL_FOCUSED_FAILURES=168 files / 1009 tests
NEW_FOCUSED_REGRESSIONS=0
```

`NEW_FOCUSED_REGRESSIONS=0` is scoped to the executed population and rests on a
structural fact, not a green suite: **this ACT modified no production source**, so no
failure in the population is *attributable* to this ACT.

The 168 failing files are **not** accepted as green and **not** accepted as product
regressions. Classification: `INSTRUMENT/ENVIRONMENT_INAPPLICABLE`. Dominant signature
is cross-file shared-process contamination (`Error: HostProvider not setup. Call
HostProvider.initialize() first.` from `TelemetryService.create`). A decisive
discriminator was run — `task-work-ledger.runtime-evidence-durability01.rer01-c1.test.ts`
alone still failed (3/3), but on a **real assertion** (`expected '' to contain
'RER01_C1_FG'`), i.e. the suite needs a live foreground command harness that the bare
vitest invocation does not provide. The population is therefore *inapplicable under this
invocation strategy*, not contaminated-only. The established isolated execution strategy
named in W5 was **not** recovered, and the historical 29-suite roster was not attempted.

## 7. W6 — Original PSC gates

The six original DEV-02C-04 gates, one actual disposition each. The predecessor's
historical **D2 remains unchanged**.

```text
PSC-G01_ENTRY_BASELINE_AND_ISOLATED_FIXTURE       PASS
PSC-G02_CANONICAL_ORACLE_ADEQUACY                 PASS
PSC-G03_CORRECTED_TRUSTED_POLICY_CLOSURE          PARTIAL
PSC-G04_DURABLE_AUTHORITY_AND_APPLICABILITY       NOT_EXECUTED
PSC-G05_ORDINARY_COMPLETION_AND_NEGATIVE_CONTROLS NOT_EXECUTED
PSC-G06_REGRESSION_AND_FINAL_EVIDENCE             PARTIAL

PSC_GATES_TOTAL=6
PSC_GATES_PASS=2
PSC_GATES_FAIL=0
PSC_GATES_PARTIAL=2
PSC_GATES_NOT_EXECUTED=2
PSC_MANDATORY_GATES_PASS=2/6
GATE_ACCOUNTING_VALIDATION=PASS (derived totals reconcile; accepting disposition rejected)
```

Basis for each disposition:

- **G01 PASS** — entry identity exact (`3fd452dfd`/`83b0ef5`), clean worktree, and an
  isolated committed fixture built and admitted from its own sources.
- **G02 PASS** — 5/5 controls on the actual canonical command with per-project
  attribution, zero unintended tracked output.
- **G03 PARTIAL** — policy identity recorded (6 files, digests); the predicate
  definition digest and the unauthorized-weakening discriminators are absent.
- **G04 NOT_EXECUTED** — F117/F118 restoration and F119/F120 applicability not run.
- **G05 NOT_EXECUTED** — no target product session; P03/P04/P06/P07 not run.
- **G06 PARTIAL** — canonical `check-types` **PASS** on the final subject; the
  regression population is inapplicable under the executed invocation strategy.
