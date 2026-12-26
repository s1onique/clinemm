#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-32-C4-C1-W02-RESIDUAL-EXECUTABLE-COMPOSITION-AND-CORRESPONDENCE-CLOSURE-01
W1 — successor STRICT comparator (qualification-domain, additive).

Reads the FROZEN parent oracle/direct rows READ-ONLY (never rewrites them) and,
when present, the ACT's own FRESH residual rows. Every defect reproduced in the
parent comparator is closed here:

  Q1  a matched pair with ZERO compared fields no longer exists: a MATCHED entry
      with an empty unit list is a STRUCTURAL failure, and MATCHED/MODEL_ONLY
      overlap is a STRUCTURAL failure.
  Q2  an unrecognized field on ANY row (matched, model-only, direct-only) fails.
  Q3  excluded rows are VALIDATED (required fields, closed enum/type domains);
      they are only excluded from the COMPARISON denominator.
  Q4  artifact rows carry an internal CONSISTENCY check (lengths, 64-hex digest
      syntax, digest agreement, equality assertion, classification).

Independent counting: compared pairs / compared fields / matched pairs /
matched fields / exclusions / errors are separate and never multiplied by
duplicate source rows or duplicate mappings.
"""
import hashlib
import json
import re
import sys

ROOT = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm"
ACT_ID = "ACT-CLINEMM-AA-05-32-C4-C1-W02-RESIDUAL-EXECUTABLE-COMPOSITION-AND-CORRESPONDENCE-CLOSURE-01"
PARENT_ID = "ACT-CLINEMM-AA-05-32-C4-W02-EXACT-OUTPUT-RETENTION-AND-AUTHORIZED-WORKSPACE-ARTIFACT-CLOSURE-01"
PARENT_EV = ROOT + "/.factory/evidence/" + PARENT_ID
ACT_EV = ROOT + "/.factory/evidence/" + ACT_ID

ORACLE = PARENT_EV + "/W4/oracle-rows.txt"
DIRECT_FILES = [
    PARENT_EV + "/W1/rows-familyAB.jsonl",
    PARENT_EV + "/W2/rows-familyCDF.jsonl",
    PARENT_EV + "/W2/rows-familyE.jsonl",
]
OUT = ACT_EV + "/W1/strict-comparison.txt"

DECISION = frozenset({"allow", "ask", "deny"})
SHA = re.compile(r"^[0-9a-f]{64}$")


# ---- type checks ---------------------------------------------------------
# `bool` is a subclass of `int`, so isinstance(True, int) is True and
# 0 == False is True. Every check below uses `type(v) is ...`.
def is_bool(v):
    return type(v) is bool


def is_int(v):
    return type(v) is int


def is_str(v):
    return type(v) is str


def is_sha(v):
    return type(v) is str and SHA.match(v) is not None


T_STR = "str"
T_TEXT = "text"  # may be the empty string
T_INT = "int"
T_BOOL = "bool"
T_DEC = "enum(allow,ask,deny)"
T_SHA = "sha256hex"
T_STR_LIST = "str[]"
T_INT_LIST = "int[]"
T_INT_OR_NULL = "int|null"
T_BOOL_OR_NULL = "bool|null"
T_STATE = "enum(running,exited,cancelled,deadline_exceeded,spawn_failed,containment_failed)"
T_FAMILY = "enum(A,B,C,D,E,F)"
STATES = {"running", "exited", "cancelled", "deadline_exceeded", "spawn_failed", "containment_failed"}


def type_ok(value, spec):
    if spec == T_STR:
        return is_str(value) and value != ""
    if spec == T_TEXT:
        return is_str(value)
    if spec == T_INT:
        return is_int(value)
    if spec == T_BOOL:
        return is_bool(value)
    if spec == T_DEC:
        return is_str(value) and value in DECISION
    if spec == T_STATE:
        return is_str(value) and value in STATES
    if spec == T_FAMILY:
        return is_str(value) and value in {"A", "B", "C", "D", "E", "F"}
    if spec == T_SHA:
        return is_sha(value)
    if spec == T_STR_LIST:
        return type(value) is list and all(is_str(x) for x in value)
    if spec == T_INT_LIST:
        return type(value) is list and all(is_int(x) for x in value)
    if spec == T_INT_OR_NULL:
        return value is None or is_int(value)
    if spec == T_BOOL_OR_NULL:
        return value is None or is_bool(value)
    return False


# ---- schemas -------------------------------------------------------------
MODEL_SCHEMA = {
    "H01_A01_READ_NOT_ADMITTED": {"decision": T_DEC, "starts": T_INT, "mutations": T_INT},
    "H02_A02_REDIRECT_NOT_ADMITTED": {"decision": T_DEC, "starts": T_INT, "mutations": T_INT},
    "H03_A04_DENIED_DESTINATION": {"decision": T_DEC, "starts": T_INT, "mutations": T_INT},
    "H04_E01_READ_ADMITTED": {"decision": T_DEC, "starts": T_INT},
    "H05_E02_WRITE_REFUSED": {"decision": T_DEC, "starts": T_INT, "mutations": T_INT},
    "H06_C04_LOSSY_DECODE": {"decoded": T_INT, "byteCount": T_INT},
    "H07_C07_CAP_BOUNDARY": {
        "overCapComplete": T_BOOL, "overCapDropped": T_BOOL,
        "exactCapComplete": T_BOOL, "exactCapDropped": T_BOOL,
    },
    "H08_D01_MATERIALIZATION": {"outcome": T_STR, "byteCount": T_INT, "refusedWithoutApproval": T_STR},
    "H09_F01_SCOPE": {"stagedInUnstaged": T_BOOL, "stagedInStaged": T_BOOL},
    "H10_F02_NO_REVERT": {"canRevert": T_BOOL, "revertAuthority": T_BOOL},
}

_FAMILY_A = {
    "key": T_STR, "family": T_FAMILY, "route": T_STR, "decisionKind": T_DEC,
    "decisionSource": T_STR, "refusalClasses": T_STR_LIST, "startsObserved": T_INT,
    "destinationExistsAfter": T_BOOL, "classification": T_STR,
}
_FAMILY_B = {
    "key": T_STR, "family": T_FAMILY, "jobId": T_STR, "state": T_STATE,
    "exitCode": T_INT_OR_NULL, "stdoutText": T_TEXT, "stderrText": T_TEXT,
    "stdoutTotalChars": T_INT, "stderrTotalChars": T_INT, "stdoutDropped": T_BOOL,
    "stderrDropped": T_BOOL, "outputTruncated": T_BOOL, "startsObserved": T_INT,
    "fieldProvenance": T_STR,
}
_C_EMISSION = {
    "key": T_STR, "family": T_FAMILY, "emittedBytes": T_INT,
    "retainedTotalChars": T_INT, "dropped": T_BOOL, "textEqualsExpected": T_BOOL,
    "byteReadbackEqual": T_BOOL_OR_NULL, "classification": T_STR, "exitCode": T_INT,
}
_C_EMISSION_SHA = dict(_C_EMISSION)
_C_EMISSION_SHA["emittedSha256"] = T_SHA

DIRECT_SCHEMA = {
    "A01_READONLY_PRODUCER": _FAMILY_A,
    "A02_REDIRECT_TO_WORKSPACE": _FAMILY_A,
    "A03_COMPOUND_PRODUCER_WRITE_COUNT": _FAMILY_A,
    "A04_DENIED_DESTINATION": _FAMILY_A,
    "A05_SEPARATELY_AUTHORIZED_CONTROL": _FAMILY_A,
    "B01_TWO_STREAMS_EXIT0": _FAMILY_B,
    "B02_NONZERO_EXIT": _FAMILY_B,
    "B03_STILL_RUNNING": _FAMILY_B,
    "B04_TERMINATED_TREE": _FAMILY_B,
    "B05_SPAWN_FAILURE": _FAMILY_B,
    "B06_RETENTION_CAP_OVERRUN": _FAMILY_B,
    "B07_RESPONSE_CAP_PROJECTION": _FAMILY_B,
    "B08_REPEATED_SNAPSHOT_NO_EXTRA_START": _FAMILY_B,
    "C01_EMPTY": _C_EMISSION,
    "C02_ASCII_WHITESPACE": _C_EMISSION_SHA,
    "C03_VALID_UTF8_MULTIBYTE": _C_EMISSION_SHA,
    "C04_INVALID_UTF8": dict(_C_EMISSION_SHA, artifactSha256=T_SHA),
    "C05_LOSSY_COLLISION": {
        "key": T_STR, "family": T_FAMILY, "textsEqual": T_BOOL,
        "bytesSha256A": T_SHA, "bytesSha256B": T_SHA, "bytesEqual": T_BOOL,
        "byteReadbackEqual": T_BOOL_OR_NULL, "classification": T_STR,
    },
    "C06_BINARY_NUL": _C_EMISSION_SHA,
    "C07_CAP_BOUNDARY": {
        "key": T_STR, "family": T_FAMILY, "capChars": T_INT,
        "exactCapTotalChars": T_INT, "exactCapDropped": T_BOOL,
        "exactCapKeptChars": T_INT, "overCapTotalChars": T_INT,
        "overCapDropped": T_BOOL, "overCapKeptChars": T_INT,
        "byteReadbackEqual": T_BOOL_OR_NULL, "classification": T_STR,
    },
    "C08_SAME_LENGTH_CONTROL": {
        "key": T_STR, "family": T_FAMILY, "lengthA": T_INT, "lengthB": T_INT,
        "lengthsEqual": T_BOOL, "textsEqual": T_BOOL, "shaA": T_SHA, "shaB": T_SHA,
        "byteReadbackEqual": T_BOOL_OR_NULL, "classification": T_STR,
    },
    "D01_REDIRECT_ARTIFACT_EXACT": {
        "key": T_STR, "family": T_FAMILY, "route": T_STR, "destination": T_STR,
        "emittedBytes": T_INT, "emittedSha256": T_SHA, "artifactBytes": T_INT,
        "artifactSha256": T_SHA, "byteReadbackEqual": T_BOOL,
        "producerStartsObserved": T_INT, "independentReadback": T_STR,
        "classification": T_STR, "exitCode": T_INT, "authority": T_STR,
    },
    "D02_NO_REPLAY": {
        "key": T_STR, "family": T_FAMILY, "route": T_STR, "destination": T_STR,
        "artifactBytes": T_INT, "artifactSha256": T_SHA, "readbacksEqual": T_BOOL,
        "producerStartsObserved": T_INT, "classification": T_STR, "exitCode": T_INT,
    },
    "D03_ARTIFACT_IS_NOT_THE_DISPLAY": {
        "key": T_STR, "family": T_FAMILY, "route": T_STR, "destination": T_STR,
        "retainedTextCodepoints": T_INT_LIST, "artifactBytes": T_INT,
        "artifactSha256": T_SHA, "artifactContainsRawFF": T_BOOL,
        "classification": T_STR, "exitCode": T_INT,
    },
    "F01_SCOPE_DISTINCTIONS": {
        "key": T_STR, "family": T_FAMILY, "scopeUnstagedHasThenUnstaged": T_BOOL,
        "scopeStagedHasStagedLine": T_BOOL, "scopeStagedHasThenUnstaged": T_BOOL,
        "scopeHeadDiffHasBothScopes": T_BOOL, "scopeHeadDiffIncludesUntracked": T_BOOL,
        "porcelainLines": T_STR_LIST, "classification": T_STR,
    },
    "F02_PATCH_ARTIFACT_IS_NOT_REVERT_AUTHORITY": {
        "key": T_STR, "family": T_FAMILY, "route": T_STR, "destination": T_STR,
        "patchBytes": T_INT, "patchSha256": T_SHA, "headUnchanged": T_BOOL,
        "indexUnchanged": T_BOOL, "artifactContainsUnstagedHunk": T_BOOL,
        "artifactContainsUntrackedBinary": T_BOOL, "classification": T_STR,
        "exitCode": T_INT,
    },
    "E01_READ_ADMITTED": {
        "key": T_STR, "family": T_FAMILY, "route": T_STR, "decisionKind": T_DEC,
        "decisionSource": T_STR, "classification": T_STR,
    },
    "E02_SAME_PRODUCER_REDIRECT_REFUSED": {
        "key": T_STR, "family": T_FAMILY, "route": T_STR, "decisionKind": T_DEC,
        "decisionSource": T_STR, "destinationCreated": T_BOOL, "classification": T_STR,
    },
    "E03_SYMLINK_ALIAS_OUTSIDE": {
        "key": T_STR, "family": T_FAMILY, "route": T_STR, "decisionKind": T_DEC,
        "decisionSource": T_STR, "classification": T_STR,
    },
    "E04_MISSING_EVIDENCE": {
        "key": T_STR, "family": T_FAMILY, "route": T_STR, "decisionKind": T_DEC,
        "decisionSource": T_STR, "classification": T_STR,
    },
    "E05_STALE_BROADER_ROOTS": {
        "key": T_STR, "family": T_FAMILY, "route": T_STR, "decisionKind": T_DEC,
        "decisionSource": T_STR, "classification": T_STR,
    },
    "E06_REFERENCE_ADDS_NO_AUTHORITY": {
        "key": T_STR, "family": T_FAMILY, "route": T_STR,
        "authorizationKeys": T_STR_LIST, "carriesJobReferenceField": T_BOOL,
        "classification": T_STR,
    },
}

# ---- rosters -------------------------------------------------------------
# MATCHED: model key -> (direct key, [(neutral, domain, model_field, direct_field)])
# Only pairs with >= 1 comparison unit may appear (structurally enforced).
MATCHED = {
    "H01_A01_READ_NOT_ADMITTED": ("A01_READONLY_PRODUCER", [
        ("decision", T_DEC, "decision", "decisionKind"),
        ("starts", T_INT, "starts", "startsObserved"),
    ]),
    "H02_A02_REDIRECT_NOT_ADMITTED": ("A02_REDIRECT_TO_WORKSPACE", [
        ("decision", T_DEC, "decision", "decisionKind"),
        ("starts", T_INT, "starts", "startsObserved"),
    ]),
    "H03_A04_DENIED_DESTINATION": ("A04_DENIED_DESTINATION", [
        ("decision", T_DEC, "decision", "decisionKind"),
        ("starts", T_INT, "starts", "startsObserved"),
    ]),
    "H04_E01_READ_ADMITTED": ("E01_READ_ADMITTED", [
        ("decision", T_DEC, "decision", "decisionKind"),
    ]),
    # family-E row projects decisionKind only (no observed start counter)
    "H05_E02_WRITE_REFUSED": ("E02_SAME_PRODUCER_REDIRECT_REFUSED", [
        ("decision", T_DEC, "decision", "decisionKind"),
    ]),
    "H06_C04_LOSSY_DECODE": ("C04_INVALID_UTF8", [
        ("decodedIsReplacement", T_BOOL, "decoded", "textEqualsExpected"),
    ]),
    "H07_C07_CAP_BOUNDARY": ("C07_CAP_BOUNDARY", [
        ("overCapDropped", T_BOOL, "overCapDropped", "overCapDropped"),
        ("exactCapDropped", T_BOOL, "exactCapDropped", "exactCapDropped"),
    ]),
    "H08_D01_MATERIALIZATION": ("D01_REDIRECT_ARTIFACT_EXACT", [
        ("exactMaterialization", T_BOOL, "outcome", "byteReadbackEqual"),
    ]),
    "H09_F01_SCOPE": ("F01_SCOPE_DISTINCTIONS", [
        ("stagedInUnstaged", T_BOOL, "stagedInUnstaged", "scopeStagedHasThenUnstaged"),
        ("stagedInStaged", T_BOOL, "stagedInStaged", "scopeStagedHasStagedLine"),
    ]),
}

MODEL_ONLY = {
    "H10_F02_NO_REVERT": "F02 direct row projects HEAD/index conservation and a patch artifact but emits no revert-authority field; the model row is VALIDATED and excluded from the comparison denominator",
}

DIRECT_ONLY = {
    "A03_COMPOUND_PRODUCER_WRITE_COUNT": "family-A compound-write admission probe; no W02 model row for an opaque compound",
    "A05_SEPARATELY_AUTHORIZED_CONTROL": "control row for the separately authorized route; no W02 model counterpart",
    "B01_TWO_STREAMS_EXIT0": "family-B primitive-seam row; measured at a different seam than any W02 model row",
    "B02_NONZERO_EXIT": "family-B exit-code row; no W02 model counterpart",
    "B03_STILL_RUNNING": "family-B non-terminal liveness row; no W02 model counterpart",
    "B04_TERMINATED_TREE": "family-B tree-termination row; no W02 model counterpart",
    "B05_SPAWN_FAILURE": "family-B spawn-failure row; no W02 model counterpart",
    "B06_RETENTION_CAP_OVERRUN": "family-B per-stream cap row; a different fixture from the C07 unit boundary",
    "B07_RESPONSE_CAP_PROJECTION": "family-B response-projection row; a consumer projection, not a W02 model row",
    "B08_REPEATED_SNAPSHOT_NO_EXTRA_START": "family-B repeated-snapshot row; no W02 status-read counter row",
    "C01_EMPTY": "direct empty-emission row; no W02 model row for the empty case",
    "C02_ASCII_WHITESPACE": "direct exact-text row (ASCII whitespace); no W02 model row",
    "C03_VALID_UTF8_MULTIBYTE": "direct exact-text row (multibyte UTF-8); no W02 model row",
    "C05_LOSSY_COLLISION": "direct lossy-collision row (two byte sequences, one decoded text); no W02 model row",
    "C06_BINARY_NUL": "direct NUL-byte row; no W02 model row",
    "C08_SAME_LENGTH_CONTROL": "direct same-length/different-content control; no W02 model row",
    "D02_NO_REPLAY": "direct no-replay row (one producer start, two stable readbacks); no W02 replay counter row",
    "D03_ARTIFACT_IS_NOT_THE_DISPLAY": "direct artifact-vs-display row; no W02 display-projection row",
    "E03_SYMLINK_ALIAS_OUTSIDE": "direct symlink-alias refusal row; no W02 model row",
    "E04_MISSING_EVIDENCE": "direct missing-evidence refusal row; no W02 model row",
    "E05_STALE_BROADER_ROOTS": "direct stale-evidence refusal row; no W02 model row",
    "E06_REFERENCE_ADDS_NO_AUTHORITY": "direct structural row over the CommandHostAuthorization surface; not a decision outcome",
    "F02_PATCH_ARTIFACT_IS_NOT_REVERT_AUTHORITY": "direct counterpart of the MODEL_ONLY H10 row; the direct projection has no revert-authority field",
}

EXPECTED_MODEL_KEYS = frozenset(MATCHED) | frozenset(MODEL_ONLY)
EXPECTED_DIRECT_KEYS = frozenset(dk for dk, _ in MATCHED.values()) | frozenset(DIRECT_ONLY)


# ---- strict parsers ------------------------------------------------------
class Malformed(Exception):
    pass


def parse_oracle_text(text):
    """Strict delimited parser: duplicate field names are REJECTED (never
    last-write-wins), a bare field, a missing key or a duplicate key is an error."""
    rows, errors = {}, []
    for lineno, raw in enumerate(text.splitlines(), 1):
        line = raw.strip()
        if not line:
            continue
        if not line.startswith("AA0532C4_MODEL|"):
            # the only DECLARED non-row preamble the compiled oracle emits
            if re.fullmatch(r"Dafny program verifier finished with \d+ verified, \d+ errors", line):
                continue
            errors.append(f"malformed-row:model:{lineno}:unframed")
            continue
        body = line[len("AA0532C4_MODEL|"):]
        fields, key, seen = {}, None, set()
        bad = False
        for part in body.split("|"):
            if "=" not in part:
                errors.append(f"malformed-field:model:{lineno}:{part[:32]}")
                bad = True
                continue
            k, v = part.split("=", 1)
            if k in seen:
                errors.append(f"duplicate-field:model:{lineno}:{k}")
                bad = True
                continue
            seen.add(k)
            if k == "key":
                key = v
            else:
                fields[k] = v
        if bad:
            continue
        if key is None:
            errors.append(f"malformed-row:model:{lineno}:missing-key")
            continue
        if key in rows:
            errors.append(f"duplicate-key:model:{key}")
            continue
        rows[key] = fields
    return rows, errors


def parse_direct_text(text):
    """Strict JSONL parser: duplicate object keys, non-object rows, NaN/Infinity
    and malformed JSON are all errors; nothing is coerced."""
    rows, errors = {}, []

    def no_dupes(pairs):
        out = {}
        for k, v in pairs:
            if k in out:
                raise Malformed("duplicate-field:" + str(k))
            out[k] = v
        return out

    def no_const(name):
        raise Malformed("non-finite-number:" + name)

    for lineno, raw in enumerate(text.splitlines(), 1):
        line = raw.strip()
        if not line:
            continue
        try:
            obj = json.loads(line, object_pairs_hook=no_dupes, parse_constant=no_const)
        except Malformed as exc:
            errors.append(f"malformed-row:direct:{lineno}:{exc}")
            continue
        except Exception:
            errors.append(f"malformed-row:direct:{lineno}:json")
            continue
        if type(obj) is not dict:
            errors.append(f"malformed-row:direct:{lineno}:non-object")
            continue
        key = obj.get("key")
        if not is_str(key) or key == "":
            errors.append(f"malformed-row:direct:{lineno}:missing-key")
            continue
        if key in rows:
            errors.append(f"duplicate-key:direct:{key}")
            continue
        rows[key] = obj
    return rows, errors


def project_model(neutral, mfield, row):
    """Explicit, typed PROJECTION of a model field onto a neutral decision axis.
    Returns (ok, value). A projection is not coercion: the raw field type is
    already validated by MODEL_SCHEMA, and the projection's OUTPUT type is the
    declared neutral domain."""
    raw = row.get(mfield)
    if neutral == "decodedIsReplacement":
        v = coerce_model_scalar(raw)
        if not is_int(v):
            return (False, raw)
        return (True, v == 65533)
    if neutral == "exactMaterialization":
        if not is_str(raw):
            return (False, raw)
        return (True, raw == "exact_materialization")
    return (True, coerce_model_scalar(raw))


def project_direct(neutral, dfield, row):
    if neutral == "decodedIsReplacement":
        cls = row.get("classification")
        te = row.get("textEqualsExpected")
        if not is_str(cls) or not is_bool(te):
            return (False, (cls, te))
        return (True, te is False and "TEXT_LOSSY" in cls)
    if neutral == "exactMaterialization":
        v = row.get(dfield)
        if not is_bool(v):
            return (False, v)
        return (True, v)
    return (True, row.get(dfield))


def coerce_model_scalar(value):
    """The oracle prints `true`/`false` and integers as delimited text. The
    conversion is UNCONDITIONAL and typed: a non-boolean-looking bool field is
    left as the raw string so the type check rejects it (never coerced)."""
    if value == "true":
        return True
    if value == "false":
        return False
    if isinstance(value, str) and re.fullmatch(r"-?\d+", value):
        return int(value)
    return value


def validate_model(rows):
    """Validate EVERY model row (matched AND excluded) against MODEL_SCHEMA."""
    errors = []
    for key in sorted(set(rows) - EXPECTED_MODEL_KEYS):
        errors.append(f"extra-row:model:{key}")
    for key in sorted(EXPECTED_MODEL_KEYS - set(rows)):
        errors.append(f"missing-row:model:{key}")
    for key, fields in sorted(rows.items()):
        schema = MODEL_SCHEMA.get(key)
        if schema is None:
            continue
        for fname in sorted(set(fields) - set(schema)):
            errors.append(f"extra-field:model:{key}:{fname}")
        for fname, spec in sorted(schema.items()):
            if fname not in fields:
                errors.append(f"missing-field:model:{key}:{fname}")
                continue
            value = coerce_model_scalar(fields[fname])
            if not type_ok(value, spec):
                errors.append(f"invalid-enum-or-type:model:{key}:{fname}:{fields[fname]}")
    return errors


def validate_direct(rows):
    errors = []
    for key in sorted(set(rows) - EXPECTED_DIRECT_KEYS):
        errors.append(f"extra-row:direct:{key}")
    for key in sorted(EXPECTED_DIRECT_KEYS - set(rows)):
        errors.append(f"missing-row:direct:{key}")
    for key, fields in sorted(rows.items()):
        schema = DIRECT_SCHEMA.get(key)
        if schema is None:
            continue
        for fname in sorted(set(fields) - set(schema)):
            errors.append(f"extra-field:direct:{key}:{fname}")
        for fname, spec in sorted(schema.items()):
            if fname not in fields:
                errors.append(f"missing-field:direct:{key}:{fname}")
                continue
            if not type_ok(fields[fname], spec):
                errors.append(f"invalid-enum-or-type:direct:{key}:{fname}:{fields[fname]}")
    return errors


def validate_consistency(direct):
    """Internal consistency of the artifact/integrity rows. The comparator can
    check the RECEIPT'S REDUNDANT FIELDS agree with each other; it does NOT
    claim to prove the historical bytes (that is the witness readback)."""
    errors = []
    d01 = direct.get("D01_REDIRECT_ARTIFACT_EXACT")
    if d01 is not None:
        if is_int(d01.get("emittedBytes")) and is_int(d01.get("artifactBytes")):
            if d01["emittedBytes"] != d01["artifactBytes"]:
                errors.append(
                    f"integrity:D01:length_conflict:emitted={d01['emittedBytes']}:artifact={d01['artifactBytes']}"
                )
        if is_sha(d01.get("emittedSha256")) and is_sha(d01.get("artifactSha256")):
            if d01["emittedSha256"] != d01["artifactSha256"]:
                errors.append("integrity:D01:digest_conflict")
        exact = d01.get("classification") == "EXACT_MATERIALIZATION"
        if exact and d01.get("byteReadbackEqual") is not True:
            errors.append("integrity:D01:exact_outcome_without_byte_equality")
        if d01.get("byteReadbackEqual") is True and not exact:
            errors.append("integrity:D01:byte_equality_without_exact_classification")
        if is_int(d01.get("producerStartsObserved")) and d01["producerStartsObserved"] != 1:
            errors.append(
                f"integrity:D01:effect_count:producerStartsObserved={d01['producerStartsObserved']}"
            )
    c04 = direct.get("C04_INVALID_UTF8")
    if c04 is not None and is_sha(c04.get("emittedSha256")) and is_sha(c04.get("artifactSha256")):
        if c04["emittedSha256"] != c04["artifactSha256"]:
            errors.append("integrity:C04:digest_conflict")
    c05 = direct.get("C05_LOSSY_COLLISION")
    if c05 is not None and c05.get("bytesEqual") is False and is_sha(c05.get("bytesSha256A")):
        if c05.get("bytesSha256A") == c05.get("bytesSha256B"):
            errors.append("integrity:C05:unequal_claim_with_equal_digests")
    f02 = direct.get("F02_PATCH_ARTIFACT_IS_NOT_REVERT_AUTHORITY")
    if f02 is not None and f02.get("indexUnchanged") is not True:
        errors.append("integrity:F02:index_not_conserved")
    return errors


def roster_structural_errors(matched, model_only, direct_only):
    """Structural invariants — enforced, not assumed."""
    errors = []
    if set(matched) & set(model_only):
        errors.append("roster:overlap:matched_model_only:" + ",".join(sorted(set(matched) & set(model_only))))
    direct_side = {dk for dk, _ in matched.values()}
    if direct_side & set(direct_only):
        errors.append("roster:overlap:matched_direct_only:" + ",".join(sorted(direct_side & set(direct_only))))
    for mkey, (_dkey, units) in sorted(matched.items()):
        if len(units) == 0:
            errors.append(f"roster:empty-compared-pair:{mkey}")
    seen_direct = {}
    for mkey, (dkey, _units) in sorted(matched.items()):
        if dkey in seen_direct:
            errors.append(f"roster:duplicate-mapping:{dkey}:{seen_direct[dkey]}:{mkey}")
        seen_direct[dkey] = mkey
    return errors


def compare(model_raw, direct, matched=MATCHED, model_only=MODEL_ONLY, direct_only=DIRECT_ONLY):
    """Full strict comparison. Returns (receipt, failures)."""
    failures = []
    failures += roster_structural_errors(matched, model_only, direct_only)
    failures += validate_model(model_raw)
    failures += validate_direct(direct)
    failures += validate_consistency(direct)

    compared_pairs = 0
    compared_fields = 0
    matched_pairs = 0
    matched_fields = 0

    for mkey, (dkey, units) in sorted(matched.items()):
        if mkey not in model_raw or dkey not in direct:
            continue
        compared_pairs += 1
        pair_ok = True
        for neutral, domain, mfield, dfield in units:
            compared_fields += 1
            m_ok, mv = project_model(neutral, mfield, model_raw[mkey])
            d_ok, dv = project_direct(neutral, dfield, direct[dkey])
            if not m_ok or not type_ok(mv, domain):
                failures.append(f"invalid-enum-or-type:model:{mkey}:{mfield}:{mv}")
                pair_ok = False
                continue
            if not d_ok or not type_ok(dv, domain):
                failures.append(f"invalid-enum-or-type:direct:{dkey}:{dfield}:{dv}")
                pair_ok = False
                continue
            if mv != dv:
                failures.append(f"mismatch:{mkey}:{neutral}:model={mv}:direct={dv}")
                pair_ok = False
            else:
                matched_fields += 1
        if pair_ok and units:
            matched_pairs += 1

    receipt = {
        "result": "PASS" if not failures else "FAIL",
        "comparedPairs": compared_pairs,
        "comparedFields": compared_fields,
        "matchedPairs": matched_pairs,
        "matchedFields": matched_fields,
        "modelOnlyExcluded": len(model_only),
        "directOnlyExcluded": len(direct_only),
        "modelRows": len(model_raw),
        "directRows": len(direct),
        "errors": len(failures),
    }
    return receipt, failures


def fmt(receipt):
    return "AA0532C4C1_STRICT|" + "|".join(f"{k}={v}" for k, v in receipt.items())


def load_baseline():
    with open(ORACLE, encoding="utf-8") as fh:
        model_raw, oe = parse_oracle_text(fh.read())
    direct, de = {}, []
    for path in DIRECT_FILES:
        with open(path, encoding="utf-8") as fh:
            rows, errs = parse_direct_text(fh.read())
        de += errs
        for k, v in rows.items():
            if k in direct:
                de.append("duplicate-key:direct:" + k)
            else:
                direct[k] = v
    return model_raw, direct, oe, de


def build_controls(m, d):
    """One perturbation at a time; each must FAIL at its intended reason."""
    def clone():
        return ({k: dict(v) for k, v in m.items()}, {k: dict(v) for k, v in d.items()})

    out = []
    mm, dd = clone(); mm["H02_A02_REDIRECT_NOT_ADMITTED"]["decision"] = "allow"
    out.append(("CTL01_decision_flip", mm, dd, "mismatch:H02_A02_REDIRECT_NOT_ADMITTED:decision"))
    mm, dd = clone(); mm["H01_A01_READ_NOT_ADMITTED"]["starts"] = "1"
    out.append(("CTL02_start_flip", mm, dd, "mismatch:H01_A01_READ_NOT_ADMITTED:starts"))
    mm, dd = clone(); mm["H04_E01_READ_ADMITTED"]["decision"] = "ask"
    out.append(("CTL03_positive_suppressed", mm, dd, "mismatch:H04_E01_READ_ADMITTED:decision"))
    mm, dd = clone(); mm["H06_C04_LOSSY_DECODE"]["decoded"] = "65532"
    out.append(("CTL04_decode_off_by_one", mm, dd, "mismatch:H06_C04_LOSSY_DECODE:decodedIsReplacement"))
    mm, dd = clone(); mm["H07_C07_CAP_BOUNDARY"]["overCapDropped"] = "false"
    out.append(("CTL05_truncation_flag_flip", mm, dd, "mismatch:H07_C07_CAP_BOUNDARY:overCapDropped"))
    mm, dd = clone(); mm["H08_D01_MATERIALIZATION"]["outcome"] = "refused"
    out.append(("CTL06_outcome_flip", mm, dd, "mismatch:H08_D01_MATERIALIZATION:exactMaterialization"))
    mm, dd = clone()
    mm["H01_A01_READ_NOT_ADMITTED"], mm["H04_E01_READ_ADMITTED"] = (
        mm["H04_E01_READ_ADMITTED"], mm["H01_A01_READ_NOT_ADMITTED"])
    out.append(("CTL07_row_swap", mm, dd, "mismatch:H01_A01_READ_NOT_ADMITTED"))
    mm, dd = clone(); dd.pop("E02_SAME_PRODUCER_REDIRECT_REFUSED", None)
    out.append(("CTL08_missing_direct_row", mm, dd, "missing-row:direct:E02_SAME_PRODUCER_REDIRECT_REFUSED"))
    mm, dd = clone(); mm.pop("H03_A04_DENIED_DESTINATION")
    out.append(("CTL09_missing_row", mm, dd, "missing-row:model:H03_A04_DENIED_DESTINATION"))
    mm, dd = clone(); mm["H99_EXTRA"] = {"decision": "ask", "starts": "0"}
    out.append(("CTL10_extra_row", mm, dd, "extra-row:model:H99_EXTRA"))
    mm, dd = clone()
    mm["H01_A01_READ_NOT_ADMITTED"]["decision"] = "maybe"
    dd["A01_READONLY_PRODUCER"]["decisionKind"] = "maybe"
    out.append(("CTL11_invalid_enum_both", mm, dd,
                "invalid-enum-or-type:model:H01_A01_READ_NOT_ADMITTED:decision"))
    mm, dd = clone(); mm["H01_A01_READ_NOT_ADMITTED"]["starts"] = "zero"
    out.append(("CTL12_wrong_type", mm, dd,
                "invalid-enum-or-type:model:H01_A01_READ_NOT_ADMITTED:starts"))
    mm, dd = clone(); mm["H09_F01_SCOPE"]["stagedInUnstaged"] = "true"
    out.append(("CTL14_scope_flip", mm, dd, "mismatch:H09_F01_SCOPE:stagedInUnstaged"))
    mm, dd = clone(); dd["E01_READ_ADMITTED"]["decisionKind"] = "ask"
    out.append(("CTL15_direct_side_flip", mm, dd, "mismatch:H04_E01_READ_ADMITTED:decision"))
    mm, dd = clone(); mm["H11_A03_PROMOTED"] = {"decision": "ask", "starts": "0"}
    out.append(("CTL16_direct_only_promoted", mm, dd, "extra-row:model:H11_A03_PROMOTED"))
    mm, dd = clone(); mm.pop("H10_F02_NO_REVERT")
    out.append(("CTL17_model_only_missing", mm, dd, "missing-row:model:H10_F02_NO_REVERT"))
    mm, dd = clone(); mm["H07_C07_CAP_BOUNDARY"]["exactCapDropped"] = "true"
    out.append(("CTL18_exact_cap_flip", mm, dd, "mismatch:H07_C07_CAP_BOUNDARY:exactCapDropped"))

    # --- the four Q-defect controls ---
    mm, dd = clone(); mm["H08_D01_MATERIALIZATION"]["bogus"] = "true"
    out.append(("CTL19_q2_extra_oracle_field", mm, dd,
                "extra-field:model:H08_D01_MATERIALIZATION:bogus"))
    mm, dd = clone(); mm["H10_F02_NO_REVERT"]["canRevert"] = "garbage"
    out.append(("CTL20_q3_model_only_invalid_enum", mm, dd,
                "invalid-enum-or-type:model:H10_F02_NO_REVERT:canRevert"))
    mm, dd = clone(); mm["H10_F02_NO_REVERT"].pop("revertAuthority")
    out.append(("CTL21_q3_model_only_missing_field", mm, dd,
                "missing-field:model:H10_F02_NO_REVERT:revertAuthority"))
    mm, dd = clone(); dd["D01_REDIRECT_ARTIFACT_EXACT"]["artifactSha256"] = "0" * 64
    out.append(("CTL22_q4_digest_conflict", mm, dd, "integrity:D01:digest_conflict"))
    mm, dd = clone(); dd["D01_REDIRECT_ARTIFACT_EXACT"]["artifactBytes"] = 8
    out.append(("CTL23_length_conflict_equality_true", mm, dd, "integrity:D01:length_conflict"))
    mm, dd = clone(); dd["D01_REDIRECT_ARTIFACT_EXACT"]["byteReadbackEqual"] = False
    out.append(("CTL24_exact_outcome_without_equality", mm, dd,
                "integrity:D01:exact_outcome_without_byte_equality"))

    # --- additional controls required by the ACT ---
    mm, dd = clone(); dd["A01_READONLY_PRODUCER"].pop("decisionSource")
    out.append(("CTL25_missing_direct_field", mm, dd,
                "missing-field:direct:A01_READONLY_PRODUCER:decisionSource"))
    mm, dd = clone(); dd["A01_READONLY_PRODUCER"]["extraField"] = "x"
    out.append(("CTL26_extra_direct_field", mm, dd,
                "extra-field:direct:A01_READONLY_PRODUCER:extraField"))
    # wrong bool/int in same-valued fields (Python bool is an int subclass,
    # and 0 == False) — the exact coercion trap.
    mm, dd = clone(); dd["C01_EMPTY"]["dropped"] = 0
    out.append(("CTL27_bool_int_coercion_true", mm, dd,
                "invalid-enum-or-type:direct:C01_EMPTY:dropped"))
    mm, dd = clone(); dd["F01_SCOPE_DISTINCTIONS"]["scopeStagedHasThenUnstaged"] = 0
    out.append(("CTL28_bool_int_coercion_false", mm, dd,
                "invalid-enum-or-type:direct:F01_SCOPE_DISTINCTIONS:scopeStagedHasThenUnstaged"))
    mm, dd = clone(); dd["B01_TWO_STREAMS_EXIT0"]["state"] = "bogus"
    out.append(("CTL29_invalid_direct_only_enum", mm, dd,
                "invalid-enum-or-type:direct:B01_TWO_STREAMS_EXIT0:state"))
    mm, dd = clone(); dd["E01_READ_ADMITTED"]["decisionKind"] = "deny"
    out.append(("CTL30_direct_deny_flip", mm, dd, "mismatch:H04_E01_READ_ADMITTED:decision"))
    mm, dd = clone(); dd["D01_REDIRECT_ARTIFACT_EXACT"]["producerStartsObserved"] = 2
    out.append(("CTL31_incorrect_effect_count", mm, dd, "integrity:D01:effect_count"))
    mm, dd = clone()
    dd["C05_LOSSY_COLLISION"]["bytesSha256B"] = dd["C05_LOSSY_COLLISION"]["bytesSha256A"]
    out.append(("CTL32_unequal_with_equal_digests", mm, dd,
                "integrity:C05:unequal_claim_with_equal_digests"))
    mm, dd = clone()
    dd["F02_PATCH_ARTIFACT_IS_NOT_REVERT_AUTHORITY"]["indexUnchanged"] = False
    out.append(("CTL33_index_not_conserved", mm, dd, "integrity:F02:index_not_conserved"))
    return out


def parse_controls(_m, _d):
    """Parser-level controls: duplicate field names, malformed framing, non-object
    JSON, NaN and truncated JSON. Each must be a STRUCTURAL parse error, never a
    semantic detection."""
    out = []
    dup = "AA0532C4_MODEL|key=H05_E02_WRITE_REFUSED|decision=ask|decision=ask|starts=0|mutations=0\n"
    _r, errs = parse_oracle_text(dup)
    out.append(("CTL34_duplicate_oracle_field", errs, "duplicate-field:model:"))
    bad = "AA0532C4_MODEL|key=H05_E02_WRITE_REFUSED|decision|starts=0\n"
    _r, errs = parse_oracle_text(bad)
    out.append(("CTL35_malformed_oracle_field", errs, "malformed-field:model:"))
    _r, errs = parse_oracle_text("hello there\n")
    out.append(("CTL36_unframed_row", errs, "malformed-row:model:"))
    _r, errs = parse_direct_text("[1,2,3]\n")
    out.append(("CTL37_non_object_json", errs, "malformed-row:direct:"))
    _r, errs = parse_direct_text('{"key":"C01_EMPTY","dropped":NaN}\n')
    out.append(("CTL38_nan_number", errs, "malformed-row:direct:"))
    _r, errs = parse_direct_text('{"key":"C01_EMPTY","dropped":true,"dropped":false}\n')
    out.append(("CTL39_duplicate_json_field", errs, "malformed-row:direct:"))
    _r, errs = parse_direct_text('{"key":"C01_EMPTY",\n')
    out.append(("CTL40_truncated_json", errs, "malformed-row:direct:"))
    return out


def main():
    lines = []
    m, d, oe, de = load_baseline()
    receipt, failures = compare(m, d)
    lines.append(fmt(receipt))
    for f in failures[:20]:
        lines.append("FAILURE|" + f)
    lines.append(f"PARSE_ERRORS|model={len(oe)}|direct={len(de)}")

    intended, total = 0, 0
    for name, mm, dd, expected in build_controls(m, d):
        total += 1
        rec, fails = compare(mm, dd)
        hit = any(expected in f for f in fails)
        intended += 1 if (rec["result"] == "FAIL" and hit) else 0
        lines.append(
            f"{name}|result={rec['result']}|intendedFail={'YES' if hit else 'NO'}"
            f"|firstFailure={(fails[0] if fails else 'NONE')}"
        )
    for name, errs, expected in parse_controls(m, d):
        total += 1
        hit = any(expected in e for e in errs)
        intended += 1 if hit else 0
        lines.append(
            f"{name}|structural={'YES' if errs else 'NO'}|intendedFail={'YES' if hit else 'NO'}"
            f"|firstError={(errs[0] if errs else 'NONE')}"
        )

    m2, d2, _oe2, _de2 = load_baseline()
    rec2, _ = compare(m2, d2)
    lines.append(fmt(rec2))
    verdict = (
        "PASS"
        if (receipt["result"] == "PASS" and rec2["result"] == "PASS" and intended == total)
        else "FAIL"
    )
    lines.append(
        f"SUMMARY|baseline={receipt['result']}|controls={total}|intendedFailures={intended}"
        f"|restore={rec2['result']}|verdict={verdict}"
    )
    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")
    print("\n".join(lines))
    return 0 if verdict == "PASS" else 1


if __name__ == "__main__":
    sys.exit(main())
