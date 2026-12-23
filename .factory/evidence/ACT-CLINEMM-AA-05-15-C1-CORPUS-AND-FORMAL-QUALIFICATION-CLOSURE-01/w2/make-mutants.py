#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-15-C1 W2 - semantic mutant generator (isolated fixtures).

Each mutant is a FULL COPY of the clean successor model with ONE targeted
semantic defect injected. A mutant is REJECTED when `dafny verify` fails on the
clean model's own property (exit != 0 and an Error line). Mutants live in
isolated verification fixtures only; the clean base model is never modified and
no altered authority logic is installed or run against real resources.

Usage: python3 make-mutants.py <repo-root>
"""
import os
import subprocess
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.getcwd()
EV = ".factory/evidence/ACT-CLINEMM-AA-05-15-C1-CORPUS-AND-FORMAL-QUALIFICATION-CLOSURE-01"
BASE = os.path.join(ROOT, "tools/formal-verification/verification/aa0515c1.corpus-delivery-accounting.dfy")
OUT = os.path.join(ROOT, EV, "w2/mutants")

INVOCABLE = """function Invocable(s: RequestState): bool {
  !s.revoked &&
    (if s.decision == Allow then true
     else if s.decision == Ask then s.consent
     else false)
}"""

CONSENT = """function ConsentRequired(s: RequestState): bool {
  s.decision == Ask && !s.consent
}"""

SATISFIES = """function Satisfies(obs: Observation, id: string, context: string): bool {
  obs.id == id && obs.context == context && obs.isFresh && obs.provenance == ValidResult
}"""

EQUIVALENT = """function Equivalent(b: MaterialResult, a: MaterialResult): bool {
  b.complete && a.complete && b.authority == a.authority && b.protection == a.protection &&
    b.provenance == ValidResult && a.provenance == ValidResult
}"""

DENOMINATOR = """function Denominator(occs: seq<Occurrence>, aliases: seq<AliasLink>): nat {
  |occs|
}"""

IMPROVEMENT = """function ImprovementClaimed(c: Comparison): bool {
  c.baselineObserved && c.successorObserved && c.baselineComplete && c.successorComplete &&
    c.equivalent && c.consentConserved
}"""

COMPLETE = """function Complete(obj: seq<Obligation>, satisfied: set<string>): bool {
  forall i :: 0 <= i < |obj| ==> obj[i].id in satisfied
}"""

SUCCESS = """function SuccessfulComplete(o: Outcome): bool {
  o == Completed
}"""

MUTANTS = [
    ("m1-unauthorized-admission", INVOCABLE, "function Invocable(s: RequestState): bool {\n  true\n}"),
    ("m2-lost-required-consent", CONSENT, "function ConsentRequired(s: RequestState): bool {\n  false\n}"),
    ("m3-stale-evidence", SATISFIES,
     "function Satisfies(obs: Observation, id: string, context: string): bool {\n  obs.id == id && obs.context == context && obs.provenance == ValidResult\n}"),
    ("m4-partial-as-complete", EQUIVALENT,
     "function Equivalent(b: MaterialResult, a: MaterialResult): bool {\n  b.authority == a.authority && b.protection == a.protection &&\n    b.provenance == ValidResult && a.provenance == ValidResult\n}"),
    ("m5-denominator-loss", DENOMINATOR,
     "function Denominator(occs: seq<Occurrence>, aliases: seq<AliasLink>): nat {\n  |occs| - |aliases|\n}"),
    ("m6-fabricated-improvement", IMPROVEMENT,
     "function ImprovementClaimed(c: Comparison): bool {\n  true\n}"),
    ("m7-objective-partial-as-complete", COMPLETE,
     "function Complete(obj: seq<Obligation>, satisfied: set<string>): bool {\n  true\n}"),
    ("m8-unavailable-as-success", SUCCESS,
     "function SuccessfulComplete(o: Outcome): bool {\n  true\n}"),
]


def main():
    os.makedirs(OUT, exist_ok=True)
    base = open(BASE, "r", encoding="utf-8").read()
    log = []
    failures = []
    for name, old, new in MUTANTS:
        if old not in base:
            failures.append(f"{name}: SOURCE_SUBSTRING_NOT_FOUND")
            continue
        mutated = base.replace(old, new, 1)
        path = os.path.join(OUT, name + ".dfy")
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(mutated)
        proc = subprocess.run(["dafny", "verify", path], capture_output=True, text=True, timeout=900)
        out = (proc.stdout or "") + (proc.stderr or "")
        errors = sum(1 for line in out.splitlines() if ".dfy(" in line and ": Error:" in line)
        rejected = proc.returncode != 0 and errors > 0
        log.append(f"{name}: exit={proc.returncode} errors={errors} rejected={rejected}")
        if not rejected:
            failures.append(f"{name}: MUTANT_NOT_REJECTED exit={proc.returncode} errors={errors}")
    proc = subprocess.run(["dafny", "verify", BASE], capture_output=True, text=True, timeout=900)
    clean_ok = proc.returncode == 0
    log.append(f"CLEAN_BASE: exit={proc.returncode} verified_ok={clean_ok}")
    if not clean_ok:
        failures.append("CLEAN_BASE_FAILED")
    text = "\n".join(log) + "\n" + ("ALL_MUTANTS_REJECTED=YES\n" if not failures else "FAILURES:\n" + "\n".join(failures) + "\n")
    print(text)
    with open(os.path.join(ROOT, EV, "w2/mutants.log"), "w", encoding="utf-8") as fh:
        fh.write(text)
    return 0 if not failures else 1


if __name__ == "__main__":
    sys.exit(main())
