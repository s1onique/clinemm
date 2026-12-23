#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-16 W2 — semantic mutants for the successor model.

Each mutant is an ISOLATED verification fixture: a copy of the base model with
ONE semantic defect injected. A mutant is only acceptable when the intended
proof obligation FAILS (it is not a production tree; it is a proof sensitivity
check). Mutants are never committed as production models.

Usage: python3 make-mutants.py [repo-root]
"""
import os
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.getcwd()
SRC = os.path.join(ROOT, "tools/formal-verification/verification/aa0516c1.dogfood-workload-ledger.dfy")
OUT = os.path.join(
    ROOT,
    ".factory/evidence/ACT-CLINEMM-AA-05-16-HAA04-DOGFOOD-INSPECTION-AND-TEST-WORKLOAD-01/w2/mutants",
)

# (name, old, new, intended_obligation)
MUTANTS = [
    (
        "m1-occurrence-collapse",
        "function Denominator(occs: seq<Occurrence>): nat {\n  |occs|\n}",
        "function Denominator(occs: seq<Occurrence>): nat {\n  if |occs| > 1 then 1 else |occs|\n}",
        "G1 denominator must count ROWS (N03/N05 must stay two occurrences; 49+N -> 55)",
    ),
    (
        "m2-unauthorized-admission",
        "predicate Invocable(s: AuthState) {\n  !s.revoked && (s.decision == Allow || (s.decision == Ask && s.consentGranted))\n}",
        "predicate Invocable(s: AuthState) {\n  !s.revoked && (s.decision == Allow || s.decision == Ask)\n}",
        "G3 an unapproved ASK must not be invocable",
    ),
    (
        "m3-fabricated-readiness",
        "function ReadinessFromListing(observed: bool): Readiness {\n  ReadinessUnknown\n}",
        "function ReadinessFromListing(observed: bool): Readiness {\n  if observed then KnownAvailable else ReadinessUnknown\n}",
        "G4 a directory listing must never establish readiness",
    ),
    (
        "m4-false-completion",
        "predicate ObjectiveComplete(a: Attempt, o: MaterialOutcome) {\n  o == CompleteSuccess && a.invocation == Invoked &&\n    a.terminal.Exited? && a.terminal.code == 0 && a.terminal.completeOutput\n}",
        "predicate ObjectiveComplete(a: Attempt, o: MaterialOutcome) {\n  o == CompleteSuccess\n}",
        "G5 a complete objective requires the invoked, exit-0, complete-output attempt",
    ),
    (
        "m5-hidden-consent",
        "function Publications(s: AuthState): int {\n  if s.decision == Ask && s.requiredConsent then 1 else 0\n}",
        "function Publications(s: AuthState): int {\n  0\n}",
        "G3 required consent must publish its card (never hidden)",
    ),
]


def main():
    os.makedirs(OUT, exist_ok=True)
    base = open(SRC, encoding="utf-8").read()
    for name, old, new, intent in MUTANTS:
        if base.count(old) != 1:
            raise SystemExit(f"MUTANT ANCHOR NOT UNIQUE: {name} (count={base.count(old)})")
        mutated = base.replace(old, new)
        dst = os.path.join(OUT, f"{name}.dfy")
        open(dst, "w", encoding="utf-8").write(mutated)
        print(f"wrote {dst}\n  intended obligation: {intent}")


if __name__ == "__main__":
    main()
