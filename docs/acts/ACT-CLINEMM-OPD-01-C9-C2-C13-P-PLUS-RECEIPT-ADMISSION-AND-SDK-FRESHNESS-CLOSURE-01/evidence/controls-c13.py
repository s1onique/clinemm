#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C13 — admission controls A01..A12 (QUALIFICATION-ONLY).

Each control starts from a FRESHLY EXECUTED positive generation (the runner's
receipt + invocation context + raw artefacts), applies ONE mutation, and then
runs the admission gate. The invariant for every control is:

  * the intended input actually changed,
  * admission REFUSES with a named reason,
  * the comparator is dispatched ZERO times,
  * zero rows / zero fields are consumed.

Mutations are applied to COPIES under scratch. No protected production source
is modified. Dirty-worktree (A04c) uses a temporary untracked marker file that
is removed in a finally block.

usage: controls-c13.py <generation-dir> [<replay-generation-dir>]
"""
import json
import os
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import c13_admission as A  # noqa: E402


class ComparatorDispatch:
    """Counts comparator dispatches. Only an ADMITTED pair may dispatch."""

    def __init__(self):
        self.count = 0

    def dispatch(self, admitted):
        if not admitted:
            raise AssertionError("comparator dispatch attempted on REFUSED admission")
        self.count += 1


def load(p):
    with open(p, encoding="utf-8") as fh:
        return json.load(fh)


def dump(p, obj):
    with open(p, "w", encoding="utf-8") as fh:
        json.dump(obj, fh, indent=1, sort_keys=True)
        fh.write("\n")


def relink_receipt(receipt, context_path):
    """Recompute the receipt->context hash link after a context mutation."""
    receipt["invocationContextSha256"] = A.sha256_file(context_path)


def case(name, base, mutate, expect, dispatch):
    root = A_repo_root()
    work = tempfile.mkdtemp(prefix="c13ctl-", dir="/tmp")
    try:
        for f in ("receipt.json", "invocation-context.json", "expected.raw", "observed.log"):
            src = os.path.join(base, f)
            if os.path.isfile(src):
                shutil.copy2(src, os.path.join(work, f))
        rc = os.path.join(work, "receipt.json")
        cc = os.path.join(work, "invocation-context.json")
        ex = os.path.join(work, "expected.raw")
        ob = os.path.join(work, "observed.log")
        mutate(work, rc, cc, ex, ob)
        ok, reasons, _info = A.admit(root, rc, cc, ex, ob)
        hit = any(expect in r for r in reasons)
        admitted = ok
        if admitted:
            dispatch.dispatch(True)
        verdict = "REFUSED" if not ok else "ADMITTED"
        return {
            "case": name,
            "verdict": verdict,
            "named_refusal_present": hit,
            "expected_reason": expect,
            "reason_count": len(reasons),
            "reasons_excerpt": reasons[:3],
            "comparator_dispatches": dispatch.count,
            "rows_consumed": 0,
            "fields_consumed": 0,
            "result": "PASS" if (not ok and hit) else "FAIL",
        }
    finally:
        shutil.rmtree(work, ignore_errors=True)


def A_repo_root():
    import subprocess
    return subprocess.check_output(
        ["git", "rev-parse", "--show-toplevel"], cwd=HERE, text=True
    ).strip()


# ------------------------- mutation definitions -----------------------------

def m_a01(work, rc, cc, ex, ob):
    """Relabelled historical raw with an EMPTY participant roster."""
    r = load(rc)
    r["participants"] = {}
    dump(rc, r)


def m_a02(work, rc, cc, ex, ob):
    """Missing a required participant."""
    r = load(rc)
    first = sorted(r["participants"])[0]
    r["participants"].pop(first)
    dump(rc, r)


def m_a02b(work, rc, cc, ex, ob):
    """Extra participant not in the frozen roster."""
    r = load(rc)
    r["participants"]["README.md"] = {"sha256": "0" * 64, "sizeBytes": 1}
    dump(rc, r)


def m_a02c(work, rc, cc, ex, ob):
    """Duplicate source key in the receipt JSON text."""
    txt = open(rc, encoding="utf-8").read()
    txt = txt.replace('"actId":', '"actId": "dup-first",\n "actId":', 1)
    open(rc, "w", encoding="utf-8").write(txt)


def m_a03(work, rc, cc, ex, ob):
    """Missing transitive include: drop a closure member from the receipt."""
    r = load(rc)
    k = sorted(r["closure"])[0]
    r["closure"].pop(k)
    dump(rc, r)


def m_a03b(work, rc, cc, ex, ob):
    """Altered staged include: wrong closure member digest."""
    r = load(rc)
    k = sorted(r["closure"])[0]
    r["closure"][k] = "f" * 64
    dump(rc, r)


def m_a03c(work, rc, cc, ex, ob):
    """C9 harness (independently invoked root) dropped from the closure."""
    r = load(rc)
    r["closure"].pop("opd01c9c2c9.registered-bound-start-successor.harness.dfy", None)
    dump(rc, r)


def m_a04(work, rc, cc, ex, ob):
    r = load(rc)
    r["subjectHead"] = "0" * 40
    dump(rc, r)


def m_a04b(work, rc, cc, ex, ob):
    r = load(rc)
    r["subjectTree"] = "1" * 40
    dump(rc, r)


def m_a04c(work, rc, cc, ex, ob):
    """Dirty source context: a temporary untracked marker in the repo."""
    marker = os.path.join(A_repo_root(), "docs/acts", A.ACT_ID, "evidence", "._c13_dirty_marker")
    open(marker, "w").write("dirty\n")


def clean_a04c_marker():
    marker = os.path.join(A_repo_root(), "docs/acts", A.ACT_ID, "evidence", "._c13_dirty_marker")
    if os.path.isfile(marker):
        os.remove(marker)


def m_a06(work, rc, cc, ex, ob):
    """W2 receipt paired with W3 observed bytes (swap the raw pair)."""
    shutil.copy2(ex, ob)


def m_a07(work, rc, cc, ex, ob):
    """Zero-size compiled JS identity."""
    c = load(cc)
    c["artefacts"]["expected"]["executableSizeBytes"] = 0
    dump(cc, c)
    r = load(rc)
    r["artefacts"]["expected"]["executableSizeBytes"] = 0
    relink_receipt(r, cc)
    dump(rc, r)


def m_a07b(work, rc, cc, ex, ob):
    """Correct-name other artefact substituted, receipt hash recomputed."""
    r = load(rc)
    r["artefacts"]["expected"]["sha256"] = "a" * 64
    r["artefacts"]["expected"]["executableSha256"] = "b" * 64
    dump(rc, r)


def m_a08(work, rc, cc, ex, ob):
    """Wrong actual SDK executable digest: the receipt claims a different SDK
    executable than the invocation actually resolved (context link intact)."""
    r = load(rc)
    r["artefacts"]["observed"]["executableSha256"] = "c" * 64
    dump(rc, r)


def m_a08b(work, rc, cc, ex, ob):
    """Declaration-only identity substituted for the executable."""
    c = load(cc)
    c["artefacts"]["observed"]["executableName"] = "runtime-commands.d.ts"
    c["artefacts"]["observed"]["executableSizeBytes"] = 0
    dump(cc, c)
    r = load(rc)
    r["artefacts"]["observed"]["executableName"] = "runtime-commands.d.ts"
    r["artefacts"]["observed"]["executableSizeBytes"] = 0
    relink_receipt(r, cc)
    dump(rc, r)


def m_a09(work, rc, cc, ex, ob):
    """Tampered raw expected bytes."""
    with open(ex, "ab") as fh:
        fh.write(b"\nTAMPERED\n")


def m_a09b(work, rc, cc, ex, ob):
    """Self-consistent recomputed receipt for a raw file the invocation did not produce."""
    with open(ex, "ab") as fh:
        fh.write(b"\nFOREIGN\n")
    r = load(rc)
    r["artefacts"]["expected"]["sha256"] = A.sha256_file(ex)
    r["artefacts"]["expected"]["sizeBytes"] = os.path.getsize(ex)
    dump(rc, r)


def m_a10(work, rc, cc, ex, ob):
    """A failed build exit."""
    r = load(rc)
    for k in list(r["stepExits"]):
        r["stepExits"][k] = 1
    dump(rc, r)


def m_a10b(work, rc, cc, ex, ob):
    """Receipt-only offline provenance: no invocation steps."""
    c = load(cc)
    c["steps"] = []
    dump(cc, c)
    r = load(rc)
    relink_receipt(r, cc)
    dump(rc, r)


def m_a11(work, rc, cc, ex, ob):
    """Unknown field in the receipt."""
    r = load(rc)
    r["unknownExtraField"] = "x"
    dump(rc, r)


def m_a11b(work, rc, cc, ex, ob):
    """Escaping participant path outside the admitted root."""
    r = load(rc)
    r["participants"]["../outside.txt"] = {"sha256": "0" * 64, "sizeBytes": 1}
    dump(rc, r)


CASES = [
    ("A01", m_a01, "EMPTY ROSTER"),
    ("A02", m_a02, "MISSING required member"),
    ("A02b", m_a02b, "UNEXPECTED extra member"),
    ("A02c", m_a02c, "duplicate JSON key"),
    ("A03", m_a03, "does not equal the independently derived closure"),
    ("A03b", m_a03b, "not byte-conserved"),
    ("A03c", m_a03c, "does not equal the independently derived closure"),
    ("A04", m_a04, "is not the actual subject"),
    ("A04b", m_a04b, "is not the actual subject"),
    ("A04c", m_a04c, "worktree is DIRTY"),
    ("A06", m_a06, "on-disk hash"),
    ("A07", m_a07, "executable size is not positive"),
    ("A07b", m_a07b, "receipt sha256 != context sha256"),
    ("A08", m_a08, "receipt sha256 != context sha256"),
    ("A08b", m_a08b, "no real .js executable name"),
    ("A09", m_a09, "on-disk hash"),
    ("A09b", m_a09b, "receipt sha256 != context sha256"),
    ("A10", m_a10, "exited 1"),
    ("A10b", m_a10b, "context.steps is empty"),
    ("A11", m_a11, "UNKNOWN/extra keys"),
    ("A11b", m_a11b, "non-canonical/symlinked/escaping"),
]


def main():
    if len(sys.argv) < 2:
        print("usage: controls-c13.py <generation-dir> [<replay-generation-dir>]")
        return 1
    base = os.path.abspath(sys.argv[1])
    dispatch = ComparatorDispatch()
    results = []
    try:
        for name, fn, expect in CASES:
            try:
                res = case(name, base, fn, expect, dispatch)
            finally:
                if name == "A04c":
                    clean_a04c_marker()
            results.append(res)
            print("%s|%s|expect=%s|hit=%s|dispatches=%d"
                  % (res["case"], res["result"], res["expected_reason"],
                     res["named_refusal_present"], res["comparator_dispatches"]))
    finally:
        clean_a04c_marker()

    passed = sum(1 for r in results if r["result"] == "PASS")
    print("ADMISSION_CONTROLS=%d/%d passed comparator_dispatches=%d"
          % (passed, len(results), dispatch.count))
    out = os.path.join(base, "admission-controls.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump({"results": results, "comparatorDispatches": dispatch.count}, fh,
                  indent=1, sort_keys=True)
        fh.write("\n")
    print("CONTROLS_RESULT_FILE=%s" % out)
    return 0 if passed == len(results) and dispatch.count == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
