# ACT-CLINEMM-AA-03-C2-GRANT-INVALIDATION-CONSERVATION-01 — Terminal report

ACT_ID=ACT-CLINEMM-AA-03-C2-GRANT-INVALIDATION-CONSERVATION-01
TERMINAL_DISPOSITION=D1 AA03_C2_GRANT_INVALIDATION_SOURCE_QUALIFIED (bounded lifecycle + disabled-capability contract satisfied at the real production seam; applicable verified model corresponds; predecessor qualified behavior conserved; live qualification NOT executed; ledger host settlement reported separately)
ENTRY_HEAD/TREE=9a8abd3e788c8b2ca85cad83c2b846145021efd2 / 8959cbd03f77185c8d1d35cba3f75c1ff0e288dd
PARENT_AA03_C1_CUSTODY=.factory/evidence/ACT-CLINEMM-AA-03-C1-OPERATOR-INGRESS-AND-LIFECYCLE-CLOSURE-01/ preserved byte-for-byte: `shasum -a 256 -c SHA256SUMS` -> 16/16 OK (raw/07-subject-identity.log). Parent C1 SUBJECT 21554a686b8975bd83f98f20503ed5b99ba4279e / 4f0543d713ef718cd231eb9a68e0e34515a1a4ea and C1 final 9e79c8100e068da5928ec539ef130ef9f88949b0 are ancestors of ENTRY_HEAD. Protected stash `stash@{0}: On main: SEP01-baseline-vscode` preserved. No predecessor evidence file was modified; the C1 operator usage note is RETAINED verbatim and a small C2 delta note is added in this root (operator-usage-note-c2-delta.md).

REAL_AUTHORITY_SEAM_AND_LIFECYCLE_CONTRACT=
 Seam: apps/vscode/src/sdk/task-work-ledger/{task-evidence-grant.ts (host registry: record/read/revoke/clear + resolve facts), task-evidence-grant-ingress.ts (trusted operator ingress `authorizeTaskEvidenceView` + pure `decideTaskEvidenceGrantCommit`), task-evidence-operator-surface.ts (operator control), task-evidence-tool.ts + task-evidence-view.ts (disclosure boundary)}; availability resolver `resolveTaskEvidenceViewEnabled` (dogfood-feature-activation.ts); feature registry entry `task-evidence-view` (EXPLICIT_OPT_IN, stableDefault:false, dogfoodDefault:false).
 Incumbent lifecycle authority reused (no parallel permission mechanism): the host grant registry. Its stored record object identity IS the lifecycle occurrence — `recordTaskEvidenceViewGrant` and `revokeTaskEvidenceViewGrant` each store a FRESH record object, and release deletes it — so `isTaskEvidenceViewGrantOccurrenceCurrent(sessionId, occurrence)` (new, in the registry module) detects ANY transition taken while the asynchronous operator confirmation is open. This is the same occurrence-identity discipline C1 established for the session binding.
 Lifecycle events that invalidate an outstanding operator decision (classified, not conflated): (a) pending confirmation invalidated by a grant-state transition — explicit revocation, replacement record or release (NOW controlling at commit); (b) pending confirmation invalidated by binding disposal / replacement / task-identity change / decline (C1, conserved); (c) capability-state change to disabled while the confirmation is open (NOW controlling at commit); (d) standing-grant invalidity (revoked/expired/task-mismatched) stays controlling at the disclosure boundary (parent AA-03 F1–F7, conserved); (e) temporary capability unavailability is availability, never authority — disclosure still refuses `capability_disabled` and issuance now also refuses.

R1_INVALIDATION_WITNESS_AND_DISPOSITION=
 CONFIRMED DEFECT on ENTRY_HEAD (real seam, fabricated identities): a standing active grant revoked WHILE the operator confirmation was open was invisible to the commitment boundary; the stale confirmation returned `recorded` and OVERWROTE the revoked record with `revoked:false` — revoked authority silently restored by an obsolete decision. Reproduced RED in `act-clinemm-aa-03-c2.grant-invalidation-conservation.test.ts` (8 failed | 4 passed on ENTRY_HEAD), commands in raw/ and the transcript cited in the checkpoint.
 DISPOSITION: CLOSED. `decideTaskEvidenceGrantCommit` now takes `grantLifecycleUnchanged` (precedence: operatorConfirmed -> capabilityEnabled -> bindingPresent -> bindingOccurrenceCurrent -> taskIdentityUnchanged -> grantLifecycleUnchanged -> conflictingStandingGrant) and refuses `authorization_request_superseded`. The ingress captures the grant occurrence at presentation and re-evaluates it after the confirmation answers. Real-seam results after correction: revocation-in-flight -> refused `authorization_request_superseded`, registry stays `revoked:true`, status lifecycle `revoked`, disclosure refuses `grant_revoked`; concurrent trusted record in the same window -> refused, unrelated grant conserved unchanged.

R2_DISABLED_CAPABILITY_WITNESS_AND_DISPOSITION=
 CONFIRMED DEFECT on ENTRY_HEAD: the ingress never consulted the capability at issuance, so the operator surface RECORDED a dormant grant while the capability was disabled (the C1 message even named it "currently DISABLED ... the grant itself authorizes nothing"). Reproduced RED: control returned `recorded`, registry held a grant with the capability OFF; a capability disabled while the confirmation was open still committed.
 DISPOSITION: CLOSED at BOTH boundaries. Operator interaction: `runAuthorizeTaskEvidenceViewControl` refuses `capability_disabled` BEFORE presenting any view or modal (no selection, no confirmation request, no registry mutation). Trusted commitment boundary: `authorizeTaskEvidenceView` refuses `capability_disabled` before asking AND re-reads the capability after the confirmation answers (`capabilityEnabled` is a commit fact, G3). Real-seam results: no grant recorded, disclosure refuses `capability_disabled` with no view body.

CORRECTION_OR_NO_CHANGE=CORRECTION (bounded, four source files + model/harness/runner/test roster). No new resource grant type, no generic authority mode, no model-facing grant control, no new persistence, no new feature switch, no relaxation of any check.

CURRENT_AUTHORIZED_POSITIVE_CONTROL=
 Real seam, fabricated task: capability enabled -> `runAuthorizeTaskEvidenceViewControl` offers ONLY the three admitted categories -> confirmation names {sessionId, taskId, view} -> ingress commits -> registry holds the scoped grant -> `inspect_task_evidence` admits (schema aa03.task-evidence-view.v1) for 3 consecutive reads; a DIFFERENT view still refuses `view_not_granted`; re-authorizing the SAME unchanged view reports `already_applicable`. Pure seam: `decideTaskEvidenceGrantCommit` returns `{commit:true}` for the valid current context.

OBSOLETE_AUTHORITY_NON_RESTORATION=
 Revocation during the pending confirmation is controlling (above). A FRESH, valid, explicitly confirmed operator decision after a revocation re-establishes the grant through the ordinary issuance policy (`registration:"recorded"`, `revoked:false`, disclosure admitted) — distinguishable from the obsolete request, with no inheritance (model G7: obsolete context -> `AuthorizationRequestSuperseded`, fresh context -> `Commit`, decisions differ). Declining while the grant state moved keeps the revocation in force and records nothing.

SCOPE_AND_IDENTITY_CONSERVATION=
 One-view scope conserved (registry stores ONE view per session; disclosure compares granted vs requested view); task/binding occurrence and committed task identity checks conserved exactly as C1 established (object-identity occurrence comparison); no widening path introduced — the grant-lifecycle fact can only REFUSE. Model G4: commit implies bindingOccurrenceCurrent && taskIdentityUnchanged && grantLifecycleUnchanged && !conflictingStandingGrant.

DECLINE_REVOCATION_AND_STATE_CONSERVATION=
 Decline -> `operator_declined`, no mutation, disclosure refuses `grant_absent`; cancellation -> `cancelled`, no confirmation requested; revocation control unchanged (declined revoke leaves the grant active; confirmed revoke sets `revoked:true` and disclosure refuses `grant_revoked`; revoking with no grant reports `no_grant`); capability disabled after a lawful grant discloses NOTHING (`capability_disabled`) without mutating the grant record.

PREDECESSOR_OPERATOR_PROJECTION_AND_POLICY_CONSERVATION=
 No change to operator commands (`cline.authorizeTaskEvidenceView` / `cline.revokeTaskEvidenceView`), quick-pick/modal presentation, status projection (`describeTaskEvidenceViewGrantStatus`), evidence projection, view vocabulary, tool schema (`view`-only, additionalProperties:false), read-only character, or the C1 final serialized response bounds (4096 UTF-16 code units measured on the exact payload; 24-item cardinality) — those files are untouched by this ACT. C1 operator-ingress suite 15/15 and parent AA-03 suite 20/20 pass unchanged. AA-02/HAA/shell conservation: 7 files, 56 tests passed. No shell policy, resource authority or mandatory restriction changed. No runtime capability switch added.

FEATURE_DEFAULT_AND_ACTIVATION=
 `task-evidence-view` remains EXPLICIT_OPT_IN / SECURITY_OR_AUTHORITY with stableDefault:false and dogfoodDefault:false in `DOGFOOD_FEATURE_REGISTRY`; override `CLINEMM_TASK_EVIDENCE_VIEW`; flag alone grants nothing (unchanged; C2 adds no switch). `check-dogfood-feature-conservation.ts` -> exit 0 (10 switches inventoried). The C2 change consumes the EXISTING activation resolver `resolveTaskEvidenceViewEnabled` and adds no new capability/flag.

DAFNY_SUBJECT_AND_VERIFIER=
 Dafny 4.11.0 (`/run/current-system/sw/bin/dafny`). Subject tools/formal-verification/verification/aa03c1.grant-commit.dfy (extended in place) + aa03c1.correspondence-harness.dfy + runner aa03c1.formal-correspondence.ts. `dafny verify aa03c1.grant-commit.dfy aa03c1.correspondence-harness.dfy` -> 16 verified, 0 errors (formal/raw/01-dafny-verify.log). Parent AA-03 model/harness bytes UNCHANGED and re-verified: 18 verified, 0 errors (formal/raw/04-parent-aa03-verify.log). Audit: the runner's no-bypass scan (assume / axiom / verify false / expect / extern) passed for model AND harness; no axiom, no `{:verify false}`. C1 obligations L1–L5b conserved over the extended facts (L5b now carries the capability precondition its reason claim needs).

G1_G7_PROOF_DISPOSITIONS=
 G1 COMMITMENT NECESSITY — PROVED (G1CommitNecessity; also L1).
 G2 INVALIDATION CONSERVATION — PROVED (G2InvalidationConservation + G2bInvalidationNeverCommits: `!grantLifecycleUnchanged` -> never Commit).
 G3 DISABLEMENT CONSERVATION — PROVED (G3DisablementConservation + G3bDisabledNeverCommits: `!capabilityEnabled` -> never Commit).
 G4 SCOPE AND IDENTITY CONSERVATION — PROVED (G4ScopeAndIdentityConservation; L3 conserved).
 G5 REFUSAL/DECLINE CONSERVATION — PROVED (G5RefusalConservation: total decision; decline -> OperatorDeclined; L4 conserved).
 G6 POSITIVE CONTROL — PROVED (G6PositiveControl; L5 conserved).
 G7 FRESH AUTHORIZATION DISTINCTION — PROVED (G7FreshAuthorizationDistinction: obsolete -> AuthorizationRequestSuperseded, fresh -> Commit, distinct).
 Proof assumptions (external obligations, NOT proved): B1 registry record/refuse behaviour; B2 binding occurrence + committed task identity are faithful host facts; B3 the operator control answers a deliberate decision only; B4 the activation resolver reflects the effective feature state; B5 concrete serializer + 4096 bound (executably qualified, not modelled); B6 (new) the capability read at the commitment boundary is the same resolver the disclosure boundary uses (resolveTaskEvidenceViewEnabled), re-read AFTER the confirmation answers in `authorizeTaskEvidenceView`; B7 (new) registry record identity is the lifecycle occurrence — every record/revoke stores a fresh record and release deletes it (`isTaskEvidenceViewGrantOccurrenceCurrent`). No claim is made about the VS Code event loop, external serialization, provider transport, arbitrary filesystem behaviour or OS containment.

COMPILED_ORACLE_AND_PRODUCTION_CORRESPONDENCE=
 Runner `tools/formal-verification/verification/aa03c1.formal-correspondence.ts` executed on SUBJECT_HEAD be5cc41e (clean tracked tree) with AA03C1_EVIDENCE_OUT=this root/formal:
 AA03C1_CORRESPONDENCE=PASS, SUBJECT_HEAD=be5cc41eda7fe21d56066345279a8f92d5c25d14, SUBJECT_TREE=40ae7ec0a868ac6c426346f62c7955a6ccb95e65,
 MODEL_SHA256=a81ba2f7d200cffc0fbd6f980823c9265b9c60ac17f511c51ae21de494959ed2, HARNESS_SHA256=6ac958e127051bf64003fca48022b2f34b1be0e810e60ea74767444d84d8ce9a,
 DAFNY_VERSION=4.11.0, VERIFY_EXIT=0, TRANSLATE_EXIT=0 (`dafny translate js --include-runtime`, verification ENABLED, never --no-verify), HARNESS_RUN_EXIT=0,
 HARNESS_ARTIFACT_SHA256=020a313bdd8f80ad308d0f80369fd033bb745eee32d6390cd10915c72ec9daf4, ORACLE_ROWS=22,
 VITEST_TOTAL=2, VITEST_PASSED=2, VITEST_FAILED=0, VITEST_SKIPPED=0, FAILURES=0 (formal/aa03c1-correspondence-receipt.txt, formal/model-oracle-rows.txt).
 The correspondence test compares the EXECUTED verified-model rows against the PRODUCTION pure seam `decideTaskEvidenceGrantCommit` on the same abstract facts, requires the exact 22-row roster in order, asserts all seven refusal classes + commit are present (non-vacuity), and includes a deliberate-disagreement comparator control (test-only witness that the comparator detects disagreement). The C2-specific rows (G3_CAPABILITY_DISABLED, G3_DISABLED_DECLINED, PRECEDENCE_DISABLED_BEFORE_UNBOUND, G2_GRANT_REVOKED_INFLIGHT, G7_FRESH_AUTHORIZATION_COMMIT) are produced by the compiled model, not restated in TypeScript.
 LIMITATION (honest classification): the correspondence binds the PURE commitment decision. That the HOST supplies the facts correctly is established separately by the REAL_PRODUCTION_SEAM witnesses (act-clinemm-aa-03-c2.grant-invalidation-conservation.test.ts, 12 cases) which drive the real ingress/registry/operator-surface/disclosure seam; neither is a claim of live runtime behaviour.

UNMODELED_MECHANISMS=
 B1 host grant registry record/refuse behaviour (real-seam witnessed, not modelled); B2 host binding-occurrence identity + committed task identity; B3 the operator control answering a deliberate decision (VS Code modal binding source-witnessed only, scripted port in tests); B4 the effective activation state at runtime; B5 the concrete UTF-16 serializer and the 4096 fixed point (executably qualified, not proved); B6/B7 the C2 host fact producers (capability resolver read at commit, registry record identity as lifecycle occurrence) — witnessed on the real seam, not proved; B8 the extension-host event loop, provider transport and OS containment. No filesystem/session-store/kernel/provider behaviour modelled. EVIDENCE CLASSES: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL for the vitest witnesses; MODEL_PROOF for the verified lemmas; no LIVE claims, no unauthorized disclosure performed.

EXECUTED_GATES_AND_EXITS=
 - RED on ENTRY_HEAD (before correction): `act-clinemm-aa-03-c2.grant-invalidation-conservation.test.ts` -> 8 failed | 4 passed (reproduces R1 and R2 at the real seam).
 - Real-seam vitest on SUBJECT_HEAD: C2 (12) + C1 operator-ingress (15) + parent AA-03 (20) -> 47 passed, 0 failed, exit 0 (raw/01-real-seam-vitest.log).
 - Executed compiled-oracle correspondence runner -> AA03C1_CORRESPONDENCE=PASS, exit 0 (formal/).
 - Dafny verify model+harness -> 16 verified, 0 errors, exit 0; parent AA-03 model+harness -> 18 verified, 0 errors, exit 0.
 - Extension typecheck (`apps/vscode`: `tsc --noEmit -p tsconfig.json`) -> TYPECHECK_EXIT=0 (raw/02-extension-typecheck.log).
 - Repository hygiene gate (`factory/scripts/check-repository-hygiene.ts`) -> PASS, EXIT=0 (raw/03-repository-hygiene.log).
 - AA-02/HAA/shell conservation vitest (7 files) -> 56 passed, exit 0 (raw/04-aa02-haa-conservation.log).
 - Dogfood feature-conservation check -> OK, 10 switches, EXIT=0 (raw/05-dogfood-feature-conservation.log).
 - Biome check on the 5 changed apps/vscode files -> no errors (12 infos), exit 0; tools runner -> 1 pre-existing warning, exit 0 (raw/06-biome.log).
 - Pre-commit (gitleaks + biome) -> clean on SUBJECT commit.
 NOTE carried forward (pre-existing, unrelated): `dogfood-feature-profile.test.ts` W9 stale expectation reported by the parent — not re-run/claimed here.

PARENT_LEDGER_HOST_ORACLE_STATUS=
 Parent ACT-CLINEMM-AA-03-C1 remains LEDGER-INCOMPLETE for the same independent host-authority reason recorded in its own terminal report: `extension-typecheck` blocked by `executable_evidence_unavailable:oracle_not_authorized`, and therefore root attestation blocked by unresolved child. C2 does NOT reclassify that gate, does NOT fabricate a receipt and does NOT claim parent settlement on agent-produced output. Whether the trusted oracle has become available was tested independently below (see CURRENT_LEDGER_SETTLEMENT_STATUS); the C2 source change is unaffected by that bookkeeping condition.

CURRENT_LEDGER_SETTLEMENT_STATUS=
 See the final ledger line appended by the operator-visible ledger transcript below (host-reported, not agent-asserted). Source qualification is COMPLETE; host ledger settlement of the two `executable_verification` children depends on the host oracle and is reported exactly as the host answers.

SUBJECT_HEAD/TREE=be5cc41eda7fe21d56066345279a8f92d5c25d14 / 40ae7ec0a868ac6c426346f62c7955a6ccb95e65
EVIDENCE_ROOT_AND_MANIFEST=.factory/evidence/ACT-CLINEMM-AA-03-C2-GRANT-INVALIDATION-CONSERVATION-01/ + SHA256SUMS
FINAL_HEAD/TREE=the evidence-only commit carrying this report (no source delta after SUBJECT_HEAD); no push, no install, no release, no feature enablement, no live execution
REPOSITORY_HYGIENE=CLEAN tracked/staged for ACT-owned paths after commit; protected stash `stash@{0}` preserved; parent C1 evidence manifest 16/16 OK
LIVE_QUALIFICATION=NOT_EXECUTED
REOPEN_CONDITION_OR_OPERATOR_NEXT_STEP=Source qualification complete (D1). The capability remains DEFAULT_OFF in stable and dogfood: nothing changes for an ordinary launch. Operator-owned next steps remain separate authority: (1) review whether the host verification oracle is available for the ledger `executable_verification` children; (2) separately decide whether to enable `CLINEMM_TASK_EVIDENCE_VIEW=1` and perform live dogfood qualification (C1 usage note still applies, with the C2 delta that a disabled capability now refuses issuance instead of recording a dormant grant).
