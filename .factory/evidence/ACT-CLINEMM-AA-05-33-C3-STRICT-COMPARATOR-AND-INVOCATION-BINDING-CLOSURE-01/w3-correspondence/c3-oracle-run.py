#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-33-C3 W3 -- fresh compiled-oracle execution.

Re-executes the five FROZEN oracle harnesses with the already-approved ordinary
Dafny runtime and the same approved target, recording raw stdout/stderr and the
terminal exit code per harness.  Only C3 run-owned files are written: the
historical C2 oracle rows / manifest are never touched.
"""
import hashlib
import json
import os
import subprocess
import sys

REPO = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
ACT3 = "ACT-CLINEMM-AA-05-33-C3-STRICT-COMPARATOR-AND-INVOCATION-BINDING-CLOSURE-01"
W3 = os.path.join(REPO, ".factory/evidence", ACT3, "w3-correspondence")
VDIR = os.path.join(REPO, "tools/formal-verification/verification")
ROWS = os.path.join(W3, "oracle-rows.txt")
RECEIPT = os.path.join(W3, "oracle-receipt.json")
HARNESSES = [
    "aa0533c2.f1.oracle-harness.dfy",
    "aa0533c2.f2.oracle-harness.dfy",
    "aa0533c2.f3a.oracle-harness.dfy",
    "aa0533c2.f3b.oracle-harness.dfy",
    "aa0533c2.f4.oracle-harness.dfy",
]
PREFIX = "AA0533C2_W4|"


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    os.makedirs(W3, exist_ok=True)
    rows = []
    receipt = {"harnesses": [], "target": "py", "command": "dafny run --target:py"}
    failed = False
    for harness in HARNESSES:
        proc = subprocess.run(
            ["dafny", "run", "--target:py", harness],
            cwd=VDIR, capture_output=True, text=True,
        )
        stdout = proc.stdout or ""
        stderr = proc.stderr or ""
        log = os.path.join(W3, "oracle-%s.log" % harness)
        with open(log, "w", encoding="utf-8") as fh:
            fh.write("EXIT=%d\n--- STDOUT ---\n%s\n--- STDERR ---\n%s\n"
                     % (proc.returncode, stdout, stderr))
        emitted = [ln for ln in stdout.split("\n") if ln.startswith(PREFIX)]
        rows.extend(emitted)
        receipt["harnesses"].append({
            "harness": harness,
            "sourceDigest": sha256_file(os.path.join(VDIR, harness)),
            "exitCode": proc.returncode,
            "rowsEmitted": len(emitted),
            "log": os.path.basename(log),
        })
        print("C3_ORACLE|%s|exit=%d|rows=%d|sourceDigest=%s"
              % (harness, proc.returncode, len(emitted),
                 receipt["harnesses"][-1]["sourceDigest"]))
        if proc.returncode != 0 or not emitted:
            failed = True
    rows.sort()
    with open(ROWS, "w", encoding="utf-8") as fh:
        fh.write("\n".join(rows) + "\n")
    receipt["rowsDigest"] = sha256_file(ROWS)
    receipt["rowCount"] = len(rows)
    with open(RECEIPT, "w", encoding="utf-8") as fh:
        json.dump(receipt, fh, indent=2)
        fh.write("\n")
    print("C3_ORACLE|SUMMARY|harnesses=%d|rows=%d|rowsDigest=%s|result=%s"
          % (len(HARNESSES), len(rows), receipt["rowsDigest"],
             "FAIL" if failed else "PASS"))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
