#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-21-C2 W1 — EXECUTED FORMAL CORRESPONDENCE COMPARATOR.

Compares the COMPILED oracle rows produced by
`tools/formal-verification/verification/aa0521c1.correspondence-harness.dfy`
(pinned Dafny backend, compiled + executed) against the INDEPENDENT production
observations emitted by the real-seam witness
(`apps/vscode/src/sdk/aa0521c1.repository-inspection.witness.test.ts`,
AA0521C2_OUT). MODEL-ONLY witnesses are reported separately and are NEVER
counted as production matches.

A malformed row (a report line that does not parse into key + field=value
pairs) is a VISIBLE FAILURE, never a silently skipped line.

Usage:
  compare-rows.py <oracle-rows.txt> <observed-rows.txt> [receipt.json]
"""
import hashlib
import json
import sys

ROW_PREFIX = "AA0521C2_ROW|"
WITNESS_PREFIX = "AA0521C2_MODEL_ONLY|"
OBS_PREFIX = "AA0521C2_OBS|"


class Malformed(Exception):
    pass


def parse_line(line, prefix):
    parts = line.split("|")
    if parts[0] != prefix.rstrip("|"):
        raise Malformed("bad prefix: " + line)
    key = parts[1]
    fields = {}
    for kv in parts[2:]:
        if "=" not in kv:
            raise Malformed("field without '=' in row " + key + ": " + kv)
        k, v = kv.split("=", 1)
        if k in fields:
            raise Malformed("duplicate field " + k + " in row " + key)
        fields[k] = v
    return key, fields


def parse_oracle(text):
    rows, witnesses, malformed = [], [], []
    for raw in text.split("\n"):
        line = raw.strip()
        if not line:
            continue
        try:
            if line.startswith(ROW_PREFIX):
                rows.append(parse_line(line, ROW_PREFIX))
            elif line.startswith(WITNESS_PREFIX):
                witnesses.append(parse_line(line, WITNESS_PREFIX))
            else:
                malformed.append("oracle line outside any known prefix: " + line)
        except Malformed as exc:
            malformed.append("oracle: " + str(exc))
    return rows, witnesses, malformed


def parse_observed(text):
    rows, malformed = [], []
    for raw in text.split("\n"):
        line = raw.strip()
        if not line:
            continue
        try:
            if line.startswith(OBS_PREFIX):
                rows.append(parse_line(line, OBS_PREFIX))
            else:
                malformed.append("observed line outside the OBS prefix: " + line)
        except Malformed as exc:
            malformed.append("observed: " + str(exc))
    return rows, malformed


def compare(oracle, observed):
    oracle_by_key, observed_by_key, duplicates = {}, {}, []
    for key, fields in oracle:
        if key in oracle_by_key:
            duplicates.append("oracle:" + key)
        oracle_by_key[key] = fields
    for key, fields in observed:
        if key in observed_by_key:
            duplicates.append("observed:" + key)
        observed_by_key[key] = fields

    missing, extra, mismatches, missing_fields, extra_fields = [], [], [], [], []
    for key in sorted(oracle_by_key):
        if key not in observed_by_key:
            missing.append(key)
            continue
        o, ob = oracle_by_key[key], observed_by_key[key]
        same = True
        for field in sorted(o):
            if field not in ob:
                missing_fields.append(key + "." + field)
                same = False
            elif o[field] != ob[field]:
                same = False
        for field in sorted(ob):
            if field not in o:
                extra_fields.append(key + "." + field)
                same = False
        if not same:
            mismatches.append({"key": key, "oracle": o, "observed": ob})
    extra = sorted(k for k in observed_by_key if k not in oracle_by_key)
    return {
        "missing": missing,
        "extra": extra,
        "duplicates": sorted(set(duplicates)),
        "mismatches": mismatches,
        "missingFields": missing_fields,
        "extraFields": extra_fields,
    }


def clean(resolution):
    return (
        not resolution["missing"]
        and not resolution["extra"]
        and not resolution["duplicates"]
        and not resolution["mismatches"]
        and not resolution["missingFields"]
        and not resolution["extraFields"]
    )


def verdict(oracle, observed, malformed):
    """The composed verdict: CLEAN correspondence and no malformed lines."""
    return "CORRESPONDENCE_PASS" if clean(compare(oracle, observed)) and not malformed else "CORRESPONDENCE_FAIL"


def main():
    oracle_path, observed_path = sys.argv[1], sys.argv[2]
    receipt_path = sys.argv[3] if len(sys.argv) > 3 else None

    oracle_text = open(oracle_path, encoding="utf-8").read()
    observed_text = open(observed_path, encoding="utf-8").read()

    oracle_rows, model_only, oracle_malformed = parse_oracle(oracle_text)
    observed_rows, obs_malformed = parse_observed(observed_text)
    malformed = oracle_malformed + obs_malformed

    required_keys = sorted(k for k, _ in oracle_rows)
    base = compare(oracle_rows, observed_rows)
    base_verdict = verdict(oracle_rows, observed_rows, malformed)

    def override_observed(key, **kw):
        return [(k, dict(f, **kw) if k == key else f) for k, f in observed_rows]

    def drop_observed(key):
        return [(k, f) for k, f in observed_rows if k != key]

    def remove_field(key, field):
        return [
            (k, {f2: v for f2, v in f.items() if f2 != field} if k == key else f) for k, f in observed_rows
        ]

    def flip_oracle(key, field, value):
        return [(k, dict(f, **{field: value}) if k == key else f) for k, f in oracle_rows]

    controls = []

    def add(name, mutated_oracle, mutated_observed, malformed_lines, residue):
        v = verdict(mutated_oracle, mutated_observed, malformed_lines)
        controls.append(
            {
                "name": name,
                "intended_verdict": "FLIP_TO_FAIL",
                "observed_verdict": v,
                "residue_detected": bool(residue),
                "detected": v == "CORRESPONDENCE_FAIL" and bool(residue),
            }
        )

    dropped = drop_observed("o02-dhp-discovery")
    add("C1-observed-missing-key", oracle_rows, dropped, malformed,
        "o02-dhp-discovery" in compare(oracle_rows, dropped)["missing"])

    phantom = observed_rows + [("phantom-row", {"status": "x"})]
    add("C2-observed-extra-key", oracle_rows, phantom, malformed,
        "phantom-row" in compare(oracle_rows, phantom)["extra"])

    dup = observed_rows + [observed_rows[0]]
    add("C3-observed-duplicate-key", oracle_rows, dup, malformed,
        len(compare(oracle_rows, dup)["duplicates"]) > 0)

    mism = flip_oracle("o03-c6-inventory", "status", "truncated")
    add("C4-field-mismatch", mism, observed_rows, malformed,
        len(compare(mism, observed_rows)["mismatches"]) > 0)

    no_field = remove_field("o01-git-custody", "expected_count")
    add("C5-missing-field", oracle_rows, no_field, malformed,
        len(compare(oracle_rows, no_field)["missingFields"]) > 0)

    fabricated = override_observed("f4-truncated-incomplete", status="complete", complete="true")
    add("C6-fabricated-completion", oracle_rows, fabricated, malformed,
        len(compare(oracle_rows, fabricated)["mismatches"]) > 0)

    auth_mislabel = override_observed(
        "f1-activation-alone-no-authority", admitted="true", status="complete"
    )
    add("C7-authority-mislabelling", oracle_rows, auth_mislabel, malformed,
        len(compare(oracle_rows, auth_mislabel)["mismatches"]) > 0)

    act_mislabel = override_observed("aq-dogfood-alone-inactive", activated="true")
    add("C8-activation-mislabelling", oracle_rows, act_mislabel, malformed,
        len(compare(oracle_rows, act_mislabel)["mismatches"]) > 0)

    add("C9-malformed-row", oracle_rows, observed_rows,
        malformed + ["observed: field without '=' in row o01-git-custody: bogus"], True)

    controls_pass = all(c["detected"] for c in controls)

    receipt = {
        "act_id": "ACT-CLINEMM-AA-05-21-C2-EXECUTABLE-CORRESPONDENCE-AND-DOGFOOD-DEFAULT-CLOSURE-01",
        "oracle_sha256": hashlib.sha256(oracle_text.encode()).hexdigest(),
        "observed_sha256": hashlib.sha256(observed_text.encode()).hexdigest(),
        "required_keys": required_keys,
        "required_key_count": len(required_keys),
        "model_only_witnesses": [k for k, _ in model_only],
        "model_only_count": len(model_only),
        "malformed_lines": malformed,
        "resolution": base,
        "base_verdict": base_verdict,
        "sensitivity_controls": controls,
        "controls_pass": controls_pass,
        "result": base_verdict if controls_pass else "CORRESPONDENCE_FAIL",
    }
    if receipt_path:
        open(receipt_path, "w", encoding="utf-8").write(json.dumps(receipt, indent=2) + "\n")
    print(json.dumps(receipt, indent=2))
    sys.exit(0 if receipt["result"] == "CORRESPONDENCE_PASS" else 1)


if __name__ == "__main__":
    main()

