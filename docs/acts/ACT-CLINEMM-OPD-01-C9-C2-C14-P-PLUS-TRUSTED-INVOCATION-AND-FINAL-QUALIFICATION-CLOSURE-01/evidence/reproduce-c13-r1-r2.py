#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C14 W1a — reproduce the two C13 admission false
acceptances (R1 coherent relabelling, R2 nonexistent executable) against the
FROZEN C13 checker. Read-only against historical evidence: it copies the C13
w1-baseline pair into a scratch directory and transforms only the copies.

usage: reproduce-c13-r1-r2.py <out-dir> <scratch-dir>
"""
import hashlib
import json
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
# The frozen C13 checker refuses a dirty worktree, so this reproduction runs
# against an explicit CLEAN subject root (a detached worktree at HEAD).
ROOT = os.environ.get("C14_SUBJECT_ROOT") or subprocess.check_output(
    ["git", "rev-parse", "--show-toplevel"], cwd=HERE, text=True).strip()
C13 = os.path.join(
    ROOT,
    "docs/acts/ACT-CLINEMM-OPD-01-C9-C2-C13-P-PLUS-RECEIPT-ADMISSION-AND-SDK-FRESHNESS-CLOSURE-01/evidence")
BASE = os.path.join(C13, "w1-baseline")
CHECKER = os.path.join(C13, "admit-c13.py")


def sha_file(p):
    h = hashlib.sha256()
    with open(p, "rb") as fh:
        for c in iter(lambda: fh.read(1 << 16), b""):
            h.update(c)
    return h.hexdigest()


def git(*a):
    return subprocess.check_output(["git", *a], cwd=ROOT, text=True).strip()


def load(p):
    with open(p, encoding="utf-8") as fh:
        return json.load(fh)


def dump(p, obj):
    with open(p, "w", encoding="utf-8") as fh:
        json.dump(obj, fh, indent=1, sort_keys=True)
        fh.write("\n")


def relabel(case_dir, head, tree, inv_id, scratch_root, mutate_artefacts=None):
    """Copy the historical pair and coherently relabel BOTH documents.

    Raw expected/observed bytes are conserved byte-exact.
    """
    os.makedirs(case_dir, exist_ok=True)
    for name in ("expected.raw", "observed.log"):
        shutil.copy2(os.path.join(BASE, name), os.path.join(case_dir, name))
    receipt = load(os.path.join(BASE, "receipt.json"))
    context = load(os.path.join(BASE, "invocation-context.json"))
    for doc in (receipt, context):
        doc["subjectHead"] = head
        doc["subjectTree"] = tree
        doc["invocationId"] = inv_id
    context["scratchRoot"] = scratch_root
    if mutate_artefacts is not None:
        mutate_artefacts(receipt["artefacts"], context["artefacts"])
    ctx_path = os.path.join(case_dir, "invocation-context.json")
    dump(ctx_path, context)
    # recompute the receipt's hash linkage to the transformed context
    receipt["invocationContextSha256"] = sha_file(ctx_path)
    rc_path = os.path.join(case_dir, "receipt.json")
    dump(rc_path, receipt)
    return rc_path, ctx_path


def run_checker(rc_path, ctx_path, case_dir):
    argv = [sys.executable, CHECKER, rc_path, ctx_path,
            os.path.join(case_dir, "expected.raw"),
            os.path.join(case_dir, "observed.log")]
    proc = subprocess.run(argv, cwd=ROOT, capture_output=True, text=True)
    return argv, proc.returncode, (proc.stdout or "") + (proc.stderr or "")


def main():
    out_dir, scratch = sys.argv[1], sys.argv[2]
    os.makedirs(out_dir, exist_ok=True)
    os.makedirs(scratch, exist_ok=True)
    head, tree = git("rev-parse", "HEAD"), git("rev-parse", "HEAD^{tree}")
    report = {"subjectHead": head, "subjectTree": tree, "cases": []}

    # ---- R1: coherent relabelling of an old generation, nonexistent scratch
    r1_dir = os.path.join(scratch, "r1")
    r1_inv = "c13-review-no-generation-0000000000"
    rc, ctx = relabel(r1_dir, head, tree, r1_inv,
                      os.path.join(scratch, "nonexistent-scratch-dir"))
    argv, code, out = run_checker(rc, ctx, r1_dir)
    r1 = {
        "case": "R1-coherent-relabel-absent-scratch",
        "invocationId": r1_inv,
        "scratchRoot": os.path.join(scratch, "nonexistent-scratch-dir"),
        "scratchExists": os.path.isdir(os.path.join(scratch, "nonexistent-scratch-dir")),
        "command": argv,
        "exit": code,
        "output": out,
        "falseAcceptance": code == 0 and "ADMISSION_ACCEPTED" in out,
        "rawConserved": (
            sha_file(os.path.join(r1_dir, "expected.raw")) == sha_file(os.path.join(BASE, "expected.raw"))
            and sha_file(os.path.join(r1_dir, "observed.log")) == sha_file(os.path.join(BASE, "observed.log"))),
    }
    report["cases"].append(r1)

    # ---- R2: R1 plus a substituted, never-produced executable identity
    r2_dir = os.path.join(scratch, "r2")
    r2_inv = "c13-review-no-executable-000000000"

    def mutate(r_art, c_art):
        for label in ("expected", "observed"):
            for doc in (r_art[label], c_art[label]):
                doc["executableName"] = "missing-oracle.js"
                doc["executableSha256"] = "a" * 64
                doc["executableSizeBytes"] = 42

    rc2, ctx2 = relabel(r2_dir, head, tree, r2_inv,
                        os.path.join(scratch, "nonexistent-scratch-dir-2"),
                        mutate_artefacts=mutate)
    argv2, code2, out2 = run_checker(rc2, ctx2, r2_dir)
    r2 = {
        "case": "R2-nonexistent-executable-identity",
        "invocationId": r2_inv,
        "declaredExecutable": {
            "executableName": "missing-oracle.js",
            "executableSha256": "a" * 64,
            "executableSizeBytes": 42,
        },
        "command": argv2,
        "exit": code2,
        "output": out2,
        "falseAcceptance": code2 == 0 and "ADMISSION_ACCEPTED" in out2,
    }
    report["cases"].append(r2)

    report_path = os.path.join(out_dir, "c13-r1-r2-red.json")
    dump(report_path, report)
    for c in report["cases"]:
        print("%s exit=%s falseAcceptance=%s" % (c["case"], c["exit"], c["falseAcceptance"]))
    print("REPORT=%s" % report_path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
