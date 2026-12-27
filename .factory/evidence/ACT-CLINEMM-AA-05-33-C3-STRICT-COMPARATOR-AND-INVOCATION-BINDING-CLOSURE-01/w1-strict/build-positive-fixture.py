#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-33-C3 W1 -- build the COMPARATOR-UNIT positive fixture.

This is a SYNTHETIC comparator positive control, NOT an observation.  Its rows
are derived from the archived C2 observed rows (structural schema only) and are
labelled as a fixture in the manifest `selection` field.  The real C3 baseline
is the fresh invocation-bound capture (W2/W3), never this fixture.

Only one field is added to the archived rows: E01.outputTruncated=false, which
is exactly the field the old C2 comparator defaulted away.  The real C3 emitter
measures it instead (W2).
"""
import hashlib
import json
import os
import sys

REPO = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
ACT2 = "ACT-CLINEMM-AA-05-33-C2-EXECUTABLE-WITNESS-MUTATION-AND-CORRESPONDENCE-CLOSURE-01"
ACT3 = "ACT-CLINEMM-AA-05-33-C3-STRICT-COMPARATOR-AND-INVOCATION-BINDING-CLOSURE-01"
EVID2 = os.path.join(REPO, ".factory/evidence", ACT2)
EVID3 = os.path.join(REPO, ".factory/evidence", ACT3)
FIXTURE = os.path.join(EVID3, "w1-strict", "positive-fixture")
ORACLE_SRC = os.path.join(EVID2, "w3-correspondence", "oracle-rows.txt")

RUN_ID = "c3-w1-unit-positive-fixture-0001"
FAMILIES = ("F1", "F2", "F3", "F4")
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


def main():
    os.makedirs(FIXTURE, exist_ok=True)
    subject = {rel: sha256_file(os.path.join(REPO, rel)) for rel in SUBJECT}

    families = {}
    for i, fam in enumerate(FAMILIES, 1):
        inv = "c3-w1-fixture-inv-%s-%04d" % (fam, i)
        families[fam] = {"file": "%s/observed-rows.%s.json" % (fam, inv),
                         "invocationId": inv}

    with open(ORACLE_SRC, "r", encoding="utf-8") as fh:
        oracle_text = fh.read()
    oracle_path = os.path.join(FIXTURE, "oracle-rows.txt")
    with open(oracle_path, "w", encoding="utf-8") as fh:
        fh.write(oracle_text)

    for fam in FAMILIES:
        src = os.path.join(EVID2, "w1-" + fam.lower(),
                           "observed-rows.unbound-invocation.json")
        with open(src, "r", encoding="utf-8") as fh:
            doc = json.load(fh)
        rows = []
        for row in doc["rows"]:
            new = dict(row)
            new["invocationId"] = families[fam]["invocationId"]
            new["panel"] = fam
            if new["key"] == "E01":
                # Explicit fixture measurement of the truncation fact the old
                # comparator silently defaulted.  The real C3 emitter measures
                # this for real (W2).
                new["outputTruncated"] = False
            rows.append(new)
        out = {
            "panel": fam,
            "runId": RUN_ID,
            "invocationId": families[fam]["invocationId"],
            "subject": subject,
            "rows": rows,
        }
        path = os.path.join(FIXTURE, families[fam]["file"])
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(out, fh, indent=2)
            fh.write("\n")

    manifest = {
        "act": ACT3,
        "runId": RUN_ID,
        "families": families,
        "subject": subject,
        "runner": {
            "kind": "comparator-unit-positive-fixture",
            "note": "SYNTHETIC positive control; not an observation",
        },
        "selection": {
            "classification": "SYNTHETIC_COMPARATOR_UNIT_FIXTURE",
            "rowSource": "archived C2 observed rows, relabelled as a fixture",
            "oracleSource": "archived C2 compiled-oracle rows (historical)",
        },
    }
    manifest_path = os.path.join(FIXTURE, "expected-manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2)
        fh.write("\n")
    manifest_sha = sha256_file(manifest_path)

    receipt = {
        "runId": RUN_ID,
        "manifestDigest": manifest_sha,
        "families": {},
        "oracle": {
            "rows": "oracle-rows.txt",
            "rowsDigest": sha256_file(oracle_path),
            "harnesses": [],
        },
    }
    for fam in FAMILIES:
        spec = families[fam]
        receipt["families"][fam] = {
            "invocationId": spec["invocationId"],
            "output": spec["file"],
            "outputDigest": sha256_file(os.path.join(FIXTURE, spec["file"])),
            "exitCode": 0,
            "testsSelected": 1,
            "testsPassed": 1,
        }
    receipt_path = os.path.join(FIXTURE, "run-receipt.json")
    with open(receipt_path, "w", encoding="utf-8") as fh:
        json.dump(receipt, fh, indent=2)
        fh.write("\n")

    print("FIXTURE|path=%s|runId=%s|manifestDigest=%s|subjectFiles=%d"
          % (FIXTURE, RUN_ID, manifest_sha, len(subject)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
