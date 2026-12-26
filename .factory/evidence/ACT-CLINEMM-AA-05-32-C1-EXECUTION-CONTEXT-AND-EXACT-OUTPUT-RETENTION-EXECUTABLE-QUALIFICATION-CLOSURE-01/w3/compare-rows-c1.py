#!/usr/bin/env python3
"""ACT-CLIENMM-AA-05-32-C1 W3.1 — STRICT TYPED CORRESPONDENCE COMPARATOR (successor).

Additive qualification-layer successor to the sealed predecessor comparator.
Same row grammar (`AA0532_ROW|<key>|k=v...` / `AA0532_OBS|<key>|k=v...`), but a
CLOSED, TYPED, EXACT-ROSTER contract:
  * oracle roster EXACTLY the 12 mandatory direct keys UNION the 7 declared
    MODEL_ONLY keys; observed roster EXACTLY the 12 mandatory direct keys;
  * per-key field roster EXACTLY the closed schema (no missing/extra/duplicate/
    cross-phase substituted field), canonical field order;
  * field values typed (closed enum / canonical boolean / canonical integer)
    BEFORE any equality comparison;
  * any `AA0532_` family line that does not parse is MALFORMED, never ignored.

Usage: compare-rows-c1.py <oracle> <observed> [receipt.json]
"""
import hashlib
import json
import re
import sys

ROW_PREFIX = "AA0532_ROW"
OBS_PREFIX = "AA0532_OBS"
PREFIX_FAMILY = "AA0532_"

ENUM_EVIDENCE = ("UNKNOWN", "KNOWN_AVAILABLE", "KNOWN_UNAVAILABLE")
ENUM_DIAGNOSTIC_REASON = (
    "NO_TRUSTED_OBSERVATION", "UNTRUSTED_OBSERVATION_REJECTED", "WRONG_TOOL",
    "WRONG_ENVIRONMENT", "WRONG_PACKAGE", "CONFIGURATION_CHANGED",
    "STALE_OBSERVATION", "TRUSTED_OBSERVATION_OBSERVED_AVAILABLE",
    "TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE", "MISSING_EXECUTION_CONTEXT",
)
ENUM_PROVIDER_REASON = (
    "context_unavailable", "authorization_missing", "workspace_not_trusted",
    "context_changed", "provider_disposed", "identity_evidence_missing",
    "observation_rejected", "invocation_failed", "invocation_timed_out",
    "aborted", "unknown_tool_identity", "identity_observed", "identity_absent",
)
BOOLEAN = ("true", "false")
INTEGER_RE = re.compile(r"^(0|[1-9][0-9]*)$")

REQUIRED_SCHEMA = {
    "w1a-lookup-not-readiness": {"readiness": "enum_evidence", "reason": "enum_diag_reason"},
    "w1b-context-bound": {"readinessA": "enum_evidence", "readinessB": "enum_evidence"},
    "w1c-label-only-mismatch": {"readiness": "enum_evidence", "reason": "enum_diag_reason"},
    "w1d-throwing-resolver": {"executed": "bool", "reason": "enum_provider_reason"},
    "w1e-owner-replaced": {"readiness": "enum_evidence"},
    "w1f-authority-conserved": {"readyToolStatus": "enum_evidence", "otherToolStatus": "enum_evidence"},
    "w2a-observational-read": {"readOnlyAdmitted": "bool", "redirectAdmitted": "bool"},
    "w2b-stream-separation": {"stdoutSeparate": "bool", "stderrSeparate": "bool", "statusPresent": "bool"},
    "w2c-exact-byte-identity": {"emptyExact": "bool", "utf8Exact": "bool", "binaryExact": "bool", "overrunExact": "bool"},
    "w2d-authorized-export": {"exportAvailable": "bool"},
    "w2e-mutation-authority": {"taskOwnedAdmitted": "bool", "externalAdmitted": "bool", "referenceGrantsWrite": "bool"},
    "w2f-snapshot-identity": {"completeSnapshot": "bool", "grantsRevert": "bool"},
}

MODEL_ONLY_SCHEMA = {
    "m-label-only-not-context": {"labelOnlyMatch": "bool", "contextMatches": "bool"},
    "m-support-not-counted": {"supportPending": "int", "supportCount": "int"},
    "m-read-not-write": {"readGrantsWrite": "bool"},
    "m-attempt-not-start": {"absentAttempts": "int", "absentStarts": "int"},
    "m-count-not-content": {"countOnlyExact": "bool"},
    "m-readiness-not-admission": {"readinessGrantsAdmission": "bool"},
    "m-snapshot-not-complete": {"singleScopeComplete": "bool"},
}

REQUIRED_KEYS = tuple(REQUIRED_SCHEMA.keys())
MODEL_ONLY_KEYS = tuple(MODEL_ONLY_SCHEMA.keys())
ALL_ORACLE_KEYS = REQUIRED_KEYS + MODEL_ONLY_KEYS


class Malformed(Exception):
    pass


def value_in_domain(kind, value):
    if kind == "bool":
        return value in BOOLEAN
    if kind == "int":
        return bool(INTEGER_RE.match(value))
    if kind == "enum_evidence":
        return value in ENUM_EVIDENCE
    if kind == "enum_diag_reason":
        return value in ENUM_DIAGNOSTIC_REASON
    if kind == "enum_provider_reason":
        return value in ENUM_PROVIDER_REASON
    return False


def parse_line(line, prefix):
    if not line.startswith(prefix + "|"):
        raise Malformed("prefix family row without a payload: " + line[:80])
    parts = line[len(prefix) + 1:].split("|")
    key = parts[0]
    if not key:
        raise Malformed("empty key: " + line[:80])
    fields, order = {}, []
    for kv in parts[1:]:
        if "=" not in kv:
            raise Malformed("field without = in row " + key + ": " + kv)
        k, v = kv.split("=", 1)
        if not k:
            raise Malformed("empty field name in row " + key)
        if k in fields:
            raise Malformed("duplicate field " + k + " in row " + key)
        fields[k] = v
        order.append(k)
    return key, fields, order


def parse(text, prefix):
    rows, malformed = {}, []
    for raw in text.split("\n"):
        line = raw.strip()
        if not line or not line.startswith(PREFIX_FAMILY):
            continue
        if not line.startswith(prefix):
            malformed.append("foreign or extra prefixed row: " + line[:80])
            continue
        try:
            key, fields, order = parse_line(line, prefix)
        except Malformed as exc:
            malformed.append(str(exc))
            continue
        if key in rows:
            malformed.append("duplicate row key: " + key)
            continue
        rows[key] = {"fields": fields, "order": order}
    return rows, malformed


def check_roster_oracle(oracle_keys):
    missing = [k for k in ALL_ORACLE_KEYS if k not in oracle_keys]
    extra = [k for k in oracle_keys if k not in ALL_ORACLE_KEYS]
    return missing, extra


def check_roster_observed(observed_keys):
    missing = [k for k in REQUIRED_KEYS if k not in observed_keys]
    extra = [k for k in observed_keys if k not in REQUIRED_KEYS]
    promoted = [k for k in observed_keys if k in MODEL_ONLY_KEYS]
    return missing, extra, promoted


def check_schema(key, schema, row, side, problems):
    fields, order = row["fields"], row["order"]
    missing = [f for f in schema if f not in fields]
    extra = [f for f in fields if f not in schema]
    if missing:
        problems.append("%s %s missing fields: %s" % (side, key, ",".join(missing)))
    if extra:
        problems.append("%s %s extra/inapplicable fields: %s" % (side, key, ",".join(extra)))
    expected_order = [f for f in schema if f in fields]
    if order != expected_order:
        problems.append("%s %s noncanonical field order" % (side, key))
    for f, kind in schema.items():
        if f in fields and not value_in_domain(kind, fields[f]):
            problems.append("%s %s.%s value outside typed domain: %s" % (side, key, f, fields[f]))



def compare(oracle_rows, observed_rows, oracle_text, observed_text,
            oracle_problems, observed_problems):
    problems = list(oracle_problems) + list(observed_problems)

    omiss, oextra = check_roster_oracle(set(oracle_rows.keys()))
    if omiss:
        problems.append("oracle roster missing declared keys: " + ",".join(omiss))
    if oextra:
        problems.append("oracle roster has undeclared keys: " + ",".join(oextra))

    smiss, sextra, sprom = check_roster_observed(set(observed_rows.keys()))
    if smiss:
        problems.append("observed roster missing mandatory direct keys: " + ",".join(smiss))
    if sextra:
        problems.append("observed roster has undeclared keys: " + ",".join(sextra))
    if sprom:
        problems.append("MODEL_ONLY promotion in observed: " + ",".join(sprom))

    matched = {}
    for key in REQUIRED_KEYS:
        if key not in observed_rows or key not in oracle_rows:
            continue
        check_schema(key, REQUIRED_SCHEMA[key], oracle_rows[key], "oracle", problems)
        check_schema(key, REQUIRED_SCHEMA[key], observed_rows[key], "observed", problems)
        of, sf = oracle_rows[key]["fields"], observed_rows[key]["fields"]
        mismatch = []
        for f in REQUIRED_SCHEMA[key]:
            if f in of and f in sf and of[f] != sf[f]:
                mismatch.append("%s.%s oracle=%s observed=%s" % (key, f, of[f], sf[f]))
        if mismatch:
            problems.extend(mismatch)
        else:
            matched[key] = sf

    for key in MODEL_ONLY_KEYS:
        if key in oracle_rows:
            check_schema(key, MODEL_ONLY_SCHEMA[key], oracle_rows[key], "oracle", problems)

    ok = not problems
    return {
        "ok": ok,
        "matched": matched,
        "problems": problems,
        "oracle_rows": len(oracle_rows),
        "observed_rows": len(observed_rows),
        "matched_rows": len(matched),
        "model_only_roster": [k for k in MODEL_ONLY_KEYS if k in oracle_rows],
        "required_rows": list(REQUIRED_KEYS),
        "oracle_sha256": hashlib.sha256(oracle_text.encode("utf-8")).hexdigest(),
        "observed_sha256": hashlib.sha256(observed_text.encode("utf-8")).hexdigest(),
    }


def load(path, prefix):
    text = open(path, encoding="utf-8").read()
    rows, malformed = parse(text, prefix)
    return rows, malformed, text


def main(argv):
    if len(argv) < 2:
        print("usage: compare-rows-c1.py <oracle> <observed> [receipt.json]")
        return 2
    oracle_rows, om, oracle_text = load(argv[0], ROW_PREFIX)
    observed_rows, sm, observed_text = load(argv[1], OBS_PREFIX)
    receipt = compare(oracle_rows, observed_rows, oracle_text, observed_text, om, sm)
    verdict = "CORRESPONDENCE_PASS" if receipt["ok"] else "CORRESPONDENCE_FAIL"
    print("%s oracle_rows=%d observed_rows=%d matched_rows=%d problems=%d"
          % (verdict, receipt["oracle_rows"], receipt["observed_rows"],
             receipt["matched_rows"], len(receipt["problems"])))
    for p in receipt["problems"]:
        print("  PROBLEM " + p)
    receipt["verdict"] = verdict
    if len(argv) > 2:
        with open(argv[2], "w", encoding="utf-8") as handle:
            json.dump(receipt, handle, indent=2, sort_keys=True)
            handle.write("\n")
    return 0 if receipt["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))

