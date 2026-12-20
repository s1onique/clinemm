# ACT-CLINEMM-CHP-02-C3 — Session, workspace and orchestration functional parity

Disposition: **D1 CHP02C3_FUNCTIONAL_COHORT_SOURCE_CLOSED**
Classification: Factory catalogue and evidence only; product delta NONE.

## 1. Custody and pins (W0)
See `custody-and-pins.txt`. Canonical checkout clean at entry
(ENTRY_HEAD 9dfef3cffb115e69ddbec655e5705f6b7ed6c46a / tree 0af98df1f7c3b38336f32f8c31bbc39fbc36807e),
no active git operation, protected stash preserved. Predecessor evidence manifests verified at their roots and
bytes conserved (CHP-01 12/12, CHP-02 6/6, CHP-02-C2 11/11; CHP-02-C1 11/16 with the 5 failures being the canonical
catalogue/projection files legitimately updated by C2). Comparison pins coherent with C2 and NOT advanced:
ClineMM clinemm-current 20a7e05108e92839a271618815cb31de9ea8c14a, OpenCode v2.6.6 bd15a6c20e7fc1af357e209f5627f184e644c40c.
Historical clinemm pin b7898382 conserved. OpenCode dev 285ae0a4 observed only, not used as evidence.

## 2. Source discovery (W1)
See `source-receipt.txt`. Targeted searches across the comparable implementation surfaces only; committed objects
read at the pins with no upstream execution. Surface inventory (callable operations, host paths, persistence stores,
lifecycle/ownership boundaries) was recorded per row and reused across related rows.

## 3. Functional cohort (W2)
See `cohort-mapping.md` for the 16-row table and the source-bound differences, and `counts-and-unknowns.md` for
counts and reopen conditions. All 16 admitted IDs received an explicit disposition. 13 rows were promoted to
PARTIAL_OVERLAP (KEEP), one to OPENCODE_ONLY (ADOPT: agent.subagent.depth), one to CLINEMM_ONLY (KEEP: cm.background.elm),
and two remain PARTIAL_OVERLAP with an explicit material-unknown reopen (session.automation, session.remote).
No ID was added, removed, renamed or split; lineage is conserved.

Negative searches for the two ONLY claims are recorded in `negative-searches.txt`.

## 4. Comparison standard (W3)
Every positive row is STATIC_PRODUCTION_PATH source comparison at the pinned trees; no live behaviour,
performance/cost, race-safety, external-service or security-effectiveness claim is made. Existing ClineMM
capabilities cm.admission.durable, cm.continuation.cardinality, cm.completion.elm, cm.verification.twl and
cm.resource.admission are linked, not re-counted. Intent vocabulary is the existing machine-readable set.

## 5. Projection, gates and delivery (W4)
See `gates.txt`. `bun test factory/scripts/harness-parity/` 36 pass / 0 fail (all existing tests preserved);
`bun factory/scripts/harness-parity/validate.ts` PASS with failureCount 0; projections rendered twice and
byte-identical. Canonical counts: 96 IDs, 67 UNQUALIFIED / 24 PARTIAL_OVERLAP / 4 CLINEMM_ONLY / 1 OPENCODE_ONLY.

## 6. Operator summary and CHP-03 leads
See `operator-decision-summary.md` and `chp03-shortlist.md`.

## Evidence files
- custody-and-pins.txt — W0 custody, manifest verification, comparison pins
- source-receipt.txt — W1 targeted source receipt with object ids
- cohort-mapping.md — W2 16-row mapping table plus bilateral contract differences and counterevidence
- negative-searches.txt — scoped negative-search records for the two ONLY claims
- counts-and-unknowns.md — canonical before/after counts, additions, unknowns and exact reopen
- operator-decision-summary.md — operator-facing functional decision summary
- chp03-shortlist.md — selective CHP-03 experiment leads
- gates.txt — test/CLI/render results
- render-hashes-run1.txt / render-hashes-run2.txt — determinism hashes
- SHA256SUMS — manifest for this evidence root
