#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-31-C1 W3 -- STRICT SUCCESSOR CORRESPONDENCE COMPARATOR.

Compares the COMPILED oracle rows produced by
`tools/formal-verification/verification/aa0531c1.correspondence-harness.dfy`
(pinned Dafny backend, `dafny run --target:py`) against the INDEPENDENT
production observations emitted by the REAL producer -> trusted provider ->
ordinary consumer composition witness
(`apps/vscode/src/sdk/aa0531c1.generic-prerequisite-verification-composition.witness.test.ts`,
AA0531C1_OUT).

Differences from the parent comparator, on purpose:
  * TYPED fields. The three counters must parse as bare integers (an arithmetic
    equivalence such as "1" == 1 is NOT accepted), `recorded` must parse as a
    bare boolean, and the decision/reason/status fields must be non-empty
    tokens.
  * EXACT per-key field schema frozen BEFORE any comparison. A missing required
    field is an ERROR and never defaults to zero; an EXTRA field is an error.
  * MODEL_ONLY rows are reported SEPARATELY and can never satisfy a mandatory
    key. A model-only key appearing in the observed set is a FABRICATED
    observation and is rejected.
  * MEASURED-COUNTER sensitivity controls. The parent's `illegal_launch_counter`
    control perturbed an INFERRED availability; this successor perturbs the
    MEASURED counter itself while every other field stays identical, so the
    control only passes if the comparator really compares the counter.

Usage:
  compare-rows.py <oracle-rows.txt> <observed-rows.txt> [receipt.json]
  compare-rows.py --selftest <oracle-rows.txt> <observed-rows.txt>
"""
import hashlib
import json
import sys

ROW_PREFIX = "AA0531C1_ROW"
OBS_PREFIX = "AA0531C1_OBS"

# The frozen MANDATORY observation roster, fixed BEFORE any comparison. Every
# family C1-P1..C1-P6 must have an observed row. A required row absent from the
# observation is a MISSING-KEY FAILURE and can never silently degrade into a
# MODEL_ONLY row.
REQUIRED_ROWS = (
    "p1-authorized-positive",
    "p1-independent-identity",
    "p2-absence-isolated",
    "p2-exit0-missing-identity",
    "p2-nonzero-failed",
    "p2-timeout",
    "p2-preaborted",
    "p3-forged-capability",
    "p3-untrusted-workspace",
    "p3-undefined-trust",
    "p3-context-changed",
    "p3-provider-disposed",
    "p3-unknown-identity",
    "p3-subset-excludes-identity",
    "p3-authorized-positive-control",
    "p4-wrong-environment",
    "p4-wrong-tool",
    "p4-stale-receipt",
    "p4-revoked-owner",
    "p4-config-revision-changed",
    "p4-read-no-new-launch",
    "p5-construction-no-launch",
    "p5-status-read-no-launch",
    "p5-unrelated-failing-command",
    "p5-readiness-not-admission",
    "p6-positive-counters",
    "p6-refusal-counters",
    "p6-absence-counters",
    "p6-repeat-read-conserved",
)

# The frozen MODEL-ONLY roster. These keys are DERIVED BY THE MODEL ONLY and are
# NEVER emitted by the real-seam witness. A model-only key appearing in the
# observed set is a FABRICATED observation and must be rejected: model-only rows
# must never satisfy a mandatory production-key row.
MODEL_ONLY_KEYS = (
    "m-omitted-not-refused",
    "m-preabort-not-refusal",
    "m-unknown-no-alternate",
    "m-readiness-not-admission",
    "m-registration-no-attempt",
    "m-counter-collapse-rejected",
)

# The frozen mandatory FIELD schema per mandatory key. The eight composed fields
# are required for every key; `ordinaryExit` is required for exactly the two keys
# where the SEPARATE ordinary terminal fixture reports its own exit code.
BASE_FIELDS = (
    "outcome",
    "reason",
    "recorded",
    "attempted",
    "started",
    "acceptedDelta",
    "readiness",
    "readinessReason",
)

ORDINARY_EXIT_KEYS = ("p1-authorized-positive", "p5-readiness-not-admission")

# TYPED field classes.
INT_FIELDS = ("attempted", "started", "acceptedDelta")
BOOL_FIELDS = ("recorded",)
TOKEN_FIELDS = ("outcome", "reason", "readiness", "readinessReason")


def required_fields(key):
    if key in ORDINARY_EXIT_KEYS:
        return BASE_FIELDS + ("ordinaryExit",)
    return BASE_FIELDS


class Malformed(Exception):
    pass


def parse_line(line, prefix):
    parts = line.split("|")
    if parts[0] != prefix:
        raise Malformed("prefix %r is not %r" % (parts[0], prefix))
    if len(parts) < 2:
        raise Malformed("row has no key")
    key = parts[1].strip()
    if key == "":
        raise Malformed("row has an empty key")
    fields = {}
    for chunk in parts[2:]:
        if "=" not in chunk:
            raise Malformed("chunk %r is not field=value" % chunk)
        name, _, value = chunk.partition("=")
        if name in fields:
            raise Malformed("duplicate field %r in key %r" % (name, key))
        fields[name] = value
    return key, fields


def load(path, prefix):
    rows = {}
    duplicates = []
    malformed = []
    with open(path, "r", encoding="utf-8") as handle:
        for number, raw in enumerate(handle, start=1):
            line = raw.strip()
            if line == "" or not line.startswith(prefix):
                continue
            try:
                key, fields = parse_line(line, prefix)
            except Malformed as exc:
                malformed.append("line %d: %s" % (number, exc))
                continue
            if key in rows:
                duplicates.append(key)
                continue
            rows[key] = fields
    return rows, duplicates, malformed


def typed_errors(key, fields):
    errors = []
    for name in INT_FIELDS:
        if name in fields and not fields[name].isdigit():
            errors.append("%s.%s is not a typed integer: %r" % (key, name, fields[name]))
    for name in BOOL_FIELDS:
        if name in fields and fields[name] not in ("true", "false"):
            errors.append("%s.%s is not a typed boolean: %r" % (key, name, fields[name]))
    for name in TOKEN_FIELDS:
        if name in fields and fields[name].strip() == "":
            errors.append("%s.%s is an empty token" % (key, name))
    return errors


def compare(oracle, observed, oracle_dups, observed_dups, oracle_bad, observed_bad):
    """Compare one oracle row set against one observed row set.

    Returns a structured result. EVERY discrepancy is recorded explicitly: a
    missing mandatory key, an extra/fabricated key, a duplicate, a malformed
    row, a schema error, a type error and a value mismatch are all separate
    classes and none of them is silently absorbed.
    """
    result = {
        "missing": [],
        "extra": [],
        "duplicates": [],
        "malformed": [],
        "schema_errors": [],
        "type_errors": [],
        "mismatches": [],
        "matched_keys": [],
        "matched_field_count": 0,
    }

    result["duplicates"] = sorted(set(oracle_dups) | set(observed_dups))
    result["malformed"] = list(oracle_bad) + list(observed_bad)

    for key in REQUIRED_ROWS:
        if key not in observed:
            result["missing"].append("observed missing mandatory key %s" % key)
        if key not in oracle:
            result["missing"].append("oracle missing mandatory key %s" % key)

    for key in observed:
        if key in MODEL_ONLY_KEYS:
            result["extra"].append(
                "FABRICATED observation: model-only key %s emitted by the witness" % key
            )
            continue
        if key not in REQUIRED_ROWS:
            result["extra"].append("observed key %s is not in the frozen roster" % key)

    for key in oracle:
        if key not in REQUIRED_ROWS and key not in MODEL_ONLY_KEYS:
            result["extra"].append("oracle key %s is not in the frozen roster" % key)

    for key in REQUIRED_ROWS:
        if key not in observed or key not in oracle:
            continue
        o = oracle[key]
        b = observed[key]
        want = required_fields(key)

        for name in want:
            if name not in o:
                result["schema_errors"].append("oracle %s is missing required field %s" % (key, name))
            if name not in b:
                result["schema_errors"].append("observed %s is missing required field %s" % (key, name))

        for name in o:
            if name not in want:
                result["schema_errors"].append("oracle %s has EXTRA field %s" % (key, name))
        for name in b:
            if name not in want:
                result["schema_errors"].append("observed %s has EXTRA field %s" % (key, name))

        result["type_errors"].extend(typed_errors("oracle " + key, o))
        result["type_errors"].extend(typed_errors("observed " + key, b))

        field_ok = True
        for name in want:
            if name not in o or name not in b:
                field_ok = False
                continue
            if o[name] != b[name]:
                field_ok = False
                result["mismatches"].append(
                    "%s.%s oracle=%r observed=%r" % (key, name, o[name], b[name])
                )
            else:
                result["matched_field_count"] += 1
        if field_ok:
            result["matched_keys"].append(key)

    # Extra observed fields on a model-only key are not compared (they are
    # rejected above), so they never contribute to the matched field count.
    return result


def failed(result):
    return bool(
        result["missing"]
        or result["extra"]
        or result["duplicates"]
        or result["malformed"]
        or result["schema_errors"]
        or result["type_errors"]
        or result["mismatches"]
    )


# ---------------------------------------------------------------------------
# MEASURED-COUNTER SENSITIVITY CONTROLS.
#
# Each control perturbs ONE side by ONE field and expects the comparator to
# REJECT. The counter controls keep every other field -- producer outcome,
# reason, recorded bit, readiness, readiness reason -- IDENTICAL and change only
# a directly measured counter, so a control can only pass if the comparator
# really compares that counter. (The parent ACT's `illegal_launch_counter`
# control changed an INFERRED availability instead.)
# ---------------------------------------------------------------------------

def clone(rows):
    return {key: dict(fields) for key, fields in rows.items()}


def with_field(rows, key, name, value):
    out = clone(rows)
    out[key][name] = value
    return out


def without_field(rows, key, name):
    out = clone(rows)
    out[key].pop(name, None)
    return out


def without_key(rows, key):
    out = clone(rows)
    out.pop(key, None)
    return out


def with_extra_key(rows, key, fields):
    out = clone(rows)
    out[key] = dict(fields)
    return out


# (name, key, field, value) -- all applied to the OBSERVED side only.
MEASURED_COUNTER_CONTROLS = (
    ("ctl-refused-attempt-0to1", "p6-refusal-counters", "attempted", "1"),
    ("ctl-absence-start-0to1", "p6-absence-counters", "started", "1"),
    ("ctl-positive-start-1to0", "p6-positive-counters", "started", "0"),
    ("ctl-positive-start-1to2", "p6-positive-counters", "started", "2"),
    ("ctl-read-accepteddelta-0to1", "p4-read-no-new-launch", "acceptedDelta", "1"),
    # The ordinary control: consumer readiness changed while counters are
    # UNCHANGED, so a readiness-only change must be caught too.
    ("ctl-readiness-only-counters-unchanged", "p5-readiness-not-admission",
     "readiness", "UNKNOWN"),
    # Authority / identity / context / freshness / acceptance controls.
    ("ctl-refusal-reason-swap", "p3-untrusted-workspace", "reason", "context_changed"),
    ("ctl-identity-readiness-swap", "p4-wrong-tool", "readinessReason",
     "NO_TRUSTED_OBSERVATION"),
    ("ctl-stale-observation-forged-positive", "p4-stale-receipt", "readiness",
     "KNOWN_AVAILABLE"),
    ("ctl-false-accepted-observation", "p2-nonzero-failed", "recorded", "true"),
    ("ctl-readiness-promoted-to-completion", "p5-readiness-not-admission",
     "ordinaryExit", "0"),
    ("ctl-fabricated-positive-zero-attempt", "p1-authorized-positive",
     "attempted", "0"),
)


def run_value_controls(oracle, observed, oracle_dups, observed_dups, oracle_bad, observed_bad):
    rows = []
    rejected = 0
    for name, key, field, value in MEASURED_COUNTER_CONTROLS:
        mutated = with_field(observed, key, field, value)
        result = compare(oracle, mutated, oracle_dups, observed_dups, oracle_bad, observed_bad)
        reason = ""
        for bucket in ("mismatches", "type_errors", "schema_errors", "missing", "extra"):
            if result[bucket]:
                reason = result[bucket][0]
                break
        intended = "%s.%s" % (key, field)
        rejected_at_intended = bool(failed(result)) and intended in reason
        if rejected_at_intended:
            rejected += 1
        rows.append({
            "control": name,
            "side": "observed",
            "perturbed_key": key,
            "perturbed_field": field,
            "perturbed_value": value,
            "rejected": bool(failed(result)),
            "rejected_at_intended_field": rejected_at_intended,
            "reason": reason or "NOT REJECTED",
        })
    return rows, rejected, len(MEASURED_COUNTER_CONTROLS)


# Structural controls: no VALUE is compared -- the STRUCTURE is rejected.
def run_structural_controls(oracle, observed, oracle_dups, observed_dups, oracle_bad, observed_bad):
    base = {n: observed["p1-authorized-positive"][n] for n in BASE_FIELDS}
    omitted = {n: observed["p3-subset-excludes-identity"][n] for n in BASE_FIELDS}
    cases = (
        ("ctl-missing-mandatory-frame",
         without_key(observed, "p5-status-read-no-launch"), None, None),
        ("ctl-missing-mandatory-key",
         without_key(observed, "p2-absence-isolated"), None, None),
        ("ctl-extra-key",
         with_extra_key(observed, "p99-not-in-roster", base), None, None),
        ("ctl-duplicate-key", None,
         list(observed_dups) + ["p1-authorized-positive"], None),
        ("ctl-malformed-row", None, None,
         list(observed_bad) + ["line 99: chunk 'nope' is not field=value"]),
        ("ctl-missing-field",
         without_field(observed, "p1-authorized-positive", "started"), None, None),
        ("ctl-extra-field",
         with_field(observed, "p1-authorized-positive", "note", "x"), None, None),
        ("ctl-type-wrong-counter",
         with_field(observed, "p1-authorized-positive", "attempted", "one"), None, None),
        ("ctl-model-only-row-promotion",
         with_extra_key(observed, "m-omitted-not-refused", omitted), None, None),
    )
    rows = []
    rejected = 0
    for name, mutated_obs, dups, bad in cases:
        use = mutated_obs if mutated_obs is not None else observed
        result = compare(oracle, use, oracle_dups, dups or observed_dups, oracle_bad,
                         bad or observed_bad)
        reason = ""
        for bucket in ("schema_errors", "missing", "extra", "duplicates",
                       "malformed", "type_errors"):
            if result[bucket]:
                reason = result[bucket][0]
                break
        ok = bool(failed(result))
        if ok:
            rejected += 1
        rows.append({
            "control": name,
            "side": "observed",
            "rejected": ok,
            "reason": reason or "NOT REJECTED",
        })
    return rows, rejected, len(cases)


def sha256_of(path):
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for block in iter(lambda: handle.read(65536), b""):
            digest.update(block)
    return digest.hexdigest()


def main(argv):
    selftest = "--selftest" in argv
    args = [a for a in argv[1:] if not a.startswith("--")]
    if len(args) < 2:
        print("usage: compare-rows.py <oracle-rows.txt> <observed-rows.txt> [receipt.json]")
        return 2
    oracle_path, observed_path = args[0], args[1]
    receipt_path = args[2] if len(args) > 2 else None

    oracle, oracle_dups, oracle_bad = load(oracle_path, ROW_PREFIX)
    observed, observed_dups, observed_bad = load(observed_path, OBS_PREFIX)

    baseline = compare(oracle, observed, oracle_dups, observed_dups, oracle_bad, observed_bad)
    value_rows, value_rejected, value_total = run_value_controls(
        oracle, observed, oracle_dups, observed_dups, oracle_bad, observed_bad)
    struct_rows, struct_rejected, struct_total = run_structural_controls(
        oracle, observed, oracle_dups, observed_dups, oracle_bad, observed_bad)
    restored = compare(oracle, observed, oracle_dups, observed_dups, oracle_bad, observed_bad)

    baseline_green = not failed(baseline)
    restored_green = not failed(restored) and restored == baseline

    receipt = {
        "oracle_rows": oracle_path,
        "observed_rows": observed_path,
        "oracle_rows_sha256": sha256_of(oracle_path),
        "observed_rows_sha256": sha256_of(observed_path),
        "mandatory_keys": list(REQUIRED_ROWS),
        "mandatory_key_count": len(REQUIRED_ROWS),
        "observed_keys": sorted(observed.keys()),
        "observed_key_count": len(observed),
        "oracle_mandatory_keys_present": [k for k in REQUIRED_ROWS if k in oracle],
        "model_only_keys": list(MODEL_ONLY_KEYS),
        "model_only_reasons": {
            "m-omitted-not-refused":
                "model-derived distinction: an identity outside the granted roster is "
                "OMITTED (observed on p3-subset-excludes-identity), never a refusal",
            "m-preabort-not-refusal":
                "model-derived distinction: pre-abort is INCONCLUSIVE (observed on "
                "p2-preaborted), never a refusal",
            "m-unknown-no-alternate":
                "model-derived non-escalation: an UNKNOWN prerequisite authorises no "
                "alternate discovery/launch/completion",
            "m-readiness-not-admission":
                "model-derived independence: readiness carries no ordinary execution authority",
            "m-registration-no-attempt":
                "model-derived conservation: construction/registration adds no attempt",
            "m-counter-collapse-rejected":
                "model-derived measurement discipline: started<=attempted<=1, accepted<=1",
        },
        "matched_case_count": len(baseline["matched_keys"]),
        "matched_field_count": baseline["matched_field_count"],
        "matched_cases": baseline["matched_keys"],
        "missing": baseline["missing"],
        "extra": baseline["extra"],
        "duplicates": baseline["duplicates"],
        "malformed": baseline["malformed"],
        "schema_errors": baseline["schema_errors"],
        "type_errors": baseline["type_errors"],
        "mismatch": baseline["mismatches"],
        "baseline_green": baseline_green,
        "measured_counter_control_roster": value_rows,
        "measured_counter_control_rejected": value_rejected,
        "measured_counter_control_total": value_total,
        "structural_control_roster": struct_rows,
        "structural_control_rejected": struct_rejected,
        "structural_control_total": struct_total,
        "BASE_RESTORED_GREEN": restored_green,
    }

    if receipt_path:
        with open(receipt_path, "w", encoding="utf-8") as handle:
            json.dump(receipt, handle, indent=2, sort_keys=True)
            handle.write("\n")

    print("baseline_green=%s matched_cases=%d matched_fields=%d" % (
        baseline_green, len(baseline["matched_keys"]), baseline["matched_field_count"]))
    print("value_controls=%d/%d structural_controls=%d/%d BASE_RESTORED_GREEN=%s" % (
        value_rejected, value_total, struct_rejected, struct_total, restored_green))
    for row in value_rows:
        print("  %-46s rejected=%s at_intended=%s :: %s" % (
            row["control"], row["rejected"], row["rejected_at_intended_field"], row["reason"]))
    for row in struct_rows:
        print("  %-46s rejected=%s :: %s" % (row["control"], row["rejected"], row["reason"]))
    if selftest:
        return 0 if (baseline_green and restored_green
                     and value_rejected == value_total
                     and struct_rejected == struct_total) else 1
    return 0 if (baseline_green and restored_green) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
