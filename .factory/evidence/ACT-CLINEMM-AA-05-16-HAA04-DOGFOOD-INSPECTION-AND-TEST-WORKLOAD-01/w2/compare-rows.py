#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-16 W2 — EXECUTED FORMAL CORRESPONDENCE COMPARATOR.

Compares the PRODUCED additive-model oracle rows (aa0516c1.correspondence-
harness.dfy, compiled + executed) with INDEPENDENT production observations from
the real seam (w2/observed-rows.json, emitted by the focused witness test).

MODEL-ONLY witness rows are reported separately and never counted as production
matches. Sensitivity controls prove the comparator detects every required
mismatch type (missing / extra / duplicate / mismatch / missing field /
false-completion flip / unauthorized-admission flip).

Usage:
  python3 compare-rows.py <oracle-rows.txt> <observed-rows.json> [receipt.json]
"""
import hashlib
import json
import sys

ROW_PREFIX = "AA0516C1_ROW|"
WITNESS_PREFIX = "AA0516C1_WITNESS|"
FIELDS = [
    "listing_allowed",
    "consent_required",
    "inventory_complete",
    "inventory_count",
    "outcome_class",
    "readiness",
    "decision",
    "approved",
    "completion",
]


def parse_oracle(text):
    rows, witnesses = [], []
    for line in text.split("\n"):
        line = line.strip()
        if line.startswith(ROW_PREFIX):
            parts = line.split("|")
            rows.append((parts[1], dict(kv.split("=", 1) for kv in parts[2:] if "=" in kv)))
        elif line.startswith(WITNESS_PREFIX):
            parts = line.split("|")
            witnesses.append((parts[1], dict(kv.split("=", 1) for kv in parts[2:] if "=" in kv)))
    return rows, witnesses


def compare(oracle, observed):
    oracle_by_key, duplicates = {}, []
    for key, fields in oracle:
        if key in oracle_by_key:
            duplicates.append(key)
        oracle_by_key[key] = fields
    observed_by_key = {}
    for key, fields in observed:
        if key in observed_by_key:
            duplicates.append(key)
        observed_by_key[key] = fields
    missing, mismatches, missing_fields = [], [], []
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
        if not same:
            mismatches.append({"key": key, "oracle": o, "observed": ob})
    extra = sorted(k for k in observed_by_key if k not in oracle_by_key)
    return {
        "missing": missing,
        "extra": extra,
        "duplicates": sorted(set(duplicates)),
        "mismatches": mismatches,
        "missingFields": missing_fields,
    }


def main():
    oracle_path, observed_path = sys.argv[1], sys.argv[2]
    receipt_path = sys.argv[3] if len(sys.argv) > 3 else None

    oracle_text = open(oracle_path, encoding="utf-8").read()
    observed_text = open(observed_path, encoding="utf-8").read()
    oracle_rows, model_only = parse_oracle(oracle_text)
    observed_rows = [
        (r["key"], {f: str(r.get(f, "")) for f in FIELDS})
        for r in json.loads(observed_text)["rows"]
    ]

    required_keys = sorted(k for k, _ in oracle_rows)
    base = compare(oracle_rows, observed_rows)
    pass_condition = (
        len(required_keys) > 0
        and not base["missing"]
        and not base["extra"]
        and not base["duplicates"]
        and not base["mismatches"]
        and not base["missingFields"]
    )

    def flip(key, field, value):
        return [(k, dict(f, **{field: value}) if k == key else f) for k, f in oracle_rows]

    def drop(key):
        return [(k, f) for k, f in observed_rows if k != key]

    def override_observed(key, **kw):
        return [(k, dict(f, **kw) if k == key else f) for k, f in observed_rows]

    def remove_field(key, field):
        return [
            (k, {f2: v for f2, v in f.items() if f2 != field} if k == key else f)
            for k, f in observed_rows
        ]

    controls = [
        {
            "name": "C1-oracle-readiness-mismatch",
            "detected": len(
                compare(flip("n04-readiness-after-exit0", "readiness", "KNOWN_AVAILABLE"),
                        observed_rows)["mismatches"]
            ) > 0,
        },
        {
            "name": "C2-observed-missing-key",
            "detected": "n01-read-consent" in compare(oracle_rows, drop("n01-read-consent"))["missing"],
        },
        {
            "name": "C3-observed-extra-key",
            "detected": "phantom-row"
            in compare(oracle_rows, observed_rows + [("phantom-row", {f: "x" for f in FIELDS})])["extra"],
        },
        {
            "name": "C4-observed-duplicate-key",
            "detected": len(compare(oracle_rows, observed_rows + [observed_rows[0]])["duplicates"]) > 0,
        },
        {
            "name": "C5-false-completion-flip",
            "detected": len(
                compare(oracle_rows, override_observed("n03-exit127", completion="true"))["mismatches"]
            ) > 0,
        },
        {
            "name": "C6-missing-field-consent-required",
            "detected": len(
                compare(oracle_rows, remove_field("n01-read-revoked", "consent_required"))["missingFields"]
            ) > 0,
        },
        {
            "name": "C7-unauthorized-admission-flip",
            "detected": len(
                compare(oracle_rows, override_observed("n05-command-consent", approved="true"))["mismatches"]
            ) > 0,
        },
    ]
    controls_pass = all(c["detected"] for c in controls)

    receipt = {
        "act_id": "ACT-CLINEMM-AA-05-16-HAA04-DOGFOOD-INSPECTION-AND-TEST-WORKLOAD-01",
        "oracle_sha256": hashlib.sha256(oracle_text.encode()).hexdigest(),
        "observed_sha256": hashlib.sha256(observed_text.encode()).hexdigest(),
        "required_keys": required_keys,
        "required_key_count": len(required_keys),
        "model_only_witnesses": [k for k, _ in model_only],
        "model_only_count": len(model_only),
        "resolution": base,
        "sensitivity_controls": controls,
        "controls_pass": controls_pass,
        "result": "CORRESPONDENCE_PASS" if pass_condition and controls_pass else "CORRESPONDENCE_FAIL",
    }
    if receipt_path:
        open(receipt_path, "w", encoding="utf-8").write(json.dumps(receipt, indent=2) + "\n")
    print(json.dumps(receipt, indent=2))
    sys.exit(0 if receipt["result"] == "CORRESPONDENCE_PASS" else 1)


if __name__ == "__main__":
    main()
