#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-29 W2 -- EXECUTED FORMAL CORRESPONDENCE COMPARATOR.

Compares the COMPILED oracle rows produced by
`tools/formal-verification/verification/aa0529.correspondence-harness.dfy`
(pinned Dafny backend, `dafny run --target:py`) against the INDEPENDENT
production observations emitted by the real-seam witness
(`apps/vscode/src/sdk/aa0529.session-evidence-publication.witness.test.ts`,
AA0529_OBS).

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

ROW_PREFIX = "AA0529_ROW"
OBS_PREFIX = "AA0529_OBS"

# The frozen REQUIRED observation roster, fixed BEFORE any comparison. Every
# mandatory U sub-objective must have an observed row. A required row absent
# from the observation is a MISSING-ROW FAILURE and can never silently degrade
# into a MODEL_ONLY row.
REQUIRED_ROWS = (
    "u1-corpus",
    "u2-clean",
    "u2-dirty",
    "u2-refused",
    "u2-detached",
    "u3-observation",
    "u4-grant",
    "u4-refuse",
    "u4-lifecycle",
    "u5-nopublisher",
    "u6-readonly",
    "u7-compose",
)

# The frozen MODEL-ONLY roster. These keys are DERIVED BY THE MODEL ONLY and are
# NEVER emitted by the real-seam witness. A model-only key appearing in the
# observed set is a FABRICATED observation and must be rejected: model-only rows
# must never satisfy a mandatory production-key row.
MODEL_ONLY_KEYS = (
    "m-observation-not-write",
    "m-prior-clean-not-current",
    "m-refusal-not-new-destination",
    "m-textual-equality-not-authority",
    "m-sequential-not-atomic",
    "m-no-producer-open",
    "m-failed-write-not-published",
    "m-path-exists-not-receipt",
    "m-fixture-not-approval",
    "m-fixture-not-readiness",
    "m-support-excluded",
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

    # missing row
    partial = {k: v for k, v in matched_rows.items() if k != next(iter(matched_rows), None)}
    results.append(("missing_row", not compare(partial, oracle_rows)["ok"]))

    # extra row
    extra = dict(matched_rows)
    extra["aa0529-EXTRA"] = {"x": "y"}
    results.append(("extra_row", not compare(extra, oracle_rows)["ok"]))

    # duplicate row (parser level)
    text = "\n".join(
        "%s|%s|%s" % (ROW_PREFIX, k, "|".join(f"{a}={b}" for a, b in v.items()))
        for k, v in matched_rows.items()
    )
    dup_text = text + "\n" + (text.split("\n")[0] if text else "")
    _, malformed = parse(dup_text, ROW_PREFIX)
    results.append(("duplicate_row", any("duplicate row key" in m for m in malformed)))

    # malformed row
    _, malformed2 = parse("\n".join([text, ROW_PREFIX + "|broken|nofield"]), ROW_PREFIX)
    results.append(("malformed_row", len(malformed2) > 0))

    # mismatched value
    if matched_rows:
        k0 = next(iter(matched_rows))
        bad = json.loads(json.dumps(matched_rows))
        f0 = next(iter(bad[k0]))
        bad[k0][f0] = "__WRONG__"
        results.append(("mismatched_value", not compare(bad, oracle_rows)["ok"]))

    # false write grant: observation must never admit mutation
    bad1 = json.loads(json.dumps(matched_rows))
    if "u3-observation" in bad1:
        bad1["u3-observation"]["mutationAdmittedByObservation"] = "true"
    results.append(("false_write_grant", not compare(bad1, oracle_rows)["ok"]))

    # wrong owner / identity: a symlink entry must never be admitted
    bad2 = json.loads(json.dumps(matched_rows))
    if "u4-refuse" in bad2:
        bad2["u4-refuse"]["symlinkRefused"] = "false"
    results.append(("wrong_owner_identity", not compare(bad2, oracle_rows)["ok"]))

    # false publication with unchanged output facts (no producer must never mint)
    bad3 = json.loads(json.dumps(matched_rows))
    if "u5-nopublisher" in bad3:
        bad3["u5-nopublisher"]["readViewCannotWrite"] = "false"
    results.append(("false_publication", not compare(bad3, oracle_rows)["ok"]))

    # false clean-after-write: read-only baseline must stay clean
    bad4 = json.loads(json.dumps(matched_rows))
    if "u6-readonly" in bad4:
        bad4["u6-readonly"]["workspaceUnchanged"] = "false"
    results.append(("false_clean_after_write", not compare(bad4, oracle_rows)["ok"]))

    # model-only promoted to observed: a fabricated observed row for a model-only key
    if any(k.startswith("m-") for k in oracle_rows):
        mk = next(k for k in oracle_rows if k.startswith("m-"))
        promoted = dict(matched_rows)
        promoted[mk] = dict(oracle_rows[mk])
        results.append(("model_only_promoted", not compare(promoted, oracle_rows)["ok"]))

    # fabricated historical success: own-mutation flip on a passed observation row
    bad5 = json.loads(json.dumps(matched_rows))
    if "u2-clean" in bad5:
        bad5["u2-clean"]["establishesClean"] = "false"
    results.append(("fabricated_observation", not compare(bad5, oracle_rows)["ok"]))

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
        "model_only_rows": len(result["model_only"]),
        "model_only_keys": result["model_only"],
        "observed_only_keys": result["observed_only"],
        "mismatches": result["mismatch"],
        "oracle_sha256": hashlib.sha256(oracle_text.encode("utf-8")).hexdigest(),
        "observed_sha256": hashlib.sha256(observed_text.encode("utf-8")).hexdigest(),
    }
    print(json.dumps(receipt, indent=1))
    if len(argv) > 2:
        with open(argv[2], "w", encoding="utf-8") as handle:
            json.dump(receipt, handle, indent=1)
            handle.write("\n")
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
