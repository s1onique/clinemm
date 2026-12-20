# ACT-CLINEMM-CHP-02 — terminal report

ACT_ID=ACT-CLINEMM-CHP-02
TERMINAL_DISPOSITION=D2 CHP02_SEMANTIC_COMPARISON_PARTIAL
ENTRY_HEAD=0597d779d625fdff4ff8afafb8131f1ba2fa5dba
ENTRY_TREE=becdd290428a5024058709f47fea79341ee2af0d
PREDECESSOR_CUSTODY=CHP-01 frozen evidence unchanged before/after (no CHP-01 file modified)
OPENCODE_STABLE_REF=v2.6.6
OPENCODE_CMP_PIN_HEAD=bd15a6c20e7fc1af357e209f5627f184e644c40c
OPENCODE_CMP_PIN_TREE=2ecf21f6f88ff20ee383e342f582af77cd90c9a2
CLINEMM_CMP_PIN_HEAD=b78983823caa3f4e56b88c8546b12292c261c82c
CLINEMM_CMP_PIN_TREE=a6d30518e78cae3373389773d48508249c3bcab6
OPENCODE_DEV=285ae0a4e7d11efa8591fed211fa4183957a5802 / 1e736a218845be0a2055469d2a782be3919485fb (observed, NOT pinned; object absent from local shallow tag custody)
SOURCE_INVENTORY_PIN = COMPARISON_PIN (unchanged from CHP-01; no pin advance)
SUBJECT_HEAD=FINAL_HEAD (the commit that carries this ACT)
NO_PUSH_NO_RELEASE_NO_VSIX=true
PRODUCTION_DELTA=none (Factory catalogue, validator, tests, projections, evidence only)

## W0 custody

- ClineMM: origin s1onique/clinemm, branch main, clean tracked/staged, no active
  Git operation, two protected stashes and 13 prunable /private/tmp worktrees
  left untouched.
- OpenCode stable: bare shallow snapshot at /private/tmp/chp-opencode-stable;
  `v2.6.6` resolves to bd15a6c… / tree 2ecf21…; 17,965 leaves. No upstream
  install, hook, script or plugin executed.
- OpenCode dev: the observed commit is not present in local custody. No
  dev-side claim is made; stable and dev are never mixed.

## W1 — bounded promotion-validator correction (RED → GREEN)

RED reproduced under Bun against the pre-repair production `validate.ts` (blob
ad561afd…, the CHP-01 object at 0597d779), `w1-red.txt`:

- PV1 CLINEMM_ONLY (UNKNOWN sides, structural labels, no negative-search scope)
  → returned `[]`; expected `COMPARISON_TRANSITION`.
- PV2 OpenCode-side anchor pointing at the ClineMM snapshot (and reverse) →
  returned only `["ANCHOR_EXISTS"]`; expected `SIDE_IDENTITY`.
- PV3 declared gate default with no source-bound observation → returned `[]`;
  expected `GATE_DEFAULT`.
- PV4 catalogue omitting a required repository identity → returned `[]`;
  expected `IDENTITY`.
- RED run: 2 pass / 10 fail (the 4 PV witnesses + the positive controls the
  defective rules rejected).

GREEN after the bounded repair in `validate.ts` (`fixtures.txt`):

- `bun test validate.test.ts validate.chp02.test.ts` → 24 pass, 0 fail, 34
  expect() calls, exit 0 (12 conserved CHP-01 fixtures + 12 CHP-02 fixtures).
- CHP-02 added: PV1–PV4 rejection tests, 4 positive controls (two-sided
  EQUIVALENT; presence+bounded-negative-search CLINEMM_ONLY; gate with matching
  side/profile/pin observation; honest unresolved unmapped side), and two
  JSON-loading-path tests (missing identity / unobserved gate via
  `loadRepositoryDocuments`).
- Real-data CLI: `bun factory/scripts/harness-parity/validate.ts` → PASS, 94
  capabilities, 22 coverage rows, failureCount 0, exit 0
  (`validation-pass.txt`).

Enforced invariants added: side/snapshot/commit/tree identity binding
(`SIDE_IDENTITY`, incl. stable/dev misattribution for decisive states);
required repository identity + snapshot reconciliation (PV4, `IDENTITY`);
comparison state transitions (`COMPARISON_TRANSITION`: EQUIVALENT/STRONGER need
compatible positive availability + shared testable contract + bilateral
implementation anchors; PARTIAL_OVERLAP/DIFFERENT_SEMANTICS need explicit
common+differing dimensions + bilateral implementation anchors + non-UNKNOWN;
ONLY needs named-side presence + ABSENT_WITHIN_DECLARED_SCOPE other + bound
negative-search witness; NOT_COMPARABLE needs a defined reason); presence
requires a positive activation anchor + qualifying evidence, not a negative
search scope (`EVIDENCE_ANCHOR_BINDING`); STATIC_PRODUCTION_PATH needs an
implementation-role anchor; receipt/formal evidence needs a RECEIPT/formal
anchor; gate defaults are side-, profile- and pin-specific and fail closed
unobserved (`GATE_DEFAULT`). Schema `harness-parity.capabilities.schema.json`
updated for the new optional contract/gate fields (backward compatible; no
mass migration was required — all 94 records remained valid).

## W2 — catalogue state (94 ids conserved: 0 new, 0 split, 0 merged)

- comparison: UNQUALIFIED 93, PARTIAL_OVERLAP 1
- intent: UNREVIEWED 93, KEEP 1
- availability opencode: UNKNOWN 93, REACHABLE_DEFAULT 1; clinemm: UNKNOWN 93, REACHABLE_DEFAULT 1
- evidence opencode: STRUCTURAL 77, STATIC_PRODUCTION_PATH 1, null 16; clinemm: STRUCTURAL 87, STATIC_PRODUCTION_PATH 1, null 6
- origin: OPENCODE_FIRST 78, CLINEMM_FIRST 16
- coverage: PARTIAL 20, EXAMINED 2 (all 20 PARTIAL rows annotated with CHP-02 status, examined anchors and remaining deferred scopes)

## W3 — substantive bilateral source-qualified comparison

`policy.permissions` → **PARTIAL_OVERLAP** (source-level, STATIC_PRODUCTION_PATH):

- OpenCode anchors (v2.6.6): `packages/core/src/permission.ts` (POLICY_DECISION),
  `packages/core/src/permission/policy.ts` (POLICY_DECISION),
  `packages/core/src/v1/config/permission.ts` (CONFIG_DEFAULT).
- ClineMM anchors (b789838): `apps/vscode/src/sdk/sdk-tool-policies.ts`
  (REGISTRATION), `apps/vscode/src/sdk/editor-path-authority.ts`
  (POLICY_DECISION).
- Common: host-owned allow/ask/deny permission decision gates a tool invocation
  before execution; deny authoritative; evaluated server-side.
- Differing: OpenCode = declarative composable Ruleset{action,resource,effect}
  with wildcard matching, managed-policy overlay and an Unattended ruleset;
  ClineMM = AutoApprovalSettings→CommandHostAuthorization adapter routing
  command tools through host evaluateCommandPolicy with `requires_approval`
  advisory/escalation-only.
- Evidence type: static production-path source comparison at pinned trees; NOT
  executed-test, real-production-seam or live. Physical witness assigned to CHP-03.

## W4 — generated projections and digest equality

Rendered twice via `render-matrix.ts`; digests identical (`determinism.txt`):

- chp-capability-matrix.md  c8a3a0a10a0b429d3fb3c773f9b96d936bfe7187f98c8d741faf15f50cf0475a
- chp-capability-matrix.csv 1a22459cbe2f78c581f678741c0f232c26a4ea0424f13a337571bb23a4c89de6
- chp-decision-summary.md   de83792a0c3fcd8f7e289f6a3e65ec88e03f082ac7010f67492c1ffd0a1baec3
- chp-claim-cards.md        d963d0d7ddade6f22b8f3b51e28a48b7a06ec29f723c11d5546b0dad133cf14d

No parity percentage is reported (no finite denominator declared). No economic
speed/cost claim is made from structural comparison (assigned to CHP-03).

## Corrections and unresolved reopen conditions

- Corrected seed-drift counts: 222 observations = 217 IDENTITY_UNCHANGED +
  5 OBJECT_ID_CHANGED + 0 PATH_ABSENT_AT_PIN (see `drift-correction.md`). The
  CHP-01 prose "232" is retained unchanged as documentary residue.
- 93 capabilities remain UNQUALIFIED (documented evidence gap, not an absence
  claim). Reopen condition for each: trace registration + runtime consumer +
  policy/effect anchors at both pinned trees, normalize a one-sentence contract,
  and qualify availability/comparison per the CHP-02 validator; a physical
  witness is CHP-03 work. Priority-A surfaces (durable admission, revision-safe
  editing, completion authority, formal correspondence, resource admission,
  compaction/instruction provenance) were NOT source-qualified in this pass.
- OpenCode specs/v2 were treated as comparison inputs only, never proof; no
  dev-source claim was made.

## Honest evidence classes

- source evidence: pinned-tree anchors and git-object reads (both repos).
- synthetic fixtures: `validate.chp02.test.ts` in-memory documents.
- real production seam: `loadRepositoryDocuments` + JSON files (JSON-path tests)
  and the CLI validation over the committed inventory.
- live qualification: NONE (no model run, no upstream execution, no hosted
  service qualification).
