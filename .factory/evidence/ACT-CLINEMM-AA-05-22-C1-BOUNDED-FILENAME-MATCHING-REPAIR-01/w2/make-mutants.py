#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-22-C1 W2 — semantic mutant generator + verifier.

Creates one semantic mutant per property F1..F7 under
`tools/formal-verification/verification/mutants/` (copies of the base model with
exactly ONE semantic change) and verifies that each is REJECTED at its intended
theorem (not merely a syntax error). The frozen base model is never edited; the
mutants are separate files, so the base stays byte-identical.
"""
import os
import re
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))
VER = os.path.join(ROOT, "tools", "formal-verification", "verification")
MUT = os.path.join(VER, "mutants")
BASE = os.path.join(VER, "aa0522c1.bounded-filename-matching.dfy")
AA0522 = os.path.join(VER, "aa0522.editor-recon-workload.dfy")

INC_BASE = 'include "aa0522.editor-recon-workload.dfy"'
INC_BASE_MUT = 'include "../aa0522.editor-recon-workload.dfy"'
INC_AA0521 = 'include "aa0521c1.repository-inspection-qualification.dfy"'
INC_AA0521_MUT = 'include "../aa0521c1.repository-inspection-qualification.dfy"'

# (mutant file, intended theorem, [(old, new), ...])
MUTANTS = [
    (
        "aa0522c1_m1.legacy_case_sensitive_broken.dfy",
        "F1_LegacyCaseSensitiveLiteral",
        [("case LegacySubstring(needle) => Contains(name, needle)",
          "case LegacySubstring(needle) => Contains(FoldAscii(name), FoldAscii(needle))")],
    ),
    (
        "aa0522c1_m2.case_insensitive_made_sensitive.dfy",
        "F2_CIPositiveMixedCase",
        [("case CaseInsensitiveSubstring(needle) => Contains(FoldAscii(name), FoldAscii(needle))",
          "case CaseInsensitiveSubstring(needle) => Contains(name, needle)")],
    ),
    (
        "aa0522c1_m3.pattern_as_substring.dfy",
        "F3_PatternNotSubstring",
        [("else StartsWith(name, prefix) && EndsWith(name, suffix)",
          "else Contains(name, prefix) && EndsWith(name, suffix)")],
    ),
    (
        "aa0522c1_m5.truncation_as_completion.dfy",
        "F5_IncompleteCannotBeExactCompletion",
        [("  else KTruncated", "  else KComplete")],
    ),
    (
        "aa0522c1_m6.pattern_group_collapsed.dfy",
        "F6_P01P02IndependentEquality",
        [("case PatternMatcher(pp) => MatchesPattern(name, pp)",
          "case PatternMatcher(pp) => true")],
    ),
]

# Frozen-authority mutants: mutate a frozen aa0522 definition via a LOCAL copy,
# so an F4/F7 theorem fails DIRECTLY at its own ensures (no shielded helper).
# (mutant file, local aa0522 copy name, intended theorem, [(old, new), ...])
FROZEN = [
    (
        "aa0522c1_m4.authority_revoked_ignored.dfy",
        "aa0522c1_m4_aa0522_revoked_ignored.dfy",
        "F4_AuthorityIndependentOfPredicate",
        [("  a.readAuthorityValid && !a.featureDisabled && !a.revoked && !a.targetProtected && a.withinWorkspaceRoot",
          "  a.readAuthorityValid && !a.featureDisabled && !a.targetProtected && a.withinWorkspaceRoot")],
    ),
    (
        "aa0522c1_m7.explicit_disable_ignored.dfy",
        "aa0522c1_m7_aa0522_explicit_disable_ignored.dfy",
        "F7_ExplicitDisableWins",
        [("function Reachable(p: Profile, a: FeatureActivation): bool {\n"
          "  if a.explicitDisable then false\n"
          "  else if p == ProfileDogfood then a.qualifiedCandidate && a.dogfoodDefaultOn else false\n"
          "}",
          "function Reachable(p: Profile, a: FeatureActivation): bool {\n"
          "  if p == ProfileDogfood then a.qualifiedCandidate && a.dogfoodDefaultOn else false\n"
          "}")],
    ),
]


def lemma_range(text, name):
    """1-based inclusive line range of `lemma <name>` in the file text."""
    lines = text.split("\n")
    start = None
    for i, line in enumerate(lines):
        if re.match(r"\s*lemma\s+" + re.escape(name) + r"\b", line):
            start = i + 1
            break
    if start is None:
        return None
    for j in range(start, len(lines)):
        if lines[j].startswith("}"):
            return (start, j + 1)
    return (start, len(lines))


def run_verify(path):
    p = subprocess.run(["dafny", "verify", path], cwd=VER, capture_output=True, text=True)
    out = p.stdout + p.stderr
    err_lines = [int(m) for m in re.findall(re.escape(os.path.basename(path)) + r"\((\d+),", out)]
    syntax = ("parse errors" in out) or ("error: invalid" in out.lower())
    return p.returncode, out, err_lines, syntax

def main():
    base_text = open(BASE, "r", encoding="utf-8").read()
    aa0522_text = open(AA0522, "r", encoding="utf-8").read()
    log = []
    ok_all = True

    for fname, intended, repls in MUTANTS:
        text = base_text.replace(INC_BASE, INC_BASE_MUT)
        for old, new in repls:
            if text.count(old) != 1:
                log.append("MUTANT_SETUP_FAIL %s anchor count=%d for %r" % (fname, text.count(old), old))
                ok_all = False
                continue
            text = text.replace(old, new)
        mpath = os.path.join(MUT, fname)
        open(mpath, "w", encoding="utf-8").write(text)
        rng = lemma_range(text, intended)
        rc, out, err_lines, syntax = run_verify(mpath)
        in_intended = rng is not None and any(rng[0] <= ln <= rng[1] for ln in err_lines)
        rejected = (rc != 0) and (len(err_lines) > 0) and in_intended and not syntax
        ok_all &= rejected
        log.append(
            "MUTANT_%s %s | intended=%s | exit=%d | intendedLines=%s | errorLines=%s | inIntended=%s | syntaxError=%s"
            % ("REJECTED" if rejected else "ACCEPTED", fname, intended, rc, rng, sorted(set(err_lines)), in_intended, syntax)
        )

    # Frozen-authority mutants: mutate a frozen aa0522 definition via a LOCAL copy.
    for fname, aa_local, intended, repls in FROZEN:
        mut_aa = aa0522_text.replace(INC_AA0521, INC_AA0521_MUT)
        setup_ok = True
        for old, new in repls:
            if mut_aa.count(old) != 1:
                log.append("MUTANT_SETUP_FAIL %s aa0522 anchor count=%d for %r" % (fname, mut_aa.count(old), old))
                ok_all = False
                setup_ok = False
                continue
            mut_aa = mut_aa.replace(old, new)
        if not setup_ok:
            continue
        open(os.path.join(MUT, aa_local), "w", encoding="utf-8").write(mut_aa)
        mtext = base_text.replace(INC_BASE, 'include "%s"' % aa_local)
        mpath = os.path.join(MUT, fname)
        open(mpath, "w", encoding="utf-8").write(mtext)
        rng = lemma_range(mtext, intended)
        rc, out, err_lines, syntax = run_verify(mpath)
        in_intended = rng is not None and any(rng[0] <= ln <= rng[1] for ln in err_lines)
        rejected = (rc != 0) and (len(err_lines) > 0) and in_intended and not syntax
        ok_all &= rejected
        log.append(
            "MUTANT_%s %s | intended=%s | exit=%d | intendedLines=%s | errorLines=%s | inIntended=%s | syntaxError=%s"
            % ("REJECTED" if rejected else "ACCEPTED", fname, intended, rc, rng, sorted(set(err_lines)), in_intended, syntax)
        )

    # Restore/verify the untouched base model is GREEN again.
    rc, out, err_lines, syntax = run_verify(BASE)
    base_green = (rc == 0) and ("0 errors" in out)
    ok_all &= base_green
    log.append("BASE_RESTORED_GREEN exit=%d errors=%s" % (rc, "0" if base_green else "NONZERO"))

    print("\n".join(log))
    print("ALL_MUTANTS_REJECTED=%s" % ok_all)
    return 0 if ok_all else 1


if __name__ == "__main__":
    sys.exit(main())

