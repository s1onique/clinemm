# Reviewed defects F1-F3 — disposition (ACT-CLINEMM-LQA-01-C2)

Classification: BOUNDED_QUALIFICATION_FIX_FORWARD. Test-infrastructure-only + evidence-only.
Production behaviour/authority delta: NONE.

## F1 (P0 for operator execution) — safe execution scope and review/run contract: CLOSED for the package

Observed incumbent launch configuration (read, unchanged):

| Source | Fact |
| --- | --- |
| `apps/vscode/.vscode-test.mjs` | `@vscode/test-cli` config: mocha BDD, timeout 20000, `require ./test-setup.js`, `workspaceFolder: test-workspace`, files = `out/src/{core,test,utils,shared,integrations,hosts,services}/**/*.test.js` + `src/...` minus `**/__tests__/**` and `src/test/services/**`; on darwin adds `--user-data-dir=<os.tmpdir()>/cline-vscode-test-<checkoutHash>`; `launchArgs = ["--disable-extensions"]` |
| `node_modules/@vscode/test-electron/out/runTest.js` | adds `--no-sandbox`, `--disable-gpu-sandbox`, `--disable-updates`, `--skip-welcome`, `--no-cached-data`, `--disable-workspace-trust`, `--extensionTestsPath=...`, `--extensionDevelopmentPath=...` |
| `apps/vscode/scripts/build-tests.js` | `tsc -p tsconfig.test.generated.json --outDir out` (bare `tsc`, needs the package manager PATH) |

**What those facts do and do not establish.** They are source/configuration mappings, not executable observations:

- mapped (configuration): no user extensions (`--disable-extensions`), workspace trust disabled so `vscode.workspace.isTrusted === true`, no GPU/sandbox helper processes, a temp user-data dir keyed by checkout hash, updates/welcome/cached-data suppressed.
- NOT established by the configuration: filesystem containment, credential absence, network isolation, absence of a personal profile/workspace, absence of arbitrary operator-side executables, or that the host reads only disposable fixture data. `--no-sandbox`/`--disable-gpu-sandbox` weaken OS-level process sandboxing; that is an incumbent harness property, not a qualification boundary.
- C1's run sheet said a dedicated checkout is enough isolation. That is wrong and is superseded: a separate checkout or temp IDE profile is NOT a security boundary.

Therefore F1 is closed only as a *contract*: the replacement `operator-review-run-sheet.md`
(a) does not authorize any execution by itself, (b) requires an independently operator-approved isolated
test environment (dedicated disposable VM/container/account with its own containment), (c) enumerates the
isolation properties that must hold and which of them are only configuration-mapped, (d) keeps the scope
to the one reviewed test and its exact approved closure, and (e) treats a recipe name, mutable repo path
or Git HEAD as non-authorization. Gate A holds: the agent has no approved isolated environment, so
operator execution remains FORBIDDEN from the agent's environment and is not recommended here.

## F2 (P1) — actual selected integration-test compilation: PARTIALLY CLOSED; REMAINS OPEN

Conserved C1 observations (all three kept, none reduced to "missing Node"):

1. C1 canonical compile attempt failed before emit: `env: node: No such file or directory` (status 127).
2. C1 diagnostic Mocha/CommonJS typecheck failed with 13 transitive diagnostics, exit 2.
3. C1 ordinary extension typecheck (`bun x tsc --noEmit`) green.

Real C2 outcome (node v26.0.0 and bun 1.4.4 on PATH, exact clean subject):

```
cd apps/vscode && bun run compile-tests        # node ./scripts/build-tests.js
EXIT=1   (tsc status 2)
13 diagnostics:  6 x TS1343 (import.meta under CommonJS) + 4 x TS2307 (@cline/core/internal/* subpaths)
                 (+ 3 "There are types at ..." notes)
815 files still emitted under apps/vscode/out (tsc emits despite diagnostics)
```

Raw: `raw/canonical-compile-tests-before-tsconfig-fix.log`.

The failure is **pre-existing and independent of LQA-01-C1**: the same diagnostics appear with both LQA
files excluded from the program (probe run), none of the 9 failing modules was touched by LQA-01-C1
(last-touch commits 2026-12-13..2026-12-19), and `.factory/acts/ACT-CLINEMM-DEV-02A-C1.md` §3 already
records the identical TS1343/TS2307 set and the same 9 files, with "no module-resolution reconfiguration
was attempted".

What C2 changed (narrow test-configuration correction, no production edit, no stubs, no excludes):

`apps/vscode/tsconfig.test.json` now maps the four real shipped `@cline/core/internal/*` declarations
(declared in `@cline/core`'s `exports` map) to their dist `.d.ts` — exactly the incumbent pattern already
documented in that file for `@cline/shared/*` and `@cline/core/cloud`. `paths` never affects emit.

Result (raw/canonical-compile-tests-after-paths-fix.log, verified again at the committed subject in
raw/canonical-compile-tests.log): TS2307 class eliminated; the remaining diagnostics are TS1343 only.

**Still open.** The remaining class is module-format: five production SDK modules use `import.meta.url`
(ESM-only) and cannot compile under the CommonJS `tsc` route the mocha runner requires
(`apps/vscode/tsconfig.test.json` states that requirement). Closing it needs either a production-source
change to those modules or a global module-format migration of the mocha test compile; both are outside
this ACT's authorized scope ("production behaviour and authority delta NONE", "no global migration of all
SDK modules"). The failing modules are NOT in the witness's emitted runtime require closure (19-module
closure measured; see build-and-artifact-map.md), so they block the *canonical compile* rather than the
witness's own runtime path — that distinction is recorded, not used to claim a pass.

## F3 (P1) — test-specific evidence correspondence: CLOSED (controls executed)

C1's assessment was TEST_ONLY with a PASS disposition and shape-level digest checks. C2 corrected it
in place (`apps/vscode/src/test/lqa01c1/witness-evidence-assessment.ts`):

- three distinct inputs — independently reviewed `expectation`, `observation`, `runnerTerminal`;
- strongest disposition is `LOCAL_BINDING_AGREEMENT`; there is no `PASS` value at all;
- every observed digest is compared for EQUALITY with the independently approved identity (a well-formed
  but different digest is `test_artifact_identity_mismatch` / `required_module_identity_mismatch:<spec>`);
- the reviewed expectation must itself agree with the frozen scenario/fixture/request/oracle/provider facts;
- terminal evidence must be the named selected test (`terminal_test_identity_mismatch`) and be correlated to
  the same execution through `runId` (`terminal_run_correlation_mismatch` / `..._unavailable`);
- every result states `resolved_module_identity_not_loaded_artifact`,
  `terminal_evidence_operator_supplied_no_host_receipt_channel`,
  `local_binding_agreement_is_not_a_real_execution_pass`;
- side effects: none — no receipt, no TWL write, no approval state, no env-var self-declaration.

Executed: `bun test src/sdk/__tests__/lqa01c1.witness-evidence-assessment.test.ts` -> EXIT=0,
14 pass / 0 fail, 67 expect() calls (`raw/synthetic-binding-controls.log`). Controls are
SYNTHETIC/STRUCTURAL only and prove nothing about real host execution.
