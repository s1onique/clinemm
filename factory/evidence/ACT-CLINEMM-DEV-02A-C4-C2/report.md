# ACT-CLINEMM-DEV-02A-C4-C2 — Release Consumer Agreement and Legacy Authorization Ownership Closure

## Required final report

```text
ACT_ID=ACT-CLINEMM-DEV-02A-C4-C2
PARENT_ACT=ACT-CLINEMM-DEV-02A-C4-C1
ROOT_ACT=ACT-CLINEMM-DEV-02A
EPIC_ID=EPIC-CLINEMM-DETERMINISTIC-ENGINEERING-VERIFICATION-01
DISPOSITION=D1_DEV02A_RELEASE_AND_OWNERSHIP_SOURCE_QUALIFIED

ENTRY_HEAD=6e56cc07120e2052b1900ceae9328f3c7bff6552
ENTRY_TREE=ea15f106ffc9468bf788b0bf6272a0316239ecf6
SOURCE_TEST_COMMIT=<single delivery commit; see FINAL_HEAD>
SOURCE_TEST_TREE=<delivery tree>
FINAL_HEAD=<the single delivery commit whose tree contains this file>
FINAL_TREE=<delivery tree>
DELIVERY_COMMITS=1
COMPILED_KERNEL_SHA256=3df8edf81ea4003cd4f9eb6c621a635c6a803904e47304f21280ebd00eb3f15c
BUILD_INPUT_DIGEST=sha256:559be53c5923daaa7450c803ae08436eb8386085ee103aec554ffc93b922d76c

F42_F74_LEGACY_OWNERSHIP=PASS (reverse ambiguity base-vs-suffix now REFUSED; legitimate owned restoration preserved)
F64_MATERIAL_INPUT_COMPLETENESS=PASS (8/8)
F65_SCHEMA_AGREEMENT=PASS (6/6)
F65_PAYLOAD_VERIFICATION=PASS
F66_COMPILER_IDENTITY_CONTRACT=ESTABLISHED (outcome B: compiler-free staging/installed-runtime validate against the RECORDED producer identity; build boundary owns current compiler selection)
F66_EFFECTIVE_SOURCE_DIRECTORIES=conserved (elm.json source-directories read recursively by both implementations; parity preserved)
F67_HOST_ENUMERATION_FAILURE=PASS (refuses build_input_unreadable, not empty population)
F68_TRUSTED_CONSUMER_CONTEXT=PASS (explicit dev vs installed; no runtime-assets pathname fallback; 8/8)
F72_INTERRUPTED_PUBLICATION=PASS (4/4 at the actual boundary)
F78_RELEASE_SEMANTIC_COMPATIBILITY=PASS (release preparation reuses the incumbent probe; incompatible refused)
F79_UNSUPPORTED_PROBE=PASS (refused before authority; classified authority_capability_mismatch)
F80_TEST_TOOLCHAIN_REPRODUCIBILITY=PARTIAL (warm ELM_HOME reused; `bun run check-types` wrapper blocked by a non-executable ~/.bun/bin/bunx — environment, not the change)

F69_F70_F71_CONSERVATION=TRUE (kernel rebuilt to the REFERENCE semantic-versioned artifact; capability gate preserved)
ACTUAL_STAGING_CONSUMER=scripts/build_dogfood_vsix_lib.py::stage_elm_kernel_runtime_asset (+ _probe_staged_kernel_capabilities)
SOURCE_FREE_RUNTIME_ADMISSION=PASS (real installed-runtime loader; executable assurance preserved)

FOREIGN_OWNERLESS_AUTHORIZATIONS_ACCEPTED=0
STALE_RELEASE_ARTIFACTS_ACCEPTED=0
INCOMPATIBLE_RELEASE_ARTIFACTS_QUALIFIED=0
FALSE_BUILD_FRESHNESS_ACKNOWLEDGEMENTS=0

BASELINE_FOCUSED_TESTS=256 (29 suites; exceeds the >=240 / >=27 target)
FINAL_FOCUSED_TESTS=256
FINAL_FOCUSED_FAILURES=0
PYTHON_RELEASE_TESTS=20 (F64 8 + F65 6 + F78/F79 6) all OK
NEW_FOCUSED_REGRESSIONS=0

INDIVIDUAL_EXECUTABLE_JOURNEY=PASS (FIXTURE_OBLIGATIONS=3, VERIFIED=2, ATTESTED=1, OUTSTANDING=0)
TASK_QUALIFICATION_COMPOSITION=SATISFIED (COMPLETION_EFFECT=authorize_parent_completion)
CANONICAL_EXTENSION_CHECK_TYPES=PASS (tsc --noEmit exit 0, 0 errors; see F80 note on the bunx wrapper)

ROC_MANDATORY_GATES_TOTAL=11
ROC_MANDATORY_GATES_PASS=11
ROC_MANDATORY_GATES_FAIL=0
ROC_MANDATORY_GATES_PARTIAL=0
ROC_MANDATORY_GATES_NOT_EXECUTED=0
```

## Delivery, files and hygiene

```text
PRODUCTION_FILES_CHANGED (9):
  apps/vscode/elm/task-work-ledger/scripts/kernel-build-inputs.mjs   (F66.2 source-directories; F67 mirror)
  apps/vscode/src/sdk/task-work-ledger/kernel-integrity.ts           (F66.2/F67/F68; consumer context fail-closed)
  apps/vscode/src/sdk/task-work-ledger/kernel-path.ts                (F68 resolveTaskWorkLedgerConsumerContext)
  apps/vscode/src/sdk/task-work-ledger/contracts.ts                  (F68 TWLOpenOptions.consumer)
  apps/vscode/src/sdk/task-work-ledger/coordinator.ts                (F68 thread consumer into open)
  apps/vscode/src/sdk/task-work-ledger/elm-bridge.ts                 (F78 probeAuthorityCapabilities)
  apps/vscode/src/sdk/task-work-ledger/product-executable-obligation-selection.ts (F42/F74 reverse guard + record scope)
  apps/vscode/scripts/probe-staged-kernel-capabilities.ts            (NEW: F78 headless host entrypoint)
  scripts/build_dogfood_vsix_lib.py                                  (F78 _probe_staged_kernel_capabilities + wiring)

TEST_FILES_CHANGED (8):
  apps/vscode/.../dev02a-c3c5c1.kernel-admission.test.ts             (explicit consumer + F78 gate stub)
  apps/vscode/.../dev02a-c4.legacy-ownerless-authorization.test.ts   (reverse refusal + NAMED_OWNER test)
  apps/vscode/.../dev02a-c4c1.w3-kernel-compatibility.test.ts        (F78/F79 witnesses)
  apps/vscode/.../dev02a-c4c2.w1-consumer-context.test.ts            (NEW: F68/F67 six+ cases)
  apps/vscode/.../dev02a-c4c2.f72-interrupted-publication.test.ts    (NEW: F72 four controls)
  scripts/tests/test_kernel_material_input_completeness.py           (source-directories fixture realism + F78 stub)
  scripts/tests/test_release_consumer_agreement.py                   (NEW: F65 schema/payload/portability)
  scripts/tests/test_release_capability_probe_agreement.py           (NEW: F78/F79 staging-invokes-probe)

PATCH_HYGIENE=PASS (single delivery commit over unchanged ENTRY HEAD 6e56cc07; no unrelated paths; only the
  file set above plus factory/evidence/ACT-CLINEMM-DEV-02A-C4-C2/)
ACT_EVIDENCE_BINDING=this directory (gates.json + report.md) committed with the source
PROTECTED_STASHES_CONSERVED=TRUE (daf01-wip and durable-job-observation-01-correction-02 present, untouched)
OPERATOR_WORK_CONSERVED=TRUE (no reset/rebase/rewrite; unrelated changes untouched)
WORKTREE_STATUS=CLEAN at delivery (all intended deltas committed)

BACKGROUND_RESULTS_OUTSTANDING=0 (roster cmd_mxnnk74j4x5nvrpx exit 0; tsc cmd_mxnnkiptw1h6bntc exit 0 observed)
LEDGER_OBLIGATIONS_OUTSTANDING=0 after g5 attestation
SOURCE_QUALIFICATION_STATUS=source-qualified against the working tree; delivery commit identity recorded
RUNTIME_COMPLETION_STATUS=runtime completion is OPERATOR_ONLY (LIVE_QUALIFICATION=OPERATOR_ONLY)

FULL_DEV02A_AGGREGATE_QUALIFICATION=PENDING_C4_C3
VSIX_PACKAGED=false
EXTENSION_INSTALLED=false
GUI_LAUNCHED=false
```


## Causal findings and executed corrections

- **F64** — `materialInputs` is AUTHORITATIVE, not diagnostic: the list must equal the canonical population. `_recompute_staged_kernel_build_inputs` returns `{digest, paths}` from the canonical JS module and `_verify_staged_kernel_metadata` refuses OMITTED/DUPLICATE/INCONSISTENT.
- **F65** — Python admitted `schemaVersion=true` (`True==1`) while TS refused; repaired at the Python boundary (`isinstance(bool) or != 1`). Payload verification refuses missing JS/`.sha256`/`.build.json`; `'file://'+path` replaced with `pathToFileURL`.
- **F66** — The fingerprint ignored `elm.json` `source-directories`; both implementations now read it recursively (parity preserved) and refuse unparseable/empty configurations. Compiler-identity contract = OUTCOME B (compiler-free staging/installed-runtime use the RECORDED producer identity; build boundary owns current selection).
- **F67** — The mirrored TS enumeration returned an empty population on a failed `readdirSync`; it now throws and host freshness refuses `build_input_unreadable`.
- **F68** — The `runtime-assets` pathname heuristic granted the source-free ride to a relocated development artifact; deleted. Mode = `options.consumer ?? "development"` (fail-closed); `resolveTaskWorkLedgerConsumerContext()` derives `installed` only from the pinned production path fact.
- **F72** — Four interruption controls at the real boundary; a failed/interrupted build never refreshes a stale artifact's metadata and every leftover set is refused by the real admission consumer.
- **F78** — A file copy is not release qualification. Release preparation reuses the incumbent capability probe (`probeAuthorityCapabilities`, the SAME memoised `ensureAuthoritySemantics`) via a headless bun entrypoint; an internally-consistent but semantically incompatible artifact is refused `authority_capability_mismatch` before publication.
- **F79** — The controlled artifact that cannot provide the required vocabulary is refused before task authority (probe AND first `apply` refuse) with the existing classification; no new enum.
- **F42/F74** — Forward ambiguity (suffix-shaped asking session) was already refused; the REVERSE (base session adopting an ownerless per-obligation-shaped record) was still allowed. Closed by persisting the record's scope and refusing an ownerless record whose scope is the asking session's per-obligation shape. Named-owner restoration remains.

## Remaining limitations

- `bun run check-types` cannot run here because `~/.bun/bin/bunx` is non-executable (`-rw-r--r--`); the equivalent `node_modules/.bin/tsc --noEmit` ran and passed (exit 0, 0 errors). Toolchain-reproducibility (F80) environment limitation, not a change defect.
- LIVE_QUALIFICATION is OPERATOR_ONLY; this ACT is source-qualified, not runtime-completed. No VSIX packaged, no extension installed, no GUI launched.
- F72 excludes physical crash / power-loss durability and automatic orphaned-lock recovery (EXIT trap covers ordinary failure paths only).
- FULL_DEV02A_AGGREGATE_QUALIFICATION remains PENDING_C4_C3.

NEXT_RECOMMENDED_ACT=ACT-CLINEMM-DEV-02A-C4-C3

