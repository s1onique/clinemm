#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-33-C3 W4 -- SHA256SUMS read-back against COMMITTED blobs.

Reads every entry of the C3 seal manifest and verifies it against the Git blob
content at the seal commit.  Read-only: nothing is mutated.
"""
import hashlib
import subprocess
import sys

REPO = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
ACT3 = "ACT-CLINEMM-AA-05-33-C3-STRICT-COMPARATOR-AND-INVOCATION-BINDING-CLOSURE-01"
MANIFEST = (".factory/evidence/%s/SHA256SUMS" % ACT3)


def git(args):
    return subprocess.run(["git"] + args, cwd=REPO, capture_output=True)


def main():
    commit = sys.argv[1] if len(sys.argv) > 1 else "HEAD"
    head = git(["rev-parse", commit]).stdout.decode().strip()
    tree = git(["rev-parse", "%s^{tree}" % commit]).stdout.decode().strip()
    lines = []

    def emit(s):
        lines.append(s)
        print(s)

    emit("C3_READBACK|commit=%s|tree=%s" % (head, tree))
    with open(("%s/%s" % (REPO, MANIFEST)), "r", encoding="utf-8") as fh:
        entries = [ln.strip() for ln in fh if ln.strip()]

    verified = 0
    mismatches = 0
    missing = 0
    for ln in entries:
        expected, path = ln.split("  ", 1)
        proc = git(["cat-file", "blob", "%s:%s" % (head, path)])
        if proc.returncode != 0:
            emit("C3_READBACK|MISSING-BLOB|%s" % path)
            missing += 1
            continue
        actual = hashlib.sha256(proc.stdout).hexdigest()
        if actual != expected:
            emit("C3_READBACK|MISMATCH|%s|expected=%s|actual=%s"
                 % (path, expected, actual))
            mismatches += 1
        else:
            verified += 1
    manifest_sha = hashlib.sha256(
        git(["cat-file", "blob", "%s:%s" % (head, MANIFEST)]).stdout).hexdigest()
    emit("C3_READBACK|MANIFEST|path=%s|sha256=%s|entries=%d"
         % (MANIFEST, manifest_sha, len(entries)))
    emit("C3_READBACK|RESULT|entries=%d|verified=%d|mismatches=%d|missing=%d|result=%s"
         % (len(entries), verified, mismatches, missing,
            "PASS" if (mismatches == 0 and missing == 0) else "FAIL"))

    out_path = ("%s/.factory/evidence/%s/w4-seal/sha-readback.txt"
                % (REPO, ACT3))
    with open(out_path, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")
    return 0 if (mismatches == 0 and missing == 0) else 1


if __name__ == "__main__":
    raise SystemExit(main())
