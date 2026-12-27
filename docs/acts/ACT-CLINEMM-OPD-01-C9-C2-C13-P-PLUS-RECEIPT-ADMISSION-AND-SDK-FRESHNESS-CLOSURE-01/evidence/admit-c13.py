#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C13 — C13 admission gate CLI (QUALIFICATION-ONLY).

Runs AHEAD of the frozen C11 strict comparator. Exit 0 = ADMITTED (the caller
may invoke the comparator ONCE); exit 1 = REFUSED (zero admitted rows, zero
compared fields, zero comparator invocations).

There is NO caller-supplied generation-run string: the invocation identity comes
from the runner-owned context, and the receipt must be the hash-linked
attestation of that exact context.

usage: admit-c13.py <receipt.json> <invocation-context.json> <expected.raw> <observed.log>
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import c13_admission as A  # noqa: E402


def repo_root():
    import subprocess
    return subprocess.check_output(
        ["git", "rev-parse", "--show-toplevel"], cwd=HERE, text=True
    ).strip()


def main():
    if len(sys.argv) != 5:
        print("usage: admit-c13.py <receipt.json> <context.json> <expected.raw> <observed.log>")
        return 1
    receipt_path, context_path, expected, observed = sys.argv[1:5]
    root = repo_root()
    ok, reasons, info = A.admit(root, receipt_path, context_path, expected, observed)
    if ok:
        print(
            "ADMISSION_ACCEPTED subjectHead=%s subjectTree=%s invocationId=%s "
            "participants=%s closure=%s"
            % (
                info.get("subjectHead"),
                info.get("subjectTree"),
                info.get("invocationId"),
                info.get("participantCount"),
                info.get("closureCount"),
            )
        )
        print("ADMISSION_SUMMARY=" + json.dumps(info, sort_keys=True))
        return 0
    print("ADMISSION_REFUSED")
    for r in reasons:
        print("  - " + r)
    print("ADMISSION_REASONS=%d" % len(reasons))
    return 1


if __name__ == "__main__":
    sys.exit(main())
