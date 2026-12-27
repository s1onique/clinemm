#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-33-C3 W1 -- STRICT successor correspondence comparator.

Repairs the six reviewed C2 comparator defect classes (D01..D06).  The frozen
C2 comparator (Q/w3-correspondence/correspondence.py, sha256 238b75fe...) is
left byte-identical and is never imported here.

Design rules enforced BEFORE any normalization/projection:
  D01 UNBOUND            exact, predeclared invocation/capture/run/receipt
                         identity; placeholder or unbound labels rejected.
  D02 DUPLICATE_OBSERVED_KEY
                         strict JSON object parse (duplicate property names
                         rejected) + duplicate key detection in-file and
                         cross-file, byte-identical duplicates included.
  D03 TYPE_CONFUSION     exact JSON types/domains (bool is NOT an integer),
                         no Python bool/int equality, no string coercion.
  D04 MISSING_OUTCOME    missing/null/unknown are distinct from a measured
                         false; every projected field must be explicitly
                         present and typed; no .get() defaulting.
  D05 SUBJECT/PANEL      panel/family assignment and THREE-WAY subject
                         agreement: predeclared expected manifest (before
                         execution) == capture envelope == independently
                         recomputed digests of the real files.
  D06 DUPLICATE_ORACLE_FIELD
                         raw oracle row field names must be unique; malformed,
                         missing, extra or out-of-domain fields rejected.

Nothing in this file writes to, or reads from, the frozen C2 evidence.
"""
import hashlib
import json
import os
import re

PANEL_KEYS = [
    "P01", "P02", "P03", "P04", "P05",
    "A01", "A02", "A03", "A04", "A05_BLOCKED_PREPARE", "A06",
    "T01", "T02", "T03", "T04", "T05",
    "E01", "E02", "E03", "E04", "E05",
]
FAMILY_OF_KEY = {k: {"P": "F1", "A": "F2", "T": "F3", "E": "F4"}[k[0]]
                 for k in PANEL_KEYS}
FAMILIES = ("F1", "F2", "F3", "F4")
KEYS_OF_FAMILY = {f: [k for k in PANEL_KEYS if FAMILY_OF_KEY[k] == f]
                  for f in FAMILIES}

ORACLE_FIELDS = {
    "P": ["decision", "source"],
    "A": ["attempts", "starts"],
    "T": ["readiness"],
    "E": ["processSucceeded", "observationComplete"],
}
DECISIONS = {"allow", "ask", "deny"}
SOURCES = {
    "host_hard_deny", "host_mode_manual", "risk_hard_floor",
    "host_mode_all_opaque_authority_indeterminate",
    "risk_v2_structured_promotion", "host_mode_all",
    "host_mode_all_seatbelt_required",
}
READINESS = {"UNKNOWN", "KNOWN_AVAILABLE", "KNOWN_UNAVAILABLE"}
BOOLS = {"true", "false"}
COUNTER = re.compile(r"^(0|[1-9][0-9]*)$")
EVIDENCE_OK = {"REAL_PRODUCTION_SEAM", "SYNTHETIC_REAL"}
TERMINAL_STATES = {"exited", "containment_failed", "spawn_failed", "signal"}
SUPPORTING_KEY = "A04_SENSITIVITY_SETTLEMENT"
SUPPORTING_FIELDS = ("baselineFixtureStarts", "perturbedFixtureStarts",
                     "measuredResultChanged")
# A capture label must be a concrete, non-placeholder identity.
LABEL_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$")
PLACEHOLDER_LABELS = {
    "unbound-invocation", "unbound", "unknown", "TODO", "placeholder",
    "PLACEHOLDER", "none", "null", "n/a", "unbound_capture", "unbound-run",
}

# --------------------------------------------------------------------------
# Strict JSON: duplicate object property names and non-standard constants are
# rejected at PARSE time, so a duplicate can never be laundered into a dict.
# --------------------------------------------------------------------------
class StrictParseError(ValueError):
    pass


def _no_dup_pairs(pairs):
    seen = set()
    out = {}
    for name, value in pairs:
        if name in seen:
            raise StrictParseError("duplicate-json-property:%s" % name)
        seen.add(name)
        out[name] = value
    return out


def _reject_constant(token):
    raise StrictParseError("non-standard-json-constant:%s" % token)


def strict_json_load(text):
    return json.loads(text, object_pairs_hook=_no_dup_pairs,
                      parse_constant=_reject_constant)


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def valid_label(value):
    return (isinstance(value, str) and value not in PLACEHOLDER_LABELS
            and bool(LABEL_RE.match(value)))


# --------------------------------------------------------------------------
# Exact typed field schema.  Every field named here is REQUIRED to be present
# with exactly this JSON type (and domain).  bool is never accepted where an
# integer is required.
# --------------------------------------------------------------------------
INT = "int"
STR = "str"
BOOL = "bool"
BOOL_LIST = "bool_list"

# key -> list of (field, type, domain-set-or-None)
REQUIRED_FIELDS = {
    "P01": [("decisionKind", STR, DECISIONS), ("decisionSource", STR, SOURCES)],
    "P02": [("decisionKind", STR, DECISIONS), ("decisionSource", STR, SOURCES)],
    "P03": [("decisionKind", STR, DECISIONS), ("decisionSource", STR, SOURCES)],
    "P04": [("decisionKind", STR, DECISIONS), ("decisionSource", STR, SOURCES)],
    "P05": [("decisionKind", STR, DECISIONS), ("decisionSource", STR, SOURCES)],
    "A01": [("prepareAttempts", INT, None), ("fixtureStarts", INT, None)],
    "A02": [("prepareAttempts", INT, None), ("fixtureStarts", INT, None)],
    "A03": [("prepareAttemptsAfterForeign", INT, None),
            ("fixtureStartsAfterForeign", INT, None)],
    "A04": [("prepareAttempts", INT, None), ("fixtureStarts", INT, None)],
    "A05_BLOCKED_PREPARE": [("prepareAttempts", INT, None),
                            ("fixtureStarts", INT, None)],
    "A06": [("secondPrepareAttemptsAtPending", INT, None),
            ("secondFixtureStartsAtPending", INT, None)],
    "T01": [("consumerReadiness", STR, READINESS)],
    "T02": [("boundConsumerReadiness", STR, READINESS)],
    "T03": [("mismatchedConsumerReadiness", STR, READINESS)],
    "T04": [("consumerReadinessAfterRevocation", STR, READINESS)],
    "T05": [("expiredReadiness", STR, READINESS)],
    "E01": [("terminalState", STR, TERMINAL_STATES),
            ("terminalExitCode", INT, None),
            ("outputTruncated", BOOL, None)],
    "E02": [("escapedCwdTerminalState", STR, TERMINAL_STATES),
            ("escapedCwdChildExecuted", BOOL, None),
            ("escapedCwdSentinelDelta", STR, None),
            ("escapedCwdLaunchAttempts", INT, None),
            ("substitutedExecutableTerminalState", STR, TERMINAL_STATES),
            ("substitutedExecutableChildExecuted", BOOL, None),
            ("substitutedExecutableSentinelDelta", STR, None),
            ("substitutedExecutableLaunchAttempts", INT, None),
            ("totalLaunchAttempts", INT, None)],
    "E03": [("terminalState", STR, TERMINAL_STATES),
            ("terminalExitCode", INT, None),
            ("outputTruncated", BOOL, None),
            ("producedLength", INT, None),
            ("deliveredLength", INT, None),
            ("presentationBound", INT, None)],
    "E04": [("terminalState", STR, TERMINAL_STATES),
            ("terminalExitCode", INT, None),
            ("outputTruncated", BOOL, None),
            ("deliveredLength", INT, None)],
    "E05": [("boundedExitCode", INT, None),
            ("boundedOutputTruncated", BOOL, None),
            ("boundedDeliveredLength", INT, None),
            ("boundedDisplayBound", INT, None)],
}
SUPPORTING_FIELD_SCHEMA = [("baselineFixtureStarts", INT, None),
                           ("perturbedFixtureStarts", INT, None),
                           ("measuredResultChanged", BOOL, None)]

# Documented explicit relation for the E02 fail-closed projection (D04).
E02_PROJECTION_RELATION = (
    "processSucceeded=false and observationComplete=false are DERIVED from "
    "measured per-subcontrol facts: terminalState==containment_failed with "
    "childExecuted==false and sentinelDelta=='' for BOTH the escaped-cwd and "
    "the substituted-executable subcontrol; no child means no complete "
    "producer output.  A missing or partial subcontrol is rejected, never "
    "defaulted."
)


def type_ok(value, kind):
    if kind is INT:
        # bool is a subclass of int in Python: exclude it explicitly.
        return isinstance(value, int) and not isinstance(value, bool) and value >= 0
    if kind is STR:
        return isinstance(value, str)
    if kind is BOOL:
        return isinstance(value, bool)
    if kind is BOOL_LIST:
        return isinstance(value, list) and all(isinstance(v, bool) for v in value)
    return False


def validate_fields(key, row, failures):
    """Validate every required field of `key` BEFORE any projection."""
    schema = (SUPPORTING_FIELD_SCHEMA if key == SUPPORTING_KEY
              else REQUIRED_FIELDS.get(key, []))
    ok = True
    for field, kind, domain in schema:
        if field not in row:
            failures.append("missing-field:direct:%s:%s" % (key, field))
            ok = False
            continue
        value = row[field]
        if not type_ok(value, kind):
            failures.append("invalid-type:direct:%s:%s:%r:%s"
                            % (key, field, value, kind))
            ok = False
            continue
        if domain is not None and value not in domain:
            failures.append("invalid-domain:direct:%s:%s=%r" % (key, field, value))
            ok = False
    return ok


def oracle_fields_for(key):
    return ORACLE_FIELDS[key[0]]


def project(key, row):
    """Declared equality-preserving projection, reading ONLY validated fields."""
    if key.startswith("P"):
        return {"decision": row["decisionKind"], "source": row["decisionSource"]}
    if key.startswith("A"):
        if key == "A03":
            return {"attempts": row["prepareAttemptsAfterForeign"],
                    "starts": row["fixtureStartsAfterForeign"]}
        if key == "A06":
            return {"attempts": row["secondPrepareAttemptsAtPending"],
                    "starts": row["secondFixtureStartsAtPending"]}
        return {"attempts": row["prepareAttempts"], "starts": row["fixtureStarts"]}
    if key.startswith("T"):
        field = {
            "T01": "consumerReadiness",
            "T02": "boundConsumerReadiness",
            "T03": "mismatchedConsumerReadiness",
            "T04": "consumerReadinessAfterRevocation",
            "T05": "expiredReadiness",
        }[key]
        return {"readiness": row[field]}
    if key == "E02":
        # Explicit documented relation over measured per-subcontrol facts.
        failed_closed = all(
            row[p + "TerminalState"] == "containment_failed"
            and row[p + "ChildExecuted"] is False
            and row[p + "SentinelDelta"] == ""
            and row[p + "LaunchAttempts"] >= 0
            for p in ("escapedCwd", "substitutedExecutable"))
        return {"processSucceeded": False if failed_closed else None,
                "observationComplete": False if failed_closed else None}
    if key == "E05":
        ps = row["boundedExitCode"] == 0
        return {"processSucceeded": ps,
                "observationComplete": ps and not row["boundedOutputTruncated"]}
    ps = row["terminalState"] == "exited" and row["terminalExitCode"] == 0
    return {"processSucceeded": ps,
            "observationComplete": ps and not row["outputTruncated"]}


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


# --------------------------------------------------------------------------
# D06 -- strict oracle row parsing.  Field names must be unique inside a raw
# row; malformed / missing / extra / out-of-domain fields are rejected.
# --------------------------------------------------------------------------
def parse_oracle_strict(text, failures):
    rows = {}
    for lineno, line in enumerate(text.split("\n"), 1):
        if not line:
            continue
        if not line.startswith("AA0533C2_W4|"):
            failures.append("malformed-oracle-line:%d" % lineno)
            continue
        parts = line.split("|")
        key = parts[1] if len(parts) > 1 else ""
        if key not in PANEL_KEYS:
            failures.append("extra-row:model:%s" % key)
            continue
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
            if name in fields:
                # A duplicate field name inside one raw row is never a
                # last-wins merge: the first occurrence must not be masked.
                failures.append("duplicate-field:model:%s:%s" % (key, name))
                bad = True
                continue
            fields[name] = value
        if bad:
            continue
        expected_fields = oracle_fields_for(key)
        for f in expected_fields:
            if f not in fields:
                failures.append("missing-field:model:%s:%s" % (key, f))
                bad = True
        for f in fields:
            if f not in expected_fields:
                failures.append("extra-field:model:%s:%s" % (key, f))
                bad = True
        for f in expected_fields:
            if f in fields and not oracle_domain_ok(f, fields[f]):
                failures.append("invalid-oracle-domain:%s:%s=%s" % (key, f, fields[f]))
                bad = True
        if not bad:
            rows[key] = fields
    for k in PANEL_KEYS:
        if k not in rows:
            failures.append("missing-row:model:%s" % k)
    return rows


# --------------------------------------------------------------------------
# D01/D05 -- expected manifest (predeclared BEFORE execution) and the strict
# observed-document loader.  The manifest is the ONLY accepted authority for
# run id, family invocation ids, family->file assignment and expected subject
# digests, and it is bound to a run receipt by its own digest.
# --------------------------------------------------------------------------
MANIFEST_FIELDS = ("act", "runId", "families", "subject", "runner", "selection")


def load_expected_manifest(path, failures):
    with open(path, "r", encoding="utf-8") as fh:
        text = fh.read()
    try:
        manifest = strict_json_load(text)
    except StrictParseError as exc:
        failures.append("malformed-manifest:%s" % exc)
        return None, None
    for field in MANIFEST_FIELDS:
        if field not in manifest:
            failures.append("missing-manifest-field:%s" % field)
    if not valid_label(manifest.get("runId")):
        failures.append("unbound-run-id:%r" % manifest.get("runId"))
    fams = manifest.get("families")
    if not isinstance(fams, dict) or sorted(fams) != sorted(FAMILIES):
        failures.append("invalid-manifest-families:%r" % (fams,))
    else:
        for fam in FAMILIES:
            spec = fams[fam]
            if not isinstance(spec, dict) or set(spec) != {"file", "invocationId"}:
                failures.append("invalid-manifest-family-entry:%s" % fam)
                continue
            if not valid_label(spec.get("invocationId")):
                failures.append("unbound-invocation:%s:%r" % (fam, spec.get("invocationId")))
            if not isinstance(spec.get("file"), str) or not spec["file"].startswith(fam + "/"):
                failures.append("invalid-manifest-family-file:%s:%r" % (fam, spec.get("file")))
    subject = manifest.get("subject")
    if not isinstance(subject, dict) or not subject:
        failures.append("missing-manifest-subject")
    else:
        for p, d in subject.items():
            if not isinstance(p, str) or not isinstance(d, str) or len(d) != 64:
                failures.append("invalid-manifest-subject-entry:%s" % p)
    return manifest, sha256_file(path)


def load_observed_strict(capture_root, manifest, failures):
    """Load every declared family document under strict validation."""
    rows = {}
    family_docs = {}
    for fam in FAMILIES:
        spec = manifest["families"][fam]
        path = os.path.join(capture_root, spec["file"])
        if not os.path.exists(path):
            failures.append("missing-family-document:%s" % fam)
            continue
        with open(path, "r", encoding="utf-8") as fh:
            text = fh.read()
        try:
            doc = strict_json_load(text)
        except StrictParseError as exc:
            failures.append("duplicate-json-property:file:%s:%s" % (fam, exc))
            continue
        family_docs[fam] = doc
        if doc.get("panel") != fam:
            failures.append("document-panel-mismatch:%s:%r" % (fam, doc.get("panel")))
        if doc.get("invocationId") != spec["invocationId"]:
            failures.append("document-invocation-mismatch:%s:%r"
                            % (fam, doc.get("invocationId")))
        if doc.get("runId") != manifest["runId"]:
            failures.append("document-run-mismatch:%s:%r" % (fam, doc.get("runId")))
        doc_subject = doc.get("subject")
        if doc_subject != manifest["subject"]:
            failures.append("document-subject-mismatch:%s" % fam)
        doc_rows = doc.get("rows")
        if not isinstance(doc_rows, list):
            failures.append("malformed-document-rows:%s" % fam)
            continue
        seen_in_file = set()
        for row in doc_rows:
            if not isinstance(row, dict) or not isinstance(row.get("key"), str):
                failures.append("malformed-row:%s" % fam)
                continue
            key = row["key"]
            if key in seen_in_file:
                failures.append("duplicate-observed-key:file:%s:%s" % (fam, key))
                continue
            seen_in_file.add(key)
            if key in rows:
                failures.append("duplicate-observed-key:cross-file:%s" % key)
                continue
            rows[key] = row
        expected_keys = set(KEYS_OF_FAMILY[fam]) | (
            {SUPPORTING_KEY} if fam == "F2" else set())
        for key in seen_in_file:
            if key not in expected_keys:
                failures.append("extra-row:direct:%s" % key)
        for key in sorted(expected_keys - seen_in_file):
            failures.append("missing-row:direct:%s" % key)

    for key, row in rows.items():
        fam = FAMILY_OF_KEY.get(key, "F2" if key == SUPPORTING_KEY else None)
        if row.get("panel") != fam:
            failures.append("panel-assignment-mismatch:%s:%r" % (key, row.get("panel")))
        if row.get("invocationId") != manifest["families"][fam]["invocationId"]:
            failures.append("row-invocation-mismatch:%s" % key)
        if row.get("evidenceClass") not in EVIDENCE_OK:
            failures.append("invalid-evidence-class:%s" % key)
    return rows, family_docs


# --------------------------------------------------------------------------
# Receipt linkage: the run receipt binds the manifest digest, the per-family
# invocation ids and the actual output digests, so a forged matching label set
# cannot PASS and a replaced or replayed output is rejected.
# --------------------------------------------------------------------------
def load_receipt_strict(receipt_path, manifest, manifest_sha, capture_root, failures):
    with open(receipt_path, "r", encoding="utf-8") as fh:
        text = fh.read()
    try:
        receipt = strict_json_load(text)
    except StrictParseError as exc:
        failures.append("malformed-receipt:%s" % exc)
        return None
    if receipt.get("runId") != manifest["runId"]:
        failures.append("receipt-run-mismatch:%r" % receipt.get("runId"))
    if receipt.get("manifestDigest") != manifest_sha:
        failures.append("receipt-manifest-digest-mismatch")
    fams = receipt.get("families")
    if not isinstance(fams, dict) or sorted(fams) != sorted(FAMILIES):
        failures.append("receipt-families-invalid")
        return receipt
    for fam in FAMILIES:
        entry = fams[fam]
        spec = manifest["families"][fam]
        if not isinstance(entry, dict):
            failures.append("receipt-family-entry-invalid:%s" % fam)
            continue
        if entry.get("invocationId") != spec["invocationId"]:
            failures.append("receipt-invocation-mismatch:%s" % fam)
        if entry.get("output") != spec["file"]:
            failures.append("receipt-output-path-mismatch:%s" % fam)
        out_path = os.path.join(capture_root, spec["file"])
        if not os.path.exists(out_path):
            failures.append("receipt-output-missing:%s" % fam)
            continue
        if entry.get("outputDigest") != sha256_file(out_path):
            failures.append("receipt-output-digest-mismatch:%s" % fam)
        if entry.get("exitCode") != 0:
            failures.append("receipt-nonzero-exit:%s:%r" % (fam, entry.get("exitCode")))
        sel = entry.get("testsSelected")
        pas = entry.get("testsPassed")
        if not type_ok(sel, INT) or sel == 0:
            failures.append("receipt-empty-test-selection:%s" % fam)
        if not type_ok(pas, INT) or sel != pas:
            failures.append("receipt-test-count-mismatch:%s" % fam)
    oracle = receipt.get("oracle")
    if not isinstance(oracle, dict):
        failures.append("receipt-oracle-invalid")
    return receipt


def subject_three_way(manifest, family_docs, subject_root, manifest_sha,
                      receipt, failures):
    """Expected (predeclared) == capture envelope == independently recomputed."""
    expected = manifest["subject"]
    for fam, doc in family_docs.items():
        if doc.get("subject") != expected:
            # already reported by the loader; recorded once more as provenance
            failures.append("subject-three-way:capture-mismatch:%s" % fam)
    for rel, digest in expected.items():
        path = os.path.join(subject_root, rel)
        if not os.path.exists(path):
            failures.append("subject-missing-file:%s" % rel)
            continue
        actual = sha256_file(path)
        if actual != digest:
            failures.append("subject-mismatch:%s" % rel)
    if receipt is not None:
        if receipt.get("manifestDigest") != manifest_sha:
            failures.append("subject-three-way:receipt-manifest-digest")
    return expected


# --------------------------------------------------------------------------
# The strict comparison entry point.  Validation runs strictly in order:
# manifest -> receipt -> observed documents -> oracle rows -> subject
# three-way -> per-field typed projection.
# --------------------------------------------------------------------------
def compare_strict(oracle_text, capture_root, manifest_path, receipt_path,
                   subject_root):
    failures = []
    manifest, manifest_sha = load_expected_manifest(manifest_path, failures)
    if manifest is None:
        return failures, 0, 0, {}
    receipt = load_receipt_strict(receipt_path, manifest, manifest_sha,
                                  capture_root, failures)
    observed, family_docs = load_observed_strict(capture_root, manifest, failures)
    oracle_rows = parse_oracle_strict(oracle_text, failures)
    subject_three_way(manifest, family_docs, subject_root, manifest_sha,
                      receipt, failures)

    for key, row in observed.items():
        validate_fields(key, row, failures)

    compared = 0
    matched = 0
    detail = {}
    for key in PANEL_KEYS:
        if key not in oracle_rows or key not in observed:
            continue
        orow = oracle_rows[key]
        try:
            proj = project(key, observed[key])
        except KeyError as exc:
            failures.append("missing-field:direct:%s:%s" % (key, exc))
            continue
        key_detail = {}
        for field in oracle_fields_for(key):
            compared += 1
            oval = orow.get(field)
            if oval is None:
                failures.append("missing-field:model:%s:%s" % (key, field))
                key_detail[field] = "missing-model"
                continue
            if not oracle_domain_ok(field, oval):
                failures.append("invalid-oracle-domain:%s:%s=%s" % (key, field, oval))
                key_detail[field] = "invalid-model-domain"
                continue
            pval = proj.get(field)
            if pval is None:
                failures.append("missing-field:direct:%s:%s" % (key, field))
                key_detail[field] = "missing-direct"
                continue
            if convert_oracle(field, oval) != pval:
                failures.append("mismatch:%s:%s=%s:%s" % (key, field, pval, oval))
                key_detail[field] = "mismatch"
            else:
                matched += 1
                key_detail[field] = "match"
        detail[key] = key_detail
    if SUPPORTING_KEY in observed:
        validate_fields(SUPPORTING_KEY, observed[SUPPORTING_KEY], failures)
        if observed[SUPPORTING_KEY].get("panel") != "F2":
            failures.append("supporting-panel-mismatch")
    return failures, compared, matched, detail


def main(argv):
    """CLI entry point.  --capture/--manifest/--receipt/--oracle/--subject-root."""
    opts = {}
    i = 1
    while i < len(argv):
        if argv[i].startswith("--") and i + 1 < len(argv):
            opts[argv[i][2:]] = argv[i + 1]
            i += 2
        else:
            raise SystemExit("usage: --capture DIR --manifest FILE --receipt FILE "
                             "--oracle FILE --subject-root DIR [--report FILE]")
    for required in ("capture", "manifest", "receipt", "oracle", "subject-root"):
        if required not in opts:
            raise SystemExit("missing --%s" % required)
    with open(opts["oracle"], "r", encoding="utf-8") as fh:
        oracle_text = fh.read()
    failures, compared, matched, detail = compare_strict(
        oracle_text, opts["capture"], opts["manifest"], opts["receipt"],
        opts["subject-root"])
    lines = []
    for f in failures:
        lines.append("C3_STRICT|failure=%s" % f)
    for key in PANEL_KEYS:
        d = detail.get(key)
        if not d:
            continue
        lines.append("C3_STRICT|key=%s|fields=%s"
                     % (key, ",".join("%s:%s" % (k, d[k]) for k in sorted(d))))
    lines.append("C3_STRICT|BASELINE|keys=%d|fieldsCompared=%d|fieldsMatched=%d"
                 "|failures=%d|result=%s"
                 % (len(PANEL_KEYS), compared, matched, len(failures),
                    "PASS" if not failures else "FAIL"))
    if "report" in opts:
        with open(opts["report"], "w", encoding="utf-8") as fh:
            fh.write("\n".join(lines) + "\n")
    print("\n".join(lines))
    return 0 if not failures else 1


if __name__ == "__main__":
    import sys as _sys
    _sys.exit(main(_sys.argv))

