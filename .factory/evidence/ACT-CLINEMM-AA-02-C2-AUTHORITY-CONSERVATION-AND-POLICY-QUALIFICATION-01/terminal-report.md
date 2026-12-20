# ACT-CLINEMM-AA-02-C2-AUTHORITY-CONSERVATION-AND-POLICY-QUALIFICATION-01 — Terminal report

ACT_ID=ACT-CLINEMM-AA-02-C2-AUTHORITY-CONSERVATION-AND-POLICY-QUALIFICATION-01
TERMINAL_DISPOSITION=D1 AA02_C2_AUTHORITY_CONSERVATION_SOURCE_QUALIFIED
ENTRY_HEAD/TREE=ad8e499f963d9bb168ff48fe45bd13c96d297ab6 / 1b056505079e82fb0119a079b235b13d3947cfd5

PARENT_AA02_C1_CUSTODY=.factory/evidence/ACT-CLINEMM-AA-02-C1-AUTHORIZATION-REPRESENTATION-INVARIANCE-01/
SHA256SUMS verified OK (9/9); preserved byte-for-byte. Hinted identity 2c89b5d3(commit)/553102b4(tree)
exists as objects but is NOT the current C1 tip (ad8e499f9 / 1b0565050); operative parent = current C1 commit.

FROZEN_POLICY_CONTRACT=Operator option C: ALL authorizes automatic approval WITHIN established delegated
authority; ALL is not unrestricted authority and not a new resource grant; a controlling denial /
revocation / mandatory restriction remains controlling; missing or indeterminate resource authority
cannot establish automatic permission; no change in representation alone enlarges authority.

REAL_PRODUCTION_SEAM=evaluateCommandPolicy -> resolvePerCommand -> evaluateOne
(sdk/packages/core/src/runtime/command-policy/command-policy.ts), composed via sdk-tool-policies.ts /
session-auto-approval.ts; isOpaqueShellRendered/findSafeRuleMatch (command-safe-rules.ts);
buildPathAuthorityEvidence (host realpath).

AUTHORITY_EVIDENCE_AND_TRUST_BOUNDARY=Delegated grant from SessionAutoApprovalStore override "all"
(resolveSessionHostAuthorization); resource authority from host-produced pathAuthorityEvidence (never
model-supplied); representation metadata from isOpaqueShellRendered (shell composition tokens).

CORRECTION_OR_EXISTING_FIX=CORRECTION. evaluateOne case "all": opaque shell composition degrades to ASK
(new truthful source host_mode_all_opaque_authority_indeterminate) BEFORE mode-ALL/mandatorySeatbelt
ALLOW. Strict-subset gate; deny and rule-matched/realpath paths preserved; no new access; no parser.

AUTHORIZED_CONTROL_CONSERVATION=determinate in-workspace read under ALL -> ALLOW preserved;
rule-matched contained reads preserved. (F4; witness WitnessDeterminateInWorkspace + vitest F4.)

DENIAL_REVOCATION_AND_UNKNOWN_AUTHORITY_CONSERVATION=hard deny under ALL (opaque+determinate) -> DENY;
no task override -> manual ASK; opaque representation -> ASK (indeterminate); determinate outside ->
ASK host_workspace_realpath_authority. (F2/F3/F6.)

DECISION_CONGRUENCE=equal governed facts => equal Decide / AdmissionClass (F7 proved). No claim of
semantic equivalence for arbitrary unparsed requests.

ADMISSION_CORRESPONDENCE_AND_LIMITS=ASK/DENY surface approved=false (not admitted); explicit approval is
a separate valid authority event resolving only Ask, never Deny (F5). Bounded decision correspondence
only; NOT OS containment; NOT live.

COMPATIBILITY_CONSEQUENCES=opaque shell compositions under mode ALL (incl. in-workspace compounds like
wc&&cat, cat A && cat B, bash -c wrappers) now require explicit approval (ASK). Accepted conservative
consequence; determinate representation unchanged. No silent broadening.

DAFNY_SUBJECT_AND_VERIFIER=tools/formal-verification/verification/aa02c2.authority-conservation.dfy
(MODEL_SHA256=c36406a317d8f9254863daaece2028cfe4f777ee4c41bf54288d40ed1874475f); Dafny 4.11.0;
verify -> 16 verified / 0 errors / 0 timeouts; audit -> 0 findings; no-bypass scan CLEAN; producer
aa02c2.formal-verify.ts PASS.

DAFNY_F1_F7_DISPOSITIONS=F1 non-expansion PROVED; F2 refusal conservation PROVED; F3 unknown-authority
safety PROVED; F4 valid-grant preservation PROVED; F5 admission safety PROVED; F6 task binding PROVED;
F7 decision congruence PROVED. Discriminators (legacy expansion; determinate grant conserved) PROVED.

PRODUCTION_CORRESPONDENCE=apps/vscode/src/sdk/__tests__/act-clinemm-aa-02-c2.authority-conservation.test.ts
maps fabricated real-seam fixtures to model governed facts via executable modelDecide; asserts production
decision.kind == model outcome (F1/F2/F3/F4/F6), 6 passed.

UNMODELED_MECHANISMS=OS executor / Seatbelt kernel; V2 structured-parser promotion; R5 catastrophic hard
floor; aggregate source relabeling (source<->kind); model requires_approval hint; exact opaque operand
extraction (out of scope -> conservative ASK).

EXECUTED_GATES_AND_EXITS=
 - repository-hygiene `bun run verify:repository-hygiene` -> exit 0 (23045 tracked paths, 0 ephemeral)
 - extension-typecheck `tsc --noEmit` (apps/vscode) -> exit 0
 - dafny formal-verify+audit producer -> exit 0 (16 verified, 0 errors, audit 0, roster complete)
 - targeted vitest 6 suites -> 39 passed (39), exit 0
 - core command-policy suite: 1 assertion updated (corpus wrap-bash-c-rm-home opaque -> ASK);
   2 pre-existing environmental failures unrelated (mkdirSync import; V3 helper binary).

SUBJECT_HEAD/TREE=recorded in the ACT commit below (committed source+tests+evidence)
EVIDENCE_ROOT_AND_MANIFEST=.factory/evidence/ACT-CLINEMM-AA-02-C2-AUTHORITY-CONSERVATION-AND-POLICY-QUALIFICATION-01/ + SHA256SUMS
FINAL_HEAD/TREE=SEE COMMIT (no push, no install)
REPOSITORY_HYGIENE=CLEAN tracked/staged for ACT-owned paths after commit; protected stash preserved.

OS_CONTAINMENT_QUALIFICATION=NOT_EXECUTED
LIVE_QUALIFICATION=NOT_EXECUTED
REOPEN_CONDITION_OR_OPERATOR_NEXT_STEP=AA-03 passive-evidence usability (opaque in-workspace prompts) may
be considered separately with an explicit scoped capability decision; a shell-aware operand-analysis ACT
(if desired) would allow narrower opaque-ALLOW recognition — not authorized here.
AA03_DEPENDENCY_DISPOSITION=AA-03 remains a SEPARATE task-evidence capability decision; not part of C2.
