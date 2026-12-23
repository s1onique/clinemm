#!/usr/bin/env python3
"""ACT-CLINEMM-SDT-02-C1 W2 — EXECUTED FORMAL CORRESPONDENCE COMPARATOR.

Compares the COMPILED Dafny oracle rows (sdt02c1.correspondence-harness.dfy,
run with `dafny run --target:py`) against the INDEPENDENT production
observations emitted by the REAL decision code in
apps/vscode/src/sdk/revision-conditional-editor-mutation.ts
(observed-rows-emitter.ts -> SDT02C1_OBS rows).
"""
import hashlib
import json
import sys

ROW_PREFIX = "SDT02C1_ROW|"
OBS_PREFIX = "SDT02C1_OBS|"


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


def parse(text, prefix):
    rows, malformed = [], []
    for raw in text.split("\n"):
        line = raw.strip()
        if not line:
            continue
        try:
            if line.startswith(prefix):
                rows.append(parse_line(line, prefix))
            else:
                malformed.append("line outside known prefix: " + line)
        except Malformed as exc:
            malformed.append(str(exc))
    return rows, malformed


def compare(oracle_rows, obs_rows):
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
                "FIELD-SET mismatch in row %s: oracle=%s observed=%s"
                % (key, sorted(o), sorted(a))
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

    oracle_rows, oracle_malformed = parse(oracle_text, ROW_PREFIX)
    obs_rows, obs_malformed = parse(observed_text, OBS_PREFIX)
    matched, problems = compare(oracle_rows, obs_rows)
    problems = oracle_malformed + obs_malformed + problems

    selftest_results = {}
    if selftest:

        def run_variant(mutated_text, label):
            mrows, mmal = parse(mutated_text, OBS_PREFIX)
            m, p = compare(oracle_rows, mrows)
            ok = (len(p) > 0) or (len(mmal) > 0)
            selftest_results[label] = {"rejected": ok, "problems": (p + mmal)[:3]}
            return ok

        selftest_results["all_rejected"] = True
        lines = [line for line in observed_text.split("\n") if line.strip()]
        selftest_results["all_rejected"] &= run_variant("\n".join(lines[1:]) + "\n", "missing_row")
        selftest_results["all_rejected"] &= run_variant(
            observed_text + "SDT02C1_OBS|adm:999|admitted=true|refusal=none\n", "extra_row"
        )
        selftest_results["all_rejected"] &= run_variant(observed_text + lines[0] + "\n", "duplicate_row")
        mutated = observed_text.replace(
            "SDT02C1_OBS|adm:030|admitted=true|refusal=none",
            "SDT02C1_OBS|adm:030|admitted=false|refusal=stale_revision",
        )
        selftest_results["all_rejected"] &= run_variant(mutated, "admission_mismatch")
        mutated = observed_text.replace(
            "SDT02C1_OBS|cls:028|outcome=committed",
            "SDT02C1_OBS|cls:028|outcome=no_op",
        )
        selftest_results["all_rejected"] &= run_variant(mutated, "outcome_mismatch")
        mutated = observed_text.replace(
            "SDT02C1_OBS|cls:017|outcome=rejected_stale",
            "SDT02C1_OBS|cls:017|outcome=indeterminate",
        )
        selftest_results["all_rejected"] &= run_variant(mutated, "stale_vs_indeterminate_mismatch")
        selftest_results["all_rejected"] &= run_variant(
            observed_text + "SDT02C1_OBS|cls:999|novalue\n", "malformed_row"
        )

    verdict = "CORRESPONDENCE_PASS" if (not problems and len(matched) == len(oracle_rows)) else "CORRESPONDENCE_FAIL"
    receipt = {
        "act_id": "ACT-CLINEMM-SDT-02-C1-REVISION-CONDITIONAL-EDITOR-MUTATION-AUTHORITY-01",
        "verdict": verdict,
        "oracle_rows": len(oracle_rows),
        "observed_rows": len(obs_rows),
        "matched_rows": len(matched),
        "problems": problems,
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
