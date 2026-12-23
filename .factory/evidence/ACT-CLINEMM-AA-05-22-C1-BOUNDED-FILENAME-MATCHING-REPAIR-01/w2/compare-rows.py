#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-22-C1 W2 — EXECUTED FORMAL CORRESPONDENCE COMPARATOR.

Compares the COMPILED oracle rows produced by
`tools/formal-verification/verification/aa0522c1.correspondence-harness.dfy`
(pinned Dafny backend, compiled + executed with --target:py) against the
INDEPENDENT production observations emitted by the real-seam witness
(`apps/vscode/src/sdk/aa0522c1.bounded-filename-matching.witness.test.ts`,
AA0522C1_OUT). MODEL-ONLY witnesses are reported separately and are NEVER
counted as production matches.

A malformed row (a report line that does not parse into key + field=value
pairs) is a VISIBLE FAILURE, never a silently skipped line.

Usage:
  compare-rows.py <oracle-rows.txt> <observed-rows.txt> [receipt.json]
  compare-rows.py --selftest <oracle-rows.txt> <observed-rows.txt>
"""
import hashlib
import json
import sys

ROW_PREFIX = "AA0522C1_ROW|"
WITNESS_PREFIX = "AA0522C1_MODEL_ONLY|"
OBS_PREFIX = "AA0522C1_OBS|"


class Malformed(Exception):
    pass


def parse_line(line, prefix):
    parts = line.split("|")
    if parts[0] != prefix.rstrip("|"):
        raise Malformed("bad prefix: " + line)
    key = parts[1]
    fields = {}
    for kv in parts[2:]:
        if "=" not in kv:
            raise Malformed("field without '=' in row " + key + ": " + kv)
        k, v = kv.split("=", 1)
        if k in fields:
            raise Malformed("duplicate field " + k + " in row " + key)
        fields[k] = v
    return key, fields


def parse(text, row_prefix, witness_prefix):
    rows, witnesses, malformed = [], [], []
    for raw in text.split("\n"):
        line = raw.strip()
        if not line:
            continue
        try:
            if line.startswith(row_prefix):
                rows.append(parse_line(line, row_prefix))
            elif witness_prefix and line.startswith(witness_prefix):
                witnesses.append(parse_line(line, witness_prefix))
            else:
                malformed.append("line outside any known prefix: " + line)
        except Malformed as exc:
            malformed.append(str(exc))
    return rows, witnesses, malformed


def compare(oracle_rows, obs_rows):
    """Return (healthy_rows, problems). problems is a list of strings."""
    problems = []
    oracle = {}
    for key, fields in oracle_rows:
        if key in oracle:
            problems.append("duplicate oracle row: " + key)
        oracle[key] = fields
    observed = {}
    for key, fields in obs_rows:
        if key in observed:
            problems.append("duplicate observed row: " + key)
        observed[key] = fields
    for key in oracle:
        if key not in observed:
            problems.append("MISSING observed row: " + key)
    for key in observed:
        if key not in oracle:
            problems.append("EXTRA observed row: " + key)
    matched = []
    for key in oracle:
        if key not in observed:
            continue
        o, a = oracle[key], observed[key]
        if set(o) != set(a):
            problems.append(
                "FIELD-SET mismatch in row %s: oracle=%s observed=%s" % (key, sorted(o), sorted(a))
            )
            continue
        bad = [f for f in o if o[f] != a[f]]
        if bad:
            problems.append(
                "VALUE mismatch in row %s: %s"
                % (key, ", ".join("%s oracle=%s observed=%s" % (f, o[f], a[f]) for f in bad))
            )
            continue
        matched.append(key)
    return matched, problems


def sha(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()

def main(argv):
    selftest = False
    if argv and argv[0] == "--selftest":
        selftest = True
        argv = argv[1:]
    if len(argv) < 2:
        print("usage: compare-rows.py [--selftest] <oracle> <observed> [receipt.json]")
        return 2
    oracle_text = open(argv[0], "r", encoding="utf-8").read()
    observed_text = open(argv[1], "r", encoding="utf-8").read()
    receipt_path = argv[2] if len(argv) > 2 else None

    oracle_rows, oracle_witnesses, oracle_malformed = parse(oracle_text, ROW_PREFIX, WITNESS_PREFIX)
    obs_rows, _, obs_malformed = parse(observed_text, OBS_PREFIX, None)

    matched, problems = compare(oracle_rows, obs_rows)
    problems = oracle_malformed + obs_malformed + problems

    selftest_results = {}
    if selftest:
        def run_variant(mutated_text, label):
            mrows, _, mmal = parse(mutated_text, OBS_PREFIX, None)
            m, p = compare(oracle_rows, mrows)
            ok = (len(p) > 0) or (len(mmal) > 0)
            selftest_results[label] = {"rejected": ok, "problems": (p + mmal)[:3]}
            return ok

        selftest_results["all_rejected"] = True
        lines = [line for line in observed_text.split("\n") if line.strip()]
        # 1. missing row
        selftest_results["all_rejected"] &= run_variant("\n".join(lines[1:]) + "\n", "missing_row")
        # 2. extra row
        selftest_results["all_rejected"] &= run_variant(
            observed_text + "AA0522C1_OBS|p99-extra|status=complete\n", "extra_row"
        )
        # 3. duplicate row
        selftest_results["all_rejected"] &= run_variant(observed_text + lines[0] + "\n", "duplicate_row")
        # 4. value mismatch
        mutated = observed_text.replace(
            "p02-vitest-ts|status=complete|count=2", "p02-vitest-ts|status=complete|count=3"
        )
        selftest_results["all_rejected"] &= run_variant(mutated, "value_mismatch")
        # 5. false material completion (a truncated result recorded complete)
        mutated = observed_text.replace(
            "p01-truncated-ci|status=truncated|returned=2|matchedLowerBound=3|declaredTotal=5|complete=false",
            "p01-truncated-ci|status=truncated|returned=2|matchedLowerBound=3|declaredTotal=5|complete=true",
        )
        selftest_results["all_rejected"] &= run_variant(mutated, "false_material_completion")
        # 6. authority loss (revoked refusal recorded allowed)
        mutated = observed_text.replace(
            "controls-authority|revoked=refused", "controls-authority|revoked=allowed"
        )
        selftest_results["all_rejected"] &= run_variant(mutated, "authority_loss")
        # 7. false exact count (truncated lower bound inflated to declared total)
        mutated = observed_text.replace("matchedLowerBound=3", "matchedLowerBound=5")
        selftest_results["all_rejected"] &= run_variant(mutated, "false_exact_count")
        # 8. group collapse (.ts and .mts groups merged into one)
        mutated = observed_text.replace(
            "p02-vitest-ts|status=complete|count=2|order=vitest.cloud.config.ts,vitest.config.ts",
            "p02-vitest-ts|status=complete|count=3|order=vitest.cloud.config.ts,vitest.config.ts,vitest.e2e.config.mts",
        )
        selftest_results["all_rejected"] &= run_variant(mutated, "group_collapse")
        # 9. malformed row (no '=')
        selftest_results["all_rejected"] &= run_variant(
            observed_text + "AA0522C1_OBS|p98-malformed|novalue\n", "malformed_row"
        )

    verdict = "CORRESPONDENCE_PASS" if (not problems and len(matched) == len(oracle_rows)) else "CORRESPONDENCE_FAIL"
    receipt = {
        "act_id": "ACT-CLINEMM-AA-05-22-C1-BOUNDED-FILENAME-MATCHING-REPAIR-01",
        "verdict": verdict,
        "oracle_rows": len(oracle_rows),
        "observed_rows": len(obs_rows),
        "matched_rows": len(matched),
        "matched_keys": matched,
        "problems": problems,
        "model_only_witness_rows": len(oracle_witnesses),
        "model_only_keys": [k for k, _ in oracle_witnesses],
        "model_only_counted_as_production": False,
        "oracle_sha256": sha(oracle_text),
        "observed_sha256": sha(observed_text),
    }
    if selftest:
        receipt["sensitivity"] = selftest_results
    if receipt_path:
        open(receipt_path, "w", encoding="utf-8").write(json.dumps(receipt, indent=2, sort_keys=True) + "\n")
    print(verdict)
    print(
        "oracle_rows=%d observed_rows=%d matched=%d problems=%d"
        % (len(oracle_rows), len(obs_rows), len(matched), len(problems))
    )
    for p in problems:
        print("PROBLEM: " + p)
    if selftest:
        print("SELFTEST_ALL_REJECTED=" + str(selftest_results.get("all_rejected")))
        for k, v in selftest_results.items():
            if k == "all_rejected":
                continue
            print("SELFTEST %s rejected=%s %s" % (k, v["rejected"], "; ".join(v["problems"])))
    return 0 if verdict == "CORRESPONDENCE_PASS" else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

