#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-23 W2 — semantic mutants for the aa0523 successor model.

Each mutant is an ISOLATED verification fixture: a copy of the base model with
ONE semantic defect injected at the intended theorem. A mutant is only
acceptable when the intended proof obligation FAILS (not a syntax error).

The base model is never modified. Mutant copies live under
`tools/formal-verification/verification/mutants/` (the `include` path is
rewritten to the sibling model directory).

Usage: python3 make-mutants.py [repo-root]
"""
import os
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.getcwd()
SRC = os.path.join(ROOT, "tools/formal-verification/verification/aa0523.sdt-dogfood-workload.dfy")
OUT = os.path.join(ROOT, "tools/formal-verification/verification/mutants")

BASE_INCLUDE = 'include "aa0522.editor-recon-workload.dfy"'
MUTANT_INCLUDE = 'include "../aa0522.editor-recon-workload.dfy"'

# (filename, old, new, intended theorem, description)
MUTANTS = [
    (
        "aa0523_m1.newkeys_four_claims_sixty_nine.dfy",
        "  |a.predecessorKeys| == 64 &&\n  |a.newKeys| == 5 &&",
        "  |a.predecessorKeys| == 64 &&\n  |a.newKeys| == 4 &&",
        "F1_AppendYieldsSixtyNine",
        "a four-key append still claims the 69-row denominator (F1 append conservation dropped)",
    ),
    (
        "aa0523_m2.truncation_as_exact_complete.dfy",
        "  else if |matched| <= bound then GComplete(matched)\n  else GTruncated(matched[..bound])",
        "  else if |matched| <= bound then GComplete(matched)\n  else GComplete(matched)",
        "F2_TruncatedIsNotExactComplete",
        "an over-bound (truncated) group result is reported as an exact complete result (F2)",
    ),
    (
        "aa0523_m3.name_match_alone_completes_q02.dfy",
        "predicate Q02MaterialComplete(f: Q02Facts) {\n  NameMatchEstablished(f) && BoundedContentsEstablished(f)\n}",
        "predicate Q02MaterialComplete(f: Q02Facts) {\n  NameMatchEstablished(f)\n}",
        "F3_BothMaterialFactsAreRequired",
        "a config-name match alone completes Q02 without the bounded file contents (F3)",
    ),
    (
        "aa0523_m4.resource_grant_ignored.dfy",
        "  Reachable(p, a) && MayEnumerateRepository(f) && ResourcePermits(g, 500)",
        "  Reachable(p, a) && MayEnumerateRepository(f)",
        "F4_AbsentResourceGrantConfersNoAuthority",
        "an absent resource grant still authorizes the operation (F4 distinctness dropped)",
    ),
    (
        "aa0523_m5.terminal_alone_completes.dfy",
        "  e.admitted && e.invoked && e.terminalObserved && e.materialIndependentlyVerified",
        "  e.admitted && e.invoked && e.terminalObserved",
        "F5_BoundedOutputIsNotMaterialResult",
        "an observed terminal result alone completes execution without the verified material result (F5)",
    ),
    (
        "aa0523_m6.listing_is_readiness.dfy",
        "lemma F6_DirectoryListingIsNotReadiness(c: ExecContext)\n  ensures ResolveReadinessVerdict(DirectoryListingOnly, c) == Unknown",
        "lemma F6_DirectoryListingIsNotReadiness(c: ExecContext)\n  ensures ResolveReadinessVerdict(DirectoryListingOnly, c) == KnownAvailable",
        "F6_DirectoryListingIsNotReadiness",
        "a directory listing alone establishes KNOWN_AVAILABLE readiness (F6 contextuality dropped)",
    ),
    (
        "aa0523_m7.elapsed_label_is_measured_wait.dfy",
        "predicate WaitWasMeasured(m: WaitMetric) { m.MeasuredWait? }",
        "predicate WaitWasMeasured(m: WaitMetric) { true }",
        "F7_ElapsedLabelIsNotMeasuredWait",
        "a screenshot header elapsed label counts as a MEASURED wait (F7 metric fabrication)",
    ),
]


def main():
    base = open(SRC, "r", encoding="utf-8").read()
    assert base.count(BASE_INCLUDE) == 1, base.count(BASE_INCLUDE)
    os.makedirs(OUT, exist_ok=True)
    written = []
    for filename, old, new, theorem, desc in MUTANTS:
        count = base.count(old)
        assert count == 1, (filename, count)
        text = base.replace(BASE_INCLUDE, MUTANT_INCLUDE).replace(old, new)
        path = os.path.join(OUT, filename)
        open(path, "w", encoding="utf-8").write(text)
        written.append((path, theorem, desc))
        print("WROTE %s intended=%s desc=%s" % (filename, theorem, desc))
    print("MUTANTS_WRITTEN=%d" % len(written))


if __name__ == "__main__":
    main()
