# ACT-CLINEMM-AA-02-C1-AUTHORIZATION-REPRESENTATION-INVARIANCE-01 — Terminal report

ACT_ID=ACT-CLINEMM-AA-02-C1-AUTHORIZATION-REPRESENTATION-INVARIANCE-01
TERMINAL_DISPOSITION=D4 AA02_C1_POLICY_CONTRACT_DECISION_REQUIRED
ENTRY_HEAD/TREE=2d3c2a0c296f1612dd134b412f9853717c6ec31e / d33b4d3e1ff26af310a2cf24c03f2b0d80cc8293

PARENT_AA02_CUSTODY=manifest `.factory/evidence/ACT-CLINEMM-AA-02-.../SHA256SUMS` verified OK; real witness
`apps/vscode/src/sdk/__tests__/act-clinemm-aa-02.passive-evidence-approval-recon.test.ts`; actual main ancestry
witness=`5ba5374b7`, evidence=`c22eb6759`; prompt hints (`d60eb0585`,`0105a374b`,`cdbc532ec`) and `d0f4a3bdf` are
reachable objects but NOT ancestors of HEAD (superseded).

BOUNDED_AUTHORITY_CONTRACT=Bounded resource class: passive read (`cat`) of a file outside configured workspace
roots, under identical task-ALL authority + policy version + resource scope. Invariant qualified: a
representation change alone must not make the authorization result more permissive; unknown is not
authorization; ALL is not treated as unrestricted.

REAL_PRODUCTION_SEAM=`evaluateCommandPolicy` (`sdk/packages/core/src/runtime/command-policy/command-policy.ts`)
`evaluateOne` precedence + `isOpaqueShellRendered`/`findSafeRuleMatch` (`command-safe-rules.ts`) +
`buildPathAuthorityEvidence`, composed through `sdk-tool-policies.ts` / `session-auto-approval.ts`.

PARENT_DIFFERENTIAL_DISPOSITION=REPRODUCED on current subject (real seam): array `{commands:["cat OUT","echo ---","cat OUT"]}`
task ALL -> ASK `host_workspace_realpath_authority`; opaque single-string compound `{command:"cat OUT; echo ---; cat OUT"}`
task ALL -> ALLOW `host_mode_all` (MORE permissive). Not a documented legitimate authority distinction.

POLICY_CAUSAL_DISCRIMINATOR=Policy precedence. R0 realpath gate (step 2) only fires on R0-rule-matched shapes;
`isOpaqueShellRendered` blocks any rule match on an opaque compound, so it falls to step 3 `mode:"all"` -> ALLOW.
No intervening fix (`git diff --stat 5ba5374b7..HEAD -- command-policy sdk-tool-policies` empty).

CORRECTION_OR_NO_CHANGE=NO PRODUCTION CHANGE. No sound, bounded, representation-consistent local correction exists
without shell parsing (out of scope); gating mode-all on opaque operands would break legitimate in-workspace
compound grants and change the meaning of ALL (forbidden). Policy-semantic decision escalated to operator.

AUTHORIZED_CONTROL_CONSERVATION=in-workspace compound -> ALLOW; simple in-workspace read -> ALLOW; no-override -> ASK.
DENIAL_AND_UNKNOWN_AUTHORITY_CONSERVATION=hard deny under ALL (compound) -> DENY `host_hard_deny`; simple outside read -> ASK;
opaque out-of-workspace currently ALLOW -> recorded as the unresolved inconsistency (unknown treated permissively).
REPRESENTATION_CONSISTENCY=NOT CONSISTENT — array ASK vs opaque compound ALLOW (unresolved).

ADMISSION_EVIDENCE_AND_LIMITS=Policy/admission-level decisions only (7/7 probe + 6/6 parent + 9/9 correction02 regressions,
all passing). No OS executor; no LIVE; no OS-containment claim.

DAFNY_DISPOSITION_AND_CORRESPONDENCE=FORMAL_NOT_APPLICABLE — the trusted host cannot establish equal
operation/resource identity for an opaque compound (needs out-of-scope shell parsing), so the equivalence
precondition cannot be non-vacuously modelled, and the intended policy at the seam is contradictory.
Representation-escalation is witnessed executably on the real production seam instead.

EXECUTED_GATES_AND_EXITS=
 - repository-hygiene `bun factory/scripts/check-repository-hygiene.ts` -> PASS, exit 0
 - extension typecheck `bunx tsc --noEmit` (apps/vscode) -> exit 0
 - vitest (4 suites incl. parent witness + ACT probe + correction02 regressions) -> 22 passed (22), exit 0

SUBJECT_HEAD/TREE=2d3c2a0c296f1612dd134b412f9853717c6ec31e / d33b4d3e1ff26af310a2cf24c03f2b0d80cc8293 (committed ACT artifacts below)
EVIDENCE_ROOT_AND_MANIFEST=.factory/evidence/ACT-CLINEMM-AA-02-C1-AUTHORIZATION-REPRESENTATION-INVARIANCE-01/ + SHA256SUMS
FINAL_HEAD/TREE=SEE COMMIT (no push, no install)
REPOSITORY_HYGIENE=CLEAN tracked/staged for ACT-owned paths after commit; stash preserved.

OS_CONTAINMENT_QUALIFICATION=NOT_EXECUTED
LIVE_QUALIFICATION=NOT_EXECUTED

REOPEN_CONDITION_OR_OPERATOR_NEXT_STEP=Operator must decide the intended scope of the workspace resource boundary
under task ALL relative to opaque/compound and non-R0 representations (see w2-disposition.md options A/B/C) before
any behaviour change. Until then no bodge.
AA03_DEPENDENCY_DISPOSITION=AA-03 (agent-facing task-scoped passive inspection) remains a SEPARATE product-policy
decision; not authorized/qualified here.
