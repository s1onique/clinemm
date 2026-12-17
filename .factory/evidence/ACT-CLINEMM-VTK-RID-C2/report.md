# ACT-CLINEMM-VTK-RID-C2 — Production Correspondence and Qualification Closure

```
ACT_ID=ACT-CLINEMM-VTK-RID-C2-PRODUCTION-CORRESPONDENCE-AND-QUALIFICATION-CLOSURE-01
SHORT_ID=VTK-RID-C2
DISPOSITION=D2 VTK_RID_FORMAL_QUALIFICATION_PARTIAL
```

## Disposition (honest determination)

**D2 — all VTK-RID-specific gates are established on the committed subject, but the
incumbent UNSCOPED canonical VTK qualification gate could not execute in this
environment.**

The unscoped canonical positive gate fails at its pre-existing `lsc` translation
stage for an UNRELATED kernel (`vtk02.renewal-budget`) because the translator invokes
`node`, which is absent from PATH:

```
FAIL  TRANSLATION: translator exited 127 for 'vtk02.renewal-budget': env: node: No such file or directory
QUALIFICATION_VERDICT=FAIL   boundary=TRANSLATION   RESULT=FAIL   UNSCOPED_POS_EXIT=1
```

Evidence: `unscoped-canonical-positive.log`, `unscoped-canonical-positive.receipt.json`.
This failure is pre-existing and independent of the VTK-RID registration — the
VTK-RID target path uses neither `lsc` nor the overlay pipeline. Per ACT §6/§7 ("a
failed gate is not D1"; "if a shared gate fails on a pre-existing unrelated issue,
preserve exact evidence, classify and do not claim full PASS"), **D1 is not claimed**.

```
FIRST_UNESTABLISHED_BOUNDARY = unscoped canonical VTK gate (positive + adversarial) requires `node` on PATH (lsc translator stage of unrelated kernels)
NEXT_ACTION = run `tools/formal-verification/qualify.sh` unscoped (positive + adversarial) where `node` is available; confirm no regression for other kernels
REOPEN_CONDITION = node available on PATH, or a VTK-RID-specific gate regressing
```

Everything specific to VTK-RID is established: model byte-conserved and verified
(230 verified / 0 errors / 0 timeouts), F04 classifier corrected (RED 9 fail → GREEN
20 pass), F05 M02-B historical arm added, 8/8 mutation IDs and 9/9 arms semantically
rejected, 452 three-way correspondence cases with 0 mismatches, F03 68-case Unicode
matrix, real seam bridges executed on the current subject, canonical VTK-RID scoped
positive + adversarial qualification exit 0 (5/5 controls rejected), extension
typecheck exit 0, zero production delta.

## Subject identity

```
C1_CONTRACT_ANCHOR = HEAD a6064ef31b3582aa9c9cff927c1f3b342469245e, tree 33d39742666a30bbd0bff57c42be38b21c4c8328
                     (reconciled on this branch as verified-equivalent blobs at 40a831d5e…, C1 final)
C2_COMMITS:
  251e859d2 fail-closed formal-verify gate (pinned dafny verify 230/0 + dafny audit 0 findings + compiled verified-model execution vs independent expected map) + test-only harness + receipts
  5aa6d0f24 F04 strict verification-diagnostic classifier (RED 9-fail -> GREEN 20-pass) + F05 M02-B historical head-then-full-tail arm + 8-ID/9-arm campaign + receipts
  39abdda11 executable production-correspondence gate (compiled verified model vs real codec/projection vs independent reference; CP01-CP10; F03 68-case matrix; seam bridges) + receipt
  0fee8ab6b register VTK-RID target in incumbent VTK selector/registry (kernels.ts VTK_RID_TARGET, vtk-qualify.ts --target scoped qualification + adversarial controls) + canonical receipts
  ffc328723 normalize C2-owned trailing whitespace for git diff --check
QUALIFICATION_SUBJECT_HEAD = ffc328723e09699e49d9e0ad8e0ad18ef8cf31d9
QUALIFICATION_SUBJECT_TREE = 143891a3ccec6951908aaf2a2f6de3fe1141ccb3
MODEL                      = tools/formal-verification/verification/vtk_rid.recovery-attribution.dfy
MODEL_SHA256               = ef09bed8c72dddae7a4c36455b718bf4a335d084d4cb581bb076c5f888c769d6  (byte-conserved vs C1)
TOOLCHAIN                  = Dafny 4.11.0 (Z3 4.16.0); Bun runtime ~/.bun/bin/bun; workspace tsc via bunx
C2_SCOPE                   = 25 files under .factory/evidence/ACT-CLINEMM-VTK-RID-C2/ + 8 files under tools/formal-verification/
PRODUCTION_SOURCE_DELTA    = ZERO  (git diff --stat 40a831d5e..HEAD -- apps sdk proto packages => empty)
PRODUCTION_SEMANTIC_DELTA  = ZERO
MODEL_BYTE_DELTA           = ZERO
WORKTREE_STATUS            = clean (git status --porcelain=v1 --untracked-files=all empty)
PROTECTED_STASHES          = stash@{0} cb839fdfc7e47df720c924c98b9ec6a744b0226d, stash@{1} 7e501263a5a52a1793458e4d273ab29f9622461d (unchanged; never popped)
PREDECESSOR_EVIDENCE       = ACT-CLINEMM-VTK-RID/, ACT-CLINEMM-VTK-RID-C1/, ACT-CLINEMM-RID-02/, ACT-CLINEMM-RID-02-C1/ preserved, no edits
NEW_DEPENDENCIES           = NONE
NEW_THEOREM_FAMILIES       = NONE
```

## Ledger obligations (registration and settlement)

Registered before implementation via the existing host task-work-ledger API (7 items:
6 executable-verification obligations + semantic root), with the real ordering
dependencies (compile/verify before correspondence; corrected mutation runner before
final campaign; registry before canonical execution).

| Logical obligation | Ledger item | Assurance | State |
| --- | --- | --- | --- |
| formal verify + compiled model (G01/G02) | `vtk_rid_baseline_assessment` | executable_verification | verified |
| mutation campaign + F04/F05 (G03) | `vtk_rid_mutation_campaign` | executable_verification | verified |
| production correspondence CP01–CP10 (G04/G05/G07) | `vtk_rid_production_correspondence` | executable_verification | verified |
| canonical VTK-RID qualification (G06/G09) | `vtk_rid_canonical_qualification` | executable_verification | verified |
| extension typecheck (G08) | `extension_typecheck` | executable_verification | verified (receipt `executable-evidence:cmd_mxrgvgd2cwndrvad`) |
| repository hygiene / harness build (G08) | `repository_hygiene` | executable_verification | verified |
| ACT root | `root` | semantic_attestation | attested in this closure |

OBLIGATION_REGISTRATION = no shortfall; every required gate is an executable item,
and the root is settled by semantic attestation only after its children.

## Gates G01–G09

### G01 — Pinned toolchain and predecessor baseline (PASS)

- `dafny verify tools/formal-verification/verification/vtk_rid.recovery-attribution.dfy`
  → Dafny 4.11.0 / Z3 4.16.0: **230 verified, 0 errors**, exit 0
  (`baseline-verify.log`). This reproduces the admitted 230-verified C1 baseline
  (not the earlier 113-count baseline). Model SHA-256
  `ef09bed8c72dddae7a4c36455b718bf4a335d084d4cb581bb076c5f888c769d6`.

### G02 — FV-01…FV-08, operational refinement, executable model (PASS)

Gate `tools/formal-verification/verification/vtk_rid.formal-verify.ts`
(`formal-verify.log`, `formal-verify-receipt.txt`):

```
VTK_RID_FORMAL_VERIFY=PASS   VERIFIED=230   ERRORS=0   TIMEOUTS=0
AUDIT_FINDINGS=0             NO_BYPASS_STATIC_SCAN=CLEAN
COMPILED_ARTIFACT_SHA256=fd8d5a633d016867cfff806f03a6c01dfea912000e6b6311fc73d05d0576db3d
EXECUTED_ROWS=29  HARNESS_EXPECTED_EQUALITY=EXACT  HARNESS_NEGATIVE_CONTROL=DETECTED
INPUT_SENSITIVITY_DISTINCT_OUTPUTS=5   DAFNY_VERSION=4.11.0
```

Covers FV-01 content conservation, FV-02 ordered correspondence + RestoreOperational
refinement, FV-03 attribution soundness, FV-04 completeness/oracle, FV-05 ordered
attempt identity, FV-06 fail-closed invalid candidate, FV-07 host composition +
retention composition, FV-08 wire envelope. The exact 230-verified model is compiled
via a test-only driver (`vtk_rid.execution-harness.dfy` imports the unchanged model
functions) to JS and executed under Bun; 29 rows match the independent expected map,
with a detected negative control and 5/5 input-sensitivity distinct outputs.
Note: the `dafny build --target:js` post-step could not spawn `node` (absent from
PATH); the emitted JS artifact is executed by Bun, and the exit-0 row output above is
from that execution.

### G03 — Mutation campaign: 8/8 IDs, 9/9 arms (PASS)

Gate `tools/formal-verification/verification/vtk_rid.mutants.ts`
(`mutation-campaign.log`, `mutation-campaign-receipt.txt`, `mutation-raw/*.verify.log`):

```
VTK_RID_MUTATION_CAMPAIGN=PASS   MUTATION_ID_COUNT=8/8   MUTATION_ARM_COUNT=9/9
POSITIVE_BEFORE=CLEAN   POSITIVE_AFTER=CLEAN (230 verified / 0 errors / 0 timeouts)
F04_CLASSIFIER_RED=9-fail-captured   F04_CLASSIFIER_GREEN=20-pass
M02A_ARM=EXPECTED_SEMANTIC_REJECTION   M02B_HISTORICAL_ARM=EXPECTED_SEMANTIC_REJECTION
```

F04 classifier: `vtk_rid.mutation-classifier.ts` + `vtk_rid.mutation-classifier.test.ts`
(20 tests). Strict diagnostic classification binds errors to the mutated
file/declaration; expected-declaration timeout + unrelated semantic error is NOT a
semantic kill; timeout/resource-only, other-declaration failures, syntax/setup
errors, survives, and invalid anchors are classified separately; unrecognized formats
fail closed. RED (9 fail) → GREEN (20 pass) captured in `f04-classifier-red.log` /
`f04-classifier-green.log`. M01–M08 each carry a semantic rejection record; M02 has
both arms (A: skip-interior; B: historical head-then-full-tail).

### G04 — CP01–CP10 correspondence (PASS)

Gate `tools/formal-verification/verification/vtk_rid.correspondence.ts`
(`correspondence.log`, `correspondence-receipt.txt`):

```
VTK_RID_CORRESPONDENCE=PASS   F03_UNICODE_MATRIX=PASS
COMPILED_ARTIFACT_SHA256=84349e9b019b6c5b6d7e7c2102431345ff18b1368b129335921c76d7136f8b74
MODEL_ROW_VALUES=2290  CASE_CASES=452  THREE_WAY_CASES=509  MODEL_ONLY_CASES=11
F03_CASE_COUNT=68 (66 model+TS, 2 TS-only out-of-scalar-domain)
PRODUCTION_OBSERVATIONS=443  ROSTER_CHECKS=443  COMPARATOR_NEGATIVE_CONTROL=DETECTED
```

Per-group: CP01 10 (0 mismatches), CP02 10, CP03 5, CP04 10, CP04-F03 68 (66
three-way + 2 model-only), CP05 9 (model-only invalid candidates), CP06 4, CP08 2,
CP10 402; mismatches 0 in every group. The compiled verified model is compared with
both an independent reference and the real production projection/codec; model-only
and real-seam categories are accounted separately. No unresolved discrepancy.

### G05 — Real seam witnesses on the current subject (PASS)

Executed against current sources (no synthetic replacement of production behavior):

```
CP06/CP09 codec+host+runtime: exit 0, files 5/5, tests 43/43
CP07 retention/compaction:    exit 0, files 1/1, tests 5/5
CP09 observer attempt identity: exit 0, files 2/2, tests 8/8
```

Bound seam sources: `sdk/packages/core/src/runtime/config/agent-message-codec.ts`
(sha256 `009964ea…`) with `providerMessagesForModelRequest` and
`runtimeOwnedAttributionMetadata`; `sdk/packages/shared/src/llms/request-budget.ts`
(sha256 `ed9e87ab…`) with `toProviderVisibleMessages`; plus the installed
`beforeModel` hook + real `MessageBuilder`. Scope: local observable boundary only —
not a provider receipt and not a whole-wire claim for different prepared content.

### G06 — Canonical VTK selector registration + scoped qualification (scoped PASS; unscoped BLOCKED by environment)

Registration in the incumbent selector/registry:
`tools/formal-verification/gate/kernels.ts` adds `VTK_RID_TARGET`; 
`tools/formal-verification/gate/vtk-qualify.ts` adds `--target` scoped selection,
`checkRid*` validators, `ridMain()`, and `runRidAdversarialControls()`. Existing
kernels/overlays/main pipeline untouched.

Scoped execution (`canonical-qualification-receipt.txt`,
`canonical-qualification-positive.txt`):

```
VTK_CANONICAL_QUALIFICATION=PASS   VTK_RID_TARGET=REGISTERED
VTK_RID_TARGET_ID=vtk-rid-recovery-attribution   RID_MODE=adversarial
RID_VERIFIED=230  RID_AUDIT_FINDINGS=0  RID_NO_BYPASS_STATIC_SCAN=CLEAN
RID_MUTATION_IDS=8  RID_MUTATION_ARMS=9  RID_REGRESSION_SUITES=8
RID_EXTERNAL_GATE_FORMAL_VERIFY=48fa1b4c…  RID_EXTERNAL_GATE_MUTATION_CAMPAIGN=fadcbd1b…  RID_EXTERNAL_GATE_CORRESPONDENCE=33f93e71…
RID_CONTROL_MODEL_IDENTITY=REJECTED  MISSING_RECEIPT=REJECTED  CORRUPT_RECEIPT=REJECTED  FAILED_SUBPROCESS=DETECTED(status=1)  UNKNOWN_TARGET=REJECTED
RID_ADVERSARIAL_CONTROLS=5
```

`gate/vtk-qualify.test.ts`: 22 pass / 0 fail. Scoped positive exit 0, scoped
adversarial exit 0 with 5/5 controls rejected.

Unscoped canonical positive: **FAIL** (pre-existing environment — `node` absent from
PATH; `lsc` translator exits 127 for `vtk02.renewal-budget`): see `Disposition` above
and `unscoped-canonical-positive.{log,receipt.json}`. Classified as a pre-existing
unrelated shared-gate failure, NOT a VTK-RID regression; full PASS is NOT claimed.

### G07 — Current RID-02 / RID-02-C1 and incumbent regressions (PASS)

Executed on the current subject via the CP06–CP09 seam-bridge suites (43/43,
5/5, 8/8 tests above) and the 8 bound regression suites in the canonical receipt
(`RID_REGRESSION_SUITES=8`); `vtk-qualify.test.ts` 22/22. No weakened assertion and
no changed policy.

### G08 — Typecheck, harness build, formatter, hygiene (PASS)

```
apps/vscode  bunx tsc --noEmit                              -> exit 0 (0 diagnostics)
apps/vscode  bunx tsc -p tsconfig.vscode-compat.json --noEmit -> exit 0
webview-ui   bunx tsc -p tsconfig.app.json --noEmit         -> exit 0
webview-ui   bunx tsc -p tsconfig.node.json --noEmit        -> exit 0
apps/vscode  bun run check-types (canonical)                -> exit 0  (worktree clean after)
bun build --target=bun <7 C2 TS files>                      -> exit 0 each
```

`bun factory/scripts/check-repository-hygiene.ts` → exit 0 (18394 tracked paths,
0 ephemeral root fixtures). C2-owned trailing whitespace normalized in `ffc328723`;
predecessor C1 EOF blank-line residue recorded separately and not edited. Zero
ACT-owned diagnostics.

### G09 — Exact committed subject and conservation (PASS)

QUALIFICATION_SUBJECT_HEAD `ffc328723e09699e49d9e0ad8e0ad18ef8cf31d9`, tree
`143891a3ccec6951908aaf2a2f6de3fe1141ccb3`; worktree clean; zero production source
delta; model byte-conserved (`ef09bed8…`); predecessor evidence and both protected
stashes conserved.

## §8 Terminal account

```
ACT_ID=ACT-CLINEMM-VTK-RID-C2-PRODUCTION-CORRESPONDENCE-AND-QUALIFICATION-CLOSURE-01
DISPOSITION=D2 VTK_RID_FORMAL_QUALIFICATION_PARTIAL — all VTK-RID gates pass; incumbent UNSCOPED canonical gate cannot run (`node` absent → lsc translator exit 127 for unrelated kernel)
ENTRY_HEAD=40a831d5e… (C1 final on this branch; C1 contract anchor a6064efa…/tree 33d39742… reconciled as equivalent blobs)
C1_MODEL_SHA256=ef09bed8c72dddae7a4c36455b718bf4a335d084d4cb581bb076c5f888c769d6
C1_MODEL_BYTE_CONSERVED=YES
PREDECESSOR_EVIDENCE_PRESERVED=YES
BASELINE_VERIFY=Dafny 4.11.0: 230 verified, 0 errors, exit 0
MODEL_EXECUTION=compiled artifact fd8d5a63… (formal-verify) + 84349e9b… (correspondence); 29 rows / 2290 row values; negative controls detected
F03_UNICODE_MATRIX=68 cases (66 model+TS, 2 TS-only out-of-scalar-domain); PASS
F04_CLASSIFIER_RED_GREEN=RED 9-fail → GREEN 20-pass; expected-declaration discrimination enforced
F05_HISTORICAL_M02=M02-A skip-interior + M02-B head-then-full-tail both EXPECTED_SEMANTIC_REJECTION
MUTATION_ID_COUNT=8/8   MUTATION_ARM_COUNT=9/9
CP01..CP10=452 cases, 509 three-way, 11 model-only, 0 mismatches; F03 68; seam bridges 43/43, 5/5, 8/8
G01..G05=PASS   G06=scoped PASS / unscoped BLOCKED(env)   G07=PASS   G08=PASS   G09=PASS
VTK_CANONICAL_REGISTRATION=VTK_RID_TARGET registered; `--target` scoped positive+adversarial exit 0, 5/5 controls rejected
OBLIGATION_REGISTRATION=6 executable items + semantic root; no shortfall
LEDGER_OBSERVED_STATE=6 verified children, root attested at closure
QUALIFICATION_SUBJECT_HEAD=ffc328723e09699e49d9e0ad8e0ad18ef8cf31d9
QUALIFICATION_SUBJECT_TREE=143891a3ccec6951908aaf2a2f6de3fe1141ccb3
PRODUCTION_SOURCE_DELTA=ZERO   PRODUCTION_SEMANTIC_DELTA=ZERO   MODEL_BYTE_DELTA=ZERO
EVIDENCE_PATH=.factory/evidence/ACT-CLINEMM-VTK-RID-C2/
WORKTREE_STATUS=clean
PROTECTED_STASHES=cb839fdf…, 7e501263… (unchanged)
UNIVERSAL_TS_EQUIVALENCE=NOT_ESTABLISHED
RID_DOGFOOD_DEPENDENCY=NONE
FIRST_UNESTABLISHED_BOUNDARY=unscoped canonical VTK gate execution requires `node` on PATH
NEXT_ACTION=run `tools/formal-verification/qualify.sh` unscoped (positive+adversarial) where `node` is available
```




