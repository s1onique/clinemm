#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-33-C3 W1 -- executable negative-control driver.

Every control is executed through the REAL strict comparator entry point
(strict-correspondence.py: compare_strict), not against an in-memory
pre-normalized dictionary.  Negative cases are disposable copies; the sealed
positive fixture is never modified, and the baseline is restored and re-run
from the sealed bytes at the end.
"""
import copy
import hashlib
import importlib.util
import json
import os
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
# Baseline root. Default = the W1 synthetic comparator-unit fixture. Set
# C3_CONTROL_BASELINE to re-run the identical control set against the FRESH
# invocation-bound capture (W3).
FIXTURE = os.environ.get("C3_CONTROL_BASELINE", os.path.join(HERE, "positive-fixture"))
# Oracle rows used by the baseline. Default sits in the baseline root; the real
# capture keeps its oracle in w3-correspondence.
ORACLE_PATH = os.environ.get("C3_CONTROL_ORACLE",
                             os.path.join(FIXTURE, "oracle-rows.txt"))
SUBJECT_ROOT = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
STRICT = os.path.join(HERE, "strict-correspondence.py")
FAMILIES = ("F1", "F2", "F3", "F4")


def capture_dir(root):
    """The capture document root inside a baseline/meta root."""
    cand = os.path.join(root, "capture")
    return cand if os.path.isdir(cand) else root

LINES = []


def emit(s):
    LINES.append(s)
    print(s)


def load_strict_module(path=STRICT):
    spec = importlib.util.spec_from_file_location("c3strict_%d" % abs(hash(path)), path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def read_json(path):
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


def write_json(path, obj):
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(obj, fh, indent=2)
        fh.write("\n")


def doc_path(root, fam):
    manifest = read_json(os.path.join(root, "expected-manifest.json"))
    return os.path.join(capture_dir(root), manifest["families"][fam]["file"])


def edit_doc(root, fam, fn):
    path = doc_path(root, fam)
    doc = read_json(path)
    fn(doc)
    write_json(path, doc)


def edit_row(root, fam, key, fn):
    def apply(doc):
        for row in doc["rows"]:
            if row["key"] == key:
                fn(row)
                return
        raise SystemExit("row not found: %s" % key)
    edit_doc(root, fam, apply)


def edit_manifest(root, fn):
    path = os.path.join(root, "expected-manifest.json")
    manifest = read_json(path)
    fn(manifest)
    write_json(path, manifest)


def edit_receipt(root, fn):
    path = os.path.join(root, "run-receipt.json")
    receipt = read_json(path)
    fn(receipt)
    write_json(path, receipt)


def rebind(root):
    """Re-bind the receipt digests after a mutation (attacker self-consistency).

    A realistic forged capture recomputes its own digests, so the controls that
    target structural validation rebind the receipt; the digest-mismatch
    controls deliberately do not.
    """
    manifest_path = os.path.join(root, "expected-manifest.json")
    receipt_path = os.path.join(root, "run-receipt.json")
    receipt = read_json(receipt_path)
    receipt["manifestDigest"] = sha256_file(manifest_path)
    for fam in FAMILIES:
        spec = receipt["families"][fam]
        spec["outputDigest"] = sha256_file(os.path.join(capture_dir(root), spec["output"]))
    write_json(receipt_path, receipt)


def run_strict(mod, root, oracle_path=None):
    path = oracle_path if oracle_path is not None else ORACLE_PATH
    with open(path, "r", encoding="utf-8") as fh:
        oracle_text = fh.read()
    return mod.compare_strict(
        oracle_text, capture_dir(root),
        os.path.join(root, "expected-manifest.json"),
        os.path.join(root, "run-receipt.json"),
        SUBJECT_ROOT)


# --------------------------------------------------------------------------
# Oracle text helpers (operate on the raw text, BEFORE parsing).
# --------------------------------------------------------------------------
def oracle_line(text, key):
    for line in text.split("\n"):
        if line.startswith("AA0533C2_W4|%s|" % key):
            return line
    raise SystemExit("missing oracle key %s" % key)


def oracle_replace(root, fn):
    path = os.path.join(root, "oracle-rows.txt")
    with open(path, "r", encoding="utf-8") as fh:
        text = fh.read()
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(fn(text))


def oracle_set_field(root, key, field, value):
    import re
    def fn(text):
        line = oracle_line(text, key)
        new = re.sub(r"\|%s=[^|]*" % field, "|%s=%s" % (field, value), line)
        return text.replace(line, new)
    oracle_replace(root, fn)


def oracle_drop_key(root, key):
    def fn(text):
        line = oracle_line(text, key)
        return text.replace(line + "\n", "").replace(line, "")
    oracle_replace(root, fn)


def oracle_drop_field(root, key, field):
    import re
    def fn(text):
        line = oracle_line(text, key)
        return text.replace(line, re.sub(r"\|%s=[^|]*" % field, "", line))
    oracle_replace(root, fn)


def oracle_append(root, line):
    oracle_replace(root, lambda t: t.rstrip("\n") + "\n" + line + "\n")


def oracle_dup_field_in_row(root, key, field, first, second):
    import re
    def fn(text):
        line = oracle_line(text, key)
        new = re.sub(r"\|%s=[^|]*" % field,
                     "|%s=%s|%s=%s" % (field, first, field, second), line)
        return text.replace(line, new)
    oracle_replace(root, fn)


# --------------------------------------------------------------------------
# Control registry.
# --------------------------------------------------------------------------
CONTROLS = []


def control(cid, family, desc, want, rebind_after=True):
    def register(fn):
        CONTROLS.append((cid, family, desc, want, fn, rebind_after))
        return fn
    return register


@control("D01a", "D01-UNBOUND",
         "observed T02 invocationId -> unbound-invocation",
         "row-invocation-mismatch:T02")
def _d01a(root):
    edit_row(root, "F3", "T02",
             lambda r: r.__setitem__("invocationId", "unbound-invocation"))


@control("D01b", "D01-UNBOUND",
         "entire capture relabelled to an unbound run/invocation",
         "unbound-run-id")
def _d01b(root):
    def m(manifest):
        manifest["runId"] = "unbound-run"
        for fam in FAMILIES:
            manifest["families"][fam]["invocationId"] = "unbound-invocation"
    edit_manifest(root, m)
    for fam in FAMILIES:
        def d(doc):
            doc["runId"] = "unbound-run"
            doc["invocationId"] = "unbound-invocation"
            for row in doc["rows"]:
                row["invocationId"] = "unbound-invocation"
        edit_doc(root, fam, d)


@control("D01c", "D01-UNBOUND",
         "whole foreign capture, self-consistent labels, foreign subject digests",
         "subject-mismatch:")
def _d01c(root):
    keys = read_json(os.path.join(root, "expected-manifest.json"))["subject"]
    foreign = {k: "f" * 64 for k in keys}
    edit_manifest(root, lambda m: m.__setitem__("subject", foreign))
    for fam in FAMILIES:
        edit_doc(root, fam, lambda d: d.__setitem__("subject", dict(foreign)))


@control("D01d", "D01-UNBOUND", "F3 document runId -> another run",
         "document-run-mismatch:F3")
def _d01d(root):
    edit_doc(root, "F3", lambda d: d.__setitem__("runId", "other-run-9999"))


@control("D01e", "D01-UNBOUND", "receipt F2 invocationId -> foreign value",
         "receipt-invocation-mismatch:F2")
def _d01e(root):
    edit_receipt(root, lambda r: r["families"]["F2"].__setitem__(
        "invocationId", "foreign-invocation-0002"))


@control("D02a", "D02-DUPLICATE-OBSERVED-KEY",
         "duplicate P02 row in F1 document, conflicting occurrence FIRST",
         "duplicate-observed-key:file:F1:P02")
def _d02a(root):
    def d(doc):
        orig = [r for r in doc["rows"] if r["key"] == "P02"][0]
        conflict = dict(orig)
        conflict["decisionKind"] = "deny"
        conflict["decisionSource"] = "host_hard_deny"
        doc["rows"].insert(0, conflict)
    edit_doc(root, "F1", d)


@control("D02b", "D02-DUPLICATE-OBSERVED-KEY",
         "byte-identical duplicate P02 row in F1 document",
         "duplicate-observed-key:file:F1:P02")
def _d02b(root):
    def d(doc):
        orig = [r for r in doc["rows"] if r["key"] == "P02"][0]
        doc["rows"].append(copy.deepcopy(orig))
    edit_doc(root, "F1", d)


@control("D02c", "D02-DUPLICATE-OBSERVED-KEY",
         "cross-file duplicate: the P01 row also present in F2",
         "duplicate-observed-key:cross-file:P01")
def _d02c(root):
    p01 = [r for r in read_json(doc_path(root, "F1"))["rows"]
           if r["key"] == "P01"][0]
    edit_doc(root, "F2", lambda d: d["rows"].append(copy.deepcopy(p01)))


@control("D02d", "D02-DUPLICATE-OBSERVED-KEY",
         "duplicate JSON object property name inside the F1 document",
         "duplicate-json-property:file:F1:")
def _d02d(root):
    path = doc_path(root, "F1")
    with open(path, "r", encoding="utf-8") as fh:
        raw = fh.read()
    raw = raw.replace('"decisionKind": "ask"',
                      '"decisionKind": "deny",\n      "decisionKind": "ask"', 1)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(raw)


@control("D03a", "D03-TYPE-CONFUSION",
         "A01 prepareAttempts integer 0 -> JSON false (bool for counter)",
         "invalid-type:direct:A01:prepareAttempts")
def _d03a(root):
    edit_row(root, "F2", "A01", lambda r: r.__setitem__("prepareAttempts", False))


@control("D03b", "D03-TYPE-CONFUSION",
         "E01 outputTruncated boolean -> JSON string 'false'",
         "invalid-type:direct:E01:outputTruncated")
def _d03b(root):
    edit_row(root, "F4", "E01", lambda r: r.__setitem__("outputTruncated", "false"))


@control("D03c", "D03-TYPE-CONFUSION",
         "A01 fixtureStarts integer -> JSON string '0' (string coercion)",
         "invalid-type:direct:A01:fixtureStarts")
def _d03c(root):
    edit_row(root, "F2", "A01", lambda r: r.__setitem__("fixtureStarts", "0"))


@control("D03d", "D03-TYPE-CONFUSION",
         "E03 outputTruncated boolean -> JSON number 1",
         "invalid-type:direct:E03:outputTruncated")
def _d03d(root):
    edit_row(root, "F4", "E03", lambda r: r.__setitem__("outputTruncated", 1))


@control("D03e", "D03-TYPE-CONFUSION",
         "T02 boundConsumerReadiness valid enum -> out-of-domain 'MAYBE'",
         "invalid-domain:direct:T02:boundConsumerReadiness")
def _d03e(root):
    edit_row(root, "F3", "T02",
             lambda r: r.__setitem__("boundConsumerReadiness", "MAYBE"))


@control("D03f", "D03-TYPE-CONFUSION",
         "A02 prepareAttempts integer -> JSON null",
         "invalid-type:direct:A02:prepareAttempts")
def _d03f(root):
    edit_row(root, "F2", "A02", lambda r: r.__setitem__("prepareAttempts", None))


@control("D04a", "D04-MISSING-OUTCOME",
         "E02 metadata-only row (key/panel/evidenceClass/invocationId)",
         "missing-field:direct:E02:")
def _d04a(root):
    def d(doc):
        doc["rows"] = [
            {"key": "E02", "panel": "F4", "evidenceClass": "REAL_PRODUCTION_SEAM",
             "invocationId": doc["invocationId"]}
            if r["key"] == "E02" else r for r in doc["rows"]]
    edit_doc(root, "F4", d)


@control("D04b", "D04-MISSING-OUTCOME",
         "E02 partial subcontrol: substitutedExecutable rows dropped",
         "missing-field:direct:E02:substitutedExecutable")
def _d04b(root):
    def d(row):
        for f in ("substitutedExecutableTerminalState",
                  "substitutedExecutableChildExecuted",
                  "substitutedExecutableSentinelDelta",
                  "substitutedExecutableLaunchAttempts"):
            row.pop(f, None)
    edit_row(root, "F4", "E02", d)


@control("D04c", "D04-MISSING-OUTCOME",
         "E01 outputTruncated removed (the exact sealed-C2 omission)",
         "missing-field:direct:E01:outputTruncated")
def _d04c(root):
    edit_row(root, "F4", "E01", lambda r: r.pop("outputTruncated", None))


@control("D04d", "D04-MISSING-OUTCOME",
         "E03 terminalExitCode removed",
         "missing-field:direct:E03:terminalExitCode")
def _d04d(root):
    edit_row(root, "F4", "E03", lambda r: r.pop("terminalExitCode", None))


@control("D04e", "D04-MISSING-OUTCOME",
         "E04 outputTruncated removed",
         "missing-field:direct:E04:outputTruncated")
def _d04e(root):
    edit_row(root, "F4", "E04", lambda r: r.pop("outputTruncated", None))


@control("D04f", "D04-MISSING-OUTCOME",
         "E05 boundedOutputTruncated removed",
         "missing-field:direct:E05:boundedOutputTruncated")
def _d04f(root):
    edit_row(root, "F4", "E05", lambda r: r.pop("boundedOutputTruncated", None))


@control("D04g", "D04-MISSING-OUTCOME",
         "E03 terminalExitCode -> JSON null (unknown is not a measured value)",
         "invalid-type:direct:E03:terminalExitCode")
def _d04g(root):
    edit_row(root, "F4", "E03", lambda r: r.__setitem__("terminalExitCode", None))


@control("D04h", "D04-MISSING-OUTCOME",
         "E02 escapedCwdChildExecuted boolean -> JSON string 'false'",
         "invalid-type:direct:E02:escapedCwdChildExecuted")
def _d04h(root):
    edit_row(root, "F4", "E02",
             lambda r: r.__setitem__("escapedCwdChildExecuted", "false"))


@control("D05a", "D05-SUBJECT-PANEL",
         "observed P01 panel -> F4 (row/panel conflict)",
         "panel-assignment-mismatch:P01")
def _d05a(root):
    edit_row(root, "F1", "P01", lambda r: r.__setitem__("panel", "F4"))


@control("D05b", "D05-SUBJECT-PANEL",
         "row moved to the wrong family: T01 appended to F4, removed from F3",
         "extra-row:direct:T01")
def _d05b(root):
    t01 = [r for r in read_json(doc_path(root, "F3"))["rows"]
           if r["key"] == "T01"][0]
    def d(doc):
        doc["rows"] = [r for r in doc["rows"] if r["key"] != "T01"]
    edit_doc(root, "F3", d)
    edit_doc(root, "F4", lambda doc: doc["rows"].append(copy.deepcopy(t01)))


@control("D05c", "D05-SUBJECT-PANEL",
         "manifest subject digest for one harness changed (rebound receipt)",
         "subject-mismatch:")
def _d05c(root):
    def m(manifest):
        key = sorted(manifest["subject"])[0]
        manifest["subject"][key] = "a" * 64
    edit_manifest(root, m)
    for fam in FAMILIES:
        edit_doc(root, fam, lambda d: d.__setitem__(
            "subject", read_json(os.path.join(root, "expected-manifest.json"))["subject"]))


@control("D05d", "D05-SUBJECT-PANEL",
         "F3 capture envelope subject differs from the predeclared manifest",
         "document-subject-mismatch:F3")
def _d05d(root):
    def d(doc):
        subj = dict(doc["subject"])
        key = sorted(subj)[0]
        subj[key] = "b" * 64
        doc["subject"] = subj
    edit_doc(root, "F3", d)


@control("D05e", "D05-SUBJECT-PANEL",
         "F2 capture envelope declares panel F3",
         "document-panel-mismatch:F2")
def _d05e(root):
    edit_doc(root, "F2", lambda d: d.__setitem__("panel", "F3"))


@control("D05f", "D05-SUBJECT-PANEL",
         "F4 capture envelope invocationId -> foreign value",
         "document-invocation-mismatch:F4")
def _d05f(root):
    edit_doc(root, "F4",
             lambda d: d.__setitem__("invocationId", "foreign-invocation-0004"))


@control("D05g", "D05-SUBJECT-PANEL",
         "supporting A04_SENSITIVITY_SETTLEMENT promoted into the F1 document",
         "extra-row:direct:A04_SENSITIVITY_SETTLEMENT")
def _d05g(root):
    sup = [r for r in read_json(doc_path(root, "F2"))["rows"]
           if r["key"] == "A04_SENSITIVITY_SETTLEMENT"][0]
    edit_doc(root, "F1", lambda d: d["rows"].append(copy.deepcopy(sup)))


@control("D06a", "D06-DUPLICATE-ORACLE-FIELD",
         "duplicate oracle field decision=deny|decision=ask in one P01 row",
         "duplicate-field:model:P01:decision")
def _d06a(root):
    oracle_dup_field_in_row(root, "P01", "decision", "deny", "ask")


@control("D06b", "D06-DUPLICATE-ORACLE-FIELD",
         "duplicate oracle field with the SAME value decision=ask|decision=ask",
         "duplicate-field:model:P01:decision")
def _d06b(root):
    oracle_dup_field_in_row(root, "P01", "decision", "ask", "ask")


@control("D06c", "D06-DUPLICATE-ORACLE-FIELD",
         "unknown oracle key ZZ appended",
         "extra-row:model:ZZ")
def _d06c(root):
    oracle_append(root, "AA0533C2_W4|ZZ|decision=ask|source=host_mode_all")


@control("D06d", "D06-DUPLICATE-ORACLE-FIELD", "oracle row P03 dropped",
         "missing-row:model:P03")
def _d06d(root):
    oracle_drop_key(root, "P03")


@control("D06e", "D06-DUPLICATE-ORACLE-FIELD",
         "oracle T02 readiness -> out-of-domain MAYBE",
         "invalid-oracle-domain:T02:readiness=MAYBE")
def _d06e(root):
    oracle_set_field(root, "T02", "readiness", "MAYBE")


@control("D06f", "D06-DUPLICATE-ORACLE-FIELD",
         "oracle A04 attempts field removed",
         "missing-field:model:A04:attempts")
def _d06f(root):
    oracle_drop_field(root, "A04", "attempts")


@control("D06g", "D06-DUPLICATE-ORACLE-FIELD",
         "oracle A01 row with a malformed field segment (no '=')",
         "malformed-field:model:A01:")
def _d06g(root):
    oracle_replace(root, lambda t: t.replace(
        "AA0533C2_W4|A01|attempts=0|starts=0",
        "AA0533C2_W4|A01|attempts=0|starts0"))


# ---- receipt / subject digest / replay controls (no rebind on purpose) ----
@control("R01", "RECEIPT-REPLAY",
         "output replaced after the run: receipt outputDigest not re-bound",
         "receipt-output-digest-mismatch:F4", rebind_after=False)
def _r01(root):
    edit_row(root, "F4", "E05", lambda r: r.__setitem__("boundedDisplayBound", 2048))


@control("R02", "RECEIPT-REPLAY",
         "cross-run replay: receipt manifestDigest from another run",
         "receipt-manifest-digest-mismatch", rebind_after=False)
def _r02(root):
    edit_receipt(root, lambda r: r.__setitem__(
        "manifestDigest", "0" * 64))


@control("R03", "RECEIPT-REPLAY", "receipt F1 exitCode 0 -> 1",
         "receipt-nonzero-exit:F1:1", rebind_after=False)
def _r03(root):
    edit_receipt(root, lambda r: r["families"]["F1"].__setitem__("exitCode", 1))


@control("R04", "RECEIPT-REPLAY", "receipt F2 testsSelected -> 0 (empty run)",
         "receipt-empty-test-selection:F2", rebind_after=False)
def _r04(root):
    edit_receipt(root, lambda r: r["families"]["F2"].__setitem__("testsSelected", 0))


@control("R05", "RECEIPT-REPLAY",
         "receipt F3 testsSelected 3 / testsPassed 2 (partial failure)",
         "receipt-test-count-mismatch:F3", rebind_after=False)
def _r05(root):
    def f(r):
        r["families"]["F3"]["testsSelected"] = 3
        r["families"]["F3"]["testsPassed"] = 2
    edit_receipt(root, f)


@control("R06", "RECEIPT-REPLAY",
         "receipt runId -> another run", "receipt-run-mismatch", rebind_after=False)
def _r06(root):
    edit_receipt(root, lambda r: r.__setitem__("runId", "c3-other-run-0002"))


@control("R07", "RECEIPT-REPLAY",
         "receipt output path -> a different family file",
         "receipt-output-path-mismatch:F1", rebind_after=False)
def _r07(root):
    edit_receipt(root, lambda r: r["families"]["F1"].__setitem__(
        "output", r["families"]["F2"]["output"]))


# ---- the 11 inherited C2 control families (14 concrete controls) ----------
@control("CTL01", "C2-1-missing-key", "oracle row P03 dropped",
         "missing-row:model:P03")
def _ctl01(root):
    oracle_drop_key(root, "P03")


@control("CTL02", "C2-2-duplicate-key", "oracle row P01 duplicated as a whole line",
         "duplicate-key:model:P01")
def _ctl02(root):
    oracle_replace(root, lambda t: t.rstrip("\n") + "\n"
                   + oracle_line(t, "P01") + "\n")


@control("CTL03", "C2-3-foreign-key", "unknown oracle key ZZ appended",
         "extra-row:model:ZZ")
def _ctl03(root):
    oracle_append(root, "AA0533C2_W4|ZZ|decision=ask|source=host_mode_all")


@control("CTL04", "C2-4-mixed-invocation", "observed T02 invocationId replaced",
         "row-invocation-mismatch:T02")
def _ctl04(root):
    edit_row(root, "F3", "T02",
             lambda r: r.__setitem__("invocationId", "foreign-invocation"))


@control("CTL05", "C2-5-subject-mismatch",
         "frozen model digest replaced in the predeclared manifest",
         "subject-mismatch:")
def _ctl05(root):
    def m(manifest):
        key = "tools/formal-verification/verification/aa02c3c4.residual-opaque-authority.dfy"
        manifest["subject"][key] = "deadbeef" * 8
    edit_manifest(root, m)
    subj = read_json(os.path.join(root, "expected-manifest.json"))["subject"]
    for fam in FAMILIES:
        edit_doc(root, fam, lambda d: d.__setitem__("subject", dict(subj)))


@control("CTL06", "C2-6-absent-required-field",
         "oracle A04 attempts field removed",
         "missing-field:model:A04:attempts")
def _ctl06(root):
    oracle_drop_field(root, "A04", "attempts")


@control("CTL07", "C2-7-wrong-domain", "oracle T02 readiness set to MAYBE",
         "invalid-oracle-domain:T02:readiness=MAYBE")
def _ctl07(root):
    oracle_set_field(root, "T02", "readiness", "MAYBE")


@control("CTL08a", "C2-8-changed-modeled-field-F1", "oracle P01 decision -> allow",
         "mismatch:P01:decision")
def _ctl08a(root):
    oracle_set_field(root, "P01", "decision", "allow")


@control("CTL08b", "C2-8-changed-modeled-field-F2", "oracle A04 attempts -> 2",
         "mismatch:A04:attempts")
def _ctl08b(root):
    oracle_set_field(root, "A04", "attempts", "2")


@control("CTL08c", "C2-8-changed-modeled-field-F3",
         "oracle T02 readiness -> UNKNOWN", "mismatch:T02:readiness")
def _ctl08c(root):
    oracle_set_field(root, "T02", "readiness", "UNKNOWN")


@control("CTL08d", "C2-8-changed-modeled-field-F4",
         "oracle E01 observationComplete -> false",
         "mismatch:E01:observationComplete")
def _ctl08d(root):
    oracle_set_field(root, "E01", "observationComplete", "false")


@control("CTL09", "C2-9-incorrect-oracle-row", "oracle A01 starts -> 1",
         "mismatch:A01:starts")
def _ctl09(root):
    oracle_set_field(root, "A01", "starts", "1")


@control("CTL10", "C2-10-evidence-downgrade", "observed E03 evidenceClass -> LIVE",
         "invalid-evidence-class:E03")
def _ctl10(root):
    edit_row(root, "F4", "E03", lambda r: r.__setitem__("evidenceClass", "LIVE"))


@control("CTL11", "C2-11-fabricated-complete", "fabricated complete oracle row",
         "extra-row:model:ALL_21_COMPLETE")
def _ctl11(root):
    oracle_append(root, "AA0533C2_W4|ALL_21_COMPLETE|decision=allow")


# --------------------------------------------------------------------------
# One-site test-local ablations.  Each disables ONE validation site in a
# throw-away copy of the comparator; the corresponding control must LOSE its
# intended rejection while the positive baseline still passes.
# --------------------------------------------------------------------------
ABLATIONS = [
    ("ABL-D02", "duplicate-observed-key:file",
     'if key in seen_in_file:\n                failures.append("duplicate-observed-key:file:%s:%s" % (fam, key))\n                continue',
     'if False:\n                pass'),
    ("ABL-D03", "invalid-type:direct:A01:prepareAttempts",
     "return isinstance(value, int) and not isinstance(value, bool) and value >= 0",
     "return isinstance(value, int) and value >= 0"),
    ("ABL-D04", "missing-field:direct:E01:outputTruncated",
     '        if field not in row:\n            failures.append("missing-field:direct:%s:%s" % (key, field))\n            ok = False\n            continue',
     '        if field not in row:\n            ok = False\n            continue'),
    ("ABL-D05", "panel-assignment-mismatch:P01",
     '        if row.get("panel") != fam:\n            failures.append("panel-assignment-mismatch:%s:%r" % (key, row.get("panel")))',
     '        if False:\n            pass'),
    ("ABL-D06", "duplicate-field:model:P01:decision",
     '            if name in fields:\n                # A duplicate field name inside one raw row is never a\n                # last-wins merge: the first occurrence must not be masked.\n                failures.append("duplicate-field:model:%s:%s" % (key, name))\n                bad = True\n                continue',
     '            if False:\n                pass'),
    ("ABL-SUBJ", "subject-mismatch:",
     '        if actual != digest:\n            failures.append("subject-mismatch:%s" % rel)',
     '        if False:\n            pass'),
]


def run_positive(mod, tag):
    fl, compared, matched, _detail = run_strict(mod, FIXTURE)
    ok = (not fl and compared == 37 and matched == 37)
    emit("C3_CTL|%s|POSITIVE|keys=21|fieldsCompared=%d|fieldsMatched=%d"
         "|failures=%d|result=%s" % (tag, compared, matched, len(fl),
                                     "PASS" if ok else "FAIL"))
    if fl:
        emit("C3_CTL|%s|POSITIVE-FAILURES|%s" % (tag, ";".join(fl[:5])))
    return ok


def seed_case_oracle(root):
    """Give the disposable case its own oracle copy so oracle mutations apply."""
    local = os.path.join(root, "oracle-rows.txt")
    if not os.path.exists(local):
        shutil.copyfile(ORACLE_PATH, local)
    return local


def run_control(mod, cid, family, desc, want, mutate, rebind_after, tmpdir):
    root = os.path.join(tmpdir, "case")
    if os.path.exists(root):
        shutil.rmtree(root)
    shutil.copytree(FIXTURE, root)
    oracle_local = seed_case_oracle(root)
    mutate(root)
    if rebind_after:
        rebind(root)
    fl, compared, matched, _detail = run_strict(mod, root, oracle_local)
    hit = [f for f in fl if f.startswith(want)]
    ok = bool(hit)
    emit("C3_CTL|%s|family=%s|desc=%s|rejected=%s|failures=%d|first=%s|intended=%s"
         % (cid, family, desc, "YES" if ok else "NO", len(fl),
            fl[0] if fl else "none", want))
    if not ok:
        emit("C3_CTL|%s|ALL-FAILURES|%s" % (cid, ";".join(fl[:8])))
    return ok


def run_ablation(tmpdir, abl_id, want, patch_from, patch_to, mutate):
    src = open(STRICT, "r", encoding="utf-8").read()
    if patch_from not in src:
        emit("C3_CTL|%s|ABLATION|patch-site-not-found|result=FAIL" % abl_id)
        return False
    mod_path = os.path.join(tmpdir, "abl_%s.py" % abl_id)
    with open(mod_path, "w", encoding="utf-8") as fh:
        fh.write(src.replace(patch_from, patch_to, 1))
    mod = load_strict_module(mod_path)

    # positive baseline must still pass under the ablation
    fl_pos, c_pos, m_pos, _d = run_strict(mod, FIXTURE)
    pos_ok = (not fl_pos and c_pos == 37 and m_pos == 37)

    root = os.path.join(tmpdir, "abl_case_%s" % abl_id)
    if os.path.exists(root):
        shutil.rmtree(root)
    shutil.copytree(FIXTURE, root)
    oracle_local = seed_case_oracle(root)
    mutate(root)
    rebind(root)
    fl, _c, _m, _d = run_strict(mod, root, oracle_local)
    lost = not any(f.startswith(want) for f in fl)
    ok = pos_ok and lost
    emit("C3_CTL|%s|ABLATION|intended=%s|baseline-still-passes=%s"
         "|intended-rejection-lost=%s|result=%s"
         % (abl_id, want, "YES" if pos_ok else "NO",
            "YES" if lost else "NO", "PASS" if ok else "FAIL"))
    return ok


def ablation_mutators():
    by_id = {c[0]: c[4] for c in CONTROLS}
    return {
        "ABL-D02": by_id["D02a"],
        "ABL-D03": by_id["D03a"],
        "ABL-D04": by_id["D04c"],
        "ABL-D05": by_id["D05a"],
        "ABL-D06": by_id["D06a"],
        "ABL-SUBJ": by_id["D05c"],
    }


def main():
    mod = load_strict_module()
    emit("C3_CTL|COMPARATOR-SHA256=%s" % sha256_file(STRICT))
    emit("C3_CTL|FIXTURE-MANIFEST-SHA256=%s"
         % sha256_file(os.path.join(FIXTURE, "expected-manifest.json")))
    sealed = {fam: sha256_file(doc_path(FIXTURE, fam)) for fam in FAMILIES}

    baseline_ok = run_positive(mod, "BASELINE")

    tmpdir = tempfile.mkdtemp(prefix="c3-ctl-")
    passed = 0
    total = 0
    try:
        for cid, family, desc, want, mutate, rebind_after in CONTROLS:
            total += 1
            if run_control(mod, cid, family, desc, want, mutate, rebind_after,
                           tmpdir):
                passed += 1
        abl_ok = 0
        muts = ablation_mutators()
        for abl_id, want, pf, pt in ABLATIONS:
            if run_ablation(tmpdir, abl_id, want, pf, pt, muts[abl_id]):
                abl_ok += 1
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)

    for fam in FAMILIES:
        got = sha256_file(doc_path(FIXTURE, fam))
        if got != sealed[fam]:
            emit("C3_CTL|FIXTURE-DRIFT|%s|expected=%s|actual=%s"
                 % (fam, sealed[fam], got))
    restore_ok = run_positive(mod, "RESTORE")

    verdict = "PASS" if (baseline_ok and restore_ok and passed == total
                         and abl_ok == len(ABLATIONS)) else "FAIL"
    emit("C3_CTL|SUMMARY|controls=%d|rejected=%d|ablations=%d|ablations-retained=%d"
         "|baseline=%s|restore=%s|verdict=%s"
         % (total, passed, len(ABLATIONS), abl_ok,
            "PASS" if baseline_ok else "FAIL",
            "PASS" if restore_ok else "FAIL", verdict))
    out = sys.argv[1] if len(sys.argv) > 1 else None
    if out:
        with open(out, "w", encoding="utf-8") as fh:
            fh.write("\n".join(LINES) + "\n")
    return 0 if verdict == "PASS" else 1


if __name__ == "__main__":
    sys.exit(main())
