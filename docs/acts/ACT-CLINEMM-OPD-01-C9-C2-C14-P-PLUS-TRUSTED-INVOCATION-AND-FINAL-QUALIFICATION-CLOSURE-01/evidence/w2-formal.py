#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C14 W2.1 — fresh per-file dafny verify AND audit.

Runs, for every member of the ACTUALLY DERIVED 17-module C11/C12/C9 closure, a
fresh `dafny verify` and a fresh `dafny audit` inside the pinned
`nix develop path:./tools/formal-verification` environment, records the exact
command/exit/verifier line per file, and scans the actual project source for
assumptions (adjudicating `//` comment matches as non-assumptions).

usage: w2-formal.py <out-dir>
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import uuid

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import c14_admission as A  # noqa: E402

ASSUMPTION_PAT = ("assume ", "axiom ", "verify false", "{:axiom}", "{:verify false}")


def main():
    out_dir = os.path.abspath(sys.argv[1])
    proofs = os.path.join(out_dir, "proofs")
    os.makedirs(proofs, exist_ok=True)
    root = A.repo_root()
    vdir = os.path.join(root, A.V_REL)
    head = A.git(root, "rev-parse", "HEAD").strip()
    tree = A.git(root, "rev-parse", "HEAD^{tree}").strip()

    c13 = A.c13_helpers()
    reasons = []
    closure = c13.derive_closure(vdir, A.INVOKED_HARNESS_ROOTS, reasons)
    if reasons:
        print("CLOSURE_DERIVATION_FAILED: " + "; ".join(reasons))
        return 1

    scratch = tempfile.mkdtemp(prefix="c14w2formal-", dir="/tmp")
    cache = os.path.join(scratch, "nix-cache")
    os.makedirs(cache, exist_ok=True)
    staged = os.path.join(scratch, "base")
    os.makedirs(staged, exist_ok=True)
    hashes = {}
    for name in closure:
        src = os.path.join(vdir, name)
        shutil.copy2(src, os.path.join(staged, name))
        hashes[name] = A.sha256_file(src)

    def dafny(sub, target, log_path):
        argv = ["nix", "develop",
                "path:" + os.path.join(root, "tools/formal-verification"),
                "--command", "dafny", sub, target]
        env = dict(os.environ, XDG_CACHE_HOME=cache,
                   NODE_PATH=os.path.join(root,
                                          "tools/formal-verification/node_modules"))
        t0 = time.time()
        proc = subprocess.run(argv, cwd=staged, capture_output=True, text=True,
                              env=env)
        raw = (proc.stdout or "") + (proc.stderr or "")
        with open(log_path, "w", encoding="utf-8") as fh:
            fh.write(raw)
        return {
            "argv": argv, "cwd": staged, "exit": proc.returncode,
            "log": log_path, "sha256": A.sha256_bytes(raw.encode()),
            "seconds": round(time.time() - t0, 2),
            "firstLine": next((ln.strip() for ln in raw.splitlines() if ln.strip()), ""),
        }

    verify, audit = [], []
    vfail = afail = 0
    for name in closure:
        v = dafny("verify", name, os.path.join(proofs, "verify.%s.log" % name))
        finish = next((ln.strip() for ln in open(v["log"], encoding="utf-8",
                                                 errors="replace")
                       if "verifier finished" in ln), "")
        v["verifierFinished"] = finish
        v["name"] = name
        verify.append(v)
        if v["exit"] != 0:
            vfail += 1
        a = dafny("audit", name, os.path.join(proofs, "audit.%s.log" % name))
        a["name"] = name
        a["auditorLine"] = next((ln.strip() for ln in
                                 open(a["log"], encoding="utf-8", errors="replace")
                                 if "auditor completed" in ln or "Dafny auditor" in ln), "")
        audit.append(a)
        if a["exit"] != 0:
            afail += 1
        print("VERIFY|%s|exit=%s|%s" % (name, v["exit"], v["verifierFinished"]))
        print("AUDIT|%s|exit=%s|%s" % (name, a["exit"], a["auditorLine"][:80]))

    # ---- assumption scan over the ACTUAL project source --------------------
    real, comment = [], []
    for name in closure:
        with open(os.path.join(vdir, name), encoding="utf-8", errors="replace") as fh:
            for i, line in enumerate(fh, 1):
                if any(pat in line for pat in ASSUMPTION_PAT):
                    row = "%s:%d:%s" % (name, i, line.rstrip()[:200])
                    (comment if line.strip().startswith("//") else real).append(row)

    report = {
        "subjectHead": head, "subjectTree": tree,
        "closureCount": len(closure), "closureSha256": hashes,
        "verifyTotal": len(verify), "verifyFailures": vfail,
        "auditTotal": len(audit), "auditFailures": afail,
        "verify": verify, "audit": audit,
        "assumptionRealFindings": len(real), "assumptionCommentOnly": len(comment),
        "assumptionReal": real, "assumptionComment": comment,
        "scratch": scratch,
    }
    rp = os.path.join(out_dir, "w2-formal-report.json")
    with open(rp, "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=1, sort_keys=True)
        fh.write("\n")
    print("VERIFY_TOTAL=%d|VERIFY_FAILURES=%d" % (len(verify), vfail))
    print("AUDIT_TOTAL=%d|AUDIT_FAILURES=%d" % (len(audit), afail))
    print("ASSUMPTION_REAL_FINDINGS=%d|ASSUMPTION_COMMENT_ONLY=%d"
          % (len(real), len(comment)))
    print("W2_FORMAL_REPORT=%s" % rp)
    return 0 if (vfail == 0 and afail == 0 and len(verify) == 17) else 1


if __name__ == "__main__":
    sys.exit(main())
