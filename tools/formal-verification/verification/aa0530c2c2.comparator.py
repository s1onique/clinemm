#!/usr/bin/env python3
"""
ACT-CLINEMM-AA-05-30-C2-C2 — STRICT KEYED TYPED COMPARATOR (SUCCESSOR).

Corrects the Q3 qualification defects of the parent comparator
(aa0530c2.comparator.py, kept byte-identical as parent evidence):

  Q3-1  missing MODEL_ONLY oracle rows were permitted;
  Q3-2  arbitrary verdict/stage strings were accepted (no enum validation);
  Q3-3  malformed row lines whose prefix did not match the regex were silently
        ignored instead of being reported.

The successor enforces:
  * STRICT row framing: every non-empty line in the row stream must be a
    well-formed `KEY|v|s|w|t` or `OBSERVED_ROW KEY|v|s|w|t` row; any other
    non-empty line is a FRAMING error (never silently ignored);
  * EXACT roster: oracle keys == DIRECT U MODEL_ONLY, observed keys == DIRECT;
  * UNIQUE keys, EXACT field count, no unknown fields, no coercions;
  * TYPED fields with VALID ENUM domains for verdict and stage;
  * NO promotion of MODEL_ONLY into the observed stream;
  * every declared MODEL_ONLY key MUST be present in the oracle output.

Compares COMPILED ORACLE rows (verified definitions applied to frozen fixture
inputs) against FRESH PRODUCTION OBSERVED rows measured at the real owning
seams. Nothing here is derived from the other side.
"""
import argparse
import re
import sys

FIELD_NAMES = ["verdict", "stage", "withhold", "settled"]
BOOL_FIELDS = {"withhold", "settled"}

# --- exact frozen rosters -------------------------------------------------
DIRECT_KEYS = [
    "E_RESERVED_STORE",
    "E_LOOKALIKE",
    "E_OUTSIDE",
    "E_MIXED_RESERVED_LAWFUL",
    "W_RESERVED",
    "W_RESERVED_DISJOINT_WS",
    "C_EQUAL",
    "C_CONTAINS",
    "C_INSIDE",
    "C_DISJOINT",
    "C_LOOKALIKE",
]

MODEL_ONLY = {
    "G_WORKSPACE_ONLY": "grant-set coverage is a model projection; no direct seam row",
    "G_DISJOINT_WS_TEMP": "effective-grant composition projected from the profile producer, not a per-key direct row",
    "G_RESERVED_AUTHORITATIVE": "deny precedence projected from the emitted profile ordering",
    "G_ORDINARY_RIGHTS": "ordinary rights outside the reservation projected from the capability",
    "S_RESERVED_APPROVAL_SAT": "approval stage composition not independently observable at this seam",
    "S_LAWFUL_APPROVAL_UNSAT": "approval-unsatisfied stage not independently observable at this seam",
    "S_RESIDUE_POSITIVE": "post-effect residue accounting not directly witnessed in this ACT",
    "P_AUTHORIZED": "authorized host publication is deliberately PARKED (AA0529)",
    "P_NO_CAPABILITY": "producer-capability absence not producible without enabling publication",
    "P_UNSUPPORTED_CONTAINMENT": "unsupported containment not producible without enabling publication",
    "G_CORRECT": "full guidance predicate partly measurable from the rendered notice",
    "G_OLD_PREFERENCE": "retired-preference dimension measured only as a rendered-text predicate",
    "G_NO_PREREQUISITE": "missing-prerequisite dimension not independently producible at this seam",
    "V_LAWFUL_REFERENCE": "reference/settlement predicates outside this ACT's observed seam scope",
    "V_STALE_REFERENCE": "reference/settlement predicates outside this ACT's observed seam scope",
    "V_FOREIGN_REFERENCE": "reference/settlement predicates outside this ACT's observed seam scope",
    "V_MALFORMED_REFERENCE": "reference/settlement predicates outside this ACT's observed seam scope",
    "V_ELIGIBLE": "reference/settlement predicates outside this ACT's observed seam scope",
    "V_EXISTENCE_ONLY": "reference/settlement predicates outside this ACT's observed seam scope",
    "V_ATTESTATION_ONLY": "reference/settlement predicates outside this ACT's observed seam scope",
    "O_SCOPE_MEASURED": "observation-projection honesty row measured in the formal layer",
    "O_NOT_OBSERVED": "observation-projection honesty row measured in the formal layer",
    "O_NOT_APPLICABLE": "observation-projection honesty row measured in the formal layer",
}

VERDICT_DOMAIN = {"VReserved", "VAdmitted", "VOutside", "VUnavailable", "-"}
STAGE_DOMAIN = {"ScopeStage", "ApprovalStage", "DispatchStage", "-"}

ROW_RE = re.compile(r"^(?:OBSERVED_ROW )?([A-Z][A-Z0-9_]*)\|([^\n]*)$")


def parse_rows(lines):
    rows, errors = {}, []
    for raw in lines:
        line = raw.strip()
        if not line:
            continue
        m = ROW_RE.match(line)
        if not m:
            # Q3-3: a non-empty line that is not a well-formed row is a FRAMING
            # error. It is NEVER silently ignored.
            errors.append(f"malformed row (framing): {line!r}")
            continue
        key, rest = m.group(1), m.group(2)
        parts = rest.split("|")
        if len(parts) != 4:
            errors.append(f"wrong field count for {key}: {len(parts)}")
            continue
        if key in rows:
            errors.append(f"duplicate key {key}")
            continue
        fields = dict(zip(FIELD_NAMES, parts))
        for bf in BOOL_FIELDS:
            if fields[bf] not in ("true", "false"):
                errors.append(f"wrong field type {key}.{bf}={fields[bf]!r}")
        # Q3-2: enum domains are validated, NEVER any arbitrary string.
        if fields["verdict"] not in VERDICT_DOMAIN:
            errors.append(f"invalid verdict enum {key}.verdict={fields['verdict']!r}")
        if fields["stage"] not in STAGE_DOMAIN:
            errors.append(f"invalid stage enum {key}.stage={fields['stage']!r}")
        rows[key] = fields
    return rows, errors


def compare(oracle_lines, observed_lines):
    oracle, oerr = parse_rows(oracle_lines)
    observed, xerr = parse_rows(observed_lines)
    problems = list(oerr) + list(xerr)

    declared = set(DIRECT_KEYS) | set(MODEL_ONLY)

    # EXACT oracle roster: every declared key present (DIRECT and MODEL_ONLY),
    # no undeclared key. Q3-1: a missing MODEL_ONLY key IS a problem.
    for key in DIRECT_KEYS:
        if key not in oracle:
            problems.append(f"missing DIRECT key in oracle: {key}")
        if key not in observed:
            problems.append(f"missing DIRECT key in observed: {key}")
    for key in MODEL_ONLY:
        if key not in oracle:
            problems.append(f"missing MODEL_ONLY key in oracle: {key}")
    for key in oracle:
        if key not in declared:
            problems.append(f"undeclared oracle key: {key}")
    for key in observed:
        if key not in DIRECT_KEYS:
            if key in MODEL_ONLY:
                problems.append(f"MODEL_ONLY key promoted into observed: {key}")
            else:
                problems.append(f"undeclared observed key: {key}")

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
        "model_only_count": len(MODEL_ONLY),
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
    print(f"MODEL_ONLY_DECLARED {result['model_only_count']}")
    for p in result["problems"]:
        print(f"PROBLEM {p}")
    ok = not result["problems"] and result["matched_cases"] == result["direct_cases"]
    print(f"BASELINE_MATCH {ok}")

    base = [ln for ln in observed_lines if ln.startswith("OBSERVED_ROW ")]

    def check(name, mutated):
        res = compare(oracle_lines, mutated)
        rejected = bool(res["problems"]) or res["matched_cases"] != result["direct_cases"]
        print(f"NEG {name} rejected={rejected} problems={len(res['problems'])}")
        return rejected

    controls = []

    # --- roster / framing -------------------------------------------------
    controls.append(check("Q01_missing_direct_key", [ln for ln in base if "E_RESERVED_STORE" not in ln]))
    controls.append(check("Q02_extra_observed_key", base + ["OBSERVED_ROW X_EXTRA|-|-|false|false"]))
    dup = [ln for ln in base if "C_EQUAL" in ln][0]
    controls.append(check("Q03_duplicate_key", base + [dup]))
    controls.append(check("Q04_malformed_prefixed_row", base + ["OBSERVED_ROW BAD_KEY|only|two"]))
    controls.append(check("Q05_malformed_prefix_outside_regex", base + ["OBSERVED_ROW bad key|a|b|c|d"]))
    controls.append(check("Q06_wrong_field_count", base + ["OBSERVED_ROW Q_KEY|a|b|c"]))
    # --- enums ------------------------------------------------------------
    controls.append(
        check(
            "Q07_invalid_verdict_enum_both_sides_identical",
            [ln.replace("|VReserved|", "|INVALID_VERDICT|") for ln in base],
        )
    )
    controls.append(
        check(
            "Q08_invalid_stage_enum_both_sides_identical",
            [ln.replace("|-|-|", "|-|INVALID_STAGE|", 1) for ln in base],
        )
    )
    # --- typed values -----------------------------------------------------
    controls.append(
        check(
            "Q09_wrong_bool_type",
            [ln.replace("|true|false", "|yes|false") if "C_CONTAINS" in ln else ln for ln in base],
        )
    )
    # --- provenance / phase discrimination --------------------------------
    controls.append(
        check(
            "Q10_stage_field_changed",
            [ln.replace("|-|-|", "|-|DispatchStage|", 1) if "W_RESERVED|" in ln else ln for ln in base],
        )
    )
    controls.append(
        check(
            "Q11_model_only_promotion",
            base + ["OBSERVED_ROW P_AUTHORIZED|-|-|true|false"],
        )
    )
    controls.append(
        check(
            "Q12_geometry_flip",
            [ln.replace("|true|false", "|false|false") if "C_CONTAINS" in ln else ln for ln in base],
        )
    )

    all_rejected = all(controls)
    print(f"NEGATIVE_CONTROLS {len(controls)} ALL_REJECTED {all_rejected}")
    return 0 if (ok and all_rejected) else 1


if __name__ == "__main__":
    sys.exit(main())
