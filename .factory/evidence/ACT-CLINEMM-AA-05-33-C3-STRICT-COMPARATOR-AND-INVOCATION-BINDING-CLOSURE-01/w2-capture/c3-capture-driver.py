#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-33-C3 W2 -- invocation- and source-bound capture driver.

Order is load-bearing:
  1. PREDECLARE the expected manifest (runId, per-family invocation ids, family
     -> file assignment, subject digests of the COMMITTED qualifying source,
     runner identity/argv/cwd, intended test selection).
  2. Run the four existing witness families through the incumbent suite runner
     with the capture context supplied for THIS invocation only.
  3. Build the run receipt from MEASURED facts (exit codes, selected/passed
     test counts, actual output digests).

The historical C2 evidence directory is never written.
"""
import hashlib
import json
import os
import re
import subprocess
import sys

REPO = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
ACT3 = "ACT-CLINEMM-AA-05-33-C3-STRICT-COMPARATOR-AND-INVOCATION-BINDING-CLOSURE-01"
W2 = os.path.join(REPO, ".factory/evidence", ACT3, "w2-capture")
CAPTURE_ROOT = os.path.join(W2, "capture")
MANIFEST_PATH = os.path.join(W2, "expected-manifest.json")
RECEIPT_PATH = os.path.join(W2, "run-receipt.json")
BUN = os.path.expanduser("~/.bun/bin/bun")
RUN_ID = "c3-w2-capture-run-0003"
FAMILIES = ("F1", "F2", "F3", "F4")
F1 = "src/sdk/aa0533c2.f1.task-all-admission-reformulation.witness.test.ts"
F2 = "src/sdk/aa0533c2.f2.runtime-owned-approval-dispatch.witness.test.ts"
F3 = "src/sdk/aa0533c2.f3.prerequisite-verification-composition.witness.test.ts"
F4 = "src/sdk/aa0533c2.f4.execution-context-and-honest-output.witness.test.ts"
TEST_FILE = {"F1": F1, "F2": F2, "F3": F3, "F4": F4}
V = "tools/formal-verification/verification/"
SUBJECT = [
    V + "aa0533c2.f1.oracle-harness.dfy",
    V + "aa0533c2.f2.oracle-harness.dfy",
    V + "aa0533c2.f3a.oracle-harness.dfy",
    V + "aa0533c2.f3b.oracle-harness.dfy",
    V + "aa0533c2.f4.oracle-harness.dfy",
    V + "aa0532c4c3.w02-receiving-projection.dfy",
    V + "aa0531c1.generic-prerequisite-verification-composition.dfy",
    V + "aa0524.context-bound-toolchain-readiness.dfy",
    V + "aa02c3c4.residual-opaque-authority.dfy",
    V + "aa0515c1.corpus-delivery-accounting.dfy",
    V + "aa0532c3c2.actual-execution-context-composition.dfy",
    V + "aa0526c1.generic-execution-and-structured-results.dfy",
    V + "aa0526.cq-dogfood-workload.dfy",
    "apps/vscode/src/sdk/aa0533c3.capture-context.ts",
    "apps/vscode/src/sdk/aa0533c2.f1.task-all-admission-reformulation.witness.test.ts",
    "apps/vscode/src/sdk/aa0533c2.f2.runtime-owned-approval-dispatch.witness.test.ts",
    "apps/vscode/src/sdk/aa0533c2.f3.prerequisite-verification-composition.witness.test.ts",
    "apps/vscode/src/sdk/aa0533c2.f4.execution-context-and-honest-output.witness.test.ts",
]


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def git(*args):
    p = subprocess.run(["git"] + list(args), cwd=REPO, capture_output=True,
                       text=True)
    return p.returncode, (p.stdout or "").strip()


def invocation_id(fam):
    # Run-qualified: a rerun gets a NEW invocation identity, never a reused one.
    return "c3-w2-inv-%s-%s" % (fam, RUN_ID.rsplit("-", 1)[-1])


def predeclare_manifest():
    rc_head, head = git("rev-parse", "HEAD")
    rc_tree, tree = git("rev-parse", "HEAD^{tree}")
    if rc_head != 0 or rc_tree != 0:
        raise SystemExit("cannot resolve the committed qualifying subject")
    subject = {rel: sha256_file(os.path.join(REPO, rel)) for rel in SUBJECT}
    families = {
        fam: {"file": "%s/observed-rows.%s.json" % (fam, invocation_id(fam)),
              "invocationId": invocation_id(fam)}
        for fam in FAMILIES
    }
    manifest = {
        "act": ACT3,
        "runId": RUN_ID,
        "families": families,
        "subject": subject,
        "runner": {
            "kind": "incumbent vitest suite runner",
            "executable": BUN,
            "argv": ["bun", "x", "vitest", "run", "<family test file>"],
            "cwd": os.path.join(REPO, "apps/vscode"),
            "subjectHead": head,
            "subjectTree": tree,
        },
        "selection": {
            "classification": "REAL_PRODUCTION_SEAM_CAPTURE",
            "families": {fam: TEST_FILE[fam] for fam in FAMILIES},
            "expectedPanelKeys": 21,
            "expectedSupportingKeys": 1,
            "expectedTests": 22,
        },
    }
    os.makedirs(W2, exist_ok=True)
    with open(MANIFEST_PATH, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2)
        fh.write("\n")
    return manifest, sha256_file(MANIFEST_PATH), head, tree


TEST_COUNTS = re.compile(r"Tests\s+(\d+)\s+passed\s+\((\d+)\)")


def run_family(fam, manifest_path):
    env = dict(os.environ)
    env["AA0533C3_CAPTURE_CONTEXT"] = manifest_path
    proc = subprocess.run(
        [BUN, "x", "vitest", "run", TEST_FILE[fam]],
        cwd=os.path.join(REPO, "apps/vscode"),
        capture_output=True, text=True, env=env,
    )
    combined = (proc.stdout or "") + (proc.stderr or "")
    m = TEST_COUNTS.search(combined)
    passed = int(m.group(1)) if m else 0
    selected = int(m.group(2)) if m else 0
    return proc.returncode, passed, selected, combined


def main():
    manifest, manifest_sha, head, tree = predeclare_manifest()
    print("C3_W2|PREDECLARED|runId=%s|manifestDigest=%s|subjectFiles=%d"
          "|head=%s|tree=%s"
          % (RUN_ID, manifest_sha, len(manifest["subject"]), head, tree))

    receipt = {
        "runId": RUN_ID,
        "manifestDigest": manifest_sha,
        "subjectHead": head,
        "subjectTree": tree,
        "families": {},
        "oracle": {"rows": "oracle-rows.txt", "rowsDigest": "", "harnesses": []},
    }
    log = []
    failed = False
    for fam in FAMILIES:
        rc, passed, selected, combined = run_family(fam, MANIFEST_PATH)
        log_path = os.path.join(W2, "family-%s-suite.log" % fam)
        with open(log_path, "w", encoding="utf-8") as fh:
            fh.write(combined)
        spec = manifest["families"][fam]
        out_path = os.path.join(CAPTURE_ROOT, spec["file"])
        digest = sha256_file(out_path) if os.path.exists(out_path) else ""
        receipt["families"][fam] = {
            "invocationId": spec["invocationId"],
            "output": spec["file"],
            "outputDigest": digest,
            "exitCode": rc,
            "testsSelected": selected,
            "testsPassed": passed,
            "suiteLog": "family-%s-suite.log" % fam,
        }
        print("C3_W2|FAMILY|%s|exit=%d|testsSelected=%d|testsPassed=%d"
              "|output=%s|outputDigest=%s"
              % (fam, rc, selected, passed, spec["file"], digest))
        log.append("%s exit=%d selected=%d passed=%d digest=%s"
                   % (fam, rc, selected, passed, digest))
        if rc != 0 or selected == 0 or selected != passed:
            failed = True

    with open(RECEIPT_PATH, "w", encoding="utf-8") as fh:
        json.dump(receipt, fh, indent=2)
        fh.write("\n")
    print("C3_W2|SELECTION|families=%d|totalSelected=%d|totalPassed=%d"
          % (len(FAMILIES),
             sum(f["testsSelected"] for f in receipt["families"].values()),
             sum(f["testsPassed"] for f in receipt["families"].values())))
    print("C3_W2|RESULT|%s" % ("FAIL" if failed else "PASS"))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
