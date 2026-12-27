#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-33-C3 W3 -- strict correspondence on the FRESH bound capture.

Binds the fresh compiled-oracle receipt into the run receipt, then runs the
ACT-owned strict comparator on the invocation- and source-bound capture.  No
historical C2 file is read as an observation; the archived rows are never
reused here.
"""
import importlib.util
import json
import os
import sys

REPO = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
ACT3 = "ACT-CLINEMM-AA-05-33-C3-STRICT-COMPARATOR-AND-INVOCATION-BINDING-CLOSURE-01"
EVID3 = os.path.join(REPO, ".factory/evidence", ACT3)
W2 = os.path.join(EVID3, "w2-capture")
W3 = os.path.join(EVID3, "w3-correspondence")
STRICT = os.path.join(EVID3, "w1-strict", "strict-correspondence.py")
CAPTURE = os.path.join(W2, "capture")
MANIFEST = os.path.join(W2, "expected-manifest.json")
RECEIPT = os.path.join(W2, "run-receipt.json")
ORACLE_ROWS = os.path.join(W3, "oracle-rows.txt")
ORACLE_RECEIPT = os.path.join(W3, "oracle-receipt.json")
REPORT = os.path.join(W3, "correspondence-receipt.txt")


def load_strict():
    spec = importlib.util.spec_from_file_location("c3strict", STRICT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def bind_oracle():
    with open(ORACLE_RECEIPT, "r", encoding="utf-8") as fh:
        oracle = json.load(fh)
    with open(RECEIPT, "r", encoding="utf-8") as fh:
        receipt = json.load(fh)
    receipt["oracle"] = {
        "rows": "oracle-rows.txt",
        "rowsDigest": oracle["rowsDigest"],
        "rowCount": oracle["rowCount"],
        "harnesses": oracle["harnesses"],
        "receipt": "w3-correspondence/oracle-receipt.json",
    }
    with open(RECEIPT, "w", encoding="utf-8") as fh:
        json.dump(receipt, fh, indent=2)
        fh.write("\n")
    return oracle


def main():
    oracle = bind_oracle()
    print("C3_W3|ORACLE-BOUND|rows=%d|rowsDigest=%s|harnesses=%d"
          % (oracle["rowCount"], oracle["rowsDigest"], len(oracle["harnesses"])))
    mod = load_strict()
    with open(ORACLE_ROWS, "r", encoding="utf-8") as fh:
        oracle_text = fh.read()
    failures, compared, matched, detail = mod.compare_strict(
        oracle_text, CAPTURE, MANIFEST, RECEIPT, REPO)
    lines = []
    for f in failures:
        lines.append("C3_W3|failure=%s" % f)
    for key in mod.PANEL_KEYS:
        d = detail.get(key)
        if d:
            lines.append("C3_W3|key=%s|fields=%s"
                         % (key, ",".join("%s:%s" % (k, d[k]) for k in sorted(d))))
    lines.append("C3_W3|BASELINE|keys=%d|fieldsCompared=%d|fieldsMatched=%d"
                 "|failures=%d|result=%s"
                 % (len(mod.PANEL_KEYS), compared, matched, len(failures),
                    "PASS" if not failures else "FAIL"))
    with open(REPORT, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")
    print("\n".join(lines))
    return 0 if not failures else 1


if __name__ == "__main__":
    sys.exit(main())
