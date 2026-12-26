#!/usr/bin/env python3
"""
ACT-CLINEMM-AA-05-30-C2-C2 — MANDATORY SEMANTIC MUTANT CAMPAIGN (SUCCESSOR).

One-site valid semantic mutants of
  aa0530c2c2.reservation-exactness-and-authority-composition.dfy
mapped to the named X1-X6 obligations.

Each mutant is applied to a COPY in a disposable directory, verified with the
repository-pinned Dafny (4.11.0), and recorded with its actual exit status and
verification errors. A parse/resolution error, timeout, crash or disabled proof
is NOT a kill: only an actual verification error counts.

The baseline digest is verified unchanged before and after the campaign.
"""
import hashlib
import os
import re
import subprocess
import sys
import tempfile

MODEL = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    "aa0530c2c2.reservation-exactness-and-authority-composition.dfy",
)

# (id, obligation, intent, old, new)
MUTANTS = [
    (
        "M01a",
        "X1",
        "a legitimate dot-prefixed DESCENDANT (root contains namespace) is classified EXTERNAL",
        "  else if |cand| > |root| && cand[..|root|] == root then RDescendant",
        '  else if |cand| > |root| && cand[..|root|] == root && cand[|root|] != "..sessions" then RDescendant',
    ),
    (
        "M01b",
        "X1",
        "a legitimate dot-prefixed DESCENDANT (root inside namespace) is classified EXTERNAL",
        "  else if |cand| > |root| && cand[..|root|] == root then RDescendant",
        '  else if |cand| > |root| && cand[..|root|] == root && cand[|root|] != "..proj" then RDescendant',
    ),
    (
        "M02a",
        "X1",
        "equality is dropped: an EQUAL path is no longer REqual",
        "  if root == cand then REqual",
        "  if root == cand then RDescendant",
    ),
    (
        "M02b",
        "X1",
        "a TRUE PARENT component is treated as a descendant",
        "  else if |root| > |cand| && root[..|cand|] == cand then RAncestor",
        "  else if |root| > |cand| && root[..|cand|] == cand then RDescendant",
    ),
    (
        "M03",
        "X2",
        "an applicable NON-WORKSPACE grant is dropped from the effective coverage",
        "  else if gs[0].coversNamespace then true",
        "  else if gs[0].kind == GWorkspace && gs[0].coversNamespace then true",
    ),
    (
        "M04",
        "X2",
        "the decisive reservation DENY is ignored (precedence reversed)",
        "  EffectiveAllow(gs) && !reserved",
        "  EffectiveAllow(gs)",
    ),
    (
        "M05",
        "X3",
        "an observation grant authorizes reserved mutation (authority-dependent reservation)",
        "function Reserved(a: Authority): bool { true }",
        "function Reserved(a: Authority): bool { a.observationGrantLive }",
    ),
    (
        "M06",
        "X3",
        "revocation declassifies the persisted namespace",
        "function Reserved(a: Authority): bool { true }",
        "function Reserved(a: Authority): bool { !a.observationGrantRevoked }",
    ),
    (
        "M07",
        "X3",
        "the protected member is omitted from the reservation",
        "  else if d.insideTaskRoot && d.inHostNamespace then VReserved",
        "  else if false then VReserved",
    ),
    (
        "M08a",
        "X4",
        "an admitted scope is counted as an ACTUAL dispatch (approval stage erased)",
        "  else if approvalSatisfied then DispatchStage\n  else ApprovalStage",
        "  else DispatchStage",
    ),
    (
        "M08b",
        "X4",
        "a late approval overrides the prior deterministic refusal",
        "  if v == VReserved || v == VUnavailable || v == VOutside then ScopeStage",
        "  if (v == VReserved && !approvalSatisfied) || v == VUnavailable || v == VOutside then ScopeStage",
    ),
    (
        "M09",
        "X4",
        "post-effect refusal residue is collapsed into zero",
        "  ensures Residue(n, true).bytesWritten == n",
        "  ensures Residue(n, true).bytesWritten == 0",
    ),
    (
        "M10",
        "X3",
        "an observation location's existence becomes a live publication capability",
        "  p.liveOwner && p.liveContext && p.supportedContainment && p.capabilityLive",
        "  p.liveOwner && p.liveContext && p.supportedContainment",
    ),
    (
        "M11a",
        "X5",
        "guidance missing a REQUIRED dimension counts as correct",
        "    && g.statesMissingPrerequisite && g.readOnlyDistinction",
        "    && g.readOnlyDistinction",
    ),
    (
        "M11b",
        "X5",
        "the RETIRED old preference counts as correct guidance",
        "    && !g.oldPreferencePresent",
        "    && g.oldPreferencePresent",
    ),
    (
        "M12",
        "X5",
        "a stale/invalid reference is treated as authorized current evidence",
        "  r.current && r.authorized && r.sameSubject && !r.malformed",
        "  r.authorized && r.sameSubject && !r.malformed",
    ),
    (
        "M13",
        "X5",
        "existence / semantic attestation alone settles a mandatory machine check",
        "  s.artifactPresent && s.executableReceipt",
        "  s.artifactPresent && (s.executableReceipt || s.semanticAttestation)",
    ),
    (
        "M14",
        "X6",
        "NOT_OBSERVED is counted as a real measurement",
        "  case NotObserved => false",
        "  case NotObserved => true",
    ),
    (
        "M15",
        "X2/X3",
        "the reservation withholds nothing (the as-built selected decision erased)",
        "function Withheld(gs: seq<Grant>, a: Authority): bool {\n  !FinalWriteAllowed(gs, Reserved(a))\n}",
        "function Withheld(gs: seq<Grant>, a: Authority): bool {\n  false\n}",
    ),
]


def sha256(path: str) -> str:
    with open(path, "rb") as handle:
        return hashlib.sha256(handle.read()).hexdigest()


def main() -> int:
    baseline_digest = sha256(MODEL)
    with open(MODEL, "r", encoding="utf-8") as handle:
        baseline = handle.read()
    print(f"BASELINE_SHA256 {baseline_digest}")

    killed = 0
    for mid, obligation, intent, old, new in MUTANTS:
        occurrences = baseline.count(old)
        if occurrences != 1:
            print(f"{mid} obligation={obligation} outcome=SITE_NOT_UNIQUE occurrences={occurrences}")
            continue
        mutated = baseline.replace(old, new, 1)
        with tempfile.TemporaryDirectory(prefix=f"aa0530c2c2-{mid}-") as tmp:
            target = os.path.join(tmp, f"{mid}.dfy")
            with open(target, "w", encoding="utf-8") as handle:
                handle.write(mutated)
            proc = subprocess.run(["dafny", "verify", target], capture_output=True, text=True, timeout=900)
            out = (proc.stdout or "") + (proc.stderr or "")
            m = re.search(r"finished with (\d+) verified, (\d+) errors", out)
            verified = int(m.group(1)) if m else -1
            error_lines = [ln for ln in out.splitlines() if "Error:" in ln]
            errors = int(m.group(2)) if m else len(error_lines)
            parse_error = "parse errors detected" in out or "resolution/type errors" in out
            if parse_error:
                outcome = "PARSE_OR_RESOLVE_ERROR"
            elif proc.returncode != 0 and errors > 0:
                outcome = "KILLED"
            else:
                outcome = "SURVIVED"
            if outcome == "KILLED":
                killed += 1
            first_error = ""
            for line in out.splitlines():
                if "Error:" in line:
                    first_error = line.strip()[:180]
                    break
            print(
                f"{mid} obligation={obligation} outcome={outcome} exit={proc.returncode} "
                f"verified={verified} errors={errors} intent=\"{intent}\" first_error=\"{first_error}\""
            )

    final_digest = sha256(MODEL)
    print(f"BASELINE_RESTORED {final_digest == baseline_digest} digest={final_digest}")
    print(f"MUTANTS_TOTAL {len(MUTANTS)} KILLED {killed}")
    return 0 if (killed == len(MUTANTS) and final_digest == baseline_digest) else 1


if __name__ == "__main__":
    sys.exit(main())
