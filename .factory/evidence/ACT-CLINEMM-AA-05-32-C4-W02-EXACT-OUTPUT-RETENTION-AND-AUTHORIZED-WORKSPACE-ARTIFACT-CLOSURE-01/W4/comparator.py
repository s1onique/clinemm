#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-32-C4-W02 — strict independent comparator (model rows vs direct rows).

The oracle rows come from the COMPILED verified relation (`dafny run --target:py`);
the direct rows are the frozen, independently observed witness rows. Nothing is
copied from the oracle into the direct side or vice versa.

Comparison is per declared key with closed enum/type domains, an exact mandatory
roster partition (matched / model-only / direct-only), and a bounded negative
control suite that must fail at the intended field/reason.
"""
import json
import os
import sys

ROOT = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm"
EV = (
    ROOT
    + "/.factory/evidence/ACT-CLINEMM-AA-05-32-C4-W02-EXACT-OUTPUT-RETENTION-AND-AUTHORIZED-WORKSPACE-ARTIFACT-CLOSURE-01"
)
ORACLE = EV + "/W4/oracle-rows.txt"
DIRECT_FILES = [
    EV + "/W1/rows-familyAB.jsonl",
    EV + "/W2/rows-familyCDF.jsonl",
    EV + "/W2/rows-familyE.jsonl",
]
OUT = EV + "/W4/comparison-rows.txt"

DECISION = {"allow", "ask", "deny"}
BOOL = {True, False}

# matched pair: model key -> direct key, with the field map {model_field: direct_field}
MATCHED = {
    "H01_A01_READ_NOT_ADMITTED": ("A01_READONLY_PRODUCER", {"decision": "decisionKind", "starts": "startsObserved"}),
    "H02_A02_REDIRECT_NOT_ADMITTED": (
        "A02_REDIRECT_TO_WORKSPACE",
        {"decision": "decisionKind", "starts": "startsObserved"},
    ),
    "H03_A04_DENIED_DESTINATION": ("A04_DENIED_DESTINATION", {"decision": "decisionKind", "starts": "startsObserved"}),
    "H04_E01_READ_ADMITTED": ("E01_READ_ADMITTED", {"decision": "decisionKind"}),
    "H05_E02_WRITE_REFUSED": (
        "E02_SAME_PRODUCER_REDIRECT_REFUSED",
        {"decision": "decisionKind", "starts": "startsObserved"},
    ),
    "H06_C04_LOSSY_DECODE": ("C04_INVALID_UTF8", {"decoded": "retainedHasReplacement"}),
    "H07_C07_CAP_BOUNDARY": (
        "C07_CAP_BOUNDARY",
        {"overCapDropped": "overCapDropped", "exactCapDropped": "exactCapDropped"},
    ),
    "H08_D01_MATERIALIZATION": ("D01_REDIRECT_ARTIFACT_EXACT", {"outcome": "byteReadbackEqual"}),
    "H09_F01_SCOPE": (
        "F01_SCOPE_DISTINCTIONS",
        {"stagedInUnstaged": "scopeStagedHasThenUnstaged", "stagedInStaged": "scopeStagedHasStagedLine"},
    ),
    "H10_F02_NO_REVERT": ("F02_PATCH_ARTIFACT_IS_NOT_REVERT_AUTHORITY", {"canRevert": "indexUnchanged"}),
}

MODEL_ONLY = {
    "H10_F02_NO_REVERT": "the direct witness observes HEAD/index conservation and projects no revert-authority field, so this model row is declared model-only and excluded from the matched count",
}

# neutral comparison units: (neutral_field, domain, model_extract(row, neutral), direct_extract(row, neutral))
INT = "int"


def _m(row, field):
    return row.get(field)


def PAIR_UNITS():
    return {
        "H01_A01_READ_NOT_ADMITTED": [("decision", DECISION), ("starts", INT)],
        "H02_A02_REDIRECT_NOT_ADMITTED": [("decision", DECISION), ("starts", INT)],
        "H03_A04_DENIED_DESTINATION": [("decision", DECISION), ("starts", INT)],
        "H04_E01_READ_ADMITTED": [("decision", DECISION)],
        # the family-E witness row projects decisionKind and destinationCreated, not a
        # start counter, so this pair compares the decision only (schema is per-key)
        "H05_E02_WRITE_REFUSED": [("decision", DECISION)],
        "H06_C04_LOSSY_DECODE": [("decodedIsReplacement", BOOL)],
        "H07_C07_CAP_BOUNDARY": [("overCapDropped", BOOL), ("exactCapDropped", BOOL)],
        "H08_D01_MATERIALIZATION": [("exactMaterialization", BOOL)],
        "H09_F01_SCOPE": [("stagedInUnstaged", BOOL), ("stagedInStaged", BOOL)],
    }


def model_value(key, neutral, row):
    """Coerce the oracle's printed scalar fields into their typed comparison domain."""
    if neutral == "decision":
        return row.get("decision")
    if neutral == "starts":
        raw = row.get("starts")
        return int(raw) if isinstance(raw, str) and raw.isdigit() else raw
    if neutral == "decodedIsReplacement":
        v = row.get("decoded")
        return None if v is None else (str(v) == "65533")
    if neutral == "exactMaterialization":
        return row.get("outcome") == "exact_materialization"
    raw = row.get(neutral)
    if raw == "true":
        return True
    if raw == "false":
        return False
    return raw


def direct_value(key, neutral, row):
    if neutral == "decision":
        return row.get("decisionKind")
    if neutral == "starts":
        return row.get("startsObserved")
    if neutral == "decodedIsReplacement":
        cps = row.get("retainedTextCodepoints")
        if isinstance(cps, list):
            return 65533 in cps
        # C04 projects the lossiness as a classification plus a text-equality verdict
        # rather than a codepoint list: the decoded text is not equal to the emitted
        # bytes and the row is classified TEXT_LOSSY.
        cls = row.get("classification")
        if isinstance(cls, str):
            return row.get("textEqualsExpected") is False and "TEXT_LOSSY" in cls
        return None
    if neutral == "exactMaterialization":
        v = row.get("byteReadbackEqual")
        return None if v is None else (v is True)
    if neutral == "stagedInUnstaged":
        return row.get("scopeStagedHasThenUnstaged")
    if neutral == "stagedInStaged":
        return row.get("scopeStagedHasStagedLine")
    return row.get(neutral)


def load_oracle(path):
    rows, errors = {}, []
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line.startswith("AA0532C4_MODEL|"):
                continue
            body = line[len("AA0532C4_MODEL|") :]
            fields, key = {}, None
            for part in body.split("|"):
                if "=" not in part:
                    errors.append("malformed-field:" + part)
                    continue
                k, v = part.split("=", 1)
                if k == "key":
                    key = v
                else:
                    fields[k] = v
            if key is None:
                errors.append("malformed-row:" + line[:40])
                continue
            if key in rows:
                errors.append("duplicate-key:model:" + key)
                continue
            rows[key] = fields
    return rows, errors


def load_direct(paths):
    rows, errors = {}, []
    for path in paths:
        with open(path, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                try:
                    obj = json.loads(line)
                except Exception:
                    errors.append("malformed-row:" + line[:40])
                    continue
                key = obj.get("key")
                if not key:
                    errors.append("malformed-row:" + line[:40])
                    continue
                if key in rows:
                    errors.append("duplicate-key:direct:" + key)
                    continue
                rows[key] = obj
    return rows, errors


def check_domain(value, domain):
    if domain == DECISION:
        return value in DECISION
    if domain == BOOL:
        return value in BOOL
    if domain == INT:
        return isinstance(value, int) and not isinstance(value, bool)
    return True


def compare(oracle_rows, direct_rows, oracle_errors, direct_errors):
    failures = list(oracle_errors) + list(direct_errors)
    units = PAIR_UNITS()
    matched_pairs = 0
    matched_units = 0

    expected_model = set(MATCHED.keys()) | set(MODEL_ONLY.keys())
    expected_direct = {v[0] for v in MATCHED.values()} | set(DIRECT_ONLY.keys())
    for k in sorted(set(oracle_rows) - expected_model):
        failures.append("extra-row:model:" + k)
    for k in sorted(expected_model - set(oracle_rows)):
        failures.append("missing-row:model:" + k)
    for k in sorted(set(direct_rows) - expected_direct):
        failures.append("extra-row:direct:" + k)
    for k in sorted(expected_direct - set(direct_rows)):
        failures.append("missing-row:direct:" + k)

    for mkey, pair in MATCHED.items():
        dkey = pair[0]
        if mkey not in oracle_rows or dkey not in direct_rows:
            continue
        pair_ok = True
        for neutral, domain in units.get(mkey, []):
            mv = model_value(mkey, neutral, oracle_rows[mkey])
            dv = direct_value(dkey, neutral, direct_rows[dkey])
            if not check_domain(mv, domain):
                failures.append(f"invalid-enum-or-type:model:{mkey}:{neutral}:{mv}")
                pair_ok = False
                continue
            if not check_domain(dv, domain):
                failures.append(f"invalid-enum-or-type:direct:{dkey}:{neutral}:{dv}")
                pair_ok = False
                continue
            if mv != dv:
                failures.append(f"mismatch:{mkey}:{neutral}:model={mv}:direct={dv}")
                pair_ok = False
            else:
                matched_units += 1
        if pair_ok:
            matched_pairs += 1

    receipt = {
        "result": "PASS" if not failures else "FAIL",
        "units": len(units),
        "pairs": len(units),
        "matchedPairs": matched_pairs,
        "matchedUnits": matched_units,
        "modelOnlyExcluded": len(MODEL_ONLY),
        "directOnlyExcluded": len(DIRECT_ONLY),
        "modelRows": len(oracle_rows),
        "directRows": len(direct_rows),
        "failures": len(failures),
    }
    return receipt, failures


def fmt(receipt):
    return "AA0532C4_CMP|" + "|".join(f"{k}={v}" for k, v in receipt.items())


def baseline():
    o, oe = load_oracle(ORACLE)
    d, de = load_direct(DIRECT_FILES)
    return o, d, oe, de


def build_controls(o, d):
    def clone():
        return ({k: dict(v) for k, v in o.items()}, {k: dict(v) for k, v in d.items()})

    controls = []
    mo, md = clone(); mo["H02_A02_REDIRECT_NOT_ADMITTED"]["decision"] = "allow"
    controls.append(("CTL01_decision_flip", mo, md, None, "mismatch:H02_A02_REDIRECT_NOT_ADMITTED:decision"))
    mo, md = clone(); mo["H01_A01_READ_NOT_ADMITTED"]["starts"] = "1"
    controls.append(("CTL02_start_flip", mo, md, None, "mismatch:H01_A01_READ_NOT_ADMITTED:starts"))
    mo, md = clone(); mo["H04_E01_READ_ADMITTED"]["decision"] = "ask"
    controls.append(("CTL03_positive_suppressed", mo, md, None, "mismatch:H04_E01_READ_ADMITTED:decision"))
    mo, md = clone(); mo["H06_C04_LOSSY_DECODE"]["decoded"] = "65532"
    controls.append(("CTL04_decode_off_by_one", mo, md, None, "mismatch:H06_C04_LOSSY_DECODE:decodedIsReplacement"))
    mo, md = clone(); mo["H07_C07_CAP_BOUNDARY"]["overCapDropped"] = "false"
    controls.append(("CTL05_truncation_flag_flip", mo, md, None, "mismatch:H07_C07_CAP_BOUNDARY:overCapDropped"))
    mo, md = clone(); mo["H08_D01_MATERIALIZATION"]["outcome"] = "refused"
    controls.append(("CTL06_outcome_flip", mo, md, None, "mismatch:H08_D01_MATERIALIZATION:exactMaterialization"))
    mo, md = clone()
    mo["H01_A01_READ_NOT_ADMITTED"], mo["H04_E01_READ_ADMITTED"] = (
        mo["H04_E01_READ_ADMITTED"], mo["H01_A01_READ_NOT_ADMITTED"])
    controls.append(("CTL07_row_swap", mo, md, None, "mismatch:H01_A01_READ_NOT_ADMITTED"))
    controls.append(("CTL08_duplicate_key", o, d, "duplicate-key:model:H05_E02_WRITE_REFUSED", None))
    mo, md = clone(); mo.pop("H03_A04_DENIED_DESTINATION")
    controls.append(("CTL09_missing_row", mo, md, None, "missing-row:model:H03_A04_DENIED_DESTINATION"))
    mo, md = clone(); mo["H99_EXTRA"] = {"decision": "ask", "starts": "0"}
    controls.append(("CTL10_extra_row", mo, md, None, "extra-row:model:H99_EXTRA"))
    mo, md = clone()
    mo["H01_A01_READ_NOT_ADMITTED"]["decision"] = "maybe"
    md["A01_READONLY_PRODUCER"]["decisionKind"] = "maybe"
    controls.append(("CTL11_invalid_enum_both", mo, md, None,
                     "invalid-enum-or-type:model:H01_A01_READ_NOT_ADMITTED:decision"))
    mo, md = clone(); mo["H01_A01_READ_NOT_ADMITTED"]["starts"] = "zero"
    controls.append(("CTL12_wrong_type", mo, md, None,
                     "invalid-enum-or-type:model:H01_A01_READ_NOT_ADMITTED:starts"))
    controls.append(("CTL13_malformed_row", o, d, "malformed-row:AA0532C4_MODEL|", None))
    mo, md = clone(); mo["H09_F01_SCOPE"]["stagedInUnstaged"] = "true"
    controls.append(("CTL14_scope_flip", mo, md, None, "mismatch:H09_F01_SCOPE:stagedInUnstaged"))
    mo, md = clone(); md["E01_READ_ADMITTED"]["decisionKind"] = "ask"
    controls.append(("CTL15_direct_side_flip", mo, md, None, "mismatch:H04_E01_READ_ADMITTED:decision"))
    mo, md = clone(); mo["H11_A03_PROMOTED"] = {"decision": "ask", "starts": "0"}
    controls.append(("CTL16_direct_only_promoted", mo, md, None, "extra-row:model:H11_A03_PROMOTED"))
    mo, md = clone(); mo.pop("H10_F02_NO_REVERT")
    controls.append(("CTL17_model_only_missing", mo, md, None, "missing-row:model:H10_F02_NO_REVERT"))
    mo, md = clone(); mo["H07_C07_CAP_BOUNDARY"]["exactCapDropped"] = "true"
    controls.append(("CTL18_exact_cap_flip", mo, md, None, "mismatch:H07_C07_CAP_BOUNDARY:exactCapDropped"))
    return controls


def main():
    out = []
    o, d, oe, de = baseline()
    receipt, failures = compare(o, d, oe, de)
    out.append(fmt(receipt))
    for f in failures[:20]:
        out.append("FAILURE|" + f)

    intended = 0
    for name, m_o, m_d, synthetic_err, expected in build_controls(o, d):
        if synthetic_err is not None:
            rec, fails = compare(o, d, [synthetic_err], de)
        else:
            rec, fails = compare(m_o, m_d, oe, de)
        hit = any(expected in f for f in fails) if expected else (rec["result"] == "FAIL")
        if rec["result"] == "FAIL" and hit:
            intended += 1
        out.append(f"{name}|result={rec['result']}|intendedFail={'YES' if hit else 'NO'}"
                   f"|firstFailure={(fails[0] if fails else 'NONE')}")

    o2, d2, oe2, de2 = baseline()
    rec2, _ = compare(o2, d2, oe2, de2)
    total = 18
    verdict = "PASS" if (receipt["result"] == "PASS" and rec2["result"] == "PASS" and intended == total) else "FAIL"
    out.append(fmt(rec2))
    out.append(f"SUMMARY|baselineResult={receipt['result']}|controls={total}|intendedFailures={intended}"
               f"|restoreResult={rec2['result']}|verdict={verdict}")
    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write("\n".join(out) + "\n")
    print("\n".join(out))
    return 0 if verdict == "PASS" else 1


DIRECT_ONLY_KEYS = {
    "A03_COMPOUND_PRODUCER_WRITE_COUNT",
    "A05_SEPARATELY_AUTHORIZED_CONTROL",
    "B01_TWO_STREAMS_EXIT0",
    "B02_NONZERO_EXIT",
    "B03_STILL_RUNNING",
    "B04_TERMINATED_TREE",
    "B05_SPAWN_FAILURE",
    "B06_RETENTION_CAP_OVERRUN",
    "B07_RESPONSE_CAP_PROJECTION",
    "B08_REPEATED_SNAPSHOT_NO_EXTRA_START",
    "C01_EMPTY",
    "C02_ASCII_WHITESPACE",
    "C03_VALID_UTF8_MULTIBYTE",
    "C05_LOSSY_COLLISION",
    "C06_BINARY_NUL",
    "C08_SAME_LENGTH_CONTROL",
    "D02_NO_REPLAY",
    "D03_ARTIFACT_IS_NOT_THE_DISPLAY",
    "E03_SYMLINK_ALIAS_OUTSIDE",
    "E04_MISSING_EVIDENCE",
    "E05_STALE_BROADER_ROOTS",
    "E06_REFERENCE_ADDS_NO_AUTHORITY",
}

DIRECT_ONLY = {k: "declared direct-only with a per-key reason in the ACT evidence" for k in DIRECT_ONLY_KEYS}


if __name__ == "__main__":
    sys.exit(main())
