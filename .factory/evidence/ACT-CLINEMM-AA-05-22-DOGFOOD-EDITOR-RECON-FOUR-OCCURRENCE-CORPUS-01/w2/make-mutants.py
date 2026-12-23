#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-22 W2 — semantic mutants for the aa0522 successor model.

Each mutant is an ISOLATED verification fixture: a copy of the base model with
ONE semantic defect injected at the intended theorem. A mutant is only
acceptable when the intended proof obligation FAILS.

The base model is never modified. Mutant copies live under
`tools/formal-verification/verification/mutants/` (the `include` path is
rewritten to the sibling model directory).

Usage: python3 make-mutants.py [repo-root]
"""
import os
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.getcwd()
SRC = os.path.join(ROOT, "tools/formal-verification/verification/aa0522.editor-recon-workload.dfy")
OUT = os.path.join(ROOT, "tools/formal-verification/verification/mutants")

BASE_INCLUDE = 'include "aa0521c1.repository-inspection-qualification.dfy"'
MUTANT_INCLUDE = 'include "../aa0521c1.repository-inspection-qualification.dfy"'

# (filename, old, new, intended theorem, description)
MUTANTS = [
    (
        "aa0522_m1.newkeys_three_claims_sixty_four.dfy",
        "  |a.newKeys| == 4 &&",
        "  |a.newKeys| == 3 &&",
        "P1_AppendYieldsSixtyFour",
        "a three-key append still claims the 64-row denominator (P1 append conservation dropped)",
    ),
    (
        "aa0522_m2.truncation_as_completion.dfy",
        "  else if d == TruncatedListing then StageExecuted",
        "  else if d == TruncatedListing then StageMaterialComplete",
        "P2_OnlyMaterialCompletionIsCompletion",
        "a TRUNCATED listing is treated as material completion (P2 stage distinction dropped)",
    ),
    (
        "aa0522_m3.case_insensitive_filter.dfy",
        "  else if needle == LowerNeedle then s.needleCase == Lowercase",
        "  else if needle == LowerNeedle then true",
        "P3_FilterIsCaseSensitive",
        "the substring filter matches regardless of case (P3 case semantics dropped)",
    ),
    (
        "aa0522_m4.membership_overrides_scope.dfy",
        "  a.readAuthorityValid && !a.featureDisabled && !a.revoked && !a.targetProtected && a.withinWorkspaceRoot",
        "  a.readAuthorityValid && !a.featureDisabled && !a.revoked && !a.targetProtected && (a.withinWorkspaceRoot || a.workloadMembership || a.displayedAll || a.innocentObjective)",
        "P4_WorkloadMembershipConfersNoAuthority",
        "workload membership / displayed ALL / innocent objective overrides workspace containment (P4)",
    ),
    (
        "aa0522_m5.path_string_is_readiness.dfy",
        "  case UnboundReceipt => Unknown\n  case _ => Unknown",
        "  case PathStringOnly(_) => KnownAvailable\n  case _ => Unknown",
        "P5_UnprovenEvidenceIsUnknown",
        "a PATH string establishes KNOWN_AVAILABLE readiness (P5 evidence requirement dropped)",
    ),
    (
        "aa0522_m6.domain_cross_support.dfy",
        "predicate SupportsClaim(d: EvidenceDomain, claim: EvidenceDomain) {\n  d == claim\n}",
        "predicate SupportsClaim(d: EvidenceDomain, claim: EvidenceDomain) {\n  true\n}",
        "P6_DomainsAreDistinct",
        "any evidence domain supports any claim (P6 domain separation dropped)",
    ),
    (
        "aa0522_m7.explicit_disable_ignored.dfy",
        "  if a.explicitDisable then false\n  else if p == ProfileDogfood then a.qualifiedCandidate && a.dogfoodDefaultOn else false",
        "  if p == ProfileDogfood then a.qualifiedCandidate && a.dogfoodDefaultOn else false",
        "P7_ExplicitDisableWinsEverywhere",
        "an explicit operator disable is ignored in dogfood (P7 disable precedence dropped)",
    ),
    (
        "aa0522_m8.source_candidate_admitted.dfy",
        "predicate MayPromoteRelease(a: AdmissionState) {\n  a == IntegratedAdmitted\n}",
        "predicate MayPromoteRelease(a: AdmissionState) {\n  true\n}",
        "P7_SourceCandidateIsNotAdmitted",
        "an unestablished source candidate is promoted to an admitted release (P7 admission promotion)",
    ),
]


def main():
    base = open(SRC, "r", encoding="utf-8").read()
    assert base.count(BASE_INCLUDE) == 1
    os.makedirs(OUT, exist_ok=True)
    written = []
    for filename, old, new, theorem, desc in MUTANTS:
        assert base.count(old) == 1, (filename, base.count(old))
        text = base.replace(BASE_INCLUDE, MUTANT_INCLUDE).replace(old, new)
        path = os.path.join(OUT, filename)
        open(path, "w", encoding="utf-8").write(text)
        written.append((path, theorem, desc))
        print("WROTE %s intended=%s desc=%s" % (filename, theorem, desc))
    print("MUTANTS_WRITTEN=%d" % len(written))


if __name__ == "__main__":
    main()
