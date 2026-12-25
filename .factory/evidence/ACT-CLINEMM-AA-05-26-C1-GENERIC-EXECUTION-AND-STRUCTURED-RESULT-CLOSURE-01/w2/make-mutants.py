#!/usr/bin/env python3
"""One-change semantic mutants of the C1 successor model. Each mutant changes
EXACTLY one load-bearing relation; `dafny verify` MUST reject it. The base
model and the parent (immutable) are copied into a temp dir; the repository
model is never mutated."""
import os, shutil, subprocess, tempfile, sys

VER = "tools/formal-verification/verification"
DAFNY = "/run/current-system/sw/bin/dafny"
MODEL = "aa0526c1.generic-execution-and-structured-results.dfy"
PARENT = "aa0526.cq-dogfood-workload.dfy"

MUTANTS = [
    ("G1_uncorrelated_may_launch",
     "predicate MayLaunch(d: Dispatch) {\n  d.ownerAuthorized && d.correlated\n}",
     "predicate MayLaunch(d: Dispatch) {\n  d.ownerAuthorized || d.correlated\n}"),
    ("G2_capture_conflates_absent",
     "function CaptureComplete(o: OperationResult): bool {\n  o.output == OS_Complete\n}",
     "function CaptureComplete(o: OperationResult): bool {\n  o.output == OS_Absent\n}"),
    ("G3_exact_ignores_fullyVisited",
     "predicate KeyedProjectionExact(rows: seq<KeyedRow>, expected: seq<string>, fullyVisited: bool) {\n  fullyVisited &&",
     "predicate KeyedProjectionExact(rows: seq<KeyedRow>, expected: seq<string>, fullyVisited: bool) {\n  true &&"),
    ("G3_onehit_before_suffix_false_uniqueness",
     "  ensures RowsForKey(a + b, k) == RowsForKey(a, k) + RowsForKey(b, k)",
     "  ensures RowsForKey(a + b, k) == RowsForKey(a, k)"),
    ("G4_bound_ignores_opid",
     "  exists i :: 0 <= i < |evidence| && evidence[i].opId == opId && evidence[i].exitObserved",
     "  exists i :: 0 <= i < |evidence| && evidence[i].exitObserved"),
    ("G5_pure_grants_authority",
     "  p.jsonAsData && !p.opensResource && !p.executes && !p.grantsAuthority",
     "  p.jsonAsData && !p.opensResource && !p.executes"),
    ("G6_override_ignored",
     "  if explicitOverride then overrideValue else defaultOn",
     "  defaultOn"),
]

def run(path):
    p = subprocess.run([DAFNY, "verify", "--verification-time-limit", "60", path],
                       capture_output=True, text=True)
    return p.returncode, p.stdout + p.stderr

def main():
    tmp = tempfile.mkdtemp()
    shutil.copy(os.path.join(VER, PARENT), tmp)
    base_src = open(os.path.join(VER, MODEL)).read()
    base = os.path.join(tmp, MODEL)
    open(base, "w").write(base_src)
    rc, out = run(base)
    base_ok = (rc == 0) and ("0 errors" in out)
    print(f"BASE verified_ok={base_ok}")
    rejected_all = True
    for name, old, new in MUTANTS:
        if base_src.count(old) != 1:
            print(f"MUTANT {name}: anchor_count={base_src.count(old)} NOT_APPLICABLE")
            rejected_all = False
            continue
        mpath = os.path.join(tmp, "m.dfy")
        open(mpath, "w").write(base_src.replace(old, new, 1))
        rc, out = run(mpath)
        rejected = rc != 0
        print(f"MUTANT {name}: rejected={rejected}")
        rejected_all = rejected_all and rejected
    shutil.rmtree(tmp)
    print(f"SUMMARY base_ok={base_ok} all_mutants_rejected={rejected_all}")
    return 0 if (base_ok and rejected_all) else 1

sys.exit(main())
