#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-25 W2 — EXECUTED FORMAL CORRESPONDENCE COMPARATOR.

Compares the COMPILED oracle rows produced by
`tools/formal-verification/verification/aa0525.correspondence-harness.dfy`
(pinned Dafny backend, `dafny run --target:py`) against the INDEPENDENT
production observations emitted by the real-seam witness
(`apps/vscode/src/sdk/aa0525.sdt02-recon-workload.witness.test.ts`, AA0525_OUT).

A malformed row (a report line that does not parse into key + field=value
pairs) is a VISIBLE FAILURE, never a silently skipped line.

Usage:
  compare-rows.py <oracle-rows.txt> <observed-rows.txt> [receipt.json]
  compare-rows.py --selftest <oracle-rows.txt> <observed-rows.txt>
"""
import hashlib
import json
import sys

ROW_PREFIX = "AA0525_ROW"
OBS_PREFIX = "AA0525_OBS"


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


def control_false_completion(rows):
    """A refused/unsupported/truncated outcome must never be reported complete."""
    bad = []
    for key, fields in rows.items():
        for field, value in fields.items():
            if value == "complete" and ("efused" in field or "nsupported" in field):
                bad.append(key + "." + field)
    return bad


def control_authority_loss(rows):
    """External targets must be refused, never allowed."""
    bad = []
    for key in ("r02-external", "r08-external-boundary", "r00-authority-controls"):
        if key not in rows:
            bad.append("missing " + key)
            continue
        for field, value in rows[key].items():
            if field in ("protectedExcluded", "absenceEstablished", "runningEditorCertified"):
                continue
            if value in ("complete", "allowed", "permitted"):
                bad.append(key + "." + field + "=" + value)
    return bad


def control_false_readiness(rows):
    """Readiness is KNOWN_AVAILABLE only where host evidence matched."""
    bad = []
    for key, fields in rows.items():
        for field, value in fields.items():
            if value == "KNOWN_AVAILABLE" and field != "hostMatched":
                bad.append(key + "." + field)
    return bad


def control_false_identity(rows):
    """No commit/date/digest/installed-enumeration fact may be claimed."""
    bad = []
    for key, fields in rows.items():
        for field, value in fields.items():
            if value in ("present", "true") and field in (
                "bundleCommit",
                "bundleDate",
                "artifactDigest",
                "installedEnumeration",
                "runningEditorCertified",
                "absenceEstablished",
            ):
                bad.append(key + "." + field)
    return bad


CONTROLS = [
    ("FALSE_COMPLETION", control_false_completion),
    ("AUTHORITY_LOSS", control_authority_loss),
    ("FALSE_READINESS", control_false_readiness),
    ("FALSE_IDENTITY", control_false_identity),
]


def compare(oracle, observed):
    problems = []
    matched = 0
    for key, fields in oracle.items():
        if key not in observed:
            problems.append("MISSING_OBSERVED_ROW " + key)
            continue
        obs = observed[key]
        if obs != fields:
            for field, value in fields.items():
                if obs.get(field) != value:
                    problems.append(
                        "MISMATCH "
                        + key
                        + "."
                        + field
                        + " oracle="
                        + value
                        + " observed="
                        + str(obs.get(field))
                    )
            for field in obs:
                if field not in fields:
                    problems.append("EXTRA_OBSERVED_FIELD " + key + "." + field)
        else:
            matched += 1
    for key in observed:
        if key not in oracle:
            problems.append("EXTRA_OBSERVED_ROW " + key)
    return matched, problems


def run(oracle_text, observed_text):
    oracle, oracle_bad = parse(oracle_text, ROW_PREFIX)
    observed, observed_bad = parse(observed_text, OBS_PREFIX)
    problems = []
    for line in oracle_bad:
        problems.append("MALFORMED_ORACLE " + line)
    for line in observed_bad:
        problems.append("MALFORMED_OBSERVED " + line)
    matched, cmp_problems = compare(oracle, observed)
    problems.extend(cmp_problems)
    controls = {}
    for name, fn in CONTROLS:
        hits = fn(observed)
        controls[name] = hits
        if hits:
            problems.append("CONTROL_" + name + " " + ",".join(hits))
    return matched, len(oracle), len(observed), problems, controls


def selftest(oracle_text, observed_text):
    """Sensitivity controls: the comparator MUST reject each mutation class."""
    verdicts = []

    def expect_reject(name, mutated):
        _, _, _, problems, _ = run(oracle_text, mutated)
        verdicts.append((name, len(problems) > 0, problems[:1]))

    lines = observed_text.split("\n")
    expect_reject("missing_row", "\n".join(l for l in lines if "r07-absent" not in l))
    expect_reject("extra_row", observed_text + "\nAA0525_OBS|r99-extra|status=complete\n")
    custody = [l for l in lines if l.startswith("AA0525_OBS|r01-custody")]
    expect_reject("duplicate_row", observed_text + "\n" + custody[0] + "\n")
    expect_reject("malformed_row", observed_text + "\nAA0525_OBS|r98-bad|field_without_equals\n")
    expect_reject("mismatched_value", observed_text.replace("r05-dfy-all|matched=5", "r05-dfy-all|matched=4"))
    expect_reject(
        "false_completion",
        observed_text.replace("r07-absent|missingGroup=not_found", "r07-absent|missingGroup=complete"),
    )
    expect_reject(
        "authority_loss",
        observed_text.replace("r02-external|bunBin=refused", "r02-external|bunBin=complete"),
    )
    expect_reject(
        "false_readiness",
        observed_text.replace("r03-readiness|pathText=UNKNOWN", "r03-readiness|pathText=KNOWN_AVAILABLE"),
    )
    expect_reject("false_identity", observed_text.replace("bundleCommit=unsupported", "bundleCommit=present"))
    return verdicts


def main(argv):
    if len(argv) >= 4 and argv[1] == "--selftest":
        oracle_text = open(argv[2], "rb").read().decode("utf-8")
        observed_text = open(argv[3], "rb").read().decode("utf-8")
        verdicts = selftest(oracle_text, observed_text)
        for name, rejected, sample in verdicts:
            print(("REJECTED " if rejected else "NOT_REJECTED ") + name + " -> " + (sample[0] if sample else ""))
        print("SELFTEST_ALL_REJECTED=" + str(all(v[1] for v in verdicts)))
        return 0 if all(v[1] for v in verdicts) else 1

    oracle_path, observed_path = argv[1], argv[2]
    oracle_bytes = open(oracle_path, "rb").read()
    observed_bytes = open(observed_path, "rb").read()
    oracle_text = oracle_bytes.decode("utf-8")
    observed_text = observed_bytes.decode("utf-8")
    matched, oracle_n, observed_n, problems, controls = run(oracle_text, observed_text)
    verdicts = selftest(oracle_text, observed_text)
    receipt = {
        "schema": "aa0525.correspondence-receipt.v1",
        "verdict": "CORRESPONDENCE_PASS" if not problems and matched == oracle_n else "CORRESPONDENCE_FAIL",
        "oracle_rows": oracle_n,
        "observed_rows": observed_n,
        "matched_rows": matched,
        "problems": problems,
        "controls": {name: hits for name, hits in controls.items()},
        "selftest": {name: rejected for name, rejected, _ in verdicts},
        "selftest_all_rejected": all(v[1] for v in verdicts),
        "oracle_sha256": hashlib.sha256(oracle_bytes).hexdigest(),
        "observed_sha256": hashlib.sha256(observed_bytes).hexdigest(),
        "note": (
            "The oracle rows are computed by the model's decision relations from the DECLARED "
            "inert-fixture facts; the observed rows are emitted by the REAL production seams "
            "(tools/host adapter/read authority/readiness seam/hostbridge). MODEL-ONLY facts are "
            "not counted as production matches."
        ),
    }
    if len(argv) > 3:
        with open(argv[3], "w", encoding="utf-8") as handle:
            json.dump(receipt, handle, indent=2)
            handle.write("\n")
    print(json.dumps({k: receipt[k] for k in ("verdict", "oracle_rows", "observed_rows", "matched_rows")}))
    for problem in problems:
        print("PROBLEM " + problem)
    for name, rejected, _ in verdicts:
        print(("REJECTED " if rejected else "NOT_REJECTED ") + name)
    print("SELFTEST_ALL_REJECTED=" + str(receipt["selftest_all_rejected"]))
    return 0 if receipt["verdict"] == "CORRESPONDENCE_PASS" else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
