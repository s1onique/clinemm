#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-33-C3 W4 -- build the C3 seal SHA256SUMS manifest.

Covers the C3 evidence tree (comparator/drivers, capture setup, receipts, raw
oracle output, control/baseline/restore receipts, gate receipts, this report),
the exact revised qualification source, the frozen formal closure, and the two
missing core regression suites.  Excludes the manifest itself and the read-back
artifacts, which are produced after the commit.
"""
import hashlib
import os

REPO = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
ACT3 = "ACT-CLINEMM-AA-05-33-C3-STRICT-COMPARATOR-AND-INVOCATION-BINDING-CLOSURE-01"
ROOT = os.path.join(REPO, ".factory/evidence", ACT3)
MANIFEST = os.path.join(ROOT, "SHA256SUMS")
EXCLUDE = {
    os.path.relpath(MANIFEST, REPO),
    os.path.join(os.path.relpath(ROOT, REPO), "w4-seal", "sha-readback.txt"),
    os.path.join(os.path.relpath(ROOT, REPO), "w4-seal", "final-identity.txt"),
}
EXTRA = [
    "apps/vscode/src/sdk/aa0533c3.capture-context.ts",
    "apps/vscode/src/sdk/aa0533c2.f1.task-all-admission-reformulation.witness.test.ts",
    "apps/vscode/src/sdk/aa0533c2.f2.runtime-owned-approval-dispatch.witness.test.ts",
    "apps/vscode/src/sdk/aa0533c2.f3.prerequisite-verification-composition.witness.test.ts",
    "apps/vscode/src/sdk/aa0533c2.f4.execution-context-and-honest-output.witness.test.ts",
    "sdk/packages/core/src/runtime/command-policy/command-policy.test.ts",
    "sdk/packages/core/src/runtime/command-policy/structured-command-risk.cd-cwd-authority.test.ts",
    "tools/formal-verification/verification/aa0533c2.f1.oracle-harness.dfy",
    "tools/formal-verification/verification/aa0533c2.f2.oracle-harness.dfy",
    "tools/formal-verification/verification/aa0533c2.f3a.oracle-harness.dfy",
    "tools/formal-verification/verification/aa0533c2.f3b.oracle-harness.dfy",
    "tools/formal-verification/verification/aa0533c2.f4.oracle-harness.dfy",
    "tools/formal-verification/verification/aa0532c4c3.w02-receiving-projection.dfy",
    "tools/formal-verification/verification/aa0531c1.generic-prerequisite-verification-composition.dfy",
    "tools/formal-verification/verification/aa0524.context-bound-toolchain-readiness.dfy",
    "tools/formal-verification/verification/aa02c3c4.residual-opaque-authority.dfy",
    "tools/formal-verification/verification/aa0515c1.corpus-delivery-accounting.dfy",
    "tools/formal-verification/verification/aa0532c3c2.actual-execution-context-composition.dfy",
    "tools/formal-verification/verification/aa0526c1.generic-execution-and-structured-results.dfy",
    "tools/formal-verification/verification/aa0526.cq-dogfood-workload.dfy",
]


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    rows = []
    for dirpath, _dirs, files in os.walk(ROOT):
        for name in files:
            full = os.path.join(dirpath, name)
            rel = os.path.relpath(full, REPO)
            if rel in EXCLUDE:
                continue
            rows.append("%s  %s" % (sha256_file(full), rel))
    for rel in EXTRA:
        rows.append("%s  %s" % (sha256_file(os.path.join(REPO, rel)), rel))
    rows.sort(key=lambda r: r.split("  ", 1)[1])
    with open(MANIFEST, "w", encoding="utf-8") as fh:
        fh.write("\n".join(rows) + "\n")
    print("C3_SEAL|entries=%d|manifest=%s" % (len(rows), os.path.relpath(MANIFEST, REPO)))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
