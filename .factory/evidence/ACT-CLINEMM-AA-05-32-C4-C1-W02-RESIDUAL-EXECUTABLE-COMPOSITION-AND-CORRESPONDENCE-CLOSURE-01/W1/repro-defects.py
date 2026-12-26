#!/usr/bin/env python3
"""W1 RED — independently reproduce the four parent-comparator defects Q1..Q4.

Loads the FROZEN parent comparator IN MEMORY via runpy (no repo mutation, no
write to the parent evidence directory), loads the sealed parent oracle and
sealed parent direct rows, runs the unchanged baseline and then one single-change
perturbation per defect, and prints the raw outcome plus the unchanged input
hashes.
"""
import hashlib
import json
import runpy
import sys

ROOT = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm"
PARENT_EV = (
    ROOT
    + "/.factory/evidence/ACT-CLINEMM-AA-05-32-C4-W02-EXACT-OUTPUT-RETENTION-AND-AUTHORIZED-WORKSPACE-ARTIFACT-CLOSURE-01"
)
CMP = PARENT_EV + "/W4/comparator.py"
ORACLE = PARENT_EV + "/W4/oracle-rows.txt"
DIRECT_FILES = [
    PARENT_EV + "/W1/rows-familyAB.jsonl",
    PARENT_EV + "/W2/rows-familyCDF.jsonl",
    PARENT_EV + "/W2/rows-familyE.jsonl",
]


def sha(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def out(line=""):
    print(line)


def main():
    out("AA0532C4C1_REPRO|parentComparator=" + CMP)
    out("AA0532C4C1_REPRO|parentComparatorSha256=" + sha(CMP))
    out("AA0532C4C1_REPRO|oracleSha256=" + sha(ORACLE))
    for path in DIRECT_FILES:
        out("AA0532C4C1_REPRO|directFile=" + path.rsplit("/", 1)[-1] + "|sha256=" + sha(path))

    mod = runpy.run_path(CMP)  # __name__ != "__main__" so parent main() does NOT run

    load_oracle = mod["load_oracle"]
    load_direct = mod["load_direct"]
    compare = mod["compare"]
    fmt = mod["fmt"]

    o, oe = load_oracle(ORACLE)
    d, de = load_direct(DIRECT_FILES)
    rec, fails = compare(o, d, oe, de)
    out("BASELINE|" + fmt(rec))
    out("BASELINE|failureCount=" + str(len(fails)))
    for f in fails[:10]:
        out("BASELINE|failure=" + f)

    def clone():
        return ({k: dict(v) for k, v in o.items()}, {k: dict(v) for k, v in d.items()})

    def report(name, rec, fails, expect):
        verdict = "REPRODUCED" if rec["result"] == "PASS" else "NOT_REPRODUCED"
        out(
            f"DEFECT|{name}|parentResult={rec['result']}|parentFailures={len(fails)}"
            f"|expectedIfDefective={expect}|verdict={verdict}"
        )
        out(f"DEFECT|{name}|receipt|{fmt(rec)}")
        for f in fails[:5]:
            out(f"DEFECT|{name}|failure|{f}")

    # Q1: baseline pairs=9 yet matchedPairs=10 (H10 is in MATCHED and MODEL_ONLY,
    # zero compared fields still increments the matched-pair counter).
    out(
        "Q1_METRIC|pairs=" + str(rec["pairs"])
        + "|matchedPairs=" + str(rec["matchedPairs"])
        + "|units=" + str(rec["units"])
        + "|matchedUnits=" + str(rec["matchedUnits"])
        + "|modelOnlyExcluded=" + str(rec["modelOnlyExcluded"])
    )
    out(
        "Q1_METRIC|H10_in_MATCHED="
        + ("true" if "H10_F02_NO_REVERT" in mod["MATCHED"] else "false")
        + "|H10_in_MODEL_ONLY="
        + ("true" if "H10_F02_NO_REVERT" in mod["MODEL_ONLY"] else "false")
        + "|H10_pairUnits=" + json.dumps(mod["PAIR_UNITS"]().get("H10_F02_NO_REVERT", []))
    )
    out(
        "Q1_METRIC|invariant_holds="
        + ("true" if rec["matchedPairs"] <= rec["pairs"] else "false")
        + "|matchedPairs_inflated="
        + ("true" if rec["matchedPairs"] > rec["pairs"] else "false")
    )

    # Q2: add an unrecognized field to an oracle row -> false PASS.
    mo, md = clone()
    mo["H08_D01_MATERIALIZATION"]["bogus"] = "true"
    rec2, f2 = compare(mo, md, oe, de)
    report("Q2_bogus_oracle_field", rec2, f2, "FAIL")

    # Q3: model-only row carries an invalid enum value -> false PASS.
    mo, md = clone()
    mo["H10_F02_NO_REVERT"]["canRevert"] = "garbage"
    rec3, f3 = compare(mo, md, oe, de)
    report("Q3_model_only_invalid_enum", rec3, f3, "FAIL")

    # Q4: direct D01 artifact digest contradicted (64 zeros) while equality=true
    # and the lengths are untouched -> false PASS.
    mo, md = clone()
    before = dict(md["D01_REDIRECT_ARTIFACT_EXACT"])
    md["D01_REDIRECT_ARTIFACT_EXACT"]["artifactSha256"] = "0" * 64
    rec4, f4 = compare(mo, md, oe, de)
    report("Q4_artifact_digest_conflict", rec4, f4, "FAIL")
    out(
        "Q4_METRIC|before artifactSha256=" + before["artifactSha256"]
        + "|after artifactSha256=" + md["D01_REDIRECT_ARTIFACT_EXACT"]["artifactSha256"]
        + "|byteReadbackEqual=" + str(md["D01_REDIRECT_ARTIFACT_EXACT"]["byteReadbackEqual"])
        + "|artifactBytes=" + str(md["D01_REDIRECT_ARTIFACT_EXACT"]["artifactBytes"])
    )

    # restore check: parent comparator returns PASS on the untouched baseline again
    o2, oe2 = load_oracle(ORACLE)
    d2, de2 = load_direct(DIRECT_FILES)
    rec5, f5 = compare(o2, d2, oe2, de2)
    out("RESTORE|" + fmt(rec5))
    out(
        "SUMMARY|Q1_inflated="
        + ("true" if rec["matchedPairs"] > rec["pairs"] else "false")
        + "|Q2_falsePass=" + ("true" if rec2["result"] == "PASS" else "false")
        + "|Q3_falsePass=" + ("true" if rec3["result"] == "PASS" else "false")
        + "|Q4_falsePass=" + ("true" if rec4["result"] == "PASS" else "false")
        + "|restore=" + rec5["result"]
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
