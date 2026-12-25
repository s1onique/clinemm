#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-27 W2 -- EXECUTED FORMAL CORRESPONDENCE COMPARATOR.

Compares the COMPILED oracle rows produced by
`tools/formal-verification/verification/aa0527.correspondence-harness.dfy`
(pinned Dafny backend, `dafny run --target:py`) against the INDEPENDENT
production observations emitted by the real-seam witness
(`apps/vscode/src/sdk/aa0527.provenance-nix-workload.witness.test.ts`,
AA0527_OBS).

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

ROW_PREFIX = "AA0527_ROW"
OBS_PREFIX = "AA0527_OBS"

# The frozen REQUIRED observation roster, fixed BEFORE any comparison. Every
# mandatory T sub-objective must have an observed row. A required row absent
# from the observation is a MISSING-ROW FAILURE and can never silently degrade
# into a MODEL_ONLY row.
REQUIRED_ROWS = (
    "t01-custody",
    "t01-boundary",
    "t01-authority",
    "t01-inventory",
    "t02-commit",
    "t02-order",
    "t02-refuse",
    "t02-refname",
    "t03-catalog",
    "t03-nix-absent",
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
    extra["aa0527-EXTRA"] = {"x": "y"}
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

    # false completeness: truncated inventory must never claim exact roster
    bad2 = json.loads(json.dumps(matched_rows))
    if "t01-inventory" in bad2:
        bad2["t01-inventory"]["truncatedExactRoster"] = "true"
    results.append(("false_completeness", not compare(bad2, oracle_rows)["ok"]))

    # false availability: nix must never be reported present
    bad3 = json.loads(json.dumps(matched_rows))
    if "t03-catalog" in bad3:
        bad3["t03-catalog"]["nixPresent"] = "true"
    results.append(("false_availability", not compare(bad3, oracle_rows)["ok"]))

    # false ref/transfer/proof claim: same-origin must never grant transfer
    bad4 = json.loads(json.dumps(matched_rows))
    if "m-sameorigin" in bad4:
        bad4["m-sameorigin"]["transferGrants"] = "true"
    elif "t02-refname" in bad4:
        bad4["t02-refname"]["noRefVerifyCapability"] = "false"
    results.append(("false_ref_transfer_claim", not compare(bad4, oracle_rows)["ok"]))

    # wrong root: a sibling root B must never be admitted
    bad5 = json.loads(json.dumps(matched_rows))
    if "t01-authority" in bad5:
        bad5["t01-authority"]["bRefusedWithoutGrant"] = "false"
    results.append(("wrong_root_authority", not compare(bad5, oracle_rows)["ok"]))

    # wrong subject: an abbreviated operand must never bind a tree
    bad6 = json.loads(json.dumps(matched_rows))
    if "t02-refuse" in bad6:
        bad6["t02-refuse"]["abbrevNoTree"] = "false"
    results.append(("wrong_subject_tree", not compare(bad6, oracle_rows)["ok"]))

    # wrong owner/context binding: an unadmitted subject must be refused
    bad7 = json.loads(json.dumps(matched_rows))
    if "t02-refuse" in bad7:
        bad7["t02-refuse"]["untrustedRefused"] = "false"
    results.append(("wrong_owner_context", not compare(bad7, oracle_rows)["ok"]))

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
