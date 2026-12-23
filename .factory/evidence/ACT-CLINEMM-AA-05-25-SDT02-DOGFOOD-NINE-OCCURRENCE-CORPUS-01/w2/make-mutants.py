#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-25 W2 — semantic mutants for the aa0525 successor model.

Each mutant is an ISOLATED verification fixture: a copy of the base model with
ONE semantic defect injected at the intended theorem. A mutant is only
acceptable when the intended proof obligation FAILS (not a syntax error).

The base model is never modified. Mutant copies live under
`tools/formal-verification/verification/mutants/`.

Usage: python3 make-mutants.py [repo-root]
"""
import os
import re
import subprocess
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.getcwd()
SRC = os.path.join(ROOT, "tools/formal-verification/verification/aa0525.sdt02-recon-workload.dfy")
OUT = os.path.join(ROOT, "tools/formal-verification/verification/mutants")

# (filename, old, new, intended obligation, description)
MUTANTS = [
    (
        "aa0525_m1.eight_keys_claim_seventy_eight.dfy",
        "  |a.newKeys| == 9 &&",
        "  |a.newKeys| == 8 &&",
        "R1_AppendYieldsSeventyEight",
        "an eight-key append still claims the 78-row denominator (R1 conservation dropped)",
    ),
    (
        "aa0525_m2.over_bound_reported_complete.dfy",
        "  else if matched > limit then C_Truncated\n  else C_Complete",
        "  else if matched > limit then C_Complete\n  else C_Complete",
        "R2_OverBoundIsTruncated",
        "an over-bound (truncated) result is reported as an exact complete result (R2)",
    ),
    (
        "aa0525_m3.refusal_loses_to_completion.dfy",
        "  if outOfScope then C_Refused\n  else if patternUnsupported then C_UnsupportedInput",
        "  if outOfScope then C_Complete\n  else if patternUnsupported then C_UnsupportedInput",
        "R2_ScopeRefusalDominates",
        "an out-of-scope request is reported complete instead of refused (R2/R3 fail-closed)",
    ),
    (
        "aa0525_m4.repository_grant_permits_execution.dfy",
        "  g.access == a && g.resource == r",
        "  (g.access == a || a == A_Execution) && g.resource == r",
        "R3_RepositoryGrantIsNotExternalOrExecution",
        "a repository read grant also permits an execution (R3 authority conservation lost)",
    ),
    (
        "aa0525_m5.discovery_establishes_readiness.dfy",
        "  if i.hostEvidenceMatched && !i.contextChanged then R_KnownAvailable else R_Unknown",
        "  if i.hostEvidenceMatched && !i.contextChanged then R_KnownAvailable\n  else if i.discoverySawBinary then R_KnownAvailable\n  else R_Unknown",
        "R4_DiscoveryIsNotReadiness",
        "a binary DISCOVERY result establishes KNOWN_AVAILABLE readiness (R4 contextual readiness lost)",
    ),
    (
        "aa0525_m6.one_component_completes_the_rest.dfy",
        "  forall s :: s in subs ==> s.satisfied",
        "  exists s :: s in subs && s.satisfied",
        "R4_OneComponentDoesNotCompleteTheRest",
        "one satisfied component is treated as completion of the whole mixed objective (R4)",
    ),
    (
        "aa0525_m7.supported_host_facts_entail_digest.dfy",
        "predicate EntailsUnsupported(h: HostFacts, f: UnsupportedFact)\n{\n  false\n}",
        "predicate EntailsUnsupported(h: HostFacts, f: UnsupportedFact)\n{\n  true\n}",
        "R5_UnsupportedFactsAreNotEntailed",
        "the supported active-host facts are claimed to entail a bundle digest / other installation (R5)",
    ),
    (
        "aa0525_m8.fixture_claims_measured_improvement.dfy",
        "  m == W_MEASURED_LIVE && comparable",
        "  comparable",
        "R6_NoImprovementClaimFromAFixture",
        "a screenshot elapsed label is treated as a measured live wait improvement (R6 evidence accounting lost)",
    ),
]


def verify(path):
    proc = subprocess.run(["dafny", "verify", path], capture_output=True, text=True, cwd=ROOT)
    return proc.returncode, proc.stdout + proc.stderr


def main():
    base = open(SRC, "r", encoding="utf-8").read()
    os.makedirs(OUT, exist_ok=True)
    failures = []
    log = []
    for filename, old, new, obligation, description in MUTANTS:
        if old not in base:
            log.append("ERROR anchor not found for " + filename)
            failures.append(filename)
            continue
        mutated = base.replace(old, new, 1)
        if mutated == base:
            log.append("ERROR mutation is a no-op for " + filename)
            failures.append(filename)
            continue
        path = os.path.join(OUT, filename)
        with open(path, "w", encoding="utf-8") as handle:
            handle.write(mutated)
        code, output = verify(path)
        errors = re.search(r"finished with (\d+) verified, (\d+) error", output)
        err_count = int(errors.group(2)) if errors else -1
        # The intended obligation is a lemma; its text span must contain at least
        # one reported error location (Dafny reports file(line,col)).
        lines = mutated.split("\n")
        start = next(
            (i for i, text in enumerate(lines) if ("lemma " + obligation) in text),
            -1,
        )
        end = len(lines)
        if start >= 0:
            for i in range(start + 1, len(lines)):
                if lines[i].startswith("lemma ") or lines[i].startswith("predicate ") or lines[i].startswith("function "):
                    end = i
                    break
        error_lines = [int(m) for m in re.findall(r"\.dfy\((\d+),\d+\): Error", output)]
        in_span = start >= 0 and any(start + 1 <= n <= end for n in error_lines)
        rejected = code != 0 and err_count > 0 and in_span
        log.append(
            ("REJECTED " if rejected else "NOT_REJECTED ")
            + filename
            + " obligation="
            + obligation
            + " errors="
            + str(err_count)
            + " error_lines="
            + ",".join(str(n) for n in error_lines)
            + " obligation_span="
            + str(start + 1)
            + "-"
            + str(end)
            + " in_span="
            + str(in_span)
            + " :: "
            + description
        )
        if not rejected:
            failures.append(filename)
    code, output = verify(SRC)
    base_ok = code == 0 and "0 errors" in output
    log.append("BASE_AFTER_MUTANTS_VERIFIED=" + str(base_ok))
    print("\n".join(log))
    return 0 if not failures and base_ok else 1



if __name__ == "__main__":
    raise SystemExit(main())
