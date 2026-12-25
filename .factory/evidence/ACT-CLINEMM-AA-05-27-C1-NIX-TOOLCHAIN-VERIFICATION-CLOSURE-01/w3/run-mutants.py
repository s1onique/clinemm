#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-27-C1 W3 -- SEMANTIC ONE-SITE MUTANT RUNNER.

For each mandatory semantic mutant the runner copies the PRISTINE verification
tree to an ISOLATED temp dir under /tmp, applies ONE exact one-site semantic
edit (never a syntax/import edit), runs the pinned `dafny verify`, and records
exit status + whether the INTENDED lemma line is among the failing locations.

Frozen predecessors in the repository are NEVER mutated: the repo tree is only
read, and every edit is applied to an isolated /tmp copy.
"""
import os
import re
import shutil
import subprocess
import sys

BASE = "/tmp/aa0527c1-mut-base"
MODEL = "aa0527c1.nix-toolchain-verification.dfy"
CONSUMER = "aa0524.context-bound-toolchain-readiness.dfy"

# (name, file, old, new, expected_lemma_line_hint_regex, description)
MUTANTS = [
    (
        "mutX1-catalog-omit-nix",
        MODEL,
        'function SCatalog(): set<string> { C2Catalog() + {"nix"} }',
        'function SCatalog(): set<string> { C2Catalog() }',
        r"aa0527c1\.nix-toolchain-verification\.dfy\((4[5-9]|[5-9][0-9]|1[0-9][0-9]),",
        "X1: catalog omits nix -> X1_CatalogIsOldUnionNix must fail",
    ),
    (
        "mutX2-consent-old-grant-obtains-nix",
        MODEL,
        "  C1Authorizes(e.authorizer) &&\n  e.tool in e.consent.consented &&\n  e.workspaceTrusted &&",
        "  C1Authorizes(e.authorizer) &&\n  true &&\n  e.workspaceTrusted &&",
        r"aa0527c1\.nix-toolchain-verification\.dfy\((1[0-1][0-9]|2[0-4][0-9]),",
        "X2: drop consent-membership check -> old subset grant obtains nix; X2_SubsetGrantExcludesNixNeverStarts must fail",
    ),
    (
        "mutX3-exit-only-weakened-identity",
        MODEL,
        "  else if inv.exitZero && inv.identityMatched then C2VerifiedAvailable",
        "  else if inv.exitZero then C2VerifiedAvailable",
        r"aa0527c1\.nix-toolchain-verification\.dfy\((3[0-9][0-9]|4[0-9][0-9]),",
        "X3: weakened identity matching / exit-only -> X3_ExitZeroWithoutIdentityNotPositive must fail",
    ),
    (
        "mutX4-stale-receipt-acceptance",
        CONSUMER,
        "  else if now - obs.observedAt < 0 || now - obs.observedAt > maxAge then CbUnknown\n",
        "  else if false then CbUnknown\n",
        r"aa0527c1\.nix-toolchain-verification\.dfy\((5[0-9][0-9]|6[0-5][0-9]),",
        "X4: consumer accepts stale/future receipts -> X4_StaleFutureNotConsumable must fail (isolated copy of inherited consumer only)",
    ),
    (
        "mutX5-failed-inconclusive-promoted",
        MODEL,
        "  else\n    SRecordResult(outcome, false)\n}",
        "  else\n    SRecordResult(outcome, true)\n}",
        r"aa0527c1\.nix-toolchain-verification\.dfy\((3[0-9][0-9]|6[0-9][0-9]),",
        "X5: failed/inconclusive promoted to recorded status -> X5_NonQualifyingFreshCannotBecomeStatus must fail",
    ),
    (
        "mutX6-readiness-grants-authority",
        MODEL,
        "function SGrantedAuthority(o: C2Outcome): set<string> { {} }",
        'function SGrantedAuthority(o: C2Outcome): set<string> { {"shell"} }',
        r"aa0527c1\.nix-toolchain-verification\.dfy\((6[0-9][0-9]|7[0-2][0-9]),",
        "X6: readiness outcome confers execution authority -> X6_OutcomeConfersNoAuthority must fail",
    ),
    (
        "mutX7-corpus-appended-occurrence",
        MODEL,
        "function SVerifyLeavesCorpus(c: FrozenCorpus): FrozenCorpus { c }",
        'function SVerifyLeavesCorpus(c: FrozenCorpus): FrozenCorpus { FrozenCorpus(c.keys + {"APPENDED"}, c.t03Key) }',
        r"aa0527c1\.nix-toolchain-verification\.dfy\((7[5-9][0-9]|8[0-2][0-9]),",
        "X7: successor appends a corpus occurrence -> X7_NoAppendedOccurrence must fail",
    ),
]


def run_one(name, rel, old, new, expected_regex, description):
    workdir = "/tmp/aa0527c1-mut-" + name
    if os.path.exists(workdir):
        shutil.rmtree(workdir)
    shutil.copytree(BASE, workdir)
    path = os.path.join(workdir, rel)
    src = open(path, encoding="utf-8").read()
    count = src.count(old)
    if count != 1:
        return {
            "name": name,
            "description": description,
            "applied": False,
            "problem": "expected exactly 1 occurrence, found %d" % count,
        }
    open(path, "w", encoding="utf-8").write(src.replace(old, new, 1))
    proc = subprocess.run(["dafny", "verify", MODEL], cwd=workdir, capture_output=True, text=True)
    combined = proc.stdout + proc.stderr
    matched = bool(re.search(expected_regex, combined))
    errors = [ln.strip() for ln in combined.splitlines() if "Error" in ln]
    return {
        "name": name,
        "description": description,
        "applied": True,
        "exit": proc.returncode,
        "rejected": proc.returncode != 0 and len(errors) > 0,
        "intended_lemma_reported": matched,
        "errors": errors[:4],
        "tail": "\n".join(combined.splitlines()[-6:]),
    }


def main(argv):
    import json
    results = []
    for m in MUTANTS:
        r = run_one(*m)
        results.append(r)
        print("=== " + r["name"])
        print("    applied:", r.get("applied"), "rejected:", r.get("rejected"),
              "intended_lemma_reported:", r.get("intended_lemma_reported"), "exit:", r.get("exit"))
        if not r.get("applied"):
            print("    PROBLEM:", r.get("problem"))
        else:
            for e in r.get("errors", []):
                print("    ERR:", e)
    all_rejected = all(r.get("applied") and r.get("rejected") and r.get("intended_lemma_reported") for r in results)
    print("ALL_MUTANTS_REJECTED=%s" % all_rejected)
    base = subprocess.run(["dafny", "verify", MODEL], cwd=BASE, capture_output=True, text=True)
    base_out = base.stdout + base.stderr
    base_ok = base.returncode == 0 and "0 errors" in base_out
    print("BASE_RESTORED_GREEN=%s" % base_ok)
    print("BASE_TAIL=" + " | ".join(base_out.splitlines()[-2:]))
    if len(argv) > 0:
        with open(argv[0], "w", encoding="utf-8") as fh:
            json.dump({"mutants": results, "all_mutants_rejected": all_rejected, "base_restored_green": base_ok}, fh, indent=1)
            fh.write("\n")
    return 0 if (all_rejected and base_ok) else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
