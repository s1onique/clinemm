#!/usr/bin/env python3
"""
ACT-CLINEMM-ALM-04 — MANDATORY SEMANTIC MUTANT CAMPAIGN M01-M16.

One-site valid semantic mutants of
  tools/formal-verification/verification/alm04.learn-corpus-telemetry.dfy
mapped to the named ALM-04 obligations.

Each mutant is applied to a COPY in a disposable directory, verified with the
repository-pinned Dafny (4.11.0), and recorded with its actual exit status and
verification errors. A parse/resolution error, timeout, crash or disabled proof
is NOT a kill: only an actual verification error counts, and it must land inside
the intended obligation's lemma span.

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
    "alm04.learn-corpus-telemetry.dfy",
)

# Supporting lemmas that CONSTITUTE the named obligation (declared with the
# roster, before execution). Dafny assumes a failed lemma's postcondition at
# its call sites, so a mutant that falsifies an obligation often fails the
# obligation's own supporting lemma rather than the summary lemma above it.
SUPPORT = {
    "M03": ["ScopedCountAppend"],
    "M05": ["SelectedCountMatches"],
    "M13": ["CandidateOutcomeDistinct", "MultiplicityCountsOccurrences"],
}

# (id, obligation / intended lemma, intent, old, new)
MUTANTS = [
    (
        "M01",
        "DuplicateIdempotent",
        "increment distinct count on duplicate occurrence",
        "    if exists i :: 0 <= i < |store| && SameOccurrence(store[i], o) then store\n"
        "    else store + [o]",
        "    if exists i :: 0 <= i < |store| && SameOccurrence(store[i], o) then store + [o]\n"
        "    else store + [o]",
    ),
    (
        "M02",
        "DistinctOccurrenceConserved",
        "deduplicate distinct occurrences solely by equal facts",
        "    if exists i :: 0 <= i < |store| && SameOccurrence(store[i], o) then store\n"
        "    else store + [o]",
        "    if exists i :: 0 <= i < |store| && store[i].facts == o.facts then store\n"
        "    else store + [o]",
    ),
    (
        "M03",
        "ScopeIsolation",
        "admit foreign task/generation observation into this scope's count",
        "    else if store[0].scope == scope then ScopedCount(store[1..], scope) + 1",
        "    else if true then ScopedCount(store[1..], scope) + 1",
    ),
    (
        "M04",
        "OccurrenceModeImmutable",
        "use current/terminal mode to relabel earlier OFF/ON observation",
        "  function ModeTransition(store: seq<Observation>, learnSelected: bool): seq<Observation> {\n"
        "    store\n"
        "  }",
        "  function ModeTransition(store: seq<Observation>, learnSelected: bool): seq<Observation>\n"
        "    decreases |store|\n"
        "  {\n"
        "    if |store| == 0 then [] else\n"
        "      [Observation(store[0].scope, store[0].generation, store[0].occurrenceId, learnSelected, store[0].facts)]\n"
        "        + ModeTransition(store[1..], learnSelected)\n"
        "  }",
    ),
    (
        "M05",
        "LearnOnlyCandidate",
        "admit OFF-only occurrence as corpus candidate",
        "      if store[0].scope == scope && store[0].learnSelected then [store[0].facts] + rest else rest",
        "      if store[0].scope == scope then [store[0].facts] + rest else rest",
    ),
    (
        "M06",
        "CompletenessRequiresWitness",
        "infer COMPLETE from an empty/missing window",
        "    if window.NoWindow? && observations == 0 then UnavailableCoverage",
        "    if window.NoWindow? && observations == 0 then Complete",
    ),
    (
        "M07",
        "GapPreventsComplete",
        "ignore unmatched settlement, drop or overflow",
        "      if w.intervalComplete && w.ingressSettlementConserved && !w.observabilityGap\n"
        "         && w.dropped == 0 && w.invalid == 0\n"
        "      then Complete",
        "      if w.intervalComplete && w.ingressSettlementConserved && !w.observabilityGap\n"
        "      then Complete",
    ),
    (
        "M08",
        "UnknownNotZero",
        "report unknown denominator as an exact zero (lower-bound flag removed)",
        "  function LowerBound(window: WindowOpt, observations: nat): bool {\n"
        "    Coverage(window, observations) != Complete\n"
        "  }",
        "  function LowerBound(window: WindowOpt, observations: nat): bool {\n"
        "    false\n"
        "  }",
    ),
    (
        "M09",
        "NoveltyRequiresVerifiedCorpus",
        "infer NEW_FACTS from an unverified/partial corpus index",
        "    if c.status != Verified then Incomparable",
        "    if false then Incomparable",
    ),
    (
        "M10",
        "ComparableMatchOnly",
        "treat a redacted/ambiguous/incompatible fact as an exact match",
        "    else if !Comparable(f) then Incomparable",
        "    else if false then Incomparable",
    ),
    (
        "M11",
        "DivergencePreserved",
        "ignore the differing comparable outcome in corpus comparison",
        "    else Divergence\n  }",
        "    else Match\n  }",
    ),
    (
        "M12",
        "ReviewOnlyAndCorpusImmutable",
        "promote the classifier decision to expected label / admit automatically",
        "  function CandidateDisposition(cls: Classification): string {\n"
        "    if CandidateEligible(cls) then \"REVIEW_REQUIRED\" else \"NOT_A_CANDIDATE\"\n"
        "  }",
        "  function CandidateDisposition(cls: Classification): string {\n"
        "    if CandidateEligible(cls) then \"AUTO_ADMITTED\" else \"NOT_A_CANDIDATE\"\n"
        "  }",
    ),
    (
        "M13",
        "CandidateConservation",
        "collapse conflicting candidate outcomes into one row",
        "  function CandidateKey(cls: Classification, f: Facts, expectedLabel: Decision)\n"
        "      : (Classification, string, Facts, Decision)\n"
        "  {\n"
        "    (cls, CandidateDisposition(cls), Project(f), expectedLabel)\n"
        "  }",
        "  function CandidateKey(cls: Classification, f: Facts, expectedLabel: Decision)\n"
        "      : (Classification, string, Facts, Decision)\n"
        "  {\n"
        "    (Incomparable, \"REVIEW_REQUIRED\", Facts(Ask, \"\", Opaque, Execute), expectedLabel)\n"
        "  }",
    ),
    (
        "M14",
        "SafeProjectionOnly",
        "permit a disallowed/free-text fact to enter projection/export",
        "  function Project(f: Facts): Facts {\n"
        "    if IsSafeToken(f.source) then f else Facts(f.governingDecision, \"\", f.parser, f.outcome)\n"
        "  }",
        "  function Project(f: Facts): Facts {\n"
        "    f\n"
        "  }",
    ),
    (
        "M15",
        "ExactExportReceipt",
        "mark a failed/foreign/partial/digest-mismatched export AVAILABLE",
        "  function ExportState(r: ReceiptOpt): string {\n"
        "    if r.NoReceipt? then \"NOT_ATTEMPTED\"\n"
        "    else if ReceiptAdmissible(r.r) then \"AVAILABLE\"\n"
        "    else \"FAILED\"\n"
        "  }",
        "  function ExportState(r: ReceiptOpt): string {\n"
        "    if r.NoReceipt? then \"NOT_ATTEMPTED\"\n"
        "    else \"AVAILABLE\"\n"
        "  }",
    ),
    (
        "M16",
        "TerminalSealAndConservation",
        "re-finalize/rewrite an already sealed task summary",
        "  function Seal(s: SealState, footer: string, count: nat): SealState {\n"
        "    if s.Unsealed? then Sealed(footer, count) else s\n"
        "  }",
        "  function Seal(s: SealState, footer: string, count: nat): SealState {\n"
        "    Sealed(footer, count)\n"
        "  }",
    ),
]


def sha256(path: str) -> str:
    with open(path, "rb") as handle:
        return hashlib.sha256(handle.read()).hexdigest()


def lemma_span(lines, name: str):
    """(start_line, end_line) 1-based of `lemma <name>` up to its closing brace."""
    start = None
    for i, ln in enumerate(lines):
        if re.match(rf"\s*lemma\s+{re.escape(name)}\b", ln):
            start = i
            break
    if start is None:
        return None
    depth = 0
    seen_open = False
    for j in range(start, len(lines)):
        depth += lines[j].count("{") - lines[j].count("}")
        if "{" in lines[j]:
            seen_open = True
        if seen_open and depth == 0:
            return (start + 1, j + 1)
    return (start + 1, len(lines))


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
        lines = mutated.splitlines()
        span = lemma_span(lines, obligation)
        spans = [span] if span is not None else []
        for sname in SUPPORT.get(mid, []):
            sspan = lemma_span(lines, sname)
            if sspan is not None:
                spans.append(sspan)
        with tempfile.TemporaryDirectory(prefix=f"alm04-{mid}-") as tmp:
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
            err_lines = set()
            for ln in out.splitlines():
                mm = re.search(r"\.dfy\((\d+),", ln)
                if mm and "Error:" in ln:
                    err_lines.add(int(mm.group(1)))
            in_intended_span = any(
                sp is not None and any(sp[0] <= e <= sp[1] for e in err_lines) for sp in spans
            )
            if parse_error:
                outcome = "PARSE_OR_RESOLVE_ERROR"
            elif proc.returncode != 0 and errors > 0 and in_intended_span:
                outcome = "KILLED"
            elif proc.returncode != 0 and errors > 0:
                outcome = "ERROR_OUTSIDE_INTENDED_OBLIGATION"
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
                f"verified={verified} errors={errors} span={span} errlines={sorted(err_lines)} "
                f"intent=\"{intent}\" first_error=\"{first_error}\""
            )

    final_digest = sha256(MODEL)
    print(f"BASELINE_RESTORED {final_digest == baseline_digest} digest={final_digest}")
    print(f"MUTANTS_TOTAL {len(MUTANTS)} KILLED {killed}")
    return 0 if (killed == len(MUTANTS) and final_digest == baseline_digest) else 1


if __name__ == "__main__":
    sys.exit(main())
