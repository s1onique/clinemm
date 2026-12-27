#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C13 — W1a RED reproduction of two independent C12
receipt-admission defects.

Runs ONLY against the FROZEN C12 checker (never modified, never patched).

  CONTROL-I  (P1-B, false acceptance)
      Historical C12 raw rows relabelled: a receipt carrying the CURRENT
      HEAD/tree, an EMPTY participant roster (files={}), the historical raw
      digests and a CALLER-CHOSEN run id. No execution produced this receipt.
      Expected observed outcome: ADMISSION_ACCEPTED (exit 0) -> the defect.

  CONTROL-II (P1-C, mismatched W2/W3 evidence pairing)
      The SEALED C12 receipt.json (subjectHead 4c251ff1..., observedSha256
      b9bf8479...) paired with the SEALED observed-real.log (on-disk
      461673ef...). Expected observed outcome: ADMISSION_REFUSED (exit 1) ->
      the historical receipt does not bind the raw rows the seal ships.

The script reports the ACTUAL observed exit and output; it never asserts an
expected verdict on the checker's behalf.
"""
import hashlib
import json
import os
import subprocess
import sys

STE = os.path.dirname
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = subprocess.check_output(
    ["git", "rev-parse", "--show-toplevel"], cwd=HERE, text=True
).strip()

C12 = os.path.join(
    ROOT,
    "docs/acts/ACT-CLINEMM-OPD-01-C9-C2-C12-P-PLUS-SEMANTIC-MUTATION-AND-EXACT-QUALIFICATION-CLOSURE-01",
)
CHECKER = os.path.join(C12, "evidence/admit-c12.py")
SEALED_RECEIPT = os.path.join(C12, "evidence/admission/receipt.json")
EXPECTED_RAW = os.path.join(C12, "evidence/rows/expected-c12-oracle.raw")
OBSERVED_RAW = os.path.join(C12, "evidence/rows/observed-real.log")


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT, text=True).strip()


def run_checker(receipt, expected, observed, run_id):
    proc = subprocess.run(
        [sys.executable, CHECKER, receipt, expected, observed, run_id],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    return proc.returncode, proc.stdout.strip(), proc.stderr.strip()


def main():
    head = git("rev-parse", "HEAD")
    tree = git("rev-parse", "HEAD^{tree}")

    print("CURRENT_HEAD=%s" % head)
    print("CURRENT_TREE=%s" % tree)
    print("CHECKER=%s" % os.path.relpath(CHECKER, ROOT))
    print("CHECKER_SHA256=%s" % sha256(CHECKER))
    print("SEALED_RECEIPT_SHA256=%s" % sha256(SEALED_RECEIPT))
    print("EXPECTED_RAW_SHA256=%s" % sha256(EXPECTED_RAW))
    print("OBSERVED_RAW_SHA256=%s" % sha256(OBSERVED_RAW))
    print("")

    # --- CONTROL-I: relabelled historical raw, EMPTY roster, caller run id ---
    relabel = {
        "subjectHead": head,
        "subjectTree": tree,
        "generationRunId": "c13-control-i-caller-chosen-run",
        "files": {},
        "artefacts": {
            "expectedSha256": sha256(EXPECTED_RAW),
            "observedSha256": sha256(OBSERVED_RAW),
        },
    }
    relabel_path = os.path.join(HERE, "control-i-relabelled-receipt.json")
    with open(relabel_path, "w", encoding="utf-8") as fh:
        json.dump(relabel, fh, indent=1, sort_keys=True)
        fh.write("\n")

    rc_i, out_i, err_i = run_checker(
        relabel_path,
        EXPECTED_RAW,
        OBSERVED_RAW,
        relabel["generationRunId"],
    )
    print("CONTROL-I_RECEIPT_SHA256=%s" % sha256(relabel_path))
    print("CONTROL-I_EXIT=%d" % rc_i)
    print("CONTROL-I_STDOUT=%s" % out_i.replace("\n", " | "))
    if err_i:
        print("CONTROL-I_STDERR=%s" % err_i.replace("\n", " | "))
    print("")

    # --- CONTROL-II: sealed receipt + sealed observed rows (mismatched pair) ---
    rc_ii, out_ii, err_ii = run_checker(
        SEALED_RECEIPT,
        EXPECTED_RAW,
        OBSERVED_RAW,
        "c13-control-ii-current-run",
    )
    print("CONTROL-II_EXIT=%d" % rc_ii)
    print("CONTROL-II_STDOUT=%s" % out_ii.replace("\n", " | "))
    if err_ii:
        print("CONTROL-II_STDERR=%s" % err_ii.replace("\n", " | "))

    print("")
    print(
        "VERDICT_CONTROL_I=%s"
        % ("FALSE_ACCEPTANCE_REPRODUCED" if rc_i == 0 else "NOT_REPRODUCED")
    )
    print(
        "VERDICT_CONTROL_II=%s"
        % ("MISMATCHED_PAIR_REFUSED" if rc_ii != 0 else "NOT_REPRODUCED")
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
