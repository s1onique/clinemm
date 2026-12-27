#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-33-C3 W0 -- C2 seal custody read-back.

Reads the C2 seal SHA256SUMS manifest (35 entries) and verifies every entry
against the Git BLOB content at the C2 seal commit object present in this
clone.  Read-only: nothing is written outside stdout; no worktree mutation.
"""
import hashlib
import os
import subprocess
import sys

REPO = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
ACT2 = "ACT-CLINEMM-AA-05-33-C2-EXECUTABLE-WITNESS-MUTATION-AND-CORRESPONDENCE-CLOSURE-01"
Q = os.path.join(REPO, ".factory/evidence", ACT2)
MANIFEST = os.path.join(Q, "SHA256SUMS")
C2_SEAL_COMMIT = "4bc95a89fa7f7a7fb2c575b2811fd907f7855f5f"
C2_SEAL_TREE = "8e898f189358c2d541f7e1b8812fa9e23bafa5ec"

# The reviewer-verified seal object named by the C3 admission text.  It is
# expected to be ABSENT from this clone's object database; recorded honestly.
REVIEWER_SEAL_COMMIT = "afe9ce92f6c6ad608619a52a4427f2b1ce093d98"


def git_bytes(args):
    proc = subprocess.run(["git"] + args, cwd=REPO, capture_output=True)
    return proc.returncode, proc.stdout


def main():
    lines = []
    def emit(s):
        lines.append(s)
        print(s)

    rc, out = git_bytes(["cat-file", "-t", REVIEWER_SEAL_COMMIT])
    emit("C3_CUSTODY|reviewer-seal-commit=%s|present=%s"
         % (REVIEWER_SEAL_COMMIT, "YES" if rc == 0 else "NO"))

    rc_sha, head = git_bytes(["rev-parse", C2_SEAL_COMMIT])
    rc_tree, tree = git_bytes(["rev-parse", C2_SEAL_COMMIT + "^{tree}"])
    emit("C3_CUSTODY|c2-seal-commit=%s|tree=%s|tree-matches-admission=%s"
         % (head.decode().strip(), tree.decode().strip(),
            "YES" if tree.decode().strip() == C2_SEAL_TREE else "NO"))

    with open(MANIFEST, "r", encoding="utf-8") as fh:
        entries = [ln.strip() for ln in fh if ln.strip()]

    mismatches = 0
    verified = 0
    for ln in entries:
        expected, path = ln.split("  ", 1)
        rc, blob = git_bytes(["cat-file", "blob", "%s:%s" % (C2_SEAL_COMMIT, path)])
        if rc != 0:
            emit("C3_CUSTODY|MISSING-BLOB|%s" % path)
            mismatches += 1
            continue
        actual = hashlib.sha256(blob).hexdigest()
        if actual != expected:
            emit("C3_CUSTODY|MISMATCH|%s|expected=%s|actual=%s" % (path, expected, actual))
            mismatches += 1
        else:
            verified += 1
    emit("C3_CUSTODY|MANIFEST-READBACK|entries=%d|verified=%d|mismatches=%d|result=%s"
         % (len(entries), verified, mismatches, "PASS" if mismatches == 0 else "FAIL"))

    # Working-tree byte identity for the frozen items named by the C3 ACT.
    frozen = {
        "SHA256SUMS": "0c15aac2eadc694a29fd1bf2e49f901593e519ad4c96969cd83d87948bb0298b",
        "w3-correspondence/correspondence.py":
            "238b75fe6a83d4914e65f343ee08d9070aa34e677e6dadda84fb3d7ab0d6d943",
        "w3-correspondence/oracle-rows.txt":
            "e84c8c63e588a5b7080ee5397a966ba937d6bc92d8fa1a30457a09a26b565e36",
        "w3-correspondence/panel-manifest.json":
            "673549f84042e7ff7c145972985071b7932e504cd932ae572f85a07d807292e2",
        "w3-correspondence/receipts.txt":
            "4edc1133e296a8eb1bc78aede15ce246ad59d2034d6fc9d5923205ede9d2b012",
        "terminal-report.md":
            "cb23da31c480e1e418ba1c4b482d41c65d33b4488fe1325222f90d28596fe44a",
    }
    ok = 0
    for rel, expected in frozen.items():
        p = os.path.join(Q, rel)
        with open(p, "rb") as fh:
            actual = hashlib.sha256(fh.read()).hexdigest()
        if actual == expected:
            ok += 1
        else:
            emit("C3_CUSTODY|FROZEN-DRIFT|%s|expected=%s|actual=%s" % (rel, expected, actual))
    emit("C3_FROZEN|items=%d|matched=%d|result=%s"
         % (len(frozen), ok, "PASS" if ok == len(frozen) else "FAIL"))

    if len(sys.argv) > 1:
        with open(sys.argv[1], "w", encoding="utf-8") as fh:
            fh.write("\n".join(lines) + "\n")
    return 0 if (mismatches == 0 and ok == len(frozen)) else 1


if __name__ == "__main__":
    sys.exit(main())
