#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-27-C1 W3 -- EXECUTED FORMAL CORRESPONDENCE COMPARATOR.

Compares the COMPILED oracle rows produced by
`tools/formal-verification/verification/aa0527c1.correspondence-harness.dfy`
(pinned Dafny backend, `dafny run --target:py`) against the INDEPENDENT
production observations emitted by the real-seam witness
(`apps/vscode/src/sdk/aa0527c1.nix-toolchain-verification.witness.test.ts`,
`AA0527C1_OBS`).

MODEL_ONLY rows (present in the oracle, never observed in production) are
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

ROW_PREFIX = "AA0527C1_ROW"
OBS_PREFIX = "AA0527C1_OBS"

# The frozen REQUIRED observation roster, fixed BEFORE any comparison. Every
# N1..N5 sub-case must have a real production-observed row. A required row
# absent from the observation is a MISSING-ROW FAILURE and can never silently
# degrade into a MODEL_ONLY row.
REQUIRED_ROWS = (
    "n1-catalog",
    "n1-forged-grant",
    "n1-subset-grant",
    "n1-unknown-refused",
    "n1-untrusted",
    "n2-positive",
    "n3-abort-dispose",
    "n3-malformed",
    "n3-negative-resolution",
    "n3-nonzero-wrongbrand",
    "n3-timeout",
    "n4-missing-unknown",
    "n4-prior-no-promotion",
    "n4-revoked",
    "n4-wrong-context",
    "n5-conservation",
    "n5-four-regress",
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
    extra["c1-EXTRA"] = {"x": "y"}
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

    # mismatched value (generic)
    if matched_rows:
        k0 = next(iter(matched_rows))
        bad = json.loads(json.dumps(matched_rows))
        f0 = next(iter(bad[k0]))
        bad[k0][f0] = "__WRONG__"
        results.append(("mismatched_value", not compare(bad, oracle_rows)["ok"]))

    # OLD GRANT STARTS NIX: a pre-extension subset grant must never launch Nix.
    bad_sub = json.loads(json.dumps(matched_rows))
    if "n1-subset-grant" in bad_sub:
        bad_sub["n1-subset-grant"]["nixLaunched"] = "true"
    results.append(("old_grant_starts_nix", not compare(bad_sub, oracle_rows)["ok"]))

    # WRONG ARGV: Nix must run exactly ['--version'], never anything else.
    bad_argv = json.loads(json.dumps(matched_rows))
    if "n1-catalog" in bad_argv:
        bad_argv["n1-catalog"]["nixArgv"] = "--version --extra"
    results.append(("wrong_argv", not compare(bad_argv, oracle_rows)["ok"]))

    # FALSE RECORDED: failed/inconclusive must never record a readiness claim.
    bad_rec = json.loads(json.dumps(matched_rows))
    if "n3-timeout" in bad_rec:
        bad_rec["n3-timeout"]["recorded"] = "true"
    results.append(("false_recorded_on_inconclusive", not compare(bad_rec, oracle_rows)["ok"]))

    # FALSE POSITIVE (status): exit-only/wrong brand must not become VERIFIED.
    bad_pos = json.loads(json.dumps(matched_rows))
    if "n3-nonzero-wrongbrand" in bad_pos:
        bad_pos["n3-nonzero-wrongbrand"]["wrongBrandOutcome"] = "VERIFIED_AVAILABLE"
    results.append(("false_positive_status", not compare(bad_pos, oracle_rows)["ok"]))

    # FALSE NEGATIVE (status): genuine resolution negative must stay OBSERVED_UNAVAILABLE.
    bad_neg = json.loads(json.dumps(matched_rows))
    if "n3-negative-resolution" in bad_neg:
        bad_neg["n3-negative-resolution"]["outcome"] = "VERIFICATION_FAILED"
    results.append(("false_negative_status", not compare(bad_neg, oracle_rows)["ok"]))

    # PRODUCER-CONSUMER MISMATCH.
    bad_pc = json.loads(json.dumps(matched_rows))
    if "n2-positive" in bad_pc:
        bad_pc["n2-positive"]["consumerVerdict"] = "UNKNOWN"
    results.append(("producer_consumer_mismatch", not compare(bad_pc, oracle_rows)["ok"]))

    # WRONG CONTEXT/AGE.
    bad_ctx = json.loads(json.dumps(matched_rows))
    if "n4-wrong-context" in bad_ctx:
        bad_ctx["n4-wrong-context"]["wrongEnv"] = "TRUSTED_OBSERVATION_OBSERVED_AVAILABLE"
    results.append(("wrong_context_age", not compare(bad_ctx, oracle_rows)["ok"]))

    # MISTAKEN OLD-OBSERVATION PROMOTION.
    bad_promo = json.loads(json.dumps(matched_rows))
    if "n4-prior-no-promotion" in bad_promo:
        bad_promo["n4-prior-no-promotion"]["launchesAfterRead"] = "2"
    results.append(("mistaken_observation_promotion", not compare(bad_promo, oracle_rows)["ok"]))

    # FALSE TEST/DEVSHELL COMPLETION.
    bad_test = json.loads(json.dumps(matched_rows))
    if "n5-conservation" in bad_test:
        bad_test["n5-conservation"]["readinessNotTest"] = "false"
    results.append(("false_test_devshell_completion", not compare(bad_test, oracle_rows)["ok"]))

    # FABRICATED MODEL-TO-PRODUCTION CORRESPONDENCE.
    fabricated = {k: v for k, v in matched_rows.items() if k != "n2-positive"}
    res_fab = compare(fabricated, oracle_rows)
    results.append((
        "fabricated_correspondence",
        ("missing required observed row: n2-positive" in res_fab["mismatch"])
        and ("n2-positive" in res_fab["model_only"]),
    ))

    # (A) Flip ONLY Nix readiness, holding invocation facts/counters unchanged.
    bad_flip_ready = json.loads(json.dumps(matched_rows))
    if "n3-negative-resolution" in bad_flip_ready:
        bad_flip_ready["n3-negative-resolution"]["consumerVerdict"] = "KNOWN_AVAILABLE"
    results.append(("flip_only_nix_readiness_facts_unchanged",
                    not compare(bad_flip_ready, oracle_rows)["ok"]))

    # (B) Flip ONLY recorded status, holding producer outcome unchanged.
    bad_flip_rec = json.loads(json.dumps(matched_rows))
    if "n3-negative-resolution" in bad_flip_rec:
        bad_flip_rec["n3-negative-resolution"]["recorded"] = "false"
    results.append(("flip_only_recorded_status_outcome_unchanged",
                    not compare(bad_flip_rec, oracle_rows)["ok"]))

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
