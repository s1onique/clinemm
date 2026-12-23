#!/usr/bin/env python3
"""ACT-CLINEMM-SDT-02-C1-C1 W3 — EXECUTED FORMAL CORRESPONDENCE COMPARATOR.

Compares the COMPILED successor Dafny oracle rows
(sdt02c1c1.correspondence-harness.dfy, run with `dafny run --target:py`)
against INDEPENDENT production observations emitted by the REAL code in
apps/vscode/src/sdk/revision-conditional-editor-mutation.ts
(SDT02C1_OBS / SDT02C1C1_OBS / SDT02C1C1_LIFE).

Also reports the C1 historical 98-row LINEAGE: the 34 admission/refusal rows are
RETAINED unchanged and must equal the historical C1 oracle rows; the 64-row C1
effect block is SUPERSEDED by the successor correction (C1 `EffObs` conflated
acknowledgement-time readback with the receiving-side guard), never silently
deleted.
"""
import hashlib
import json
import sys

ROW_PREFIXES = ("SDT02C1_ROW|", "SDT02C1C1_ROW|", "SDT02C1C1_LIFE|")
OBS_PREFIXES = ("SDT02C1_OBS|", "SDT02C1C1_OBS|", "SDT02C1C1_LIFE|")


def normalise(line):
    return line.replace("SDT02C1C1_OBS|", "SDT02C1C1_ROW|").replace("SDT02C1_OBS|", "SDT02C1_ROW|")


def row_key(line):
    parts = normalise(line).split("|")
    if parts[0] == "SDT02C1C1_LIFE":
        return "LIFE:" + parts[1]
    return parts[1]


def parse(text, prefixes):
    rows, malformed = [], []
    for raw in text.split("\n"):
        line = raw.strip()
        if not line:
            continue
        # Verifier/tool log lines carry no row payload; only row-shaped lines
        # (containing the pipe separator) are parsed as rows.
        if "|" not in line:
            continue
        if not line.startswith(prefixes):
            malformed.append("line outside known prefixes: " + line[:80])
            continue
        parts = normalise(line).split("|")
        if len(parts) < 3:
            malformed.append("short row: " + line[:80])
            continue
        fields, bad = {}, False
        for kv in parts[2:]:
            if "=" not in kv:
                malformed.append("field without '=' in " + line[:80])
                bad = True
                break
            k, v = kv.split("=", 1)
            if k in fields:
                malformed.append("duplicate field " + k + " in " + line[:80])
                bad = True
                break
            fields[k] = v
        if not bad:
            rows.append((row_key(line), fields))
    return rows, malformed


def compare(oracle_rows, obs_rows):
    problems = []
    oracle, observed = {}, {}
    for key, fields in oracle_rows:
        if key in oracle:
            problems.append("duplicate oracle row: " + key)
        oracle[key] = fields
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
            problems.append("FIELD-SET mismatch in %s: oracle=%s observed=%s" % (key, sorted(o), sorted(a)))
            continue
        bad = [f for f in o if o[f] != a[f]]
        if bad:
            problems.append(
                "VALUE mismatch in %s: %s"
                % (key, ", ".join("%s oracle=%s observed=%s" % (f, o[f], a[f]) for f in bad))
            )
            continue
        matched.append(key)
    return matched, problems


def sha(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def lineage(c1_oracle_text, successor_oracle_text):
    """Explicit C1 98-row lineage: retained rows vs successor-corrected rows."""
    c1_rows, _ = parse(c1_oracle_text, ("SDT02C1_ROW|",))
    succ_rows, _ = parse(successor_oracle_text, ROW_PREFIXES)
    c1_map, succ_map = dict(c1_rows), dict(succ_rows)
    retained, corrected = [], []
    for key, fields in c1_map.items():
        if key in succ_map and succ_map[key] == fields:
            retained.append(key)
        else:
            corrected.append(key)
    return {
        "c1_historical_rows": len(c1_map),
        "retained_unchanged_rows": len(retained),
        "retained_keys": sorted(retained),
        "superseded_by_successor_rows": len(corrected),
        "superseded_keys_sample": sorted(corrected)[:5],
        "successor_rows_total": len(succ_map),
    }


def main(argv):
    selftest = False
    if argv and argv[0] == "--selftest":
        selftest = True
        argv = argv[1:]
    if len(argv) < 2:
        print("usage: compare-rows.py [--selftest] <oracle> <observed> [receipt.json] [c1-oracle]")
        return 2
    oracle_text = open(argv[0], "r", encoding="utf-8").read()
    observed_text = open(argv[1], "r", encoding="utf-8").read()
    receipt_path = argv[2] if len(argv) > 2 and argv[2] != "-" else None
    c1_oracle_path = argv[3] if len(argv) > 3 else None

    oracle_rows, oracle_malformed = parse(oracle_text, ROW_PREFIXES)
    obs_rows, obs_malformed = parse(observed_text, OBS_PREFIXES)
    matched, problems = compare(oracle_rows, obs_rows)
    problems = oracle_malformed + obs_malformed + problems

    selftest_results = {}
    if selftest:
        lines = [line for line in observed_text.split("\n") if line.strip()]

        def run_variant(mutated_text, label):
            mrows, mmal = parse(mutated_text, OBS_PREFIXES)
            _, p = compare(oracle_rows, mrows)
            ok = (len(p) > 0) or (len(mmal) > 0)
            selftest_results[label] = {"rejected": ok, "problems": (p + mmal)[:3]}
            return ok

        selftest_results["all_rejected"] = True
        selftest_results["all_rejected"] &= run_variant("\n".join(lines[1:]) + "\n", "missing_row")
        selftest_results["all_rejected"] &= run_variant(
            observed_text + "SDT02C1C1_LIFE|extra|outcome=committed|dispatches=01|committed=true\n", "extra_row"
        )
        selftest_results["all_rejected"] &= run_variant(observed_text + lines[0] + "\n", "duplicate_row")
        selftest_results["all_rejected"] &= run_variant(
            observed_text.replace(
                "SDT02C1_OBS|adm:030|admitted=true|refusal=none",
                "SDT02C1_OBS|adm:030|admitted=false|refusal=stale_revision",
            ),
            "admission_mismatch",
        )
        selftest_results["all_rejected"] &= run_variant(
            observed_text.replace(
                "SDT02C1C1_LIFE|stale-at-host|outcome=rejected_stale|dispatches=01|committed=false",
                "SDT02C1C1_LIFE|stale-at-host|outcome=rejected_unknown|dispatches=01|committed=false",
            ),
            "guard_cause_mismatch",
        )
        selftest_results["all_rejected"] &= run_variant(
            observed_text.replace(
                "SDT02C1C1_LIFE|duplicate-in-flight|outcome=committed|dispatches=01|committed=true",
                "SDT02C1C1_LIFE|duplicate-in-flight|outcome=committed|dispatches=02|committed=true",
            ),
            "dispatch_cardinality_mismatch",
        )
        selftest_results["all_rejected"] &= run_variant(
            observed_text.replace(
                "SDT02C1C1_LIFE|duplicate-terminal|outcome=committed|dispatches=01|committed=true",
                "SDT02C1C1_LIFE|duplicate-terminal|outcome=committed|dispatches=02|committed=true",
            ),
            "reopened_operation_mismatch",
        )
        selftest_results["all_rejected"] &= run_variant(
            observed_text + "SDT02C1C1_LIFE|malformed|novalue\n", "malformed_row"
        )

    verdict = "CORRESPONDENCE_PASS" if (not problems and len(matched) == len(oracle_rows)) else "CORRESPONDENCE_FAIL"
    receipt = {
        "act_id": "ACT-CLINEMM-SDT-02-C1-C1-CONCRETE-NATIVE-ADAPTER-AND-TEMPORAL-CORRESPONDENCE-CLOSURE-01",
        "verdict": verdict,
        "oracle_rows": len(oracle_rows),
        "observed_rows": len(obs_rows),
        "matched_rows": len(matched),
        "problems": problems[:20],
        "oracle_sha256": sha(oracle_text),
        "observed_sha256": sha(observed_text),
    }
    if c1_oracle_path:
        receipt["c1_98_row_lineage"] = lineage(open(c1_oracle_path, "r", encoding="utf-8").read(), oracle_text)
    if selftest:
        receipt["sensitivity"] = selftest_results
    if receipt_path:
        open(receipt_path, "w", encoding="utf-8").write(json.dumps(receipt, indent=2, sort_keys=True) + "\n")
    print(verdict)
    print(
        "oracle_rows=%d observed_rows=%d matched=%d problems=%d"
        % (len(oracle_rows), len(obs_rows), len(matched), len(problems))
    )
    if c1_oracle_path:
        print("C1_98_ROW_LINEAGE=" + json.dumps(receipt["c1_98_row_lineage"], sort_keys=True))
    for p in problems[:20]:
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
