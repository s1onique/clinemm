# W3 — Candidate artifact vs committed acceptance distinction

Two DISTINCT outcomes, both emitted from the same observation records as a versioned
structured outcome (`schema=cq04-ci-qualification-v1`, `policy=cq04-ci-policy-v1`); the
workflow never parses human text and never treats exit 0 as CURRENT.

1. `qualification-freshness` (REQUIRED): exits 0 ONLY when the status authority establishes
   committed CURRENT for the frozen mandatory exact scope on the evaluated revision. Every
   UNKNOWN / STALE / NOT_QUALIFIED / missing / scope-mismatch / shallow result fails closed
   (non-zero). Report-only rows do not alter this verdict.
2. `qualification-candidate` (BOUNDED, trusted context only): one bounded single-subject gate
   invocation after independent readiness/preflight; emits reviewable candidate evidence as a
   workflow artifact (transport, never proof acceptance). No commit, push, merge, acceptance
   or branch change.

## Invariants asserted by controls

- A successful candidate preparation (`stage=CANDIDATE_PREPARED`, exit 0) is DISTINCT from the
  required freshness verdict, which remains `FAIL` for a non-CURRENT subject (CI05).
- Candidate output ALWAYS carries `committedAcceptance=false` (CI02/CI03/CI05).
- Candidate evidence is written only to a disposable invocation-scoped staging dir, never to
  the tracked `accepted-receipts.index.json` or any sealed historical ACT root (CI08). A fresh
  required check on the same committed snapshot after candidate preparation remains FAIL (CI05).
- Acceptance ownership is CI-owned (`CI-QUALIFICATION-RUN:…`, `ACC-CQ04-CI-` prefix), never the
  incumbent CQ-03 ACT (CI02/CI08).
- A newly committed valid successor (accepted-index entry) becomes CURRENT and repeat checks
  run with ZERO proof invocations; a candidate-only fixture remains not CURRENT (CI11).

## Handoff (no automatic acceptance service)

An authorized human/ACT executor must verify the candidate's exact subject/receipt and
coherent index update, commit it under normal custody, and let the next CI evaluation establish
CURRENT. The workflow never marks its original revision CURRENT from its own uncommitted
candidate; an advancing branch revalidates applicable required inputs/provenance before
acceptance and never promotes an obsolete artifact by filename/time.
