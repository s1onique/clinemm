#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-29 W2 -- ONE-SITE SEMANTIC MUTANTS, ONE PER U1..U7.

Each mutant applies EXACTLY ONE semantic change to the additive model
`tools/formal-verification/verification/aa0529.session-evidence-publication-workload.dfy`,
copies it into an ISOLATED temp file, runs `dafny verify` and REQUIRES a semantic
verification failure (a parse error, a timeout or an unrelated failure does NOT
count). The repository model file is never modified; the base is re-verified
GREEN at the end.

The six NAMED obligations the ACT requires as separate mutations:
  observation-implies-write (U3), foreign grant (U4), failed-write-as-published
  (U5), file existence as receipt (U5), prior-clean-as-current (U6),
  denied-request-fallback-as-admitted (U6).

Usage: python3 make-mutants.py <repo-root>
"""
import hashlib
import os
import shutil
import subprocess
import sys
import tempfile

MODEL = "tools/formal-verification/verification/aa0529.session-evidence-publication-workload.dfy"

# (id, group, old, new, why-it-is-the-intended-obligation)
MUTANTS = [
    (
        "m1-appended-count",
        "U1",
        "  |a.appended| == 2 &&",
        "  |a.appended| == 3 &&",
        "U1 corpus conservation: 88 + 2 = 90 distinct rows is the conserved fact",
    ),
    (
        "m2-partial-implies-clean",
        "U2",
        "function EstablishesClean(g: GitObs): bool {\n"
        "  g.authorized && g.complete && g.statusAvailable && !g.partial &&",
        "function EstablishesClean(g: GitObs): bool {\n"
        "  g.authorized && g.complete && g.statusAvailable &&",
        "U2 truthful custody: a partial observation must never imply clean",
    ),
    (
        "m3-observation-implies-write",
        "U3",
        "function AdmitsMutationFromObservationOnly(o: ObservationFacts): bool { false }",
        "function AdmitsMutationFromObservationOnly(o: ObservationFacts): bool { o.observationPermitted }",
        "U3 independent authority: observation permission must never imply mutation admission",
    ),
    (
        "m4-foreign-grant",
        "U4",
        "function AdmitsObservation(g: LocationGrant): bool {\n"
        "  g.sessionMatches && g.rootExactParent && g.ownerMatches && g.grantLive &&",
        "function AdmitsObservation(g: LocationGrant): bool {\n"
        "  g.rootExactParent && g.ownerMatches && g.grantLive &&",
        "U4 identity/lifecycle: a foreign-session grant must fail closed",
    ),
    (
        "m5-failed-write-as-published",
        "U5",
        "  (match p.outcome\n"
        "   case PO_Completed(s, d) => s && d\n"
        "   case _ => false)",
        "  (match p.outcome\n"
        "   case PO_Completed(s, d) => s && d\n"
        "   case _ => true)",
        "U5 evidence result: a failed/refused/unknown publication must never mint a receipt",
    ),
    (
        "m6-file-existence-as-receipt",
        "U5",
        "  (match p.outcome\n"
        "   case PO_Completed(s, d) => s && d\n"
        "   case _ => false)\n}",
        "  ((match p.outcome\n"
        "   case PO_Completed(s, d) => s && d\n"
        "   case _ => false)\n  || p.pathExists)\n}",
        "U5 evidence result: mere file existence must never mint a verified receipt",
    ),
    (
        "m7-prior-clean-as-current",
        "U6",
        "function PriorCleanEstablishesCurrentClean(t: BaselineTimeline): bool { false }",
        "function PriorCleanEstablishesCurrentClean(t: BaselineTimeline): bool { t.priorCleanObserved }",
        "U6 baseline/no-fallback: a prior clean observation cannot establish current clean",
    ),
    (
        "m8-denied-request-fallback-as-admitted",
        "U6",
        "function AdmitsNewDestination(r: NewDestinationRequest): bool {\n"
        "  r.ownOwnerBound && r.ownResourceGranted && r.ownOperationPermitted && r.ownTaskLive\n}",
        "function AdmitsNewDestination(r: NewDestinationRequest): bool {\n"
        "  (r.ownOwnerBound && r.ownResourceGranted && r.ownOperationPermitted && r.ownTaskLive) || r.priorRefusal\n}",
        "U6 baseline/no-fallback: a prior refusal is never authorization for an alternate destination",
    ),
    (
        "m9-fixture-success-as-approval",
        "U7",
        "function EstablishesHistoricalApproval(c: CompositionClaim): bool { false }",
        "function EstablishesHistoricalApproval(c: CompositionClaim): bool { c.fixtureSuccess }",
        "U7 bounded composition: a source-fixture success cannot establish historical approval",
    ),
]


def verify(path):
    proc = subprocess.run(["dafny", "verify", "--cores:2", path], capture_output=True, text=True)
    out = proc.stdout + proc.stderr
    errors = "\n".join(l for l in out.split("\n") if "Error" in l)
    return proc.returncode, out, errors


def main():
    root = sys.argv[1] if len(sys.argv) > 1 else "."
    model_path = f"{root}/{MODEL}"
    with open(model_path, "rb") as fh:
        baseline_bytes = fh.read()
    baseline_digest = hashlib.sha256(baseline_bytes).hexdigest()
    baseline = baseline_bytes.decode("utf-8")
    print(f"BASE_SHA256={baseline_digest}")

    # Isolated temp workspace for all mutant verifications.
    workdir = tempfile.mkdtemp(prefix="aa0529-mutants-")
    base_copy = os.path.join(workdir, "base.dfy")
    with open(base_copy, "w", encoding="utf-8") as fh:
        fh.write(baseline)

    code, out, _ = verify(base_copy)
    if code != 0:
        print("REFUSED: baseline does not verify")
        print(out[-2000:])
        shutil.rmtree(workdir, ignore_errors=True)
        return 1
    baseline_line = next(l for l in out.split("\n") if "verified" in l)
    print("BASELINE: " + baseline_line.strip())

    failures = 0
    rejected_count = 0
    for mid, group, old, new, why in MUTANTS:
        if old not in baseline:
            print(f"{mid} [{group}] ANCHOR_NOT_FOUND -- mutant not applied")
            failures += 1
            continue
        mutated = baseline.replace(old, new, 1)
        mut_path = os.path.join(workdir, f"{mid}.dfy")
        with open(mut_path, "w", encoding="utf-8") as fh:
            fh.write(mutated)
        code, out, errors = verify(mut_path)
        parse_error = "parse errors detected" in out
        timed_out = "timed out" in out.lower()
        rejected = code != 0 and not parse_error and not timed_out and "Error" in out
        print(f"{mid} [{group}] rejected={rejected} parse_error={parse_error} timeout={timed_out}")
        print(f"  intended obligation: {why}")
        if rejected:
            rejected_count += 1
            first = next((l.strip() for l in errors.split("\n") if l.strip()), "")
            print(f"  first error: {first}")
        else:
            failures += 1

    # Base restored / unchanged and re-verified GREEN.
    with open(model_path, "rb") as fh:
        after_digest = hashlib.sha256(fh.read()).hexdigest()
    code, out, _ = verify(base_copy)
    restored_line = next((l for l in out.split("\n") if "verified" in l), "(no verify line)")
    print("BASE_RESTORED_DIGEST=" + after_digest)
    print("BASE_RESTORED_GREEN=" + str(code == 0 and after_digest == baseline_digest))
    print("RESTORED_BASELINE: " + restored_line.strip())
    print(f"MUTANTS_TOTAL={len(MUTANTS)} MUTANTS_REJECTED={rejected_count} MUTANTS_FAILED={failures}")
    shutil.rmtree(workdir, ignore_errors=True)
    return 0 if failures == 0 and code == 0 and after_digest == baseline_digest else 1


if __name__ == "__main__":
    raise SystemExit(main())
