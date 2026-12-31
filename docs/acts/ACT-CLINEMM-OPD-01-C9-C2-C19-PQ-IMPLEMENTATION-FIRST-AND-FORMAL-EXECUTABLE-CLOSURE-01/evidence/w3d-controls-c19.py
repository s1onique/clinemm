#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C19 W3d — STRICT-COMPARATOR corruption controls.

Every control copies the REAL admitted expected/observed raw artefacts, mutates
ONE thing in the raw bytes, and runs the FROZEN C19 comparator. Expected
outcome: non-zero exit and the INTENDED refusal reason (never a repaired/green
verdict). The positive baseline must stay GREEN.

Each control records the EXPECTED vs ACTUAL rejection reason and whether the
refusal happened BEFORE any row/field consumption (consumedRows/consumedFields
must be 0 for a pre-comparison refusal, and comparison-phase controls must
report a real mismatch).

usage: w3d-controls-c19.py <evidence-dir>
QUALIFICATION-ONLY; no production/formal mutation.
"""
import json
import os
import re
import subprocess
import sys

sys.dont_write_bytecode = True
REPO = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
BUN = os.path.expanduser("~/.bun/bin/bun")
COMP = "tools/formal-verification/verification/opd01c9c2c19.pq-correspondence-comparator.ts"
HERE = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "w3d")
EXP_SRC = os.path.join(HERE, "w2-expected-rows.raw")
OBS_SRC = os.path.join(HERE, "w2-observed.raw")
RAW_PREFIX = "OPD01C9C2C19_RAW_OBSERVATIONS|"
ROW_PREFIX = "opd01c9c2c19:"
VERDICT_PREFIX = "OPD01C9C2C19_COMPARATOR_VERDICT|"
MISMATCH_PREFIX = "OPD01C9C2C19_COMPARATOR_MISMATCH|"


def run_cmp(exp_path, obs_path):
    p = subprocess.run([BUN, "run", COMP, exp_path, obs_path], cwd=REPO,
                       capture_output=True, text=True)
    txt = (p.stdout or "") + (p.stderr or "")
    verdict = None
    mismatches = []
    for line in txt.splitlines():
        if line.startswith(VERDICT_PREFIX):
            verdict = {}
            for seg in line[len(VERDICT_PREFIX):].split("|"):
                k, _, v = seg.partition("=")
                verdict[k] = v
        elif line.startswith(MISMATCH_PREFIX):
            mismatches.append(line[len(MISMATCH_PREFIX):])
    return p.returncode, txt, verdict, mismatches


def row_index(lines, rid):
    for i, ln in enumerate(lines):
        if ln.startswith(ROW_PREFIX + rid + "|"):
            return i
    raise SystemExit("row not found: " + rid)


def set_field(line, key, value):
    parts = line.split("|")
    for j, seg in enumerate(parts[1:], start=1):
        if seg.split("=", 1)[0] == key:
            parts[j] = "%s=%s" % (key, value)
            return "|".join(parts)
    raise SystemExit("field not found: " + key)


def del_field(line, key):
    parts = line.split("|")
    return "|".join([parts[0]] + [s for s in parts[1:] if s.split("=", 1)[0] != key])


def dup_field(line, key, value=None):
    parts = line.split("|")
    for seg in parts[1:]:
        if seg.split("=", 1)[0] == key:
            extra = seg if value is None else "%s=%s" % (key, value)
            return "|".join([parts[0]] + parts[1:] + [extra])
    raise SystemExit("field not found: " + key)


def raw_index(lines):
    for i, ln in enumerate(lines):
        if ln.startswith(RAW_PREFIX):
            return i
    raise SystemExit("raw observations line not found")


def raw_doc(lines):
    return json.loads(lines[raw_index(lines)][len(RAW_PREFIX):])


def with_raw(lines, doc):
    m = list(lines)
    m[raw_index(m)] = RAW_PREFIX + json.dumps(doc, separators=(",", ":"), ensure_ascii=False)
    return m


def obs_lines(text):
    return text.splitlines()


def evaluate(name, exp_text, obs_text_, expect):
    """Write the mutated raw pair, run the FROZEN comparator, classify."""
    ep = os.path.join(OUT, name + ".expected.raw")
    op = os.path.join(OUT, name + ".observed.raw")
    with open(ep, "w", encoding="utf-8") as fh:
        fh.write(exp_text)
    with open(op, "w", encoding="utf-8") as fh:
        fh.write(obs_text_)
    rc, txt, v, mismatches = run_cmp(ep, op)
    kind, want = expect
    reason = (v or {}).get("reason", "")
    reference = (v or {}).get("reference", "")
    consumed_rows = int((v or {}).get("consumedRows", -1))
    consumed_fields = int((v or {}).get("consumedFields", -1))
    ok_flag = (v or {}).get("ok") == "true"
    surface = " | ".join([reason] + mismatches)
    if kind == "ok":
        ok = rc == 0 and ok_flag and consumed_rows == 11 and consumed_fields == 407
        detail = "reason=%s consumed=%d/%d" % (reason, consumed_rows, consumed_fields)
    elif kind == "precomparison":
        ok = (rc != 0 and not ok_flag
              and want in reason
              and reference == "PRECOMPARISON_REFUSAL"
              and consumed_rows == 0 and consumed_fields == 0)
        detail = "reason=%s reference=%s consumed=%d/%d" % (reason, reference, consumed_rows, consumed_fields)
    else:  # "mismatch" — a comparison-phase refusal with a real row/field refusal
        # A row that fails canonicalisation contributes no compared fields, so
        # the field count is >= 0 and <= 407; the ROW count must be complete.
        ok = (rc != 0 and not ok_flag
              and reference == "COMPARED"
              and (want in surface)
              and consumed_rows == 11 and 0 <= consumed_fields <= 407)
        detail = "reason=%s reference=%s consumed=%d/%d surface=%s" % (
            reason, reference, consumed_rows, consumed_fields, surface[:300])
    return {"control": name, "expect": [kind, want], "exit": rc, "pass": bool(ok),
            "detail": detail, "mismatchCount": len(mismatches)}


def main():
    os.makedirs(OUT, exist_ok=True)
    exp = open(EXP_SRC, encoding="utf-8").read()
    obs = open(OBS_SRC, encoding="utf-8").read()
    L = obs_lines(obs)
    res = []

    def T(lines):
        return "\n".join(lines)

    # ---- K00: the POSITIVE baseline must stay GREEN --------------------
    res.append(evaluate("K00-baseline-green", exp, obs, ("ok", "")))

    # ---- K01..K04: roster integrity ------------------------------------
    m = list(L)
    i = row_index(m, "PQ_03_QUESTION_PENDING")
    m.insert(i + 1, m[i])
    res.append(evaluate("K01-duplicate-row-id", exp, T(m),
                        ("precomparison", "duplicate row id")))

    m = list(L)
    del m[row_index(m, "PQ_04_WAIT")]
    res.append(evaluate("K02-missing-row", exp, T(m),
                        ("precomparison", "missing rows")))

    m = list(L)
    i = row_index(m, "PQ_10_SETTLED")
    m.insert(i + 1, m[i].replace("PQ_10_SETTLED", "PQ_11_BOGUS"))
    res.append(evaluate("K03-extra-unknown-row", exp, T(m),
                        ("precomparison", "unknown row id")))

    m = list(L)
    a = row_index(m, "PQ_04_WAIT")
    b = row_index(m, "PQ_05_RESPONSE_PRELUDE")
    m[a], m[b] = m[b], m[a]
    res.append(evaluate("K04-order-permutation", exp, T(m),
                        ("precomparison", "chronology violated")))

    # ---- K05..K10: field-level malformed input ------------------------
    m = list(L)
    i = row_index(m, "PQ_00_INITIAL")
    m[i] = dup_field(m[i], "normWrites", None)
    res.append(evaluate("K05-duplicate-field-key-same-value", exp, T(m),
                        ("precomparison", "duplicate field key")))

    m = list(L)
    i = row_index(m, "PQ_02_BOUND")
    m[i] = dup_field(m[i], "gen", "9")
    res.append(evaluate("K06-duplicate-field-key-different-value", exp, T(m),
                        ("precomparison", "duplicate field key")))

    m = list(L)
    i = row_index(m, "PQ_01_ACTIVATED")
    m[i] = set_field(m[i], "normWrites", "x")
    res.append(evaluate("K07-wrong-type-nat", exp, T(m),
                        ("mismatch", "is not a nat")))

    m = list(L)
    i = row_index(m, "PQ_02_BOUND")
    m[i] = m[i] + "|bogusField=1"
    res.append(evaluate("K08-undeclared-field", exp, T(m),
                        ("precomparison", "undeclared field")))

    m = list(L)
    i = row_index(m, "PQ_07_ANSWER_PRODUCED")
    m[i] = set_field(m[i], "answerClass", "banana")
    res.append(evaluate("K09-out-of-vocabulary-enum", exp, T(m),
                        ("mismatch", "out of vocabulary")))

    m = [ln for ln in L if not ln.startswith(ROW_PREFIX)]
    res.append(evaluate("K10-zero-rows", exp, T(m),
                        ("precomparison", "zero rows")))

    return part_b(exp, L, res, T)


def part_b(exp, L, res, T):
    # ---- K11..K17: valid-shaped WRONG semantics (comparison phase) -----
    m = list(L)
    i = row_index(m, "PQ_07_ANSWER_PRODUCED")
    m[i] = set_field(m[i], "ownerOcc", "12")
    res.append(evaluate("K11-wrong-owner-occ", exp, T(m), ("mismatch", "ownerOcc")))

    m = list(L)
    i = row_index(m, "PQ_08_ANSWER_CONSUMED")
    m[i] = set_field(m[i], "gen", "3")
    res.append(evaluate("K12-wrong-generation", exp, T(m), ("mismatch", "gen")))

    m = list(L)
    i = row_index(m, "PQ_03_QUESTION_PENDING")
    m[i] = set_field(m[i], "writer", "controller-ask-response")
    res.append(evaluate("K13-wrong-question-writer", exp, T(m), ("mismatch", "writer")))

    m = list(L)
    i = row_index(m, "PQ_03_QUESTION_PENDING")
    m[i] = set_field(m[i], "anchorTsPresent", "false")
    res.append(evaluate("K14-wrong-anchor-ts", exp, T(m), ("mismatch", "anchorTsPresent")))

    m = list(L)
    i = row_index(m, "PQ_04_WAIT")
    m[i] = set_field(m[i], "askSlot", "0")
    res.append(evaluate("K15-wait-without-live-slot", exp, T(m), ("mismatch", "askSlot")))

    m = list(L)
    i = row_index(m, "PQ_07_ANSWER_PRODUCED")
    m[i] = set_field(m[i], "askResolutions", "2")
    res.append(evaluate("K16-double-resolution", exp, T(m), ("mismatch", "askResolutions")))

    m = list(L)
    i = row_index(m, "PQ_07_ANSWER_PRODUCED")
    m[i] = set_field(m[i], "askResolutions", "0")
    res.append(evaluate("K17-missing-resolution", exp, T(m), ("mismatch", "askResolutions")))

    return part_c(exp, L, res, T)


def part_c(exp, L, res, T):
    # ---- K18..K25: the Pq authority/observation invariants ---------------
    m = list(L)
    i = row_index(m, "PQ_06_QUESTION_CONSUMED")
    m[i] = set_field(m[i], "approvalSlot", "1001")
    res.append(evaluate("K18-positive-approval-slot", exp, T(m), ("mismatch", "approvalSlot")))

    m = list(L)
    i = row_index(m, "PQ_08_ANSWER_CONSUMED")
    m[i] = set_field(m[i], "executor", "1")
    res.append(evaluate("K19-positive-executor", exp, T(m), ("mismatch", "executor")))

    m = list(L)
    i = row_index(m, "PQ_08_ANSWER_CONSUMED")
    m[i] = set_field(m[i], "dispatchSend", "2")
    res.append(evaluate("K20-extra-host-send", exp, T(m), ("mismatch", "dispatchSend")))

    m = list(L)
    i = row_index(m, "PQ_07_ANSWER_PRODUCED")
    m[i] = set_field(m[i], "answerClass", "mismatch")
    res.append(evaluate("K21-wrong-answer-class", exp, T(m), ("mismatch", "answerClass")))

    m = list(L)
    i = row_index(m, "PQ_08_ANSWER_CONSUMED")
    m[i] = set_field(m[i], "consumerMatch", "none")
    res.append(evaluate("K22-copied-or-missing-consumer", exp, T(m), ("mismatch", "consumerMatch")))

    m = list(L)
    i = row_index(m, "PQ_10_SETTLED")
    m[i] = set_field(m[i], "settlements", "2")
    res.append(evaluate("K23-duplicate-effective-settlement", exp, T(m), ("mismatch", "settlements")))

    m = list(L)
    i = row_index(m, "PQ_10_SETTLED")
    m[i] = set_field(m[i], "writer", "unknown-legacy-writer")
    res.append(evaluate("K24-wrong-terminal-writer", exp, T(m), ("mismatch", "writer")))

    m = list(L)
    i = row_index(m, "PQ_03_QUESTION_PENDING")
    m[i] = set_field(m[i], "settlements", "1")
    res.append(evaluate("K25-wait-counted-as-settlement", exp, T(m), ("mismatch", "settlements")))

    return part_d(exp, L, res, T)


def part_d(exp, L, res, T):
    # ---- K26..K34: RAW-IDENTITY corruption with UNCHANGED row payload -----
    doc = raw_doc(L)
    doc["consumedOwnerRunId"] = doc["runId"] if "consumedOwnerRunId" in doc else doc["conservedOwnerRunId"]
    doc["conservedOwnerRunId"] = doc["admittedTerminalOccurrence"] + "-foreign"
    res.append(evaluate("K26-foreign-owner-raw", exp, T(with_raw(L, doc)),
                        ("precomparison", "accepted owner run was not conserved")))

    doc = raw_doc(L)
    doc["admittedTerminalOccurrence"] = doc["runId"] + "-foreign"
    res.append(evaluate("K27-foreign-terminal-occurrence", exp, T(with_raw(L, doc)),
                        ("precomparison", "admitted terminal occurrence is not the accepted owner")))

    doc = raw_doc(L)
    doc["terminalAdmissionVerdicts"][0]["authorized"] = False
    res.append(evaluate("K28-unauthorized-admission-verdict", exp, T(with_raw(L, doc)),
                        ("precomparison", "admission verdict is not the accepted owner")))

    doc = raw_doc(L)
    doc["effectiveSettlements"][0]["writer"] = "interaction-handle-ask-question"
    res.append(evaluate("K29-wrong-raw-settlement-writer", exp, T(with_raw(L, doc)),
                        ("precomparison", "effective settlement writer is not the source-mapped yield writer")))

    doc = raw_doc(L)
    doc["effectiveSettlements"].append(dict(doc["effectiveSettlements"][0]))
    res.append(evaluate("K30-duplicate-raw-settlement", exp, T(with_raw(L, doc)),
                        ("precomparison", "effectiveSettlements must have EXACTLY ONE entry")))

    doc = raw_doc(L)
    doc["approvalResolutions"] = 1
    res.append(evaluate("K31-positive-raw-approval-resolution", exp, T(with_raw(L, doc)),
                        ("precomparison", "approval request/resolution or executor admission occurred")))

    doc = raw_doc(L)
    doc["finalSessionDispatch"]["send"] = 2
    res.append(evaluate("K32-extra-dispatch-send", exp, T(with_raw(L, doc)),
                        ("precomparison", "host dispatch changed across the answer")))

    doc = raw_doc(L)
    doc["askToolOutcomes"][0]["outputText"] = doc["submittedAnswerText"] + " (copied)"
    res.append(evaluate("K33-outcome-payload-not-actual-answer", exp, T(with_raw(L, doc)),
                        ("precomparison", "outcome payload does not carry the actual resolved answer")))

    doc = raw_doc(L)
    doc["consumerObservations"][0]["outputText"] = doc["submittedAnswerText"] + " (different)"
    res.append(evaluate("K34-consumer-copy-mismatch", exp, T(with_raw(L, doc)),
                        ("precomparison", "consumer payload differs from the produced outcome")))

    doc = raw_doc(L)
    doc["consumerObservations"][0]["toolCallId"] = "tc_other"
    res.append(evaluate("K35-consumer-tool-identity", exp, T(with_raw(L, doc)),
                        ("precomparison", "consumer toolCallId does not correlate")))

    doc = raw_doc(L)
    doc["committedWrites"][3]["writer"] = "interaction-resolve-ask-question"
    res.append(evaluate("K36-wrong-prelude-writer", exp, T(with_raw(L, doc)),
                        ("precomparison", "committed write 3 writer")))

    doc = raw_doc(L)
    doc["questionResolutions"][0]["answer"] = "red"
    res.append(evaluate("K37-actual-answer-differs", exp, T(with_raw(L, doc)),
                        ("precomparison", "ACTUAL resolved answer differs from the submitted text")))

    doc = raw_doc(L)
    doc["questionResolutions"][0]["slotClearedAtReturn"] = False
    res.append(evaluate("K38-slot-not-cleared", exp, T(with_raw(L, doc)),
                        ("precomparison", "slot was not cleared at the resolver return")))

    doc = raw_doc(L)
    doc["questionResolutions"].append(dict(doc["questionResolutions"][0]))
    res.append(evaluate("K39-double-raw-resolution", exp, T(with_raw(L, doc)),
                        ("precomparison", "questionResolutions must have EXACTLY ONE entry")))

    # ---- K40..K42: raw JSON duplicate keys and record multiplicity --------
    ri = raw_index(L)
    raw_line = L[ri]
    doc0 = json.loads(raw_line[len(RAW_PREFIX):])
    body = json.dumps(doc0, separators=(",", ":"), ensure_ascii=False)
    # duplicate key, SAME value
    dup_same = body[:-1] + ',"runId":' + json.dumps(doc0["runId"]) + "}"
    m = list(L)
    m[ri] = RAW_PREFIX + dup_same
    res.append(evaluate("K40-duplicate-raw-json-key-same-value", exp, T(m),
                        ("precomparison", "duplicate raw JSON key")))

    dup_diff = body[:-1] + ',"runId":"run_other"'
    m = list(L)
    m[ri] = RAW_PREFIX + dup_diff
    res.append(evaluate("K41-duplicate-raw-json-key-different-value", exp, T(m),
                        ("precomparison", "duplicate raw JSON key")))

    m = list(L)
    m.insert(ri + 1, m[ri])
    res.append(evaluate("K42-duplicate-raw-observations-record", exp, T(m),
                        ("precomparison", "duplicate RAW_OBSERVATIONS record")))

    m = [ln for ln in L if not ln.startswith(RAW_PREFIX)]
    res.append(evaluate("K43-missing-raw-observations-record", exp, T(m),
                        ("precomparison", "no RAW_OBSERVATIONS record")))

    summary = {
        "controlCount": len(res),
        "passed": sum(1 for x in res if x["pass"]),
        "failed": [x["control"] for x in res if not x["pass"]],
        "controls": res,
    }
    with open(os.path.join(OUT, "w3d-controls-summary.json"), "w", encoding="utf-8") as fh:
        json.dump(summary, fh, indent=2, sort_keys=True)
    print("OPD01C9C2C19_W3D_CONTROLS|" + json.dumps(
        {k: v for k, v in summary.items() if k != "controls"}, sort_keys=True))
    return 0 if not summary["failed"] else 1


if __name__ == "__main__":
    sys.exit(main())





