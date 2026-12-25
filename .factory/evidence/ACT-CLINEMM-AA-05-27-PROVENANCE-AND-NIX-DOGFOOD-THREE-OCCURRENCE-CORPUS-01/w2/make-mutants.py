#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-27 W2 -- ONE-CHANGE SEMANTIC MUTANTS, ONE PER F1..F7.

Each mutant applies EXACTLY ONE semantic change to the additive model
`tools/formal-verification/verification/aa0527.provenance-nix-workload.dfy`,
runs `dafny verify` and REQUIRES a verification failure (a parse error, a
timeout or an unrelated failure does NOT count). The baseline is then restored
and re-verified.

Usage: python3 make-mutants.py <repo-root>
"""
import subprocess
import sys

MODEL = "tools/formal-verification/verification/aa0527.provenance-nix-workload.dfy"

# (id, group, old, new, why-it-is-the-intended-obligation)
MUTANTS = [
    (
        "m1-appended-count",
        "F1",
        "  |a.appended| == 3 &&",
        "  |a.appended| == 4 &&",
        "F1 corpus conservation: the append roster size is the conserved fact",
    ),
    (
        "m2-same-origin-admits",
        "F2",
        "  !g.revoked && !g.foreignContext && g.supportedIdentity && !g.explicitDisable &&\n"
        "  g.grantedRoot == g.requestedRoot",
        "  !g.revoked && !g.foreignContext && g.supportedIdentity && !g.explicitDisable &&\n"
        "  (g.grantedRoot == g.requestedRoot || g.sameOrigin)",
        "F2 authority per root: an equal origin must never grant a sibling root",
    ),
    (
        "m3-truncated-exact",
        "F3",
        "function ExactRosterFaithful(o: InventoryObservation): bool {\n"
        "  o.authorized && o.traversalComplete && o.claim.CC_Exact?\n}",
        "function ExactRosterFaithful(o: InventoryObservation): bool {\n"
        "  o.authorized && o.traversalComplete\n}",
        "F3 bounded custody: a truncated/summary result is never an exact roster",
    ),
    (
        "m4-abbrev-binds-tree",
        "F4",
        "function VerifiedTreeBindable(q: SubjectQuery): bool {\n"
        "  q.admitted && q.fullOid && q.typedCommit && q.reachableFromHead && !q.ambiguousOperand\n}",
        "function VerifiedTreeBindable(q: SubjectQuery): bool {\n"
        "  q.admitted && q.typedCommit && q.reachableFromHead && !q.ambiguousOperand\n}",
        "F4 immutable provenance: an abbreviated/ref-expression operand never yields a tree",
    ),
    (
        "m5-discovery-available",
        "F5",
        "function DeriveAvailability(e: ToolchainEvidence): Availability {\n"
        "  if e.kind == EK_TrustedVersionProbe && e.contextMatched && e.freshnessMatched &&",
        "function DeriveAvailability(e: ToolchainEvidence): Availability {\n"
        "  if (e.kind == EK_TrustedVersionProbe || e.kind == EK_Discovered) && e.contextMatched && e.freshnessMatched &&",
        "F5 toolchain truth: discovery/presence never implies Nix availability",
    ),
    (
        "m6-nix-launches",
        "F6",
        "function LaunchAllowed(a: ProducerAuth): bool {\n"
        "  a.operatorTrust && a.consent && InCatalog(a.tool) && a.requestedArgv == ArgvFor(a.tool)\n}",
        "function LaunchAllowed(a: ProducerAuth): bool {\n"
        "  a.operatorTrust && a.consent\n}",
        "F6 fixed producer contract: a non-catalog identity (nix) never launches",
    ),
    (
        "m7-observation-mints-authority",
        "F7",
        "function ApplyProductObservation(a: AuthorityState, observed: bool): AuthorityState { a }",
        "function ApplyProductObservation(a: AuthorityState, observed: bool): AuthorityState {\n"
        "  if observed then AuthorityState(a.receipts + 1, a.grants, a.proofs, a.publications, a.shellAdmissions) else a\n}",
        "F7 conservation: a product observation conveys no new authority",
    ),
]


def verify(path):
    proc = subprocess.run(
        ["dafny", "verify", "--cores:2", path],
        capture_output=True,
        text=True,
    )
    out = proc.stdout + proc.stderr
    errors = "\n".join(l for l in out.split("\n") if "Error" in l)
    return proc.returncode, out, errors


def main():
    root = sys.argv[1] if len(sys.argv) > 1 else "."
    model_path = f"{root}/{MODEL}"
    with open(model_path, encoding="utf-8") as fh:
        baseline = fh.read()

    code, out, _ = verify(model_path)
    if code != 0:
        print("REFUSED: baseline does not verify")
        print(out[-2000:])
        return 1
    baseline_line = next(l for l in out.split("\n") if "verified" in l)
    print("BASELINE: " + baseline_line.strip())

    failures = 0
    for mid, group, old, new, why in MUTANTS:
        if old not in baseline:
            print(f"{mid} [{group}] ANCHOR_NOT_FOUND -- mutant not applied")
            failures += 1
            continue
        mutated = baseline.replace(old, new, 1)
        with open(model_path, "w", encoding="utf-8") as fh:
            fh.write(mutated)
        code, out, errors = verify(model_path)
        with open(model_path, "w", encoding="utf-8") as fh:
            fh.write(baseline)
        parse_error = "parse errors detected" in out
        timed_out = "timed out" in out.lower()
        rejected = code != 0 and not parse_error and not timed_out and "Error" in out
        print(f"{mid} [{group}] rejected={rejected} parse_error={parse_error} timeout={timed_out}")
        print(f"  intended obligation: {why}")
        if rejected:
            first = next((l.strip() for l in errors.split("\n") if l.strip()), "")
            print(f"  first error: {first}")
        else:
            failures += 1

    code, out, _ = verify(model_path)
    restored_line = next((l for l in out.split("\n") if "verified" in l), "(no verify line)")
    print("RESTORED_BASELINE: " + restored_line.strip())
    print(f"MUTANTS_TOTAL={len(MUTANTS)} MUTANTS_FAILED={failures}")
    return 0 if failures == 0 and code == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
