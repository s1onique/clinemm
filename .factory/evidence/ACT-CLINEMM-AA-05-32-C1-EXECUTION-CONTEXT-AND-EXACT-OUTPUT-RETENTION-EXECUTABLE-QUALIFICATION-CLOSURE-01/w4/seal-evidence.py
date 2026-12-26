#!/usr/bin/env python3
"""ACT-CLIENMM-AA-05-32-C1 W4 — seal the C1 evidence bundle.

Writes SHA256SUMS over every evidence file of this ACT (repo-relative paths), omits
the manifest itself (no self-referential hash) and then re-verifies every entry.
Read-only outside this ACT's evidence root.
"""
import hashlib
import os
import sys

ROOT = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm"
ACT = ("ACT-CLINEMM-AA-05-32-C1-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-RETENTION-"
       "EXECUTABLE-QUALIFICATION-CLOSURE-01")
EV = os.path.join(ROOT, ".factory/evidence", ACT)
MANIFEST = os.path.join(EV, "SHA256SUMS")


def digest(path):
    h = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    entries = []
    for base, _dirs, files in os.walk(EV):
        for name in files:
            path = os.path.join(base, name)
            rel = os.path.relpath(path, ROOT).replace(os.sep, "/")
            if rel.endswith("/SHA256SUMS"):
                continue
            entries.append((digest(path), rel))
    entries.sort(key=lambda item: item[1])
    with open(MANIFEST, "w", encoding="utf-8") as handle:
        for sha, rel in entries:
            handle.write("%s  %s\n" % (sha, rel))
    print("SEALED_ENTRIES=%d" % len(entries))
    ok = True
    for sha, rel in entries:
        actual = digest(os.path.join(ROOT, rel))
        if actual != sha:
            ok = False
            print("MISMATCH %s" % rel)
    print("SEAL_VERIFY_%s" % ("OK" if ok else "FAIL"))
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
