#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-32 W3 -- EXECUTED FORMAL CORRESPONDENCE COMPARATOR.

Compares the COMPILED oracle rows from `aa0532.correspondence-harness.dfy`
(`dafny run --target:py`) against the INDEPENDENT real-seam observations emitted
by `apps/vscode/src/sdk/aa0532.execution-context-and-exact-output-retention.witness.test.ts`
(AA0532_OBS). MODEL_ONLY rows are reported separately and never satisfy a
mandatory row. A malformed row is a VISIBLE failure.

Usage: compare-rows.py <oracle> <observed> [receipt.json]
       compare-rows.py --selftest <oracle> <observed>
"""
import hashlib
import json
import sys

ROW_PREFIX = "AA0532_ROW"
OBS_PREFIX = "AA0532_OBS"

REQUIRED_ROWS = (
    "w1a-lookup-not-readiness",
    "w1b-context-bound",
    "w1c-label-only-mismatch",
    "w1d-throwing-resolver",
    "w1e-owner-replaced",
    "w1f-authority-conserved",
    "w2a-observational-read",
    "w2b-stream-separation",
    "w2c-exact-byte-identity",
    "w2d-authorized-export",
    "w2e-mutation-authority",
    "w2f-snapshot-identity",
)

MODEL_ONLY_KEYS = (
    "m-label-only-not-context",
    "m-support-not-counted",
    "m-read-not-write",
    "m-attempt-not-start",
    "m-count-not-content",
    "m-readiness-not-admission",
    "m-snapshot-not-complete",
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
            raise Malformed("field without = in row " + key + ": " + kv)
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
                mismatch.append("%s.%s unexpected field" % (key, f))
            elif oracle[key][f] != v:
                ok = False
                mismatch.append("%s.%s oracle=%s observed=%s" % (key, f, oracle[key][f], v))
        missing = [f for f in oracle[key] if f not in fields]
        if missing:
            ok = False
            mismatch.append("%s missing fields: %s" % (key, ",".join(missing)))
        if ok:
            matched[key] = fields
    for key in REQUIRED_ROWS:
        if key not in observed:
            mismatch.append("missing required observed row: " + key)
    for key in oracle:
        if key not in observed:
            model_only.append(key)
    ok = not mismatch and not observed_only
    return {"ok": ok, "matched": matched, "mismatch": mismatch,
            "model_only": model_only, "observed_only": observed_only}


def control(matched_rows, oracle_rows):
    results = []
    base = compare(matched_rows, oracle_rows)
    results.append(("baseline_ok", base["ok"]))
    first = next(iter(matched_rows), None)
    partial = {k: v for k, v in matched_rows.items() if k != first}
    results.append(("missing_row", not compare(partial, oracle_rows)["ok"]))
    extra = dict(matched_rows)
    extra["aa0532-EXTRA"] = {"x": "y"}
    results.append(("extra_row", not compare(extra, oracle_rows)["ok"]))
    text = "\n".join(
        "%s|%s|%s" % (ROW_PREFIX, k, "|".join("%s=%s" % (a, b) for a, b in v.items()))
        for k, v in matched_rows.items()
    )
    dup_text = text + "\n" + (text.split("\n")[0] if text else "")
    _, malformed = parse(dup_text, ROW_PREFIX)
    results.append(("duplicate_row", any("duplicate row key" in m for m in malformed)))
    _, malformed2 = parse("\n".join([text, ROW_PREFIX + "|broken|nofield"]), ROW_PREFIX)
    results.append(("malformed_row", len(malformed2) > 0))
    if first is not None:
        k0 = first
        bad = json.loads(json.dumps(matched_rows))
        f0 = next(iter(bad[k0]))
        bad[k0][f0] = "__WRONG__"
        results.append(("mismatched_value", not compare(bad, oracle_rows)["ok"]))
    bad_c = json.loads(json.dumps(matched_rows))
    if "w1c-label-only-mismatch" in bad_c:
        bad_c["w1c-label-only-mismatch"]["readiness"] = "KNOWN_AVAILABLE"
    results.append(("label_only_as_readiness", not compare(bad_c, oracle_rows)["ok"]))
    bad_s = json.loads(json.dumps(matched_rows))
    if "w2c-exact-byte-identity" in bad_s:
        bad_s["w2c-exact-byte-identity"]["overrunExact"] = "true"
    results.append(("truncation_as_complete", not compare(bad_s, oracle_rows)["ok"]))
    bad_r = json.loads(json.dumps(matched_rows))
    if "w1f-authority-conserved" in bad_r:
        bad_r["w1f-authority-conserved"]["otherToolStatus"] = "KNOWN_AVAILABLE"
    results.append(("readiness_as_admission", not compare(bad_r, oracle_rows)["ok"]))
    bad_x = json.loads(json.dumps(matched_rows))
    if "w2d-authorized-export" in bad_x:
        bad_x["w2d-authorized-export"]["exportAvailable"] = "true"
    results.append(("fabricated_export", not compare(bad_x, oracle_rows)["ok"]))
    model_only_keys = [k for k in MODEL_ONLY_KEYS if k in oracle_rows]
    if model_only_keys:
        promoted = dict(matched_rows)
        promoted[model_only_keys[0]] = dict(oracle_rows[model_only_keys[0]])
        results.append(("model_only_promoted", not compare(promoted, oracle_rows)["ok"]))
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
    oracle, om = parse(oracle_text, ROW_PREFIX)
    observed, obm = parse(observed_text, OBS_PREFIX)
    if om or obm:
        print("MALFORMED_ROWS")
        for m in om + obm:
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
