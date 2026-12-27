#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C15 W1 — SEVEN-CLASS SEMANTIC MUTANT VALIDATOR.

FAIL-CLOSED replacement for the C14 acceptance predicate
`mutants6Kills == 6` (evidence/seal-c14.py line 74), which accepted a
SIX-KILL report for a SEVEN-CLASS mandatory roster and therefore accepted a
report in which the mandatory C12 additive replacement M3R had never been
executed at all.

The old predicate counted kills. Counting is not qualification: this validator
requires the EXACT class roster, one UNIQUE result per class, the appropriate
MODEL identity, genuine KILLED semantics (real nonzero verification exit AND a
nonzero error count in the verifier's own summary, with an actual diagnostic),
and — for the conserved C14-derived classes — a proven material identity.
It never substitutes a count for the exact set.

usage: validate-m7.py <mutant-report.json>   -> exit 0 ONLY if qualified
"""
import json
import re
import sys

REQUIRED = ["M1", "M2", "M3R", "M4", "M5", "M6", "M7"]

# The FROZEN model identities the seven classes belong to. M1..M7 except M3R
# are C11-model mutants; the established C12 additive successor is the model
# for the replacement class M3R (the C11 saturating M3 is EQUIVALENT_REPLACED
# and is NOT a separately scoreable class).
C11_MODEL_SHA = "6f1a288693c29a9d39eb138c8beddee7454e204b3a2e01f038265a91aeaae1cc"
C12_MODEL_SHA = "f6f9f9d466b1ddf19511d03ae9b4a1dc60832ab52120f5bd52888bc1a4ccbcb6"
M3R_MUT_SHA = "07b16079b7a6a11111b81e38c93058cd171339de56a6d089b49a7f6ff544e5a8"

SUMMARY = re.compile(r"verifier finished with (\d+) verified, (\d+) error")


def expected_model_sha(mid):
    return C12_MODEL_SHA if mid == "M3R" else C11_MODEL_SHA


def validate(report):
    """Return (ok, reasons). It NEVER raises and NEVER accepts by count."""
    reasons = []
    if not isinstance(report, dict):
        return False, ["report_not_object"]
    mutants = report.get("mutants")
    if not isinstance(mutants, list):
        return False, ["mutants_not_a_list"]

    ids = [m.get("id") for m in mutants if isinstance(m, dict)]
    if len(mutants) != len(REQUIRED):
        reasons.append("mutant_count=%d!=%d" % (len(mutants), len(REQUIRED)))
    if len(set(ids)) != len(ids):
        dups = sorted({i for i in ids if ids.count(i) > 1})
        reasons.append("duplicate_class_ids=%s" % dups)
    missing = sorted(set(REQUIRED) - set(i for i in ids if isinstance(i, str)))
    unexpected = sorted(set(i for i in ids if isinstance(i, str)) - set(REQUIRED))
    if missing:
        reasons.append("missing_classes=%s" % missing)
    if unexpected:
        reasons.append("unexpected_classes=%s" % unexpected)

    for m in mutants:
        if not isinstance(m, dict):
            reasons.append("entry_not_object")
            continue
        mid = m.get("id")
        tag = mid if isinstance(mid, str) else repr(mid)

        if m.get("class") != "PROOF_KILL":
            reasons.append("%s:class=%r!=PROOF_KILL" % (tag, m.get("class")))
        if m.get("kill") is not True:
            reasons.append("%s:kill=%r!=true" % (tag, m.get("kill")))

        # a KILL requires an OBSERVED nonzero verification exit ...
        vex = m.get("verifyExit")
        if not isinstance(vex, int) or isinstance(vex, bool):
            reasons.append("%s:verifyExit=%r not an observed integer exit" % (tag, vex))
        elif vex == 0:
            reasons.append("%s:verifyExit=0 is NOT a verification failure" % tag)

        # ... AND a nonzero error count in the verifier's OWN summary ...
        rl = m.get("resultLine") or ""
        sm = SUMMARY.search(rl)
        if not sm:
            reasons.append("%s:resultLine has no verifier summary" % tag)
        elif int(sm.group(2)) == 0:
            reasons.append("%s:resultLine reports 0 errors (no semantic kill)" % tag)

        # ... AND an actual diagnostic naming the rejected obligation.
        fe = m.get("firstError") or ""
        if "Error:" not in fe:
            reasons.append("%s:firstError carries no diagnostic" % tag)

        # exactly one real edit, with a changed baseline.
        ed = m.get("edit") or {}
        if ed.get("old") == ed.get("new") or not ed.get("old") or not ed.get("new"):
            reasons.append("%s:edit is not a real substitution" % tag)
        base = m.get("baseSha256")
        mut = m.get("mutSha256")
        if base != expected_model_sha(mid):
            reasons.append("%s:baseSha256 not the expected model identity" % tag)
        if mut == base:
            reasons.append("%s:mutSha256 == baseSha256 (unchanged)" % tag)
        if m.get("changed") is not True:
            reasons.append("%s:changed=%r!=true" % (tag, m.get("changed")))

    # the replacement class must be the FRESH C12-additive kill
    by_id = {m.get("id"): m for m in mutants if isinstance(m, dict)}
    m3r = by_id.get("M3R")
    if m3r:
        if m3r.get("mutSha256") != M3R_MUT_SHA:
            reasons.append("M3R:mutSha256 is not the recorded C12 additive mutation")
        if "opd01c9c2c12.p-plus-executor-admission-successor.dfy" not in \
                (m3r.get("model") or ""):
            reasons.append("M3R:model is not the C12 additive successor model")
        kp = m3r.get("killedPostcondition") or {}
        if kp.get("namedLemmaBound") is not True:
            reasons.append("M3R:killed postcondition is not bound to the named C12 lemma")
        if m3r.get("freshExecution") is not True:
            reasons.append("M3R:not a fresh execution")

    # M8 — the COMPILED semantic comparator rejection — stays a SEPARATE control
    m8 = report.get("m8")
    if not isinstance(m8, dict):
        reasons.append("M8:compiled semantic control missing")
    else:
        if m8.get("rejected") is not True:
            reasons.append("M8:not rejected")
        if m8.get("class") != "COMPILED_SEMANTIC_MISMATCH":
            reasons.append("M8:class=%r" % m8.get("class"))
        cx = m8.get("comparatorExit")
        if not isinstance(cx, int) or isinstance(cx, bool) or cx == 0:
            reasons.append("M8:comparatorExit=%r is not a rejection" % cx)

    # the EQUIVALENT_REPLACED C11 saturating M3 must NOT be scoreable as a class
    if "M3" in by_id:
        reasons.append("M3:the C11 saturating M3 is EQUIVALENT_REPLACED, not a class")

    return (not reasons), reasons


def main():
    path = sys.argv[1]
    with open(path, encoding="utf-8") as fh:
        report = json.load(fh)
    ok, reasons = validate(report)
    ids = [m.get("id") for m in report.get("mutants", []) if isinstance(m, dict)]
    print("VALIDATOR|input=%s|classes=%d|ids=%s" % (path, len(ids), ids))
    if ok:
        print("VALIDATOR|ADMITTED|seven_class_roster=EXACT|union=%s"
              % ",".join(REQUIRED))
        return 0
    print("VALIDATOR|REFUSED|reasons=%d" % len(reasons))
    for r in reasons:
        print("  REFUSE|%s" % r)
    return 1


if __name__ == "__main__":
    sys.exit(main())
