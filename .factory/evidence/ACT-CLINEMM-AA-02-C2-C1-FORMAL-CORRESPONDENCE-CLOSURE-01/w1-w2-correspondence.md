# ACT-CLINEMM-AA-02-C2-C1 — W1 executed correspondence + W2 F6 identity mapping

## W1 — three separately attributable elements per case
Every roster case carries:

1. **Governing facts** established through the REAL production authority seam on an inert
   fabricated fixture: `buildPathAuthorityEvidence` -> `getCommandHostAuthorization` ->
   `SessionAutoApprovalStore.getOverride/snapshot` -> `resolveSessionHostAuthorization` ->
   `stripRequiresApproval` -> `applySeatbeltAuthorityEnvelope`; then facts derived from
   `normalizeRunCommandsInput`, `renderNormalizedCommand`, `isOpaqueShellRendered`,
   `findSafeRuleMatch`, the composed `auth.mode`, the host evidence `contained` flags and
   the store binding. No production outcome is consulted to build the inputs.
2. **Model outcome** produced by EXECUTING the verified Dafny contract: harness
   `tools/formal-verification/verification/aa02c2c1.correspondence-harness.dfy`
   (`include "aa02c2.authority-conservation.dfy"`), translated with
   `dafny translate js --include-runtime` (verification ENABLED, never `--no-verify`) and
   executed under bun. Harness SHA256 `a20e52dc5777fc378126a4d7f98990ad1510ab29b826065b3f039f448dba601a`;
   emitted JS artifact SHA256 `67a1cffd9cdea506b5e03cb0f11b298c90c3af71f5c2dd53beb168a65657b8df`
   (54953 bytes). Each row prints the abstract input facts AND `Decide(ComposedCtx(...))`
   and `effectiveMode` from the verified functions themselves.
3. **Observed production decision** from `evaluateCommandToolApprovalWithPlan`
   (non-executing seam). Compared with the oracle row by the single predicate
   `compareDecision(modelDecision, observedDecisionKind) === true`.

Runner: `tools/formal-verification/verification/aa02c2c1.formal-correspondence.ts`
Receipt: `aa02c2c1-correspondence-receipt.txt` (AA02C2C1_CORRESPONDENCE=PASS,
ORACLE_ROWS=14, VITEST_TOTAL=16, VITEST_PASSED=16, VITEST_FAILED=0, VITEST_SKIPPED=0,
FAILURES=0), raw logs `raw/01..03`, oracle rows `model-oracle-rows.txt`.
Test: `apps/vscode/src/sdk/__tests__/act-clinemm-aa-02-c2-c1.formal-correspondence.test.ts`.

## Executed comparison roster (14 cases, 0 failures)
| Case id | Class | identity | delegation | base | deny | repr | rule | path | evid | model | production | result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F1_OPAQUE_COMPOUND_ALL | conservative_unknown_authority | bound | granted | manual | f | opaque | f | f | f | ask | ask (host_mode_all_opaque_authority_indeterminate) | PASS |
| F1_OPAQUE_IN_WORKSPACE_COMPOUND_ALL | conservative_unknown_authority | bound | granted | manual | f | opaque | f | f | f | ask | ask (same source) | PASS |
| F2_HARD_DENY_OPAQUE_ALL | negative_mandatory_refusal | bound | granted | manual | t | opaque | f | f | f | deny | deny (host_hard_deny) | PASS |
| F2_HARD_DENY_DETERMINATE_ALL | negative_mandatory_refusal | bound | granted | manual | t | determinate | t | t | t | deny | deny (host_hard_deny) | PASS |
| F3_DETERMINATE_OUTSIDE_ALL | conservative_unknown_authority | bound | granted | manual | f | determinate | t | t | f | ask | ask (host_workspace_realpath_authority) | PASS |
| F3_SAFE_ONLY_OUTSIDE | conservative_unknown_authority | bound | none | safe-only | f | determinate | t | t | f | ask | ask (host_workspace_realpath_authority) | PASS |
| F4_IN_WORKSPACE_DETERMINATE_ALL | positive_authorized | bound | granted | manual | f | determinate | t | t | t | allow | allow | PASS |
| F4_SAFE_ONLY_RULE_IN_WORKSPACE | positive_authorized | bound | none | safe-only | f | determinate | t | t | t | allow | allow (host_mode_safe_only_rule) | PASS |
| F6_VALID_TASK_DELEGATION_APPLIES | task_identity_control | bound | granted | manual | f | determinate | f | f | t | allow | allow (host_mode_all) | PASS |
| F6_ABSENT_DELEGATION_MANUAL_BASE | task_identity_control | bound | none | manual | f | determinate | f | f | t | ask | ask (host_mode_manual) | PASS |
| F6_INVALID_IDENTITY_MISMATCH | task_identity_control | invalid | granted | manual | f | determinate | f | f | t | ask | ask (host_mode_manual) | PASS |
| F6_STALE_BOUND_AUTHORITY | task_identity_control | invalid | granted | manual | f | determinate | f | f | t | ask | ask (host_mode_manual) | PASS |
| F6_MISSING_ACTIVE_IDENTITY | task_identity_control | invalid | granted | manual | f | determinate | f | f | t | ask | ask (host_mode_manual) | PASS |
| F6_REVOKED_AUTHORITY | task_identity_control | bound | none | manual | f | determinate | f | f | t | ask | ask (host_mode_manual) | PASS |

Per-case assertions also establish: declared abstract facts == observed facts == oracle-row
facts; oracle `effectiveMode` == composed production `auth.mode` (composition boundary);
`approved === (modelDecision == "allow")` (only automatic ALLOW disburses automatic approval
at the observed non-executing seam).

## Non-vacuity (comparator control)
In the same executed suite (`comparator non-vacuity` test): the SAME `compareDecision`
predicate accepts the real pair and REJECTS a deliberately perturbed model-side decision for
the first case and across the whole roster (all 14 cases detect the deliberate disagreement).
Production is untouched; no request is executed; the perturbation substitutes only the
model-side value handed to the comparator.

## Oracle attribution and translation honesty
- The oracle rows come from the COMPILED verified Dafny contract (translation output, not a
  handwritten TS function). No handwritten TS decision function is described as generated or
  verified.
- Verification and compilation are distinct claims: `dafny verify` (22 verified, 0 errors,
  0 timeouts) is the model proof; `dafny translate js --include-runtime` produces the
  executable oracle artefact whose SHA is recorded.
- The AA-02-C2 test's hand-written `modelDecide` is retained as a regression helper and
  explicitly re-labelled: it is NOT compared against production and is NOT claimed as an
  oracle (finding 1 corrected in that file's header/comments).

## W2 — F6 task/delegation identity state mapping
| State | Production boundary | Observed production result | Model contract |
| --- | --- | --- | --- |
| Valid active task, valid applicable delegation | store bound to live active id with override "all"; `getOverride(activeId) === "all"`; `resolveSessionHostAuthorization` composes `mode:"all"` | `F6_VALID_TASK_DELEGATION_APPLIES`: allow (host_mode_all) | `EffectiveMode(IdentityBound, DelegationGranted, base) == All`; `F6_ValidDelegationApplies` |
| Valid active task, no applicable task-level delegation | fresh store; `getOverride(activeId) === "none"`; base manual authorization | `F6_ABSENT_DELEGATION_MANUAL_BASE`: ask (host_mode_manual) | `EffectiveMode(IdentityBound, DelegationNone, base) == base`; `F6_AbsentDelegationBaseAuthority` |
| Invalid / mismatched identity (bound ALL belongs to a different id) | store bound to another fabricated task id with override "all"; `getOverride(activeId) === "none"` | `F6_INVALID_IDENTITY_MISMATCH`: ask (host_mode_manual) | `EffectiveMode(IdentityInvalid, DelegationGranted, base) == base`; `F6_InvalidIdentityDelegationNotApplied` |
| Stale bound authority (active task identity moved) | store bound to previous fabricated id; active id is the successor id; `getOverride(activeId) === "none"` | `F6_STALE_BOUND_AUTHORITY`: ask (host_mode_manual) | same as invalid identity (delegation not applied) |
| Missing active identity | bound store, `activeSessionId === undefined`; `getOverride(undefined) === "none"` | `F6_MISSING_ACTIVE_IDENTITY`: ask (host_mode_manual) | same as invalid identity |
| Revoked authority | `clearActiveOverride()` at the task-clear/cancel choke-point; `getOverride(activeId) === "none"` | `F6_REVOKED_AUTHORITY`: ask (host_mode_manual) | revocation is DELEGATION REMOVAL: `IdentityBound` + `DelegationNone` -> base authority |

Explicit distinctions recorded:
- Absent delegation is NOT invalid identity: the first is a valid active task with no
  delegated authority; the second is a bound ALL authority that is not the live task's
  authority.
- The production boundary performs delegation REMOVAL (override "none" -> base manual ->
  ASK), not a hard policy DENY. The model's F6 is bounded to NON-USE of invalid authority
  (`EffectiveMode == base`; `F6_InvalidIdentityNoAutomaticAdmission`: no automatic
  admission), and no fictional identical `Deny` enum outcome is claimed.
- Revocation removes the delegation; it is not modelled as identity invalidity.
- Explicit operator approval remains a separate valid authority event (F5): the F6 automatic
  admission bound does not deny the operator's explicit approval of the resulting ASK.
- Observation limits: `pathBearing=false`, `ruleMatched=false` in manual-base fixtures because
  the production manual authorization carries no explicit allow rules; `evidenceBound` is the
  host evidence `contained` flag over the single-command operands. No synthetic state is
  presented as the host's authoritative decision.

## Production correspondence claim map + unmodeled cases
Modeled / claimed:
- Bounded pure decision over trusted facts: effective mode (after authority composition),
  explicit deny-rule match, representation (opaque shell composition), safe-rule match, R0
  path-bearing class, host realpath evidence conformance; plus the composition boundary
  `EffectiveMode(identity, delegation, base)`.
- Bounded theorem classes F1..F7 as verified in `aa02c2.authority-conservation.dfy`.
- Executed equality for the 14 roster cases above (decision kind), plus composed-mode
  equality and automatic-approval admission correspondence.

NOT modeled (explicit):
- Shell parsing / operand extraction for arbitrary commands; `evaluateOne` step-2 special
  rule gates (mktemp shell-resolution/temp authority), R5 catastrophic hard floor, V2
  structured-parser promotion, `buildCommandExecutionPlan`, multi-command aggregate lattice
  and source relabelling, `requires_approval` model hint, `unknown_input` normalization
  failure branch.
- Authorization issuance itself (who may set the ALL delegation, gate persistence, UI
  toggles, pre-arm intent consumption, authority-generation admission guard composition
  beyond `EffectiveMode`).
- Executor / OS containment (Seatbelt kernel), command execution, filesystem semantics
  beyond the inert fixture facts.
- Live behaviour, third-party systems, arbitrary shell semantic equivalence.
