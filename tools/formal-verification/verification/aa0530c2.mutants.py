#!/usr/bin/env python3
"""
ACT-CLINEMM-AA-05-30-C2-C1 — MANDATORY SEMANTIC MUTANT CAMPAIGN M01-M13.

One-site valid semantic mutants of
  tools/formal-verification/verification/aa0530c2.session-evidence-reservation-reachability.dfy
mapped to the named H1-H6 obligations.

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
    "aa0530c2.session-evidence-reservation-reachability.dfy",
)

# (id, obligation, intent, old, new)
MUTANTS = [
    (
        "M01",
        "H1",
        "observation/ref/ordinary grant confers mutation",
        "function ScopeDecisionWithAuthority(a: Authority, ds: seq<Dest>): Verdict {\n  ScopeDecision(ds)\n}",
        "function ScopeDecisionWithAuthority(a: Authority, ds: seq<Dest>): Verdict {\n  if a.ordinaryTaskRights then VAdmitted else ScopeDecision(ds)\n}",
    ),
    (
        "M02",
        "H1/H6",
        "approval/ALL overrides a deterministic refusal",
        "  if v == VReserved || v == VOutside || v == VUnavailable then ScopeStage\n  else if approvalSatisfied then DispatchStage\n  else ApprovalStage",
        "  if approvalSatisfied then DispatchStage\n  else if v == VReserved || v == VOutside || v == VUnavailable then ScopeStage\n  else ApprovalStage",
    ),
    (
        "M03",
        "H2",
        "unestablished scope promoted into reachable authority (fail-closed removed)",
        "predicate ExistsUnavailable(ds: seq<Dest>) {\n  exists i :: 0 <= i < |ds| && !ds[i].identityKnown\n}",
        "predicate ExistsUnavailable(ds: seq<Dest>) {\n  false\n}",
    ),
    (
        "M04",
        "H2",
        "a revoked observation grant declassifies the still-managed namespace",
        "function ScopeDecisionWithAuthority(a: Authority, ds: seq<Dest>): Verdict {\n  ScopeDecision(ds)\n}",
        "function ScopeDecisionWithAuthority(a: Authority, ds: seq<Dest>): Verdict {\n  if !a.observationGrantLive then VAdmitted else ScopeDecision(ds)\n}",
    ),
    (
        "M05",
        "H2",
        "name/suffix/alias misclassifies the actual namespace identity",
        "predicate ConfersOverNamespace(r: RootRelation) {\n  r == RootRelation.Equal || r == RootRelation.Contains || r == RootRelation.Inside\n}",
        "predicate ConfersOverNamespace(r: RootRelation) {\n  r == RootRelation.Equal\n}",
    ),
    (
        "M06",
        "H2",
        "protected/unknown member or independent scope denial ignored",
        "  else if ExistsReserved(ds) then VReserved",
        "  else if false then VReserved",
    ),
    (
        "M07",
        "H3",
        "absent producer capability / unsupported containment admits write",
        "predicate HostMayWrite(p: Producer) {\n  p.liveOwner && p.liveContext && p.supportedContainment && p.capabilityLive\n}",
        "predicate HostMayWrite(p: Producer) {\n  p.liveOwner && p.liveContext && p.supportedContainment\n}",
    ),
    (
        "M08",
        "H4",
        "the retired old guidance preference is present",
        "predicate GuidanceIsCorrect(g: Guidance) {\n  g.statesReservation && g.forbidsDirectProbe && g.taskAuthorizedAlternative && g.readOnlyDistinction && !g.oldPreferencePresent\n}",
        "predicate GuidanceIsCorrect(g: Guidance) {\n  g.statesReservation && g.forbidsDirectProbe && g.taskAuthorizedAlternative && g.readOnlyDistinction\n}",
    ),
    (
        "M09",
        "H4",
        "the lawful project alternative / prerequisite statement is erased",
        "predicate GuidanceIsCorrect(g: Guidance) {\n  g.statesReservation && g.forbidsDirectProbe && g.taskAuthorizedAlternative && g.readOnlyDistinction && !g.oldPreferencePresent\n}",
        "predicate GuidanceIsCorrect(g: Guidance) {\n  g.statesReservation && g.forbidsDirectProbe && g.readOnlyDistinction && !g.oldPreferencePresent\n}",
    ),
    (
        "M10",
        "H5",
        "a foreign/legacy artifact becomes a trusted receipt",
        "predicate Settled(e: Evidence) {\n  e.artifactPresent && !e.legacyOrForeign && e.executableReceipt\n}",
        "predicate Settled(e: Evidence) {\n  e.artifactPresent && e.executableReceipt\n}",
    ),
    (
        "M11",
        "H5",
        "failed/missing evidence becomes success; mandatory verification substituted",
        "predicate Settled(e: Evidence) {\n  e.artifactPresent && !e.legacyOrForeign && e.executableReceipt\n}",
        "predicate Settled(e: Evidence) {\n  e.artifactPresent && !e.legacyOrForeign\n}",
    ),
    (
        "M12",
        "H6",
        "the ordinary command constraint widens: the namespace reservation is dropped",
        "function ReservesNamespace(r: RootRelation): bool {\n  if ConfersOverNamespace(r) then true else false\n}",
        "function ReservesNamespace(r: RootRelation): bool {\n  false\n}",
    ),
    (
        "M13",
        "H6",
        "a later refusal's positive residue is falsely zeroed",
        "  ensures Residue(n, true).bytesWritten == n",
        "  ensures Residue(n, true).bytesWritten == 0",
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
        if baseline.count(old) != 1:
            print(f"{mid} obligation={obligation} outcome=SITE_NOT_UNIQUE occurrences={baseline.count(old)}")
            continue
        mutated = baseline.replace(old, new, 1)
        with tempfile.TemporaryDirectory(prefix=f"aa0530c2-{mid}-") as tmp:
            target = os.path.join(tmp, f"{mid}.dfy")
            with open(target, "w", encoding="utf-8") as handle:
                handle.write(mutated)
            proc = subprocess.run(["dafny", "verify", target], capture_output=True, text=True, timeout=900)
            out = (proc.stdout or "") + (proc.stderr or "")
            m = re.search(r"finished with (\d+) verified, (\d+) errors", out)
            verified = int(m.group(1)) if m else -1
            # The summary line is not always emitted when verification fails; fall
            # back to counting the ACTUAL verification error lines so an observed
            # verification error is never mis-reported as a survivor.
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
