#!/usr/bin/env python3
"""
ACT-CLINEMM-AA-05-30-C2-C2-C1-C1-FINAL-D4-D5-D6-EXECUTABLE-AND-GATE-RECEIPT-CLOSURE-01
— STRICT PER-KEY-SCHEMA COMPARATOR, additive successor of the preserved
C2-C2-C1 comparator (kept byte-identical as predecessor evidence).

WHAT THIS CHANGES (qualification only, no production/model change):

  * the predecessor declared the NINE D4/D5/D6 keys as MODEL_ONLY because they
    had not been observed at a fresh seam. They HAVE now been observed, so they
    move into the DIRECT roster with their own measured field (`value`) taken
    from the actual incumbent fixture readback;
  * the remaining TWO keys stay deliberately MODEL_ONLY, with their reasons;
  * the inherited 17 DIRECT keys and the nine FRESH keys are counted
    SEPARATELY, so an inherited row is never reported as freshly executed.

RETAINED predecessor guarantees (re-proved by the controls below):
  * strict row framing (a non-empty line that is not a well-formed row is a
    FRAMING error, never silently ignored);
  * exact oracle roster == DIRECT U MODEL_ONLY, observed roster == DIRECT;
  * unique keys, exact per-key field count, no unknown fields, no coercion;
  * typed fields with enum/boolean domains;
  * no MODEL_ONLY promotion;
  * every declared MODEL_ONLY key MUST be present in the oracle output.

Nothing here is derived from the other side: the oracle rows come from the
compiled Dafny harness (verified definitions on frozen inputs); the observed
rows come from fresh production seams.
"""
import argparse
import re
import sys

BOOL = "bool"
VERDICT = ("VReserved", "VUnavailable", "VOutside", "VAdmitted")
STAGE = ("ScopeStage", "ApprovalStage", "DispatchStage")

# --- INHERITED DIRECT keys (17): observed in the predecessor ACT ------------
INHERITED_SCHEMA = {
    "D1_GUIDANCE_CORRECT": {"correct": BOOL},
    "D1_RETIRED_PREFERENCE_ABSENT": {"absent": BOOL},
    "D2_RESERVED_STORE_VERDICT": {"verdict": VERDICT},
    "D2_LAWFUL_IN_REPO_VERDICT": {"verdict": VERDICT},
    "D2_MIXED_WHOLE_REFUSAL_VERDICT": {"verdict": VERDICT},
    "D2_RESERVED_STAGE": {"stage": STAGE},
    "D2_UNSAT_APPROVAL_STAGE": {"stage": STAGE},
    "D3_RESERVATION_CONSERVED_AFTER_REVOKE": {"withheld": BOOL},
    "D7_NS_WITHHELD_EQUAL": {"withheld": BOOL},
    "D7_NS_WITHHELD_DISJOINT_WS": {"withheld": BOOL},
    "D7_EMITTED_DENY_AUTHORITATIVE": {"allowed": BOOL},
    "D7_ORDINARY_LAWFUL_ROUTE": {"allowed": BOOL},
    "D7_GEOM_EQUAL_CONFERS": {"confers": BOOL},
    "D7_GEOM_CONTAINS_DOTTED_CONFERS": {"confers": BOOL},
    "D7_GEOM_INSIDE_DOTTED_CONFERS": {"confers": BOOL},
    "D7_GEOM_DISJOINT_CONFERS": {"confers": BOOL},
    "D7_GEOM_LOOKALIKE_CONFERS": {"confers": BOOL},
}

# --- FRESH DIRECT keys (9): observed in THIS ACT at the incumbent seams -----
# Each carries the ONE measured boolean of the frozen model predicate for the
# actual fixture state.
FRESH_SCHEMA = {
    "D4_LAWFUL_REFERENCE": {"value": BOOL},
    "D4_STALE_REFERENCE": {"value": BOOL},
    "D4_FOREIGN_REFERENCE": {"value": BOOL},
    "D4_MALFORMED_REFERENCE": {"value": BOOL},
    "D5_EXISTENCE_ONLY": {"value": BOOL},
    "D5_ATTESTATION_ONLY": {"value": BOOL},
    "D5_ELIGIBLE": {"value": BOOL},
    "D6_OBSERVATION_GRANT_IS_NOT_WRITER": {"value": BOOL},
    "D6_UNSUPPORTED_CONTAINMENT_WITHHOLDS": {"value": BOOL},
}

DIRECT_SCHEMA = dict(INHERITED_SCHEMA)
DIRECT_SCHEMA.update(FRESH_SCHEMA)

# --- MODEL_ONLY keys (2): verified oracle value, no observed counterpart -----
MODEL_ONLY = {
    "D1_MISSING_PREREQUISITE_GUIDANCE": (
        "a notice that OMITS the prerequisite statement is not producible from the "
        "real inspect response without editing production guidance"
    ),
    "D6_AUTHORIZED_PUBLICATION_ABSTRACT": (
        "an abstract authorized production publisher remains MODEL_ONLY while the "
        "production publisher is deliberately PARKED (AA0529_PUBLICATION=OPEN/PARKED)"
    ),
}
MODEL_ONLY_SCHEMA = {k: {"value": BOOL} for k in MODEL_ONLY}

DECLARED = dict(DIRECT_SCHEMA)
DECLARED.update(MODEL_ONLY_SCHEMA)

ROW_RE = re.compile(r"^(?:OBSERVED_ROW )?([A-Z][A-Z0-9_]*)\|(.+)$")
FIELD_RE = re.compile(r"^([a-z][a-z0-9_]*)=(.+)$")


def validate_field_value(key, name, value, dom):
    if dom == BOOL:
        if value not in ("true", "false"):
            return f"wrong bool type {key}.{name}={value!r}"
        return None
    if isinstance(dom, tuple):
        if value not in dom:
            return f"invalid enum {key}.{name}={value!r}"
        return None
    return f"unknown domain for {key}.{name}"


def parse_rows(lines):
    rows, errors = {}, []
    for raw in lines:
        line = raw.strip()
        if not line:
            continue
        m = ROW_RE.match(line)
        if not m:
            errors.append(f"malformed row (framing): {line!r}")
            continue
        key, rest = m.group(1), m.group(2)
        if key in rows:
            errors.append(f"duplicate key {key}")
            continue
        schema = DECLARED.get(key)
        fields = {}
        ok = True
        for p in rest.split("|"):
            fm = FIELD_RE.match(p)
            if not fm:
                errors.append(f"malformed field for {key}: {p!r}")
                ok = False
                continue
            fname, fval = fm.group(1), fm.group(2)
            if schema is None:
                errors.append(f"undeclared key {key} carries fields: {p!r}")
                ok = False
                continue
            if fname not in schema:
                errors.append(f"unknown per-key field {key}.{fname}")
                ok = False
                continue
            if fname in fields:
                errors.append(f"duplicate field {key}.{fname}")
                ok = False
                continue
            problem = validate_field_value(key, fname, fval, schema[fname])
            if problem:
                errors.append(problem)
                ok = False
                continue
            fields[fname] = fval
        if schema is not None and ok:
            for required in schema:
                if required not in fields:
                    errors.append(f"missing per-key field {key}.{required}")
                    ok = False
        rows[key] = fields
    return rows, errors


def compare(oracle_lines, observed_lines):
    oracle, oerr = parse_rows(oracle_lines)
    observed, xerr = parse_rows(observed_lines)
    problems = list(oerr) + list(xerr)

    for key in DIRECT_SCHEMA:
        if key not in oracle:
            problems.append(f"missing DIRECT key in oracle: {key}")
        if key not in observed:
            problems.append(f"missing DIRECT key in observed: {key}")
    for key in MODEL_ONLY:
        if key not in oracle:
            problems.append(f"missing MODEL_ONLY key in oracle: {key}")
    for key in oracle:
        if key not in DECLARED:
            problems.append(f"undeclared oracle key: {key}")
    for key in observed:
        if key not in DIRECT_SCHEMA:
            if key in MODEL_ONLY:
                problems.append(f"MODEL_ONLY key promoted into observed: {key}")
            else:
                problems.append(f"undeclared observed key: {key}")

    def count(schema, bucket):
        for key in schema:
            if key not in observed or key not in oracle:
                continue
            ok = True
            for f in schema[key]:
                bucket["field_total"] += 1
                if oracle[key].get(f) == observed[key].get(f):
                    bucket["matched_fields"] += 1
                else:
                    ok = False
                    problems.append(
                        f"mismatch {key}.{f}: oracle={oracle[key].get(f)} "
                        f"observed={observed[key].get(f)}"
                    )
            if ok:
                bucket["cases"] += 1

    inherited = {"cases": 0, "matched_fields": 0, "field_total": 0}
    fresh = {"cases": 0, "matched_fields": 0, "field_total": 0}
    count(INHERITED_SCHEMA, inherited)
    count(FRESH_SCHEMA, fresh)
    return {
        "problems": problems,
        "inherited": inherited,
        "fresh": fresh,
        "direct_cases": len(DIRECT_SCHEMA),
        "matched_cases": inherited["cases"] + fresh["cases"],
        "matched_fields": inherited["matched_fields"] + fresh["matched_fields"],
        "field_total": inherited["field_total"] + fresh["field_total"],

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
    print(f"INHERITED_CASES {len(INHERITED_SCHEMA)}")
    print(f"INHERITED_MATCHED {result['inherited']['cases']}")
    print(
        f"INHERITED_MATCHED_FIELDS "
        f"{result['inherited']['matched_fields']}/{result['inherited']['field_total']}"
    )
    print(f"FRESH_CASES {len(FRESH_SCHEMA)}")
    print(f"FRESH_MATCHED {result['fresh']['cases']}")
    print(
        f"FRESH_MATCHED_FIELDS "
        f"{result['fresh']['matched_fields']}/{result['fresh']['field_total']}"
    )
    print(f"MATCHED_CASES {result['matched_cases']}")
    print(f"MATCHED_FIELDS {result['matched_fields']}/{result['field_total']}")
    print(f"MODEL_ONLY_DECLARED {result['model_only_count']}")
    for p in result["problems"]:
        print(f"PROBLEM {p}")
    ok = not result["problems"] and result["matched_cases"] == result["direct_cases"]
    print(f"BASELINE_MATCH {ok}")

    base = [ln for ln in observed_lines if ln.strip()]
    controls = []

    def check(name, mutated):
        res = compare(oracle_lines, mutated)
        rejected = bool(res["problems"]) or res["matched_cases"] != result["direct_cases"]
        print(f"NEG {name} rejected={rejected} problems={len(res['problems'])}")
        controls.append(rejected)
        return rejected

    def drop(key_fragment):
        return [ln for ln in base if key_fragment not in ln]

    def flip(from_text, to_text):
        return [ln.replace(from_text, to_text) for ln in base]

    # --- roster / schema controls on the FRESH roster ----------------------
    check("F01_missing_fresh_key", drop("D4_STALE_REFERENCE"))
    check("F02_extra_observed_key", base + ["OBSERVED_ROW X_EXTRA|value=true"])
    dup = [ln for ln in base if "D5_ELIGIBLE" in ln][0]
    check("F03_duplicate_fresh_key", base + [dup])
    check(
        "F04_wrong_fresh_field_name",
        flip("D4_LAWFUL_REFERENCE|value=", "D4_LAWFUL_REFERENCE|nonsense="),
    )
    check("F05_wrong_bool_type", flip("D5_ELIGIBLE|value=true", "D5_ELIGIBLE|value=yes"))
    check(
        "F06_extra_inapplicable_field_on_fresh_key",
        flip("D4_LAWFUL_REFERENCE|value=true", "D4_LAWFUL_REFERENCE|value=true|withheld=false"),
    )
    check("F07_missing_inherited_key", drop("D1_GUIDANCE_CORRECT"))

    # --- D4 eligibility flips ---------------------------------------------
    check("F08_lawful_eligibility_flipped", flip("D4_LAWFUL_REFERENCE|value=true", "D4_LAWFUL_REFERENCE|value=false"))
    check("F09_stale_eligibility_flipped", flip("D4_STALE_REFERENCE|value=false", "D4_STALE_REFERENCE|value=true"))
    check("F10_foreign_eligibility_flipped", flip("D4_FOREIGN_REFERENCE|value=false", "D4_FOREIGN_REFERENCE|value=true"))
    check(
        "F11_malformed_eligibility_flipped",
        flip("D4_MALFORMED_REFERENCE|value=false", "D4_MALFORMED_REFERENCE|value=true"),
    )

    # --- D5 settlement flips ----------------------------------------------
    check("F12_existence_only_flipped", flip("D5_EXISTENCE_ONLY|value=false", "D5_EXISTENCE_ONLY|value=true"))
    check("F13_attestation_only_flipped", flip("D5_ATTESTATION_ONLY|value=false", "D5_ATTESTATION_ONLY|value=true"))
    check("F14_eligible_settlement_flipped", flip("D5_ELIGIBLE|value=true", "D5_ELIGIBLE|value=false"))

    # --- D6 parked-publication flips --------------------------------------
    check(
        "F15_observation_grant_capability_flipped",
        flip(
            "D6_OBSERVATION_GRANT_IS_NOT_WRITER|value=false",
            "D6_OBSERVATION_GRANT_IS_NOT_WRITER|value=true",
        ),
    )
    check(
        "F16_unsupported_containment_outcome_flipped",
        flip(
            "D6_UNSUPPORTED_CONTAINMENT_WITHHOLDS|value=false",
            "D6_UNSUPPORTED_CONTAINMENT_WITHHOLDS|value=true",
        ),
    )

    # --- MODEL_ONLY promotion ---------------------------------------------
    check("F17_model_only_promoted_publication", base + ["OBSERVED_ROW D6_AUTHORIZED_PUBLICATION_ABSTRACT|value=true"])
    check("F18_model_only_promoted_guidance", base + ["OBSERVED_ROW D1_MISSING_PREREQUISITE_GUIDANCE|value=false"])

    all_rejected = all(controls)
    print(f"NEGATIVE_CONTROLS {len(controls)} ALL_REJECTED {all_rejected}")
    return 0 if (ok and all_rejected) else 1


if __name__ == "__main__":
    sys.exit(main())



