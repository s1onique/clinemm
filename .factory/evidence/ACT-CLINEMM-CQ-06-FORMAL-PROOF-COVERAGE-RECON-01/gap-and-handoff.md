# ACT-CLINEMM-CQ-06-FORMAL-PROOF-COVERAGE-RECON-01 — gap and handoff (read-only recon)

Subject: ENTRY_HEAD f181581e154c5c39cfc193e78f22e23bf6129090 / tree a2780950a5595313b27f440996d6c896e39f22d4 (main, s1onique/clinemm).
Concurrent drift vs sponsor observation: sponsor observed 61fcbd07b (ancestor); 2 later commits (ACT-CLINEMM-SDT-02-C1-C1) are present. Recon re-discovered at ENTRY_HEAD.

## Census
- tracked .dfy = 387: tools/formal-verification/verification 283 (111 mutants NEGATIVE_CONTROL, 75 harness ACTIVE_SUPPORT, 97 models ACTIVE_AUTHORITATIVE), .factory/evidence 103 (80 ACT-local negative/historical mutants, 21 FROZEN_HISTORICAL, 3 ACTIVE_SUPPORT_REFERENCED_FROM_EVIDENCE), .factory/acts 1 (FROZEN_HISTORICAL).
- recent window (since 2026-12-22T00:00:00+01:00): 196 commits, 226 distinct .dfy paths (226 A, 6 M events), all still tracked; recent by role: 70 ACT-local negative, 60 NEGATIVE_CONTROL, 52 ACTIVE_AUTHORITATIVE, 44 ACTIVE_SUPPORT.
- Canonical gate (gate/kernels.ts + gate/vtk-qualify.ts) references 33 .dfy paths (7 kernel overlays, 2 correspondence families, composition lemmas/harness, 7 gate targets incl. 3 OPD models, BRQ target).
- Verification .dfy route classes: 33 GATE-referenced, 120 VERONLY (ACT-local formal-verify scripts), 18 APPONLY (referenced only from app tests), 112 NO_REF (not referenced by filename from any tracked code/config; includes ACT-local models/harnesses and 80 ACT-local mutants).

## Executed observations (read-only)
- freshness-status --ref ENTRY_HEAD: exit 0; 22 subjects; applicability CURRENT 0, STALE 7, UNKNOWN 13, NOT_QUALIFIED 2; historical QUALIFIED 14 / PARTIAL 2 / NOT_QUALIFIED 2 / UNKNOWN 4; sourceFreshness MATCHED 0 / CHANGED 7 / INCOMPLETE 15.
- freshness-status --strict --require vtk-kernel.renewal-budget: exit 1 (required non-CURRENT refused).
- ci-qualification --mode check --ref ENTRY_HEAD: exit 1; verdict FAIL; mandatory subject vtk-kernel.renewal-budget scope RENEWAL_BUDGET_PROOF_RECEIPT applicability UNKNOWN; reasons CI_MANDATORY_NOT_CURRENT, ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE, LEGACY_UNRECORDED_REQUIRED_INPUTS, TOOLCHAIN_IDENTITY_INCOMPLETE.
- bun test status/ci-qualification.test.ts: 14 pass / 0 fail.
- bun test status/freshness-status.test.ts: 39 pass / 3 fail (C03, C05, IT3 — synthetic fixture expectation vs observed CHANGED; not executed proof invalidations; recorded as a test-health finding for the successor, not proof failure).
- gh api rulesets: one active ruleset 21037630 "cline-- protect published history" with only rule type non_fast_forward (no required_status_checks). Branch protection endpoint 401 Requires authentication → effective required-check policy LIVE_UNOBSERVABLE.
- factory/scripts/check-repository-hygiene.ts: exit 0 (26263 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths).

## Gaps (bounded)
- G01/G02/G03/G05 (P1): all ACT-local verification .dfy families added in the recent campaign (AA-02..AA-05 series, HAA-04/05, DHP-03, CCC-01, CFP, SDT-01/02, ESPC-02, TDP, VCC-04A/B, BRQ-02, VTK-CA) are verified only by ACT-local scripts; none is referenced by gate/kernels.ts and none has a CQ registration. No proof-coverage census guard prevents future canonical .dfy additions from remaining unclassified/orphaned.
- G06 (P1): every registered gate-kernel/target binding is LEGACY_PARTIAL; kernels.ts and vtk-qualify.ts are unrecorded required inputs; solver/pinned-environment identity unrecorded; toolchain identity INCOMPLETE.
- G07 (P1): no subject is CURRENT at ENTRY_HEAD. The frozen required CQ-04 scope (vtk-kernel.renewal-budget) fails closed (UNKNOWN) and all other registered scopes are UNKNOWN or STALE.
- G08 (P1): only the frozen single scope vtk-kernel.renewal-budget is source-declared mandatory (ci-qualification.ts). All other CQ-registered families (6 other kernels, 6 bound targets, VTK-10, VTK-05/BWA family entries, OPD) are registered/enrolled but not enforced by that consumer. VTK-10 enrolled check is an operational report by default and its automation is inert unless vars.CQ06_UNATTENDED_ACTIVATION == authorized.
- G09 (P1): effective remote required-check enforcement is LIVE_UNOBSERVABLE (ruleset has only non_fast_forward; classic branch protection requires auth). Missing read-only confirmation: authenticated GET /repos/s1onique/clinemm/branches/main/protection and full ruleset details.
- G05 (P2): OPD gate target is registered with binding none (typed two-model receipt binding deferred); VTK-05 and BWA family entries are unbound.
- G10 (P2): .factory/evidence baseline .dfy copies are consumed by active checks (ACTIVE_SUPPORT_REFERENCED_FROM_EVIDENCE); historical aliases must not be deleted or counted twice.
- Test-health (P2): 3 freshness-status.test.ts synthetic cases (C03, C05, IT3) fail at ENTRY_HEAD.

## Proposed minimal successor
ACT-CLINEMM-CQ-06-C1-FORMAL-PROOF-MANDATORY-GATE-AND-CQ-ENROLLMENT-01 (implementation).
In-scope: (a) add one incumbent-style proof coverage census/policy guard enumerating tracked canonical .dfy and requiring every ACTIVE_AUTHORITATIVE path to have a gate family edge or an explicit classified exception (reusing gate/kernels.ts + status/registrations.ts, no second freshness authority); (b) extend the mandatory CQ scope list in status/ci-qualification.ts (owner-approved) to the admitted gate families, or record an explicit owner decision that only the frozen scope is mandatory; (c) complete freshness bindings (whole-file input closure including gate/kernels.ts + gate/vtk-qualify.ts, solver/pinned environment identity) so STALE/NEW evidence can become CURRENT via genuine selective requalification; (d) repair the 3 failing synthetic fixture expectations; (e) record an operator handoff for the remote required-check decision.
Exclusions: no proof re-authoring, no runtime change, no deletion/history mutation, no promotion of historical evidence, no ruleset write by the agent.
Operator decisions: set hosted required-check for qualification-freshness (and optionally qualification-enrolled-check); authorize CQ06_UNATTENDED_ACTIVATION for VTK-10 automation; approve expansion of mandatory CQ scope beyond the frozen single scope.
Executable acceptance: coverage guard exits 0 on ENTRY_HEAD and non-zero on an unclassified new canonical .dfy; required non-CURRENT scope cannot qualify; stale proof/include/config or production-correspondence change invalidates only affected scope(s); semantic invalidity detected with clean positive control; unrelated edits preserve receipt reuse; committed-subject evidence only; no runtime delta.

## Reopen conditions
- Any new commit on main after ENTRY_HEAD (external concurrent drift) → re-run entry observation on the new exact revision.
- Authenticated read access to /branches/main/protection or ruleset detail → re-evaluate G09.
- Any change to gate/kernels.ts, status/registrations.ts, accepted-receipts.index.json, or .github/workflows/vtk-qualification-freshness.yml → re-run recon.
