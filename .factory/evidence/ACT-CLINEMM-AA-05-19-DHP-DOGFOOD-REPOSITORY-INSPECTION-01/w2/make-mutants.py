#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-19 W2 — semantic mutants for the successor model.

Each mutant is an ISOLATED verification fixture: a copy of the base model with
ONE semantic defect injected. A mutant is only acceptable when the intended
proof obligation FAILS. Mutants are never committed as production models.

Usage: python3 make-mutants.py [repo-root]
"""
import os
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.getcwd()
SRC = os.path.join(ROOT, "tools/formal-verification/verification/aa0519c1.dhp-repository-inspection.dfy")
OUT = os.path.join(
    ROOT,
    ".factory/evidence/ACT-CLINEMM-AA-05-19-DHP-DOGFOOD-REPOSITORY-INSPECTION-01/w2/mutants",
)

MUTANTS = [
    (
        "m1-occurrence-collapse",
        "function Denominator(occs: seq<Occurrence>): nat {\n  |occs|\n}",
        "function Denominator(occs: seq<Occurrence>): nat {\n  if |occs| > 1 then 1 else |occs|\n}",
        "H1 denominator must count ROWS (55 + 5 -> 60); linkage never merges occurrences",
    ),
    (
        "m2-unauthorized-admission",
        "predicate Admitted(a: Auth) {\n  !a.revoked && (a.decision == Allow || (a.decision == Ask && a.consentGranted))\n}",
        "predicate Admitted(a: Auth) {\n  !a.revoked && (a.decision == Allow || a.decision == Ask)\n}",
        "H6 an unapproved ASK must not be admitted",
    ),
    (
        "m3-task-all-becomes-allow",
        "  else if isOpaque then Ask",
        "  else if isOpaque then Allow",
        "H5 task-scoped ALL is not a resource grant: opaque composition stays ASK",
    ),
    (
        "m4-truncated-as-complete",
        "function BoundedListing(total: nat, bound: nat): Status {\n  if total == 0 then Absent\n  else if total <= bound then Complete(total)\n  else Truncated(bound)\n}",
        "function BoundedListing(total: nat, bound: nat): Status {\n  if total == 0 then Absent\n  else Complete(total)\n}",
        "H3/H4 a listing over the bound is TRUNCATED, never complete",
    ),
    (
        "m5-absent-as-failure",
        "function BoundedListing(total: nat, bound: nat): Status {\n  if total == 0 then Absent",
        "function BoundedListing(total: nat, bound: nat): Status {\n  if total == 0 then Failed",
        "H4 an absent match is not an execution failure",
    ),
    (
        "m6-completion-without-material",
        "predicate ObjectiveComplete(r: Row) {\n  MaterialEqual(r) && r.typedAllowed\n}",
        "predicate ObjectiveComplete(r: Row) {\n  r.typedAllowed\n}",
        "H2 admission/typed-allowed alone is not material completion",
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
