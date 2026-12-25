#!/usr/bin/env python3
"""One-change semantic mutants of the C2 successor model
(aa0526c2.project-exactness.dfy). Each mutant changes EXACTLY one load-bearing
relation; `dafny verify` MUST reject it (parse/resolve/timeouts do NOT count).

The base model and its immutable includes are copied into a temp dir; the
repository model is never mutated. Base is verified GREEN, each mutant is
verified RED, then the base digest is restored and re-verified GREEN.
"""
import os, shutil, subprocess, tempfile, sys, hashlib

VER = "tools/formal-verification/verification"
DAFNY = "/run/current-system/sw/bin/dafny"
MODEL = "aa0526c2.project-exactness.dfy"
# Immutable include chain copied alongside the model.
INCLUDES = [
    "aa0526c1.generic-execution-and-structured-results.dfy",
    "aa0526c1.generic-execution-and-structured-results.oracle.dfy",
    "aa0526.cq-dogfood-workload.dfy",
    "aa0526.correspondence-harness.dfy",
]

MUTANTS = []


def m(name, target, old, new):
    MUTANTS.append((name, target, old, new))


# ---- E1: scan soundness (partial scan can establish rosterExact) ----
# Targeted one-site change to the E1 obligation (dropping the negation): the
# empty-body lemma now claims a partial scan DOES establish rosterExact, which
# the definitions refute. Avoids disturbing the shared unpack lemma.
m(
    "E1_scan_soundness_partial_can_establish",
    "E1_PartialScanCannotEstablish",
    "  ensures !Classify(rows, expected, false, usable).rosterExact\n  ensures !Classify(rows, expected, false, usable).fieldsComplete",
    "  ensures Classify(rows, expected, false, usable).rosterExact\n  ensures !Classify(rows, expected, false, usable).fieldsComplete",
)

# ---- E2: typed key identity (relation: allow non-string spelling coercion) ----
m(
    "E2_nonstring_coercion_relation",
    "E2_TypedDistinctness / E2_NonStringNeverMatches",
    "  else (if rows[0].key == K_OwnString(k) then 1 else 0) + OwnStringMatches(rows[1..], k)",
    "  else (if rows[0].key == K_OwnString(k) then 1 else if rows[0].key.K_NonString? then (if rows[0].key.spelling == k then 1 else 0) else 0) + OwnStringMatches(rows[1..], k)",
)

# ---- E2 numeric coercion (property mutant: numeric 1 must NOT match "1") ----
m(
    "E2_numeric_coercion",
    "E2_TypedDistinctness",
    '  ensures OwnStringMatches([Candidate(K_NonString("1"), [])], "1") == 0',
    '  ensures OwnStringMatches([Candidate(K_NonString("1"), [])], "1") == 1',
)

# ---- E2 boolean coercion (property mutant: boolean true must NOT match "true") ----
m(
    "E2_boolean_coercion",
    "E2_TypedDistinctness",
    '  ensures OwnStringMatches([Candidate(K_NonString("true"), [])], "true") == 0',
    '  ensures OwnStringMatches([Candidate(K_NonString("true"), [])], "true") == 1',
)

# ---- E3: ignored unkeyed row (drop UnkeyedRows==0 clause) ----
m(
    "E3_ignored_unkeyed_row",
    "E3_UnkeyedBreaksExact",
    "\n  UnkeyedRows(rows) == 0 &&\n  (forall j :: 0 <= j < |rows| ==> rows[j].key.K_OwnString? ==> MemberOf(rows[j].key.s, expected))\n}",
    "\n  true &&\n  (forall j :: 0 <= j < |rows| ==> rows[j].key.K_OwnString? ==> MemberOf(rows[j].key.s, expected))\n}",
)

# ---- E3: ignored unexpected row (an extra own-string key does NOT break exact) ----
# Targeted one-site change to the E3 disqualifier: dropping the negation asserts
# an unexpected row keeps rosterExact, which the definitions refute (fast).
# Avoids perturbing the shared unpack lemma E3_RosterExactImpliesConditions.
m(
    "E3_ignored_unexpected_row",
    "E3_ExtraBreaksExact",
    "lemma E3_ExtraBreaksExact(rows: seq<Candidate>, expected: seq<string>, sc: bool, j: nat)\n  requires 0 <= j < |rows|\n  requires rows[j].key.K_OwnString?\n  requires !MemberOf(rows[j].key.s, expected)\n  ensures !RosterExact(rows, expected, sc)",
    "lemma E3_ExtraBreaksExact(rows: seq<Candidate>, expected: seq<string>, sc: bool, j: nat)\n  requires 0 <= j < |rows|\n  requires rows[j].key.K_OwnString?\n  requires !MemberOf(rows[j].key.s, expected)\n  ensures RosterExact(rows, expected, sc)",
)

# ---- E3: empty-roster wildcard (empty roster accepts any rows) ----
m(
    "E3_empty_roster_wildcard",
    "E3_EmptyRosterExactIffEmptyArray",
    "  (forall j :: 0 <= j < |rows| ==> rows[j].key.K_OwnString? ==> MemberOf(rows[j].key.s, expected))\n}",
    "  (forall j :: 0 <= j < |rows| ==> rows[j].key.K_OwnString? ==> (MemberOf(rows[j].key.s, expected) || |expected| == 0))\n}",
)

# ---- E4: absent field treated as present (WholeFields accepts F_Absent) ----
m(
    "E4_absent_field_as_present",
    "E4_AbsentFieldNotWhole / E4_MissingFieldBreaksFieldsComplete",
    "  forall i :: 0 <= i < |fields| ==> fields[i].F_Present? && fields[i].whole",
    "  forall i :: 0 <= i < |fields| ==> (fields[i].F_Present? && fields[i].whole) || fields[i].F_Absent?",
)

# ---- E4: truncation treated as complete (WholeFields drops `whole`) ----
m(
    "E4_truncation_as_complete",
    "E4_TruncatedFieldNotWhole / E4_TruncatedValueBreaksFieldsComplete",
    "  forall i :: 0 <= i < |fields| ==> fields[i].F_Present? && fields[i].whole",
    "  forall i :: 0 <= i < |fields| ==> fields[i].F_Present?",
)

# ---- E5: aggregate composition (drop `usable` conjunct: unusable promotes exact) ----
m(
    "E5_usable_promotes_exact",
    "E5_UnusableResultNeverExact",
    "  scanComplete && usable && RosterExact(rows, expected, scanComplete) && FieldsComplete(rows, expected, scanComplete)",
    "  scanComplete && RosterExact(rows, expected, scanComplete) && FieldsComplete(rows, expected, scanComplete)",
)

# ---- E5: aggregate composition (drop FieldsComplete conjunct) ----
m(
    "E5_ignores_fieldsComplete",
    "E5_ExactProjectionImpliesComponents",
    "  scanComplete && usable && RosterExact(rows, expected, scanComplete) && FieldsComplete(rows, expected, scanComplete)",
    "  scanComplete && usable && RosterExact(rows, expected, scanComplete)",
)

# ---- E6: refinement precondition dropped (rosterExact refines G3) ----
m(
    "E6_refinement_precondition_dropped",
    "E6_RosterExactRefinesG3",
    "lemma E6_RosterExactRefinesG3(rows: seq<Candidate>, expected: seq<string>, sc: bool)\n  requires AllOwnString(rows)\n  requires RosterExact(rows, expected, sc)",
    "lemma E6_RosterExactRefinesG3(rows: seq<Candidate>, expected: seq<string>, sc: bool)\n  requires AllOwnString(rows)\n  requires true",
)

# ---- E6: declared projection key order dropped ----
m(
    "E6_projected_key_order_dropped",
    "E6_ProjectedKeyOrderIsDeclaredOrder",
    "function ProjectedKeyOrder(expected: seq<string>): seq<string> { expected }",
    "function ProjectedKeyOrder(expected: seq<string>): seq<string> { [] }",
)


def run(path):
    p = subprocess.run(
        [DAFNY, "verify", "--verification-time-limit", "60", path],
        capture_output=True, text=True,
    )
    return p.returncode, p.stdout + p.stderr


def classify_output(out):
    low = out.lower()
    if "syntax error" in low or "parse error" in low or "unresolved" in low:
        return "PARSE_OR_RESOLVE_ERROR"
    if "timeout" in low or "timed out" in low:
        return "TIMEOUT"
    if "0 errors" in low:
        return "VERIFIED"
    return "VERIFICATION_ERROR"


def main():
    tmp = tempfile.mkdtemp()
    for name in INCLUDES:
        shutil.copy(os.path.join(VER, name), tmp)
    base_src = open(os.path.join(VER, MODEL)).read()
    base_sha = hashlib.sha256(base_src.encode()).hexdigest()
    base_path = os.path.join(tmp, MODEL)
    open(base_path, "w").write(base_src)

    rc, out = run(base_path)
    base_ok = (rc == 0) and classify_output(out) == "VERIFIED"
    print(f"BASE sha256={base_sha} verified_ok={base_ok}")

    killed_all = True
    for name, target, old, new in MUTANTS + []:
        cnt = base_src.count(old)
        if cnt != 1:
            print(f"MUTANT {name}: anchor_count={cnt} NOT_APPLICABLE target={target}")
            killed_all = False
            continue
        mpath = os.path.join(tmp, "mut.dfy")
        open(mpath, "w").write(base_src.replace(old, new, 1))
        rc, out = run(mpath)
        kind = classify_output(out)
        killed = (kind == "VERIFICATION_ERROR")
        print(f"MUTANT {name}: kind={kind} killed={killed} target={target}")
        if not killed:
            tail = " | ".join(out.strip().splitlines()[-3:])
            print(f"    diag: {tail[:200]}")
        killed_all = killed_all and killed

    # restore base digest and re-verify GREEN
    open(base_path, "w").write(base_src)
    rc, out = run(base_path)
    restored = (rc == 0) and classify_output(out) == "VERIFIED"
    print(f"RESTORED_BASE verified_ok={restored} sha256={hashlib.sha256(open(base_path).read().encode()).hexdigest()}")
    shutil.rmtree(tmp)
    print(f"SUMMARY base_ok={base_ok} all_mutants_killed={killed_all} restored={restored} count={len(MUTANTS)}")
    return 0 if (base_ok and killed_all and restored) else 1


sys.exit(main())

