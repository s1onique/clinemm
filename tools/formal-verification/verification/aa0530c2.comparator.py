#!/usr/bin/env python3
"""
ACT-CLINEMM-AA-05-30-C2-C1 — STRICT KEYED TYPED COMPARATOR.

Compares COMPILED ORACLE rows (verified definitions applied to frozen fixture
inputs) against FRESH PRODUCTION OBSERVED rows (measured at the real owning
seams) for an exact frozen key roster and typed field schema.

Rejects: missing key, extra key, duplicate key, malformed row, field-count
mismatch, wrong field type, and any value mismatch. MODEL_ONLY keys are declared
separately with a reason and are never substituted for a mandatory direct key.
Then runs one-side NEGATIVE PERTURBATION controls and reports each rejection.
"""
import argparse
import re
import sys

FIELD_NAMES = ["verdict", "stage", "withhold", "settled"]
BOOL_FIELDS = {"withhold", "settled"}

DIRECT_KEYS = [
    "E_RESERVED_STORE",
    "E_LOOKALIKE",
    "E_OUTSIDE",
    "E_MIXED_RESERVED_LAWFUL",
    "S_RESERVED_APPROVAL_SAT",
    "S_LAWFUL_APPROVAL_SAT",
    "C_CONTAINS",
    "C_DISJOINT",
    "G_OLD_PREFERENCE",
    "P_AUTHORIZED",
    "P_AUTHORIZED_NAMESPACE",
]

MODEL_ONLY = {
    "E_UNRESOLVED": "no supported production configuration yields an unresolvable in-namespace target",
    "S_RESERVED_APPROVAL_UNSAT": "approval-unsatisfied stage not independently observable here",
    "S_LAWFUL_APPROVAL_UNSAT": "approval-unsatisfied stage not independently observable here",
    "C_EQUAL": "root-equals-namespace geometry not producible with a disposable fixture root",
    "C_INSIDE": "root-inside-namespace geometry not producible with a disposable fixture root",
    "G_CORRECT": "full guidance predicate only partly measurable from the rendered notice",
    "G_NO_ALTERNATIVE": "not independently producible from the rendered notice",
    "V_ELIGIBLE": "settlement predicates outside this ACT's observed seam scope",
    "V_EXISTENCE_ONLY": "settlement predicates outside this ACT's observed seam scope",
    "V_FOREIGN": "settlement predicates outside this ACT's observed seam scope",
    "V_ATTESTATION_ONLY": "settlement predicates outside this ACT's observed seam scope",
    "P_NO_CAPABILITY": "producer-capability absence not producible at this seam",
    "P_UNSUPPORTED_CONTAINMENT": "unsupported containment not producible at this seam",
}

ROW_RE = re.compile(r"^(?:OBSERVED_ROW )?([A-Z][A-Z0-9_]*)\|(.*)$")


def parse_rows(lines):
    rows, errors = {}, []
    for raw in lines:
        line = raw.strip()
        if not line:
            continue
        m = ROW_RE.match(line)
        if not m:
            continue
        key, rest = m.group(1), m.group(2)
        parts = rest.split("|")
        if len(parts) != 4:
            errors.append(f"malformed field count for {key}: {len(parts)}")
            continue
        if key in rows:
            errors.append(f"duplicate key {key}")
            continue
        fields = dict(zip(FIELD_NAMES, parts))
        for bf in BOOL_FIELDS:
            if fields[bf] not in ("true", "false"):
                errors.append(f"wrong field type {key}.{bf}={fields[bf]!r}")
        rows[key] = fields
    return rows, errors


def compare(oracle_lines, observed_lines):
    oracle, oerr = parse_rows(oracle_lines)
    observed, xerr = parse_rows(observed_lines)
    problems = list(oerr) + list(xerr)

    for key in DIRECT_KEYS:
        if key not in observed:
            problems.append(f"missing DIRECT key in observed: {key}")
        if key not in oracle:
            problems.append(f"missing DIRECT key in oracle: {key}")
    for key in observed:
        if key not in DIRECT_KEYS:
            problems.append(f"extra/undeclared observed key: {key}")
    for key in oracle:
        if key not in DIRECT_KEYS and key not in MODEL_ONLY:
            problems.append(f"undeclared oracle key (neither DIRECT nor MODEL_ONLY): {key}")

    matched_cases, matched_fields, field_total = 0, 0, 0
    for key in DIRECT_KEYS:
        if key not in observed or key not in oracle:
            continue
        ok = True
        for f in FIELD_NAMES:
            field_total += 1
            if oracle[key][f] == observed[key][f]:
                matched_fields += 1
            else:
                ok = False
                problems.append(f"mismatch {key}.{f}: oracle={oracle[key][f]} observed={observed[key][f]}")
        if ok:
            matched_cases += 1
    return {
        "problems": problems,
        "matched_cases": matched_cases,
        "direct_cases": len(DIRECT_KEYS),
        "matched_fields": matched_fields,
        "field_total": field_total,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--oracle", required=True)
    ap.add_argument("--observed", required=True)
    args = ap.parse_args()
    oracle_lines = open(args.oracle, encoding="utf-8").read().splitlines()
    observed_lines = open(args.observed, encoding="utf-8").read().splitlines()

    result = compare(oracle_lines, observed_lines)
    print(f"DIRECT_CASES {result['direct_cases']}")
    print(f"MATCHED_CASES {result['matched_cases']}")
    print(f"MATCHED_FIELDS {result['matched_fields']}/{result['field_total']}")
    print(f"MODEL_ONLY_DECLARED {len(MODEL_ONLY)}")
    for key, reason in sorted(MODEL_ONLY.items()):
        print(f"MODEL_ONLY {key} :: {reason}")
    for p in result["problems"]:
        print(f"PROBLEM {p}")
    ok = not result["problems"] and result["matched_cases"] == result["direct_cases"]
    print(f"BASELINE_MATCH {ok}")

    base = [ln for ln in observed_lines if ln.startswith("OBSERVED_ROW ")]
    controls = []

    def check(name, mutated):
        res = compare(oracle_lines, mutated)
        rejected = bool(res["problems"]) or res["matched_cases"] != result["direct_cases"]
        controls.append((name, rejected))
        print(f"NEG {name} rejected={rejected} problems={len(res['problems'])}")

    check("N01_missing_key", [ln for ln in base if "E_RESERVED_STORE" not in ln])
    check("N02_extra_key", base + ["OBSERVED_ROW X_EXTRA|-|-|false|false"])
    dup = [ln for ln in base if "E_RESERVED_STORE" in ln][0]
    check("N03_duplicate_key", base + [dup])
    check("N04_malformed_row", base + ["OBSERVED_ROW BAD_KEY|only|two"])
    check(
        "N05_wrong_field_type",
        [ln.replace("|true|false", "|yes|false") if "C_CONTAINS" in ln else ln for ln in base],
    )
    check(
        "N06_protected_lookalike_flip",
        [ln.replace("VReserved", "VAdmitted") if "E_RESERVED_STORE" in ln else ln for ln in base],
    )
    check(
        "N07_constraint_widened",
        [ln.replace("|true|false", "|false|false") if "C_CONTAINS" in ln else ln for ln in base],
    )
    check(
        "N08_old_guidance",
        [ln.replace("G_OLD_PREFERENCE|false", "G_OLD_PREFERENCE|true") for ln in base],
    )
    check(
        "N09_stage_collapsed",
        [ln.replace("|ScopeStage|", "|DispatchStage|") if "S_RESERVED" in ln else ln for ln in base],
    )
    check(
        "N10_model_only_promotion",
        [ln.replace("E_RESERVED_STORE", "E_UNRESOLVED") if "E_RESERVED_STORE" in ln else ln for ln in base],
    )

    all_rejected = all(r for _, r in controls)
    print(f"NEGATIVE_CONTROLS {len(controls)} ALL_REJECTED {all_rejected}")
    return 0 if (ok and all_rejected) else 1


if __name__ == "__main__":
    sys.exit(main())

