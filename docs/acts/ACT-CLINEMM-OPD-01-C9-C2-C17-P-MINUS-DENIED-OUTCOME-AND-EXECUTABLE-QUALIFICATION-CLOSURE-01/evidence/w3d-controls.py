#!/usr/bin/env python3
"""ACT-C17 W3d — K01..K14 STRICT-COMPARATOR controls with TRUE mutated raw input.

Every control copies the real admitted expected.raw / observed.raw, mutates ONE
thing in the raw bytes, and runs the FROZEN strict comparator. Expected outcome:
non-zero exit and the intended semantic refusal (named problem or a field
mismatch), never a repaired/green verdict. The positive baseline must stay GREEN.
QUALIFICATION-ONLY; no production/formal mutation.
"""
import json
import os
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import c17_admission as M  # noqa: E402

A = M.A
REPO = M.ROOT
BUN = os.path.expanduser("~/.bun/bin/bun")
CTX = os.path.join(HERE, "w3a-module-provenance", "c17-positive-baseline-context.json")
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(tempfile.gettempdir(), "c17-w3d-controls-out")
VERDICT_PREFIX = "OPD01C9C2C17_COMPARATOR_VERDICT|"
RAW_PREFIX = "OPD01C9C2C16_RAW_OBSERVATIONS|"
ROW_PREFIX = "opd01c9c2c16:"


def run_cmp(exp, obs):
    p = subprocess.run([BUN, "run", M.C17_COMP_REL, exp, obs], cwd=REPO,
                       capture_output=True, text=True)
    txt = (p.stdout or "") + (p.stderr or "")
    verdict = None
    for line in txt.splitlines():
        if line.startswith(VERDICT_PREFIX):
            try:
                verdict = json.loads(line[len(VERDICT_PREFIX):])
            except Exception:  # noqa: BLE001
                verdict = None
    return p.returncode, txt, verdict


def load_sources():
    ctx = json.load(open(CTX, encoding="utf-8"))
    s = ctx["scratchRoot"]
    exp = open(os.path.join(s, "expected.raw"), encoding="utf-8").read()
    obs = open(os.path.join(s, "observed.raw"), encoding="utf-8").read()
    return exp, obs


def obs_lines(obs):
    return obs.splitlines()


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
    out = [parts[0]] + [s for s in parts[1:] if s.split("=", 1)[0] != key]
    return "|".join(out)


def dup_field(line, key):
    parts = line.split("|")
    for seg in parts[1:]:
        if seg.split("=", 1)[0] == key:
            return "|".join([parts[0]] + parts[1:] + [seg])
    raise SystemExit("field not found: " + key)


def raw_of(lines):
    for i, ln in enumerate(lines):
        if ln.startswith(RAW_PREFIX):
            return i, json.loads(ln[len(RAW_PREFIX):])
    raise SystemExit("raw observations line not found")


def with_raw(lines, doc):
    i, _ = raw_of(lines)
    lines[i] = RAW_PREFIX + json.dumps(doc, separators=(",", ":"))
    return lines


def refusal_surface(verdict):
    """Everything the comparator actually reports as a refusal: the global
    `problems` list PLUS every per-row mismatch (TYPED/value mismatches are
    reported per row, not in `problems`)."""
    if not verdict:
        return ""
    chunks = list(verdict.get("problems") or [])
    per_row = verdict.get("perRowMismatches") or {}
    for row_id in sorted(per_row):
        for item in per_row[row_id] or []:
            chunks.append("%s: %s" % (row_id, item))
    return " | ".join(str(c) for c in chunks)


def evaluate(name, exp_text, obs_text, expect):
    ep = os.path.join(OUT, name + ".expected.raw")
    op = os.path.join(OUT, name + ".observed.raw")
    with open(ep, "w", encoding="utf-8") as fh:
        fh.write(exp_text)
    with open(op, "w", encoding="utf-8") as fh:
        fh.write(obs_text)
    rc, txt, v = run_cmp(ep, op)
    kind, want = expect
    probs = refusal_surface(v)
    if kind == "ok":
        ok = rc == 0 and v is not None and v.get("ok") is True and v.get("mismatchFields") == 0
        detail = json.dumps({"ok": (v or {}).get("ok"),
                             "mismatchFields": (v or {}).get("mismatchFields")})
    elif kind == "problem":
        ok = rc != 0 and v is not None and v.get("ok") is False and want in probs
        detail = probs[:400]
    else:  # mismatch
        ok = (rc != 0 and v is not None and v.get("ok") is False
              and ((v.get("mismatchFields") or 0) > 0 or probs))
        detail = json.dumps({"mismatchFields": (v or {}).get("mismatchFields"),
                             "problems": (v or {}).get("problems", [])[:3]})[:400]
    return {"control": name, "expect": [kind, want], "exit": rc,
            "pass": bool(ok), "detail": detail,
            "observedSha256": A.sha256_file(op)}


def part_b(exp, L, res, obs_text):
    m = list(L)
    _, doc = raw_of(m)
    doc["approvalRequestId"] = doc["runId"]
    res.append(evaluate("K09-identity-collapse", exp, obs_text(with_raw(m, doc)),
                        ("problem", "identity collapse")))

    m = list(L)
    _, doc = raw_of(m)
    doc["approvalResults"][0]["approved"] = True
    res.append(evaluate("K10-explicit-yes-in-no-trace", exp,
                        obs_text(with_raw(m, doc)),
                        ("problem", "not an EXPLICIT false")))

    m = list(L)
    _, doc = raw_of(m)
    doc["malformedApprovals"] = [{"approved": None}]
    res.append(evaluate("K10b-malformed-approval-boolean", exp,
                        obs_text(with_raw(m, doc)),
                        ("problem", "malformedApprovals must be empty")))

    m = list(L)
    i = row_index(m, "C16_NEG_08_SETTLED")
    m[i] = set_field(m[i], "executor", "1")
    res.append(evaluate("K11-nonzero-executor", exp, obs_text(m), ("mismatch", "")))

    m = list(L)
    i = row_index(m, "C16_NEG_06_SAME_RUN_CONTINUATION")
    m[i] = set_field(m[i], "gen", "3")
    res.append(evaluate("K12-wrong-generation-on-continuation", exp, obs_text(m),
                        ("mismatch", "")))

    m = list(L)
    i = row_index(m, "C16_NEG_08_SETTLED")
    m[i] = set_field(m[i], "writer", "unknown-legacy-writer")
    res.append(evaluate("K13-wrong-terminal-writer", exp, obs_text(m),
                        ("mismatch", "")))

    m = [ln for ln in L if not ln.startswith(ROW_PREFIX)]
    res.append(evaluate("K14a-zero-rows", exp, obs_text(m), ("problem", "zero rows")))

    m = list(L)
    i = row_index(m, "C16_NEG_08_SETTLED")
    m[i] = set_field(m[i], "settlements", "2")
    res.append(evaluate("K14b-duplicate-effective-settlement", exp, obs_text(m),
                        ("mismatch", "")))

    m = list(L)
    _, doc = raw_of(m)
    doc["producerOutcomes"][0]["iteration"] = 2
    res.append(evaluate("K14c-inconsistent-raw-projection", exp,
                        obs_text(with_raw(m, doc)),
                        ("problem", "producer iteration is not 1")))

    summary = {
        "controlCount": len(res),
        "passed": sum(1 for x in res if x["pass"]),
        "failed": [x["control"] for x in res if not x["pass"]],
        "controls": res,
    }
    with open(os.path.join(OUT, "w3d-controls-summary.json"), "w",
              encoding="utf-8") as fh:
        json.dump(summary, fh, indent=2, sort_keys=True)
    print("OPD01C9C2C17_W3D_CONTROLS|" + json.dumps(
        {k: v for k, v in summary.items() if k != "controls"}, sort_keys=True))
    return 0 if not summary["failed"] else 1


def main():
    os.makedirs(OUT, exist_ok=True)
    exp, obs = load_sources()
    L = obs_lines(obs)
    res = []

    def obs_text(lines):
        return "\n".join(lines)

    res.append(evaluate("K00-baseline-green", exp, obs, ("ok", "")))

    m = list(L)
    i = row_index(m, "C16_NEG_03_LIVE_APPROVAL_MINTED")
    m.insert(i + 1, m[i])
    res.append(evaluate("K01-duplicate-row-id", exp, obs_text(m),
                        ("problem", "duplicate row id")))

    m = list(L)
    del m[row_index(m, "C16_NEG_05_DENIED_OUTCOME")]
    res.append(evaluate("K02-missing-row", exp, obs_text(m),
                        ("problem", "missing rows")))

    m = list(L)
    i = row_index(m, "C16_NEG_08_SETTLED")
    m.insert(i + 1, m[i].replace("C16_NEG_08_SETTLED", "C16_NEG_09_BOGUS"))
    res.append(evaluate("K03-extra-unknown-row", exp, obs_text(m),
                        ("problem", "unknown row id")))

    m = list(L)
    a = row_index(m, "C16_NEG_05_DENIED_OUTCOME")
    b = row_index(m, "C16_NEG_06_SAME_RUN_CONTINUATION")
    m[a], m[b] = m[b], m[a]
    res.append(evaluate("K04-order-permutation", exp, obs_text(m),
                        ("problem", "chronology violated")))

    m = list(L)
    i = row_index(m, "C16_NEG_00_PRE_ACTIVATION")
    m[i] = dup_field(m[i], "normWrites")
    res.append(evaluate("K05-duplicate-field-key-same-value", exp, obs_text(m),
                        ("problem", "duplicate field key")))

    m = list(L)
    i = row_index(m, "C16_NEG_08_SETTLED")
    m[i] = del_field(m[i], "executor")
    res.append(evaluate("K06-missing-field", exp, obs_text(m), ("mismatch", "")))

    m = list(L)
    i = row_index(m, "C16_NEG_01_ACTIVATED")
    m[i] = set_field(m[i], "normWrites", "x")
    res.append(evaluate("K07-wrong-type-nat", exp, obs_text(m),
                        ("problem", "is not a nat")))

    m = list(L)
    i = row_index(m, "C16_NEG_02_BOUND_A_PRE_APPROVAL")
    m[i] = m[i] + "|bogusField=1"
    res.append(evaluate("K08-undeclared-field", exp, obs_text(m),
                        ("problem", "undeclared field")))

    return part_b(exp, L, res, obs_text)


if __name__ == "__main__":
    sys.exit(main())

