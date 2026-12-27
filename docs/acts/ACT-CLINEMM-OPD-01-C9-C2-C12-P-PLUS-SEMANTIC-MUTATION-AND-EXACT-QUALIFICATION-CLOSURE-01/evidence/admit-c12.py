#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C12 — minimal ACT-OWNED subject admission binding.

The C11 comparator's fail-closed refusal is about the COHERENCE of the RAW
identity block inside one observation (runId vs approvalRequestId). Coherence
does NOT prove that the compared artefacts came from the CURRENT source
subject. This tiny checker is the independent gate that runs AHEAD of any
comparison and refuses when either compared input is not bound to the actual
subject and to the current generation run.

It is deliberately NOT a generic service: it checks exactly the fields this
ACT needs and nothing else.

usage: admit-c12.py <receipt.json> <expected.raw> <observed.log> <generation-run-id>
exit 0 = ADMITTED, 1 = REFUSED (prints the refusal reasons).
"""
import hashlib
import json
import os
import subprocess
import sys

ROOT = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT, text=True).strip()


def main():
    if len(sys.argv) != 5:
        print("usage: admit-c12.py <receipt.json> <expected.raw> <observed.log> <generation-run-id>")
        return 1
    receipt_path, expected, observed, run_id = sys.argv[1:5]
    reasons = []
    try:
        receipt = json.load(open(receipt_path, encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        print("ADMISSION_REFUSED: receipt is not valid JSON: %s" % exc)
        return 1

    # (1) the receipt must bind to the ACTUAL committed subject
    actual_head = git("rev-parse", "HEAD")
    actual_tree = git("rev-parse", "HEAD^{tree}")
    if receipt.get("subjectHead") != actual_head:
        reasons.append("subjectHead %s is not the actual HEAD %s (STALE subject)"
                       % (receipt.get("subjectHead"), actual_head))
    if receipt.get("subjectTree") != actual_tree:
        reasons.append("subjectTree %s is not the actual tree %s (STALE subject)"
                       % (receipt.get("subjectTree"), actual_tree))

    # (2) every declared source participant must still hash to the receipt value
    for rel, want in sorted((receipt.get("files") or {}).items()):
        p = os.path.join(ROOT, rel)
        if not os.path.isfile(p):
            reasons.append("participant %s is absent" % rel)
            continue
        got = sha256(p)
        if got != want:
            reasons.append("participant %s hash %s != receipt %s" % (rel, got, want))

    # (3) BOTH compared inputs must be the exact artefacts of THIS generation run
    for label, path in (("expected", expected), ("observed", observed)):
        want = (receipt.get("artefacts") or {}).get(label + "Sha256")
        if want is None:
            reasons.append("receipt declares no %sSha256" % label)
            continue
        if not os.path.isfile(path):
            reasons.append("%s artefact %s is absent" % (label, path))
            continue
        got = sha256(path)
        if got != want:
            reasons.append("%s artefact hash %s != receipt %s (input not bound to the generation run)"
                           % (label, got, want))

    # (4) the receipt must belong to the CURRENT generation run, not an earlier one
    if receipt.get("generationRunId") != run_id:
        reasons.append("generationRunId %s is not the current run %s (stale receipt)"
                       % (receipt.get("generationRunId"), run_id))

    if reasons:
        print("ADMISSION_REFUSED")
        for r in reasons:
            print("  - " + r)
        return 1
    print("ADMISSION_ACCEPTED subjectHead=%s subjectTree=%s generationRunId=%s"
          % (actual_head, actual_tree, run_id))
    return 0


if __name__ == "__main__":
    sys.exit(main())
