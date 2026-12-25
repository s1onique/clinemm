#!/usr/bin/env python3
"""Independent comparator: compiled oracle rows (model) vs production rows
(actual registered seams). The required production roster is FROZEN here
before comparison. Compares ONLY production-observed keys by exact
key/field/value; reports model-only oracle keys separately (never counted)."""
import sys

EXPECTED_PRODUCTION_KEYS = [
    "G1.ack.nonSuccessMember",
    "G1.dispatch.correlatedAuthorized",
    "G2.capture.nonzeroCompleteFailReport",
    "G2.observation.exitZeroComplete",
    "G2.wrapper.displayedZeroUnobservedProducer",
    "G3.duplicate",
    "G3.exact",
    "G3.extra",
    "G3.missing",
    "G3.oneHitBeforeUnscannedSuffix",
    "G3.partialScan",
    "G5.sameRelationTwoDomains",
    "G6.exactProjectionImpliesVisited",
]

def parse(path):
    rows = {}
    dup = []
    with open(path) as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            parts = line.split("|")
            if parts[0] != "AA0526C1_ROW" or len(parts) < 2:
                return None, ["malformed_row:" + line]
            key = parts[1]
            fields = {}
            for p in parts[2:]:
                if "=" not in p:
                    return None, ["malformed_field:" + p]
                k, v = p.split("=", 1)
                fields[k] = v
            if key in rows:
                dup.append(key)
            rows[key] = fields
    return rows, (["duplicate_key:" + k for k in dup] if dup else [])

def compare(oracle_rows, prod_rows):
    problems = []
    expected = set(EXPECTED_PRODUCTION_KEYS)
    present = set(prod_rows.keys())
    for key in sorted(expected):
        if key not in present:
            problems.append("production_row_missing:" + key)
        if key not in oracle_rows:
            problems.append("oracle_row_missing:" + key)
    for key in sorted(present - expected):
        problems.append("unexpected_production_row:" + key)
    for key in sorted(present & expected):
        if key in oracle_rows and oracle_rows[key] != prod_rows[key]:
            problems.append("value_mismatch:" + key + " oracle=" + str(oracle_rows[key]) + " production=" + str(prod_rows[key]))
    model_only = sorted(set(oracle_rows.keys()) - expected)
    return problems, model_only, sorted(present & expected)

def main():
    if len(sys.argv) == 3 and sys.argv[1] == "--selftest":
        prod, errs = parse(sys.argv[2])
        oracle, oerr = parse(sys.argv[3]) if len(sys.argv) > 3 else (prod, [])
        if errs:
            print("SELFTEST parse error:", errs); return 2
        muts = {
            "missing": {k: v for k, v in prod.items() if k != EXPECTED_PRODUCTION_KEYS[0]},
            "extra": {**prod, "G2.observation.exitZeroComplete": {"observationComplete": "false"}},
            "mismatch": {**prod, "G3.exact": {"keyedExact": "false"}},
            "unexpected_extra_row": {**prod, "G9.rogue": {"x": "1"}},
        }
        ok = True
        for name, m in muts.items():
            probs, _, _ = compare(prod, m)
            rejected = len(probs) > 0
            print(f"selftest {name}: rejected={rejected} ({probs[0] if probs else 'none'})")
            ok = ok and rejected
        return 0 if ok else 1
    oracle, oerr = parse(sys.argv[1])
    prod, perr = parse(sys.argv[2])
    if oerr or oracle is None:
        print("ORACLE_PARSE_ERROR", oerr); return 2
    if perr or prod is None:
        print("PRODUCTION_PARSE_ERROR", perr); return 2
    probs, model_only, compared = compare(oracle, prod)
    print(f"production_keys_compared={len(compared)}")
    print(f"model_only_keys({len(model_only)})={model_only}")
    if probs:
        print("RESULT=FAIL")
        for p in probs: print("  " + p)
        return 1
    print("RESULT=PASS")
    return 0

sys.exit(main())
