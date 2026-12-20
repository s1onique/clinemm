# ACT-CLINEMM-AA-02-C2-C1-FORMAL-CORRESPONDENCE-CLOSURE-01 — Terminal report

ACT_ID=ACT-CLINEMM-AA-02-C2-C1-FORMAL-CORRESPONDENCE-CLOSURE-01
TERMINAL_DISPOSITION=D1 AA02_C2_C1_FORMAL_CORRESPONDENCE_CLOSED
ENTRY_HEAD/TREE=85efe8a31fd44a464f4ae92c4469acf8b8b64237 / bb11136d0a6c6de50d93a2fa15b0713ffa53bc3f
(subject commit after this ACT's source change: 0cb418af5e601682b6238039c62bae6a02537076 / 1010a927a09457a019fdcb99400b2566ec41a745)

PARENT_C2_CUSTODY=.factory/evidence/ACT-CLINEMM-AA-02-C2-AUTHORITY-CONSERVATION-AND-POLICY-QUALIFICATION-01/
SHA256SUMS verified 10/10 OK at entry; preserved byte-for-byte. Review-cited subject
dc626e4736fb47b7d2fbbb3de642f7429d62991d / b57bde5664ce30a58424960d7a78657ca7881ee1 reconciled as
custody hint; operative parent commit in this checkout is 85efe8a31 (tree bb11136d0).

FINDING_1_EXECUTED_COMPARISON_DISPOSITION=CLOSED. The C2 correspondence test had no executed
model comparison (hand-written helper, direct assertions only). A new executed correspondence
now compiles the VERIFIED Dafny contract to JS (`dafny translate js --include-runtime`) and
compares its produced decision against the observed production decision for 14 inert fixture
cases; 16/16 tests passed, 0 failed, 0 skipped.

ORACLE_IDENTITY_AND_TRANSLATION_EVIDENCE=Oracle = compiled verified model harness
tools/formal-verification/verification/aa02c2c1.correspondence-harness.dfy (includes
aa02c2.authority-conservation.dfy; verification ENABLED, translate exit 0, verifier
"Dafny program verifier finished with 1 verified, 0 errors"), harness SHA256
a20e52dc5777fc378126a4d7f98990ad1510ab29b826065b3f039f448dba601a, emitted JS artifact SHA256
67a1cffd9cdea506b5e03cb0f11b298c90c3af71f5c2dd53beb168a65657b8df (54953 bytes), executed under
bun (run exit 0). No handwritten TS function is described as generated or verified; the C2
file's hand-written modelDecide is explicitly re-labelled as a non-oracle regression helper.

COMPARISON_CASE_COUNT_AND_RESULTS=14 compared cases, 0 failures (ORACLE_ROWS=14;
VITEST_TOTAL=16 = 14 cases + roster-integrity + comparator non-vacuity; PASSED=16, FAILED=0,
SKIPPED=0). Roster: 2 positive authorized; 2 negative mandatory refusal (hard deny); 4
conservative unknown-authority controls; 6 task-identity/mapping controls (valid delegation,
absent delegation, mismatched identity, stale bound authority, missing active identity,
revoked authority). Per case: declared facts == observed facts == oracle row facts; oracle
effectiveMode == composed production auth.mode; decision equality; approved === (modelDecision == "allow").

COMPARISON_NONVACUITY=PASS. Same compareDecision predicate: real pair accepted; deliberately
perturbed model-side decision rejected for the first case and for all 14 cases; production
untouched and no request executed.

FINDING_2_F6_TASK_DELEGATION_MAPPING=CLOSED with bounded contract. Model now separates
Identity (IdentityBound | IdentityInvalid) from Delegation (DelegationGranted | DelegationNone)
and an explicit composition boundary EffectiveMode/ComposedCtx. F6 proves: invalid identity =>
delegation never applied (EffectiveMode == base; Decide(Composed) == Decide(base));
valid+no delegation => base authority; bound+granted => EffectiveMode == All; non-ALL base +
no rule match => Ask and no automatic dispatch; identity and delegation independently
load-bearing. No fictional hard-DENY outcome is claimed.

ABSENT_DELEGATION_WITNESS=F6_ABSENT_DELEGATION_MANUAL_BASE (valid active task, fresh store,
getOverride === "none") -> production ASK host_mode_manual; model EffectiveMode == base manual,
decision ask. Also F6_REVOKED_AUTHORITY (clearActiveOverride) -> delegation removal -> ASK.

INVALID_AUTHORITY_WITNESS_AND_LIMITS=F6_INVALID_IDENTITY_MISMATCH (store bound to another
fabricated task id with override "all"; getOverride(activeId) === "none") -> production ASK
host_mode_manual; F6_STALE_BOUND_AUTHORITY (active id moved) -> ASK; F6_MISSING_ACTIVE_IDENTITY
(activeSessionId undefined) -> ASK. Production boundary effect is DELEGATION REMOVAL, not a
policy DENY; model F6 bounded to non-use of invalid authority / no automatic admission.
Limits: no fabricated "Deny"; explicit operator approval of the resulting ASK is the separate
F5 authority event; revocation is delegation removal (identity remains bound); manual-base
fixtures have ruleMatched=false because production manual auth carries no allow rules.

DAFNY_MODEL_IDENTITY_AND_VERIFIER=aa02c2.authority-conservation.dfy MODEL_SHA256
b0ce034b9f5dcb1ede412656b80bef68f6f572e0c82ca557e6e99a179099f859; Dafny 4.11.0; verify ->
22 verified / 0 errors / 0 timeouts; audit -> 0 findings; no-bypass scan CLEAN; producer PASS
(15 lemmas / 7 witnesses, missing 0/0).

F1_F7_PROOF_DISPOSITIONS=F1 non-expansion PROVED; F2 refusal conservation PROVED; F3
unknown-authority safety PROVED; F4 valid-grant preservation PROVED (incl. fully composed
positive control); F5 admission safety PROVED; F6 task/delegation binding PROVED (5 lemmas as
mapped above); F7 decision congruence PROVED over the six governed policy-seam facts (bounded
to equality of established modeled facts, not a parser/equivalence theorem). Discriminators
PROVED.

PRODUCTION_CORRESPONDENCE_CLAIM_MAP=See w1-w2-correspondence.md. Modeled: bounded pure
decision over trusted facts (effective mode, deny match, representation, rule match, R0
path-bearing, realpath evidence conformance) + EffectiveMode composition. Executed equality on
14 cases. NOT modeled: shell parsing/arbitrary operand extraction, mktemp/R5/V2 gates,
execution plan, multi-command aggregation, requires_approval hint, unknown_input branch,
authorization issuance/persistence/pre-arm, executor/OS containment, live behaviour.

UNMODELED_MECHANISMS=OS executor / Seatbelt kernel; V2 structured-parser promotion; R5
catastrophic hard floor; command execution plan; aggregate multi-command lattice and source
relabelling; model requires_approval hint; unknown_input normalization failure; exact opaque
operand extraction; delegation issuance/persistence.

EXECUTED_GATES_AND_EXITS=
 - repository-hygiene `bun run verify:repository-hygiene` -> exit 0 (23068 tracked paths, 0 ephemeral)
 - extension-typecheck `apps/vscode` `tsc --noEmit` -> exit 0 (empty output)
 - Dafny formal producer (verify+audit+roster) -> exit 0 (22 verified, 0 errors, 0 timeouts, audit 0, roster complete)
 - executable oracle translate + run -> exit 0 (14 rows)
 - executed formal-to-production correspondence runner -> exit 0 (ORACLE_ROWS=14, VITEST_TOTAL=16, PASSED=16, FAILED=0, SKIPPED=0)
 - targeted C2 vitest 6 suites -> 39 passed (39), exit 0

PRODUCTION_RUNTIME_DELTA=NONE
SUBJECT_HEAD/TREE=0cb418af5e601682b6238039c62bae6a02537076 / 1010a927a09457a019fdcb99400b2566ec41a745
EVIDENCE_ROOT_AND_MANIFEST=.factory/evidence/ACT-CLINEMM-AA-02-C2-C1-FORMAL-CORRESPONDENCE-CLOSURE-01/ + SHA256SUMS
FINAL_HEAD/TREE=the evidence-only commit carrying this report (no source delta after SUBJECT_HEAD); no push, no install
REPOSITORY_HYGIENE=CLEAN tracked/staged for ACT-owned paths after commit; protected stash preserved.

OS_CONTAINMENT_QUALIFICATION=NOT_EXECUTED
LIVE_QUALIFICATION=NOT_EXECUTED
REOPEN_CONDITION_OR_OPERATOR_NEXT_STEP=None required for the two bounded findings (both closed).
AA-03 remains the separate successor capability decision; a shell-aware operand-analysis ACT
would be a separate authorization; OS containment / live qualification remain separate claims.
AA03_DEPENDENCY_DISPOSITION=AA-03 is NOT opened or modified by this ACT; the closed C2-C1
correspondence obligation has no AA-03 dependency.
