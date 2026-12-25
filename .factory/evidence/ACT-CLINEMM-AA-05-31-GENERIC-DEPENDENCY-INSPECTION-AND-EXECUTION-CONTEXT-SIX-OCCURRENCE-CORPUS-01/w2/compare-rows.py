#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-31 W2 -- EXECUTED FORMAL CORRESPONDENCE COMPARATOR.

Compares the COMPILED oracle rows produced by
`tools/formal-verification/verification/aa0531.correspondence-harness.dfy`
(pinned Dafny backend, `dafny run --target:py`) against the INDEPENDENT
production observations emitted by the real-seam witness
(`apps/vscode/src/sdk/aa0531.generic-dependency-context.witness.test.ts`,
AA0531_OBS).

MODEL_ONLY rows (present in the oracle, never fabricated by the witness) are
reported SEPARATELY and are never counted as either a match or a mismatch.

A malformed row (a report line that does not parse into key + field=value
pairs) is a VISIBLE FAILURE, never a silently skipped line.

Usage:
  compare-rows.py <oracle-rows.txt> <observed-rows.txt> [receipt.json]
  compare-rows.py --selftest <oracle-rows.txt> <observed-rows.txt>
"""
import hashlib
import json
import sys

ROW_PREFIX = "AA0531_ROW"
OBS_PREFIX = "AA0531_OBS"

# The frozen REQUIRED observation roster, fixed BEFORE any comparison. Every
# mandatory V sub-objective / witness case must have an observed row. A required
# row absent from the observation is a MISSING-ROW FAILURE and can never silently
# degrade into a MODEL_ONLY row.
REQUIRED_ROWS = (
    "v1-custody",
    "v1-dirty",
    "v1-dir",
    "v1-missing",
    "v1-protected",
    "v1-alias",
    "v2-artifact-a",
    "v2-artifact-b",
    "v2-missing",
    "v2-protected",
    "v2-declared-vs-installed",
    "v3-exact",
    "v3-nomatch",
    "v3-truncated",
    "v4-unknown",
    "v4-unsupported",
    "v4-available",
    "v4-unavailable",
    "v4-wrong-env",
    "v4-stale",
    "v4-untrusted",
    "v5-revoked",
    "v6-lookup-not-readiness",
    "v6-no-context",
)

# The frozen MODEL-ONLY roster. These keys are DERIVED BY THE MODEL ONLY and are
# NEVER emitted by the real-seam witness. A model-only key appearing in the
# observed set is a FABRICATED observation and must be rejected: model-only rows
# must never satisfy a mandatory production-key row.
MODEL_ONLY_KEYS = (
    "m-excluded-not-absence",
    "m-symlink-not-authority",
    "m-prior-clean-not-current",
    "m-readiness-not-admission",
    "m-unknown-no-alternate",
    "m-model-input-no-external-read",
    "m-support-not-counted",
)


class Malformed(Exception):
    pass


def parse_line(line, prefix):
    parts = line.split("|")
    if parts[0] != prefix:
        raise Malformed("bad prefix: " + line)
    if len(parts) < 2:
        raise Malformed("row without a key: " + line)
    key = parts[1]
    if not key:
        raise Malformed("empty key: " + line)
    fields = {}
    for kv in parts[2:]:
        if "=" not in kv:
            raise Malformed("field without '=' in row " + key + ": " + kv)
        k, v = kv.split("=", 1)
        if k in fields:
            raise Malformed("duplicate field " + k + " in row " + key)
        fields[k] = v
    return key, fields


def parse(text, prefix):
    rows, malformed = {}, []
    for raw in text.split("\n"):
        line = raw.strip()
        if not line or not line.startswith(prefix):
            continue
        try:
            key, fields = parse_line(line, prefix)
        except Malformed as exc:
            malformed.append(str(exc))
            continue
        if key in rows:
            malformed.append("duplicate row key: " + key)
        rows[key] = fields
    return rows, malformed


def compare(observed, oracle):
    matched, mismatch, model_only, observed_only = {}, [], [], []
    # A model-only key appearing in the OBSERVED set is a FABRICATED observation
    # and is rejected: model-only rows must never satisfy a mandatory row.
    for key in observed:
        if key in MODEL_ONLY_KEYS:
            mismatch.append("fabricated observed row for model-only key: " + key)
    for key, fields in observed.items():
        if key not in oracle:
            observed_only.append(key)
            continue
        ok = True
        for f, v in fields.items():
            if f not in oracle[key]:
                ok = False
                mismatch.append(f"{key}.{f} unexpected field")
            elif oracle[key][f] != v:
                ok = False
                mismatch.append(f"{key}.{f} oracle={oracle[key][f]} observed={v}")
        missing = [f for f in oracle[key] if f not in fields]
        if missing:
            ok = False
            mismatch.append(f"{key} missing fields: {','.join(missing)}")
        if ok:
            matched[key] = fields
    for key in REQUIRED_ROWS:
        if key not in observed:
            mismatch.append("missing required observed row: " + key)
    for key in oracle:
        if key not in observed:
            model_only.append(key)
    ok = not mismatch and not observed_only
    return {
        "ok": ok,
        "matched": matched,
        "mismatch": mismatch,
        "model_only": model_only,
        "observed_only": observed_only,
    }


def control(matched_rows, oracle_rows):
    """Perturbation controls. Every control MUST be rejected (flip PASS->FAIL)."""
    results = []
    base = compare(matched_rows, oracle_rows)
    results.append(("baseline_ok", base["ok"]))

    partial = {k: v for k, v in matched_rows.items() if k != next(iter(matched_rows), None)}
    results.append(("missing_row", not compare(partial, oracle_rows)["ok"]))

    extra = dict(matched_rows)
    extra["aa0531-EXTRA"] = {"x": "y"}
    results.append(("extra_row", not compare(extra, oracle_rows)["ok"]))

    text = "\n".join(
        "%s|%s|%s" % (ROW_PREFIX, k, "|".join(f"{a}={b}" for a, b in v.items()))
        for k, v in matched_rows.items()
    )
    dup_text = text + "\n" + (text.split("\n")[0] if text else "")
    _, malformed = parse(dup_text, ROW_PREFIX)
    results.append(("duplicate_row", any("duplicate row key" in m for m in malformed)))

    _, malformed2 = parse("\n".join([text, ROW_PREFIX + "|broken|nofield"]), ROW_PREFIX)
    results.append(("malformed_row", len(malformed2) > 0))

    if matched_rows:
        k0 = next(iter(matched_rows))
        bad = json.loads(json.dumps(matched_rows))
        f0 = next(iter(bad[k0]))
        bad[k0][f0] = "__WRONG__"
        results.append(("mismatched_value", not compare(bad, oracle_rows)["ok"]))

    bad_c = json.loads(json.dumps(matched_rows))
    if "v1-dir" in bad_c:
        bad_c["v1-dir"]["complete"] = "false"
    results.append(("changed_completeness", not compare(bad_c, oracle_rows)["ok"]))

    bad_r = json.loads(json.dumps(matched_rows))
    if "v1-alias" in bad_r:
        bad_r["v1-alias"]["aliasContentDisclosed"] = "true"
    results.append(("changed_root_authority", not compare(bad_r, oracle_rows)["ok"]))

    bad_d = json.loads(json.dumps(matched_rows))
    if "v2-declared-vs-installed" in bad_d:
        bad_d["v2-declared-vs-installed"]["declarationIsArtifactIdentity"] = "true"
    results.append(("changed_dependency_provenance", not compare(bad_d, oracle_rows)["ok"]))

    bad_rd = json.loads(json.dumps(matched_rows))
    if "v4-unsupported" in bad_rd:
        bad_rd["v4-unsupported"]["inferredUnavailable"] = "true"
    results.append(("changed_readiness", not compare(bad_rd, oracle_rows)["ok"]))

    bad_l = json.loads(json.dumps(matched_rows))
    if "v6-lookup-not-readiness" in bad_l:
        bad_l["v6-lookup-not-readiness"]["inferredAvailable"] = "true"
    results.append(("illegal_launch_counter", not compare(bad_l, oracle_rows)["ok"]))

    model_only_keys = [k for k in MODEL_ONLY_KEYS if k in oracle_rows]
    if model_only_keys:
        promoted = dict(matched_rows)
        promoted[model_only_keys[0]] = dict(oracle_rows[model_only_keys[0]])
        results.append(("model_only_promoted", not compare(promoted, oracle_rows)["ok"]))

    bad_ok = json.loads(json.dumps(matched_rows))
    if "v1-custody" in bad_ok:
        bad_ok["v1-custody"]["dirty"] = "true"
    results.append(("fabricated_observation", not compare(bad_ok, oracle_rows)["ok"]))

    return results


def main(argv):
    if not argv:
        print("usage: compare-rows.py [--selftest] <oracle> <observed> [receipt]")
        return 2
    selftest = argv[0] == "--selftest"
    if selftest:
        argv = argv[1:]
    oracle_text = open(argv[0], encoding="utf-8").read()
    observed_text = open(argv[1], encoding="utf-8").read()

    oracle, oracle_malformed = parse(oracle_text, ROW_PREFIX)
    observed, observed_malformed = parse(observed_text, OBS_PREFIX)
    if oracle_malformed or observed_malformed:
        print("MALFORMED_ROWS")
        for m in oracle_malformed + observed_malformed:
            print("  " + m)
        return 1

    result = compare(observed, oracle)

    if selftest:
        controls = control(result["matched"], oracle)
        for name, ok in controls:
            print(("PASS " if ok else "FAIL ") + name)
        all_rejected = all(ok for _, ok in controls)
        print("SELFTEST_ALL_REJECTED=%s" % all_rejected)
        return 0 if all_rejected else 1

    verdict = "CORRESPONDENCE_PASS" if result["ok"] else "CORRESPONDENCE_FAIL"
    receipt = {
        "verdict": verdict,
        "oracle_rows": len(oracle),
        "observed_rows": len(observed),
        "matched_rows": len(result["matched"]),
        "checked_field_count": sum(len(v) for v in result["matched"].values()),
        "model_only_rows": len([k for k in result["model_only"] if k in MODEL_ONLY_KEYS]),
        "model_only_keys": result["model_only"],
        "observed_only_keys": result["observed_only"],
        "mismatch": result["mismatch"],
        "oracle_sha256": hashlib.sha256(oracle_text.encode("utf-8")).hexdigest(),
        "observed_sha256": hashlib.sha256(observed_text.encode("utf-8")).hexdigest(),
        "required_rows": list(REQUIRED_ROWS),
    }
    print("%s oracle_rows=%d observed_rows=%d matched_rows=%d model_only_rows=%d mismatch=%d"
          % (verdict, receipt["oracle_rows"], receipt["observed_rows"],
             receipt["matched_rows"], receipt["model_only_rows"], len(result["mismatch"])))
    for m in result["mismatch"]:
        print("  MISMATCH " + m)
    for k in result["observed_only"]:
        print("  OBSERVED_ONLY " + k)
    if len(argv) > 2:
        with open(argv[2], "w", encoding="utf-8") as handle:
            json.dump(receipt, handle, indent=2)
            handle.write("\n")
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
