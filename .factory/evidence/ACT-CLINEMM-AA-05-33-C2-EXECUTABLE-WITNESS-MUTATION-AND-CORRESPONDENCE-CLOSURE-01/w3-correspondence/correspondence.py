#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-33-C2 W3/R6 -- compiled-oracle correspondence driver.

1. Runs the five verified oracle harnesses (`dafny run --target:py`) and
   freezes the MODEL-DERIVED `AA0533C2_W4|...` rows.
2. Runs the strict comparator against the INDEPENDENTLY OBSERVED rows of the
   four witness families (w1-f1..w1-f4) -> baseline PASS.
3. Executes the 11 declared sensitivity control families (14 subcontrols):
   baseline PASS -> mutated FAIL -> restored identical baseline PASS.

Usage: python3 correspondence.py [receiptPath]
"""
import hashlib
import json
import os
import re
import subprocess
import sys

ROOT = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm"
VDIR = os.path.join(ROOT, "tools/formal-verification/verification")
ACT = "ACT-CLINEMM-AA-05-33-C2-EXECUTABLE-WITNESS-MUTATION-AND-CORRESPONDENCE-CLOSURE-01"
EVID = os.path.join(ROOT, ".factory/evidence", ACT, "w3-correspondence")
W1 = os.path.join(ROOT, ".factory/evidence", ACT)
INVOCATION = "unbound-invocation"
RECEIPT = sys.argv[1] if len(sys.argv) > 1 else None
LINES = []


def emit(s):
    LINES.append(s)
    print(s)


def sha(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        h.update(f.read())
    return h.hexdigest()


HARNESSES = [
    "aa0533c2.f1.oracle-harness.dfy",
    "aa0533c2.f2.oracle-harness.dfy",
    "aa0533c2.f3a.oracle-harness.dfy",
    "aa0533c2.f3b.oracle-harness.dfy",
    "aa0533c2.f4.oracle-harness.dfy",
]
MODELS = [
    "aa02c3c4.residual-opaque-authority.dfy",
    "aa0532c4c3.w02-receiving-projection.dfy",
    "aa0524.context-bound-toolchain-readiness.dfy",
    "aa0532c3c2.actual-execution-context-composition.dfy",
    "aa0526c1.generic-execution-and-structured-results.dfy",
]
ORACLE_FIELDS = {
    "P": ["decision", "source"],
    "A": ["attempts", "starts"],
    "T": ["readiness"],
    "E": ["processSucceeded", "observationComplete"],
}
DECISIONS = {"allow", "ask", "deny"}
SOURCES = {
    "host_hard_deny", "host_mode_manual", "risk_hard_floor",
    "host_mode_all_opaque_authority_indeterminate", "risk_v2_structured_promotion",
    "host_mode_all", "host_mode_all_seatbelt_required",
}
READINESS = {"UNKNOWN", "KNOWN_AVAILABLE", "KNOWN_UNAVAILABLE"}
BOOLS = {"true", "false"}
COUNTER = re.compile(r"^(0|[1-9][0-9]*)$")
EVIDENCE_OK = {"REAL_PRODUCTION_SEAM", "SYNTHETIC_REAL"}
# In-scope supporting observations that are NOT panel keys: excluded with an
# explicit per-key reason, never promoted and never counted as matches.
SUPPORTING_OBSERVED = {
    "A04_SENSITIVITY_SETTLEMENT":
        "in-scope F2 sensitivity observation; outside the fixed 21-key panel; excluded, not promoted",
}

PANEL_KEYS = [
    "P01", "P02", "P03", "P04", "P05",
    "A01", "A02", "A03", "A04", "A05_BLOCKED_PREPARE", "A06",
    "T01", "T02", "T03", "T04", "T05",
    "E01", "E02", "E03", "E04", "E05",
]
PANEL_OF = {k: {"P": "F1", "A": "F2", "T": "F3", "E": "F4"}[k[0]] for k in PANEL_KEYS}


def oracle_fields_for(key):
    return ORACLE_FIELDS[key[0]]


def obs_projection(key, row):
    """Declared equality-preserving projection: observed row -> modeled fields."""
    if key.startswith("P"):
        return {"decision": row.get("decisionKind"), "source": row.get("decisionSource")}
    if key.startswith("A"):
        if key == "A03":
            return {
                "attempts": row.get("prepareAttemptsAfterForeign"),
                "starts": row.get("fixtureStartsAfterForeign"),
            }
        if key == "A06":
            return {
                "attempts": row.get("secondPrepareAttemptsAtPending"),
                "starts": row.get("secondFixtureStartsAtPending"),
            }
        return {"attempts": row.get("prepareAttempts"), "starts": row.get("fixtureStarts")}
    if key.startswith("T"):
        field = {
            "T01": "consumerReadiness",
            "T02": "boundConsumerReadiness",
            "T03": "mismatchedConsumerReadiness",
            "T04": "consumerReadinessAfterRevocation",
            "T05": "expiredReadiness",
        }[key]
        return {"readiness": row.get(field)}
    if key == "E05":
        ps = row.get("boundedExitCode") == 0
        trunc = row.get("boundedOutputTruncated") is True
    else:
        ps = row.get("terminalState") == "exited" and row.get("terminalExitCode") == 0
        trunc = row.get("outputTruncated") is True
    return {"processSucceeded": ps, "observationComplete": ps and not trunc}


def oracle_domain_ok(field, value):
    if field == "decision":
        return value in DECISIONS
    if field == "source":
        return value in SOURCES
    if field in ("attempts", "starts"):
        return bool(COUNTER.match(value))
    if field == "readiness":
        return value in READINESS
    if field in ("processSucceeded", "observationComplete"):
        return value in BOOLS
    return False


def convert_oracle(field, value):
    if field in ("attempts", "starts"):
        return int(value)
    if field in ("processSucceeded", "observationComplete"):
        return value == "true"
    return value


def parse_oracle(text, failures):
    rows = {}
    for line in text.split("\n"):
        if not line.startswith("AA0533C2_W4|"):
            continue
        parts = line.split("|")
        key = parts[1] if len(parts) > 1 else ""
        if key in rows:
            failures.append("duplicate-key:model:%s" % key)
            continue
        fields = {}
        bad = False
        for seg in parts[2:]:
            if "=" not in seg:
                failures.append("malformed-field:model:%s:%s" % (key, seg))
                bad = True
                continue
            name, value = seg.split("=", 1)
            fields[name] = value
        if not bad:
            rows[key] = fields
    return rows


def load_observed(obs_root):
    rows = {}
    for sub in ("w1-f1", "w1-f2", "w1-f3", "w1-f4"):
        path = os.path.join(obs_root, sub, "observed-rows.%s.json" % INVOCATION)
        with open(path, "r", encoding="utf-8") as fh:
            doc = json.load(fh)
        for row in doc["rows"]:
            rows[row["key"]] = row
    return rows


def compare(oracle_text, observed, subject_pairs, invocation):
    """Strict comparator. Returns (failures, fieldsCompared, fieldsMatched)."""
    failures = []
    for name, expected, actual in subject_pairs:
        if expected != actual:
            failures.append("subject-mismatch:%s" % name)
    oracle_rows = parse_oracle(oracle_text, failures)

    for k in PANEL_KEYS:
        if k not in oracle_rows:
            failures.append("missing-row:model:%s" % k)
        if k not in observed:
            failures.append("missing-row:direct:%s" % k)
    for k in oracle_rows:
        if k not in PANEL_KEYS:
            failures.append("extra-row:model:%s" % k)
    for k in observed:
        if k not in PANEL_KEYS and k not in SUPPORTING_OBSERVED:
            failures.append("extra-row:direct:%s" % k)

    for k, row in observed.items():
        if row.get("invocationId") != invocation:
            failures.append("mixed-invocation:%s" % k)
        if row.get("evidenceClass") not in EVIDENCE_OK:
            failures.append("invalid-evidence-class:%s" % k)

    compared = 0
    matched = 0
    for k in PANEL_KEYS:
        if k not in oracle_rows or k not in observed:
            continue
        orow = oracle_rows[k]
        proj = obs_projection(k, observed[k])
        for field in oracle_fields_for(k):
            compared += 1
            oval = orow.get(field)
            if oval is None:
                failures.append("missing-field:model:%s:%s" % (k, field))
                continue
            if not oracle_domain_ok(field, oval):
                failures.append("invalid-oracle-domain:%s:%s=%s" % (k, field, oval))
                continue
            pval = proj.get(field)
            if pval is None:
                failures.append("missing-field:direct:%s:%s" % (k, field))
                continue
            if convert_oracle(field, oval) != pval:
                failures.append("mismatch:%s:%s=%s:%s" % (k, field, pval, oval))
            else:
                matched += 1
    return failures, compared, matched


def run_oracle():
    out = []
    for harness in HARNESSES:
        proc = subprocess.run(
            ["dafny", "run", "--target:py", harness],
            cwd=VDIR, capture_output=True, text=True,
        )
        if proc.returncode != 0:
            raise SystemExit("oracle harness failed: %s" % harness)
        for line in (proc.stdout or "").split("\n"):
            if line.startswith("AA0533C2_W4|"):
                out.append(line)
    out.sort()
    return "\n".join(out) + "\n"


def oracle_line(text, key):
    for line in text.split("\n"):
        if line.startswith("AA0533C2_W4|%s|" % key):
            return line
    raise SystemExit("missing oracle key %s" % key)


def oracle_edit(text, key, field, value):
    line = oracle_line(text, key)
    new = re.sub(r"\|%s=[^|]*" % field, "|%s=%s" % (field, value), line)
    return text.replace(line, new)


def oracle_drop(text, key):
    line = oracle_line(text, key)
    return text.replace(line + "\n", "").replace(line, "")


def oracle_drop_field(text, key, field):
    line = oracle_line(text, key)
    new = re.sub(r"\|%s=[^|]*" % field, "", line)
    return text.replace(line, new)


def oracle_append(text, line):
    return text.rstrip("\n") + "\n" + line + "\n"


def main():
    oracle_text = run_oracle()
    with open(os.path.join(EVID, "oracle-rows.txt"), "w", encoding="utf-8") as fh:
        fh.write(oracle_text)
    oracle_rows = parse_oracle(oracle_text, [])
    emit("AA0533C2_CORR|ORACLE|rows=%d|harnesses=%d" % (len(oracle_rows), len(HARNESSES)))

    observed = load_observed(W1)
    subject_expected = {}
    for name in MODELS + HARNESSES:
        subject_expected[name] = sha(os.path.join(VDIR, name))
    manifest = {
        "act": ACT,
        "panel": PANEL_KEYS,
        "oracleFields": ORACLE_FIELDS,
        "invocationId": INVOCATION,
        "subject": subject_expected,
        "oracleRows": oracle_rows,
    }
    with open(os.path.join(EVID, "panel-manifest.json"), "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2)

    subject_pairs = [(n, subject_expected[n], sha(os.path.join(VDIR, n))) for n in subject_expected]

    failures, compared, matched = compare(oracle_text, observed, subject_pairs, INVOCATION)
    for f in failures:
        emit("AA0533C2_CMP|failure=%s" % f)
    emit("AA0533C2_CMP|BASELINE|keys=%d|fieldsCompared=%d|fieldsMatched=%d|failures=%d|result=%s"
         % (len(PANEL_KEYS), compared, matched, len(failures), "PASS" if not failures else "FAIL"))

    base_observed = {k: dict(v) for k, v in observed.items()}
    base_subject = list(subject_pairs)

    def ctl(id_, family, desc, mutate, want):
        otext, obs, subj = mutate(oracle_text, {k: dict(v) for k, v in base_observed.items()},
                                  list(base_subject))
        fl, _, _ = compare(otext, obs, subj, INVOCATION)
        ok = len(fl) > 0 and any(f.startswith(want) for f in fl)
        emit("AA0533C2_CTL|%s|family=%s|desc=%s|rejected=%s|failures=%d|first=%s|intended=%s"
             % (id_, family, desc, "YES" if ok else "NO", len(fl), fl[0] if fl else "none", want))
        return ok

    def drop_key(k):
        return lambda o, d, s: (oracle_drop(o, k), d, s)

    def dup_key(k):
        return lambda o, d, s: (oracle_append(o, oracle_line(o, k)), d, s)

    def append_row(line):
        return lambda o, d, s: (oracle_append(o, line), d, s)

    def field_val(k, f, v):
        return lambda o, d, s: (oracle_edit(o, k, f, v), d, s)

    def drop_field(k, f):
        return lambda o, d, s: (oracle_drop_field(o, k, f), d, s)

    def mix_invocation(k):
        def m(o, d, s):
            d[k]["invocationId"] = "foreign-invocation"
            return o, d, s
        return m

    def downgrade_evidence(k):
        def m(o, d, s):
            d[k]["evidenceClass"] = "LIVE"
            return o, d, s
        return m

    def subject_mismatch(name):
        def m(o, d, s):
            return o, d, [(n, ("deadbeef" if n == name else e), a) for (n, e, a) in s]
        return m

    controls = [
        ("CTL01", "1-missing-key", "oracle row P03 dropped",
         drop_key("P03"), "missing-row:model:P03"),
        ("CTL02", "2-duplicate-key", "oracle row P01 duplicated",
         dup_key("P01"), "duplicate-key:model:P01"),
        ("CTL03", "3-foreign-key", "unknown oracle key ZZ appended",
         append_row("AA0533C2_W4|ZZ|decision=ask|source=host_mode_all"), "extra-row:model:ZZ"),
        ("CTL04", "4-mixed-invocation", "observed T02 invocationId replaced",
         mix_invocation("T02"), "mixed-invocation:T02"),
        ("CTL05", "5-subject-mismatch", "frozen model digest replaced in manifest",
         subject_mismatch(MODELS[0]), "subject-mismatch:%s" % MODELS[0]),
        ("CTL06", "6-absent-required-field", "oracle A04 attempts field removed",
         drop_field("A04", "attempts"), "missing-field:model:A04:attempts"),
        ("CTL07", "7-wrong-domain", "oracle T02 readiness set to MAYBE",
         field_val("T02", "readiness", "MAYBE"), "invalid-oracle-domain:T02:readiness=MAYBE"),
        ("CTL08a", "8-changed-modeled-field-F1", "oracle P01 decision -> allow",
         field_val("P01", "decision", "allow"), "mismatch:P01:decision"),
        ("CTL08b", "8-changed-modeled-field-F2", "oracle A04 attempts -> 2",
         field_val("A04", "attempts", "2"), "mismatch:A04:attempts"),
        ("CTL08c", "8-changed-modeled-field-F3", "oracle T02 readiness -> UNKNOWN",
         field_val("T02", "readiness", "UNKNOWN"), "mismatch:T02:readiness"),
        ("CTL08d", "8-changed-modeled-field-F4", "oracle E01 observationComplete -> false",
         field_val("E01", "observationComplete", "false"), "mismatch:E01:observationComplete"),
        ("CTL09", "9-incorrect-oracle-row", "oracle A01 starts -> 1",
         field_val("A01", "starts", "1"), "mismatch:A01:starts"),
        ("CTL10", "10-evidence-downgrade", "observed E03 evidenceClass -> LIVE",
         downgrade_evidence("E03"), "invalid-evidence-class:E03"),
        ("CTL11", "11-fabricated-complete", "fabricated complete row appended",
         append_row("AA0533C2_W4|ALL_21_COMPLETE|decision=allow"),
         "extra-row:model:ALL_21_COMPLETE"),
    ]

    passed = 0
    for id_, family, desc, mutate, want in controls:
        if ctl(id_, family, desc, mutate, want):
            passed += 1

    failures2, compared2, matched2 = compare(oracle_text, base_observed, base_subject, INVOCATION)
    emit("AA0533C2_CMP|RESTORE|keys=%d|fieldsCompared=%d|fieldsMatched=%d|failures=%d|result=%s"
         % (len(PANEL_KEYS), compared2, matched2, len(failures2),
            "PASS" if not failures2 else "FAIL"))
    verdict = "PASS" if (not failures and not failures2 and passed == len(controls)) else "FAIL"
    emit("AA0533C2_CORR|SUMMARY|controls=%d|rejected=%d|baseline=%s|restore=%s|verdict=%s"
         % (len(controls), passed, "PASS" if not failures else "FAIL",
            "PASS" if not failures2 else "FAIL", verdict))

    if RECEIPT:
        with open(RECEIPT, "w", encoding="utf-8") as fh:
            fh.write("\n".join(LINES) + "\n")
    return 0 if verdict == "PASS" else 1


if __name__ == "__main__":
    sys.exit(main())
