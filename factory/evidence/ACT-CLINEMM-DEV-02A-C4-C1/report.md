# ACT-CLINEMM-DEV-02A-C4-C1 — Kernel Protocol Semantics and Executable Producer Authority Closure

Bounded closure of F69, F70 and F71, each with an executed ENTRY red witness and a
permanent executable witness. Nine bounded gates all PASS.

## 1. Causal findings

### F69 — schema-bound authority omission (CLOSED)

**ENTRY RED (executed).** From a CURRENT-schema snapshot holding a genuine
executable-verification obligation, deleting only the committed
`assuranceRequirement` was **ADMITTED** and silently downgraded
`executable_verification` → `host_verification`. Deleting only the committed
`qualificationApplicability` from a verified obligation whose evidence had become
inapplicable was **ADMITTED** and turned `not_applicable:<reason>` into
`applicable`, reactivating stale evidence.

**Causal boundary.** `Codec.decodeItemSpec` was additive-by-design for
initialization input, and nothing distinguished *optional initialization input*
from *a committed authority field missing out of a persisted modern snapshot*. A
modern snapshot therefore acquired a historical default.

**Correction.** The encoder emits `itemAuthorityCoverage=true` unconditionally;
`resolveItemAuthorityCoverage` is tri-state (absent / present / malformed);
`decodeRequiredAssurance` and `decodeRequiredApplicability` fail closed when the
marker is present; threaded through `decodeItemBody` → `decodeItem` →
`decodeModelBody` → `decodeWholeModel`. Initialization decoding stays additive, so
the supported historical form (marker absent) keeps legitimate defaults.

**Honest limit.** A modern snapshot whose marker is *also* stripped is
indistinguishable from a genuine historical snapshot — the same residual already
accepted for `qualificationCoverage`. G03 therefore establishes the
supported-historical default path, not byte-identity with a historical binary.

### F70 — executable producer applicability (CLOSED)

**ENTRY.** The C2 dual-label branch in `resolveProductAuthorizedCheck` resolved an
executable producer for an ordinary `host_verification` obligation (`checkFor`
non-null).

**Premise stale in three source-grounded ways.** The kernel persists the
host-declared assurance class; `coordinator.verifyItem` (~L1630) routes an
executable producer only for `executable_verification`; `bindObligationVerification`
(~L209) refuses every other class with `assurance_mismatch`.

**Correction.** The branch was narrowed to `executable_verification` only and the
now-unused `TWL_ASSURANCE_HOST_VERIFICATION` import was dropped.
**DUAL_LABEL_DISPOSITION = UNNECESSARY_HISTORICAL_COMPATIBILITY.** A matching
assurance label alone grants no producer authority.

### F71 — actual generated-kernel semantic compatibility (CLOSED)

**ENTRY RED (executed).** A disposable copy of the current Elm project with ONE
source line changed (`executable_verification` decoded as
`RequireHostVerification`) presented `ARTIFACT_DIGEST_MATCH=true`,
`CHECKSUM_MATCH=true`, `PROVENANCE_SCHEMA_SUPPORTED=true`,
`DECLARED_PROTOCOL_MATCH=true` and was **ADMITTED**; it then committed a genuine
executable obligation as `host_verification`.

**Causal boundary.** `kernel-integrity.ts` verified bytes, checksum and a declared
protocol *string*. Nothing established that the **compiled decoder** implements the
authority semantics the host relies on.

**Correction.** A kernel-owned, side-effect-free capability probe. `Codec.elm`
exports `assuranceVocabulary`, derived by **round-tripping each candidate name
through the compiled `decodeAssurance`** and keeping the resulting constructor — so
the declaration is artifact-derived, not a host-supplied label. `Domain.elm` adds
`DeclareProtocolCapabilities` / `DeclaredProtocolCapabilities`; `Transition.elm`
returns the vocabulary with an **unchanged revision** and no session state;
`Main.elm` permits the probe against `emptyModel`. `kernel-integrity.ts` adds
`TWL_KERNEL_REQUIRED_AUTHORITY_CAPABILITIES` and the refusal stage
`authority_capability_mismatch`; `elm-bridge.ts` gates **every operation except the
probe** in `apply()`, memoised once per artifact, via the extracted
`postOperation()`.

**Why deferred refusal.** The gate sits at the first *authority-bearing* operation
rather than at byte load, so the source-free/staged-runtime path uses the same gate
with **no compiler** — preserving validated-byte consumption.

**FINAL (executed).** The same artifact is admitted at the byte level and
**REFUSED** at the first authority-bearing operation with the classified stage
`authority_capability_mismatch`, declaring
`[host_verification, semantic_attestation]` — i.e. missing
`executable_verification`. Classification:
`CONTROLLED_SEMANTIC_INCOMPATIBILITY_FIXTURE`,
`HISTORICAL_BINARY_IDENTITY=NOT_CLAIMED`.

**Honest limit.** The probe establishes the **declared authority vocabulary**, not
exhaustive semantic equivalence, and is deliberately not protocol negotiation.

## 2. Hermetic build fact

`$HOME/.elm` is **not writable under the sandbox**: the package-cache lock open is
denied, which Elm reports as the misleading `thread blocked indefinitely in an MVar
operation`. The permanent F71 suite therefore copies the warm cache once into
`<repo>/tmp/c4c1-elm-home` (2.8 MB, gitignored) and builds hermetically. No TLS
## 3. Required final report

```text
ACT_ID=ACT-CLINEMM-DEV-02A-C4-C1
PARENT_ACT=ACT-CLINEMM-DEV-02A-C4
ROOT_ACT=ACT-CLINEMM-DEV-02A
EPIC_ID=EPIC-CLINEMM-DETERMINISTIC-ENGINEERING-VERIFICATION-01
DISPOSITION=D1_DEV02A_PROTOCOL_AND_PRODUCER_AUTHORITY_SOURCE_QUALIFIED

ENTRY_HEAD=0a695f1aa3a6461df41a8b88e39ac84a0e90089d
ENTRY_TREE=852d59fed592cd2604e0c7ec67d3ef6f563cf4ad
SOURCE_TEST_COMMIT=636275933d4333da8dd4343ac312f5741e741d2b
SOURCE_TEST_TREE=2076575bf936bd74ee6d47c7258e19d28a981839
FINAL_HEAD=see DELIVERY_COMMITS (evidence delivery commit)
FINAL_TREE=see DELIVERY_COMMITS (evidence delivery commit)
DELIVERY_COMMITS=636275933d4333da8dd4343ac312f5741e741d2b (source+tests);
  evidence commit = `git log -1 --format=%H -- factory/evidence/ACT-CLINEMM-DEV-02A-C4-C1`

F69_CURRENT_SCHEMA_OMISSION=PASS (ENTRY RED admitted+downgraded; final fails closed; w1 12/12)
F69_GENUINE_LEGACY_COMPATIBILITY=PASS (supported historical form = marker absent; authority-decoding 8/8)
F69_STALE_APPLICABILITY_OMISSION=PASS (stale evidence not reactivated; no unauthorized completion)

F70_CURRENT_EXECUTABLE_AUTHORITY=PASS (P01 real receipt + verified settlement)
F70_ORDINARY_HOST_VERIFICATION=PASS (P02 five required values; binding refuses with assurance_mismatch)
F70_LEGACY_EXECUTABLE_AUTHORITY=NOT_SUPPORTED_AND_UNREACHABLE (source-grounded: kernel persists the
  host-declared class; executable routing requires executable_verification; no historical authority manufactured)
F70_DUAL_LABEL_DISPOSITION=UNNECESSARY_HISTORICAL_COMPATIBILITY

F71_COMPATIBLE_ARTIFACT_SHA256=3df8edf81ea4003cd4f9eb6c621a635c6a803904e47304f21280ebd00eb3f15c
F71_INCOMPATIBLE_ARTIFACT_SHA256=not durable by design (disposable fixture rebuilt per run;
  observed ENTRY fixture artifact sha256=78a93148d8b407ee8ef3caa39b48cf13c0222dc4f153fcc4134bcbdbc36cac45)
F71_FIXTURE_SOURCE_IDENTITY=current elm/task-work-ledger sources + 1 controlled delta (applied exactly once)
F71_ACTUAL_INCOMPATIBLE_SEMANTICS=executable_verification decoded as RequireHostVerification
  -> committed as host_verification (silent downgrade) at ENTRY
F71_ENTRY_ADMISSION=ADMITTED (digest/checksum/schema/protocol all matching)
F71_FINAL_ADMISSION=REFUSED at the first authority-bearing operation
F71_CLASSIFIED_REFUSAL=authority_capability_mismatch (declared vocabulary
  [host_verification, semantic_attestation]; missing executable_verification)
F71_HISTORICAL_BINARY_IDENTITY=NOT_CLAIMED

SILENT_AUTHORITY_DOWNGRADES_ACCEPTED=0
UNAUTHORIZED_EXECUTABLE_PRODUCERS_GRANTED=0
INCOMPATIBLE_KERNEL_ADMISSIONS=0

BASELINE_FOCUSED_TESTS=218 (24 incumbent suites)
FINAL_FOCUSED_TESTS=240 (27 suites = 24 incumbent + w1 12 + w2 5 + w3 5)
FINAL_FOCUSED_FAILURES=0
NEW_FOCUSED_REGRESSIONS=0

INDIVIDUAL_EXECUTABLE_JOURNEY=PASS (FIXTURE_OBLIGATIONS=3, VERIFIED=2, ATTESTED=1, OUTSTANDING=0)
TASK_QUALIFICATION_COMPOSITION=SATISFIED (COMPLETION_EFFECT=authorize_parent_completion)
SOURCE_FREE_STAGED_RUNTIME=PASS (admitted with no Elm source; executable assurance preserved)
CANONICAL_EXTENSION_CHECK_TYPES=PASS (`bun run check-types` in apps/vscode, exit 0)

PAC_MANDATORY_GATES_TOTAL=9
PAC_MANDATORY_GATES_PASS=9
PAC_MANDATORY_GATES_FAIL=0
PAC_MANDATORY_GATES_PARTIAL=0
PAC_MANDATORY_GATES_NOT_EXECUTED=0

PRODUCTION_FILES_CHANGED=11 (Codec/Domain/Main/Transition .elm + their .sha256,
  elm-bridge.ts, kernel-integrity.ts, product-verification-provisioning.ts)
TEST_FILES_CHANGED=4 (3 new witnesses + authority-decoding updated)
PATCH_HYGIENE=PASS (single delivery commit over unchanged ENTRY HEAD; no unrelated paths)
ACT_EVIDENCE_BINDING=PASS (factory/evidence/ACT-CLINEMM-DEV-02A-C4-C1/{gates.json,report.md})
PROTECTED_STASHES_CONSERVED=true (daf01-wip, durable-job-observation-01-correction-02)
OPERATOR_WORK_CONSERVED=true (no reset/rebase/rewrite; unrelated changes untouched)
WORKTREE_STATUS=clean (no intended delta unstaged)

BACKGROUND_RESULTS_OUTSTANDING=0
LEDGER_OBLIGATIONS_OUTSTANDING=0 (F69/F70/F71 + regression/delivery attested)
SOURCE_QUALIFICATION_STATUS=SOURCE_QUALIFIED within the declared witness contracts
RUNTIME_COMPLETION_STATUS=not exercised (no VSIX packaged, no extension installed, no GUI)

FULL_DEV02A_AGGREGATE_QUALIFICATION=PENDING
VSIX_PACKAGED=false
EXTENSION_INSTALLED=false
GUI_LAUNCHED=false
```

## 4. Remaining limitations

1. **F69 residual.** A modern snapshot whose `itemAuthorityCoverage` marker is
   stripped together with the authority field is indistinguishable from a genuine
   historical snapshot (same residual already accepted for `qualificationCoverage`).
2. **F71 scope.** The capability probe establishes the declared authority
   vocabulary only; it is not a proof of exhaustive semantic equivalence across the
   whole protocol.
3. **F71 artifact identity.** The incompatible artifact is disposable and rebuilt per
   run, so no durable binary identity is claimed (and none is claimed for a
   historical binary).
4. **Aggregate status unchanged.** The historical C4 aggregate gate record and the
   D3 disposition are untouched; deferred items (F42/F74, F46/F50, F64/F68, F72,
   F73/F75, historical regression reconciliation, SDK typecheck rehabilitation) are
   not absorbed.

## 5. Next recommended ACT

`ACT-CLINEMM-FACTORY-INFRASTRUCTURE/FWL-AUTHORITATIVE-CUTOVER-APPROVAL-V2` remains
the canonical outstanding cutover obligation; alternatively a successor under
DEV-02A may resume the deferred release-integrity and aggregate-gate reconciliation
residuals.

verification was disabled and no historical dependency download was attempted.
