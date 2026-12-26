# W1 — DIRECT OBSERVATION, SOURCE-TO-CASE MAPPING AND FIELD PROVENANCE

Witness: `apps/vscode/src/sdk/aa0530c2c2c1.direct-authority-observed-rows.test.ts`
Raw stream: `w1/observed-rows.txt` (17 DIRECT keys, per-key fields only)
Result: **5 tests passed / 0 failed**, 17 DIRECT observed rows emitted.

## Per-key schema (corrects Q1 and Q3a)

The predecessor comparator used ONE global 4-column row
(`verdict|stage|withhold|settled`) for every key, so each DIRECT row supplied one
load-bearing value and three placeholders that were still counted as measured
fields (44/44), and a geometry key could carry an enum-valid but INAPPLICABLE
`DispatchStage`. The successor comparator declares a **per-key schema**: a key
declares exactly the fields it measures. A geometry key has NO `stage` field at
all. Measured field count is **17/17** (one load-bearing field per DIRECT key),
NOT 44 placeholders.

## Field provenance

| key | field | value | seam / provenance |
| --- | --- | --- | --- |
| D1_GUIDANCE_CORRECT | correct | true | REAL ledger-tool `inspect` response `evidenceLocationsNote`; conjunction of 5 measured text dimensions + retired-preference absence |
| D1_RETIRED_PREFERENCE_ABSENT | absent | true | same notice text; `!note.includes("prefer the existing session-owned evidence directory")` |
| D2_RESERVED_STORE_VERDICT | verdict | VReserved | REAL `evaluateEditMutationScope` with encompassing task root; `reason === EDIT_SCOPE_HOST_RESERVED_REASON` |
| D2_LAWFUL_IN_REPO_VERDICT | verdict | VAdmitted | REAL `evaluateEditMutationScope` on an in-repo path |
| D2_MIXED_WHOLE_REFUSAL_VERDICT | verdict | VReserved | REAL `evaluateEditMutationScope` on a mixed `apply_patch` |
| D2_RESERVED_STAGE | stage | ScopeStage | REAL `SdkInteractionCoordinator.handleRequestToolApproval`; phase observed from whether an approval prompt was actually posted (false) |
| D2_UNSAT_APPROVAL_STAGE | stage | ApprovalStage | REAL coordinator with `editFiles:false`; prompt posted (true), call resolved denied, not dispatched |
| D3_RESERVATION_CONSERVED_AFTER_REVOKE | withheld | true | live grant obtained then `closeTWLEvidenceLocationGrants()` (namespace dir persists); REAL `buildExperimentalReconCapability(...).readonlyRoots` still covers the namespace |
| D7_NS_WITHHELD_EQUAL | withheld | true | REAL selection path, cwd == namespace |
| D7_NS_WITHHELD_DISJOINT_WS | withheld | true | REAL selection path, disjoint workspace root |
| D7_EMITTED_DENY_AUTHORITATIVE | allowed | false | REAL `generateSeatbeltProfile`; an emitted allow covers the namespace AND an emitted deny covers it |
| D7_ORDINARY_LAWFUL_ROUTE | allowed | true | REAL emitted profile; in-root destination has an allow and no covering deny |
| D7_GEOM_EQUAL_CONFERS | confers | true | derived, component-aware relation over real fixture paths |
| D7_GEOM_CONTAINS_DOTTED_CONFERS | confers | true | derived; granted root contains `..sessions` |
| D7_GEOM_INSIDE_DOTTED_CONFERS | confers | true | derived; `..sessions` contains `..proj` |
| D7_GEOM_DISJOINT_CONFERS | confers | false | derived; sibling namespace |
| D7_GEOM_LOOKALIKE_CONFERS | confers | true | derived; `docs/..notes` inside granted root |

Five of the 17 are **derived geometry classifications** (the last five rows),
reported separately from the 12 measured production decisions.

## Two genuine witness defects found and corrected (NOT production)

The first run emitted `D7_EMITTED_DENY_AUTHORITATIVE|allowed=true` and
`D7_ORDINARY_LAWFUL_ROUTE|allowed=false`. Both were **fixture-binding defects in
the WITNESS**, not production defects:
1. the fixture namespace was under `os.tmpdir()` so no emitted allow covered it;
2. the "lawful route" destination was a sibling of the granted root rather than
   inside it;
3. the geometry paths were not bound to the abstract model inputs.

Corrected in the witness only: namespace under the canonical `/tmp` grant, lawful
destination inside the granted workspace root, geometry bound exactly to
WS / NS_INSIDE_WS_DOTTED / NS_ROOT_INSIDE_NS_DOTTED / NS_SIBLING / LOOKALIKE.

## Non-observability (real, not concealed)

The remaining cases are declared MODEL_ONLY with concrete reasons and are NOT
counted as measured: `D1_MISSING_PREREQUISITE_GUIDANCE`, `D4_*` reference
admission (4), `D5_*` settlement (3), `D6_*` publication (3, the publisher is
deliberately PARKED). No MODEL_ONLY row appears in the observed stream and the
comparator rejects any such promotion (control Q22).

## Honest limitation

The successor roster directly qualifies the 17 DIRECT keys; it does not
re-observe the D4/D5/D6 families at fresh seams in this ACT (their incumbent
witnesses exist and are unchanged). This is reported as a qualification
limitation, not as closure.
