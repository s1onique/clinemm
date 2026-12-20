# ACT-CLINEMM-CHP-02-C1 — terminal report

ACT_ID=ACT-CLINEMM-CHP-02-C1
TERMINAL_DISPOSITION=D2 CHP02_C1_ARCHITECTURAL_COHORT_PARTIAL
ENTRY_HEAD=20a7e05108e92839a271618815cb31de9ea8c14a
ENTRY_TREE=05bc7738ff8c6b71ece1c7a8e082e0e54c1d1da9
PREDECESSOR_CUSTODY=CHP-01 and CHP-02 evidence unchanged (no file under .factory/evidence/ACT-CLINEMM-CHP-01 or -CHP-02 modified); historical snapshot clinemm @ b789838 and its leaves file unchanged; two protected stashes left untouched
CLINEMM_CMP_HEAD=20a7e05108e92839a271618815cb31de9ea8c14a (snapshot clinemm-current, advanced in this ACT)
CLINEMM_CMP_TREE=05bc7738ff8c6b71ece1c7a8e082e0e54c1d1da9
CLINEMM_HISTORICAL_PIN= b78983823caa3f4e56b88c8546b12292c261c82c / a6d30518e78cae3373389773d48508249c3bcab6 (superseded, conserved)
OPENCODE_STABLE_HEAD=bd15a6c20e7fc1af357e209f5627f184e644c40c / 2ecf21f6f88ff20ee383e342f582af77cd90c9a2 (v2.6.6, unchanged; read from the preserved bare snapshot /private/tmp/chp-opencode-stable)
OPENCODE_DEV=285ae0a4e7d11efa8591fed211fa4183957a5802 / 1e736a218845be0a2055469d2a782be3919485fb — observed, NOT comparison authority, no dev-side claim
SOURCE_INVENTORY_PIN=COMPARISON_PIN advanced for clinemm only (successor snapshot clinemm-current, 22316 leaves, 0 pending, 3241 dirs)
NO_PUSH_NO_RELEASE_NO_VSIX=true
PRODUCTION_DELTA=none (Factory catalogue, validator, tests, projections, evidence only)

## W1 — bounded evidence-integrity precondition

RED reproduced against the pre-repair production validate.ts (git blob at ENTRY_HEAD) using the
new fixtures (w1-red.txt): 4 pass / 8 fail.
- G1: a concrete gate default (side+profile+pin) whose observation is a bare matching string was accepted.
- G2: a gate declaring an unrelated commit, an observation carrying only `default`, an observation
  missing the source anchor, an observation whose source anchor does not resolve, and an observation
  bound to a different profile were all accepted.
- P1: REACHABLE_DEFAULT on a lonely REGISTRATION anchor was accepted, and REACHABLE_GATED with
  REGISTRATION+CONFIG_DEFAULT (no consumer/activation chain) was accepted.

GREEN after one bounded repair in validate.ts (fixtures.txt): 36 pass / 0 fail, 47 expect() calls
(24 conserved CHP-01/CHP-02 fixtures + 12 new). Real CLI: bun factory/scripts/harness-parity/validate.ts
-> PASS, 95 capabilities, 22 coverage rows, failureCount 0 (validation-pass.txt).

Enforced now: the gate pin must equal the pinned comparison commit of that side; a bare string
observation is unbound (discovery only); several observations for one flag are disambiguated by
actual identity (side/profile/pin) with fail-closed on zero or multiple matches; the observation
must carry a source anchor that resolves to a tracked leaf at the pinned snapshot. Positive
presence now requires, in addition to an activation anchor, at least one downstream
production-chain anchor (CONSUMER / POLICY_DECISION / EFFECT / STATE_PERSISTENCE / ACTIVATION /
ENTRYPOINT), so a role label alone cannot promote presence. Positive controls conserved and
corrected to the stricter contract (CHP-02 POS1/POS2 carry a registration+consumer chain on
distinct paths; POS3 carries a resolvable source anchor).

## Mandatory P0 claim-boundary correction — policy.permissions

Kept PARTIAL_OVERLAP, with corrected role-labelled anchors and an explicit claim boundary.
- OpenCode: permission/policy.ts (POLICY_DECISION; evaluate() falls back to effect ask, evaluateAll
  combines under deny>ask>allow), permission.ts (CONSUMER; ask/assert/assertNotDenied/reply,
  Unattended ruleset, Declined/Cancelled errors), tool/plugin/read.ts (CONSUMER; permission.assert
  before effect), config/normalize.ts (CONFIG_DEFAULT; the effective ruleset assembly that actually
  consumes the V1 ConfigPermissionV1 migration), instance.ts (ACTIVATION; Permission.node).
  The previous V1-schema anchor packages/core/src/v1/config/permission.ts is no longer used as
  evidence of V2 default activation.
- ClineMM: sdk-tool-policies.ts (REGISTRATION; buildToolPolicies), sdk-session-lifecycle.ts
  (CONSUMER; toolPolicies built in SdkController.startNewSession when autoApprovalSettings is
  present and no host override is supplied), editor-path-authority.ts (POLICY_DECISION;
  classifyEditTarget), sdk/packages/core/src/runtime/command-policy/command-policy.ts
  (POLICY_DECISION; evaluateCommandPolicy), shared/AutoApprovalSettings.ts (CONFIG_DEFAULT;
  DEFAULT_AUTO_APPROVAL_SETTINGS).
- Scope stated: VS Code extension host path for ClineMM; static source only. No universal or
  default-effect authorization guarantee, no superiority claim, no live behaviour claim.

## W2/W3 — twelve-subject architectural cohort

Cohort membership (subject -> mapped catalogue ID, lineage, comparison):

| Subject | Mapped ID | Comparison | Evidence class |
|---|---|---|---|
| A1 Verified Execution | cm.completion.elm | CLINEMM_ONLY | STATIC_PRODUCTION_PATH (+ scoped absence) |
| A2 Completion authority | cm.continuation.cardinality | PARTIAL_OVERLAP | STATIC_PRODUCTION_PATH |
| A3 Task Work Ledger | cm.verification.twl | PARTIAL_OVERLAP | STATIC_PRODUCTION_PATH |
| A4 Formal verification | cm.verification.formal | CLINEMM_ONLY | STATIC_PRODUCTION_PATH + FORMAL_MODEL |
| A5 Continuous/selective qualification | cm.qualification.cq | CLINEMM_ONLY | STATIC_PRODUCTION_PATH (+ scoped absence) |
| A6 SDK artifact freshness | cm.sdk.freshness | UNQUALIFIED | reopen: source seam not established |
| A7 Baseline-relative verification | cm.verification.baseline (NEW) | CLINEMM_ONLY | STATIC_PRODUCTION_PATH (+ scoped absence) |
| A8 Revision-bound tool authorization | cm.approval.revision | PARTIAL_OVERLAP | STATIC_PRODUCTION_PATH |
| A9 Durable admission and recovery | cm.admission.durable | PARTIAL_OVERLAP | STATIC_PRODUCTION_PATH |
| A10 Revision-safe editing | tool.edit | UNQUALIFIED | reopen: preimage/staleness semantics unestablished |
| A11 Compaction fact preservation | context.compaction.objective | PARTIAL_OVERLAP | STATIC_PRODUCTION_PATH + FORMAL_MODEL |
| A12 Resource admission and accounting | cm.resource.admission | PARTIAL_OVERLAP | STATIC_PRODUCTION_PATH |

Counts: 12 subjects; 10 carried a substantive bounded disposition, 2 remain UNQUALIFIED with precise
reopen conditions. Maps to 10 pre-existing catalogue IDs + 1 new candidate
(cm.verification.baseline, lineage chp02c1-new); 1 subject (A10) reuses tool.edit without a
comparison. Original 94 IDs all conserved; 1 new; 0 split; 0 merged; 0 superseded.
Catalogue after this ACT: 95 capabilities; comparison distribution: UNQUALIFIED 84, PARTIAL_OVERLAP 6,
CLINEMM_ONLY 5 (counting policy.permissions from CHP-02 plus the cohort rows above).

All decisions above are source-qualified STATIC_PRODUCTION_PATH at the pinned trees. Nothing in this
ACT is TEST_EXECUTED, REAL_PRODUCTION_SEAM, LIVE, FORMAL_CORRESPONDENCE or a measured economic claim.
Where a Dafny model is cited it is FORMAL_MODEL only. Where absence is asserted it is
ABSENT_WITHIN_DECLARED_SCOPE with the search perimeter written into the record; every other
unresolved dimension is UNKNOWN, never ABSENT.

OpenCode advantages noted (counter-evidence): no comparison in this cohort shows OpenCode weaker on
rule composability (declarative Policy override/fallback + Unattended ruleset + managed-policy
overlay) or on the durable drizzle-backed session inbox; ClineMM's advantages are the host-owned
qualification/completion authorities, the formal verification gate and the evidence-freshness
substrate. No fixed number of winners was targeted and no neutrality was manufactured.

## W4 — projections, gates and committed subject

Rendered twice via factory/scripts/harness-parity/render-matrix.ts; byte-identical (determinism.txt):
- chp-capability-matrix.md 811efb10d24da658c8346f4299dd2bb3923c522acdbfd8031561c92526b7519b
- chp-capability-matrix.csv 80e8cc97886ec6f4ac72e22e57c01accea5c23b11a754c4b6256de49a86132aa
- chp-decision-summary.md 2ce3836308805c5e0f2827610dc8811453341f360e2b18ae6fece62d9b059ffc
- chp-claim-cards.md 1a7b60c8b7cd35210749dd4953fb41979deb606e73c2d2d6d8469b522af6827b

Gates: bun test factory/scripts/harness-parity/ -> 36 pass / 0 fail; bun
factory/scripts/harness-parity/validate.ts -> PASS (95 capabilities, 22 coverage rows); bun
factory/scripts/check-repository-hygiene.ts -> PASS; apps/vscode bunx tsc --noEmit -> EXIT=0.

CNP-03 remains HOLD: this cohort is source-qualified only; executable comparative witnesses are
successor work.
