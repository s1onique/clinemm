#!/usr/bin/env python3
"""
ACT-CLINEMM-AA-05-30-C2-C2-C1 — STRICT PER-KEY-SCHEMA COMPARATOR.

ADDITIVE successor of the preserved C2-C2 comparator (kept byte-identical as
predecessor evidence). It corrects exactly the two remaining qualification
defects and keeps every structural fix the predecessor already proved:

  Q1   the predecessor counted a GLOBAL four-column row (`verdict|stage|
       withhold|settled`) for every key, so each DIRECT row supplied ONE
       load-bearing value and THREE placeholders that were nevertheless counted
       as measured fields (44/44). Here EVERY key declares its OWN field schema
       and only the fields that key actually measures are compared.
  Q3a  the predecessor validated verdict/stage against a GLOBAL enum domain, so
       an enum-valid but INAPPLICABLE `DispatchStage` on a geometry key passed
       on both sides. Here a geometry key has NO `stage` field, so supplying
       one is an unknown per-key field and is rejected.

RETAINED predecessor guarantees (re-proved by the controls below):
  * strict row framing (a non-empty line that is not a well-formed row is a
    FRAMING error, never silently ignored);
  * exact oracle roster == DIRECT U MODEL_ONLY, exact observed roster == DIRECT;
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

# DIRECT keys: measured at a real owning production seam. Each key declares
# EXACTLY the fields it measures and the domain each field must take.
DIRECT_SCHEMA = {
    # D1 — guidance notice text from the REAL ledger-tool inspect response
    "D1_GUIDANCE_CORRECT": {"correct": BOOL},
    "D1_RETIRED_PREFERENCE_ABSENT": {"absent": BOOL},
    # D2 — editor scope verdict and composed phase at the REAL evaluator
    "D2_RESERVED_STORE_VERDICT": {"verdict": VERDICT},
    "D2_LAWFUL_IN_REPO_VERDICT": {"verdict": VERDICT},
    "D2_MIXED_WHOLE_REFUSAL_VERDICT": {"verdict": VERDICT},
    "D2_RESERVED_STAGE": {"stage": STAGE},
    "D2_UNSAT_APPROVAL_STAGE": {"stage": STAGE},
    # D3 — grant lifecycle vs persistent namespace reservation
    "D3_RESERVATION_CONSERVED_AFTER_REVOKE": {"withheld": BOOL},
    # D7 — reservation, emitted profile precedence and geometry (NO stage field)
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

# MODEL_ONLY keys: present in the oracle (verified definitions), excluded from
# the observed stream, each with its concrete reason.
MODEL_ONLY = {
    "D1_MISSING_PREREQUISITE_GUIDANCE": "a notice that OMITS the prerequisite statement is not producible from the real inspect response without editing production guidance",
    "D4_LAWFUL_REFERENCE": "retained-replay reference admission is exercised by the incumbent reference matrix; not re-observed in this ACT",
    "D4_STALE_REFERENCE": "evicted/stale reference admission not re-observed in this ACT",
    "D4_FOREIGN_REFERENCE": "foreign-owner reference admission not re-observed in this ACT",
    "D4_MALFORMED_REFERENCE": "malformed reference admission not re-observed in this ACT",
    "D5_EXISTENCE_ONLY": "receipt-existence-only settlement is a formal negative; the connected gate fixture is exercised by the incumbent admissibility suite",
    "D5_ATTESTATION_ONLY": "semantic-attestation-only settlement of a machine-required child is a formal negative",
    "D5_ELIGIBLE": "an eligible connected deterministic gate fixture is exercised by the incumbent admissibility suite",
    "D6_OBSERVATION_GRANT_IS_NOT_WRITER": "the production publisher is deliberately PARKED (AA0529_PUBLICATION=OPEN/PARKED)",
    "D6_UNSUPPORTED_CONTAINMENT_WITHHOLDS": "producer-capability absence not producible without enabling publication",
    "D6_AUTHORIZED_PUBLICATION_ABSTRACT": "an abstract authorized production publisher remains MODEL_ONLY while parked",
}

# MODEL_ONLY rows carry their VERIFIED value from the oracle but are EXCLUDED
# from the compared roster: they have no observed counterpart and are never
# counted as measured production fields.
MODEL_ONLY_SCHEMA = {k: {"value": BOOL} for k in MODEL_ONLY}

DECLARED = dict(DIRECT_SCHEMA)
DECLARED.update(MODEL_ONLY_SCHEMA)

ROW_RE = re.compile(r"^(?:OBSERVED_ROW )?([A-Z][A-Z0-9_]*)\|(.+)$")
FIELD_RE = re.compile(r"^([a-z][a-z0-9_]*)=(.+)$")


def validate_field_value(key, name, value, dom):
    """Return a problem string or None."""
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
                errors.append(f"MODEL_ONLY/undeclared key {key} carries fields: {p!r}")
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

    matched_cases, matched_fields, field_total = 0, 0, 0
    for key in DIRECT_SCHEMA:
        if key not in observed or key not in oracle:
            continue
        schema = DIRECT_SCHEMA[key]
        ok = True
        for f in schema:
            field_total += 1
            if oracle[key].get(f) == observed[key].get(f):
                matched_fields += 1
            else:
                ok = False
                problems.append(
                    f"mismatch {key}.{f}: oracle={oracle[key].get(f)} observed={observed[key].get(f)}"
                )
        if ok:
            matched_cases += 1
    return {
        "problems": problems,
        "matched_cases": matched_cases,
        "direct_cases": len(DIRECT_SCHEMA),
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

    base = [ln for ln in observed_lines if ln.strip()]
    controls = []

    def check(name, mutated):
        res = compare(oracle_lines, mutated)
        rejected = bool(res["problems"]) or res["matched_cases"] != result["direct_cases"]
        print(f"NEG {name} rejected={rejected} problems={len(res['problems'])}")
        controls.append(rejected)
        return rejected

    # --- 1. predecessor structural controls (re-proved on the new schema) --
    check("Q01_missing_direct_key", [ln for ln in base if "D2_RESERVED_STORE_VERDICT" not in ln])
    check("Q02_extra_observed_key", base + ["OBSERVED_ROW X_EXTRA|flag=true"])
    dup = [ln for ln in base if "D7_NS_WITHHELD_EQUAL" in ln][0]
    check("Q03_duplicate_key", base + [dup])
    check("Q04_malformed_prefixed_row", base + ["OBSERVED_ROW BAD_KEY"])
    check("Q05_malformed_prefix_outside_regex", base + ["OBSERVED_ROW bad key|flag=true"])
    check(
        "Q06_unknown_per_key_field",
        [ln.replace("|verdict=", "|nonsense=") if "D2_RESERVED_STORE_VERDICT" in ln else ln for ln in base],
    )
    check(
        "Q07_invalid_verdict_enum_both_sides",
        [ln.replace("|verdict=VReserved", "|verdict=INVALID_VERDICT") for ln in base],
    )
    check(
        "Q08_invalid_stage_enum_both_sides",
        [ln.replace("|stage=ScopeStage", "|stage=INVALID_STAGE") for ln in base],
    )
    check("Q09_wrong_bool_type", [ln.replace("|withheld=true", "|withheld=yes") for ln in base])

    # --- 2. Q3a: INAPPLICABLE (but enum-valid) stage on a geometry key -----
    check(
        "Q10_geometry_key_claims_DispatchStage",
        [
            ln.replace("|confers=true", "|confers=true|stage=DispatchStage")
            if "D7_GEOM_EQUAL_CONFERS" in ln
            else ln
            for ln in base
        ],
    )
    check(
        "Q11_missing_per_key_field",
        [
            ln.replace("D7_GEOM_DISJOINT_CONFERS|confers=false", "D7_GEOM_DISJOINT_CONFERS|")
            for ln in base
        ],
    )
    check(
        "Q12_unobserved_constant_as_measured",
        [
            ln.replace(
                "D7_GEOM_LOOKALIKE_CONFERS|confers=true",
                "D7_GEOM_LOOKALIKE_CONFERS|confers=true|withheld=false",
            )
            for ln in base
        ],
    )

    # --- 3. provenance: same value, wrong phase / wrong source --------------
    check(
        "Q13_wrong_phase_reserved_stage",
        [ln.replace("D2_RESERVED_STAGE|stage=ScopeStage", "D2_RESERVED_STAGE|stage=DispatchStage") for ln in base],
    )
    check(
        "Q14_observation_grant_relabelled_as_writer",
        [
            ln.replace(
                "D3_RESERVATION_CONSERVED_AFTER_REVOKE|withheld=true",
                "D3_RESERVATION_CONSERVED_AFTER_REVOKE|withheld=false",
            )
            for ln in base
        ],
    )
    check(
        "Q15_scope_admission_substituted_for_dispatch",
        [
            ln.replace(
                "D2_UNSAT_APPROVAL_STAGE|stage=ApprovalStage", "D2_UNSAT_APPROVAL_STAGE|stage=DispatchStage"
            )
            for ln in base
        ],
    )

    # --- 4. per-family independent flips ------------------------------------
    check(
        "Q16_guidance_dimension_flipped",
        [ln.replace("D1_GUIDANCE_CORRECT|correct=true", "D1_GUIDANCE_CORRECT|correct=false") for ln in base],
    )
    check(
        "Q17_retired_preference_present",
        [ln.replace("D1_RETIRED_PREFERENCE_ABSENT|absent=true", "D1_RETIRED_PREFERENCE_ABSENT|absent=false") for ln in base],
    )
    check(
        "Q18_reference_eligibility_flipped",
        [
            ln.replace("D2_LAWFUL_IN_REPO_VERDICT|verdict=VAdmitted", "D2_LAWFUL_IN_REPO_VERDICT|verdict=VOutside")
            for ln in base
        ],
    )
    check(
        "Q19_settlement_state_flipped",
        [
            ln.replace(
                "D2_MIXED_WHOLE_REFUSAL_VERDICT|verdict=VReserved",
                "D2_MIXED_WHOLE_REFUSAL_VERDICT|verdict=VAdmitted",
            )
            for ln in base
        ],
    )
    check(
        "Q20_protection_condition_flipped",
        [ln.replace("D7_EMITTED_DENY_AUTHORITATIVE|allowed=false", "D7_EMITTED_DENY_AUTHORITATIVE|allowed=true") for ln in base],
    )
    check(
        "Q21_effective_grant_condition_flipped",
        [ln.replace("D7_NS_WITHHELD_DISJOINT_WS|withheld=true", "D7_NS_WITHHELD_DISJOINT_WS|withheld=false") for ln in base],
    )
    check("Q22_model_only_promotion", base + ["OBSERVED_ROW D6_AUTHORIZED_PUBLICATION_ABSTRACT"])

    all_rejected = all(controls)
    print(f"NEGATIVE_CONTROLS {len(controls)} ALL_REJECTED {all_rejected}")
    return 0 if (ok and all_rejected) else 1


if __name__ == "__main__":
    sys.exit(main())


