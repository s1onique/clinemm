# W2 — Regression and adverse-control census (raw observations)

All controls were run with the repository's own test runner:
`/opt/homebrew/bin/bun test <file>` (bun 1.3.14).

## Selective suite — `tools/formal-verification/status/selective-requalify.test.ts`

    17 pass / 0 fail / 190 expect() calls   (raw: w2/controls-selective-observed.txt)

Incumbent CQ-03 cases (unchanged intent): CQ03-C04 REUSE, C05 single invocation, C06 dry-run/unsupported/not-ready,
C07 missing dependency/policy mismatch, C08 runner failure, C09 drift/cancellation, C10 coherent publication,
C11 repeated REUSE, C12 unrelated input change.
New CQ-03-C1 cases:

| ID | Control | Observed result |
|----|---------|-----------------|
| Q1 | Post-run subject/context mismatch | acceptance REFUSED, candidateValidated=false, published=false, stage NONE, reasons POST_RUN_CONTEXT_DRIFT + POST_RUN_INPUT_DRIFT, raw run + receiptText conserved, zero writes |
| Q2 | Successful exact-subject conservation | ACCEPTED, candidateValidated/candidateFilesPrepared/published true, stage INDEX_PUBLISHED, postRunConservation.ok=true, probe observed exactly the registered required-input closure with receipt hashes == committed blobs, 2 writes (receipt then index) |
| Q3 | Distinct successor generations | distinguishable receipt bytes → distinct acceptanceId, distinct receiptPath, distinct write path; lineage `supersedesAcceptanceId` recorded; superseded receipt never written; identical evidence re-derives the identical identity/path |
| Q4 | Destination/index conflict, publication failure | conflict → PUBLICATION_DESTINATION_CONFLICT, zero writes; identical bytes → receipt reused (1 write = index); index custody changed → INDEX_CUSTODY_CHANGED, zero writes; index write throw → CANDIDATE_FILES_PREPARED + PUBLICATION_WRITE_FAILED, published=false; outside evidence root → PUBLICATION_DESTINATION_OUTSIDE_EVIDENCE_ROOT |
| Q5 | Real CLI blocked/unsupported/refused | not-in-roster → exit 3 BLOCKED, 0 invocations, 0 writes; REAL roster unsupported gate target (vtk-target.vtk-09-publication-fencing) → exit 3 BLOCKED, 0 invocations, 0 writes; destination outside ACT evidence root → exit 2 INVALID_ARGUMENTS |
| Q6 | Multi-selection / excessive limit | `--execute --select a,b` → exit 2 INVALID_ARGUMENTS, 0 invocations, 0 writes; `--execute --limit 3` → exit 2; read-only `--select a,b` → exit 0 PLAN_ONLY, 0 invocations, roster plan retained |
| Q7 | Successful single-subject candidate path | exit 0 CANDIDATE_PREPARED, 1 invocation `--kernel renewal-budget`, 2 writes (token-derived receipt inside ACT evidence root, then accepted index), `committedAcceptance: false` reported |
| Q8 | CURRENT selection | exit 0 REUSE_CURRENT, 0 runner calls, 0 writes |
| Q9 | Existing scope/provenance controls | incumbent CQ03-C01..C03 (freshness-status.test.ts) all pass; 40/40 |

## Incumbent status suite — `tools/formal-verification/status/freshness-status.test.ts`

    40 pass / 0 fail / 285 expect() calls   (raw: w2/controls-status-observed.txt)

### Documented fixture adjustment after publication (no assertion weakened)

After the genuine publication the LIVE committed baseline of `vtk-kernel.renewal-budget` is its new ACCEPTED
successor (`ACC-CQ03-RENEWAL-BUDGET-4c934ed61388`), not the legacy VTK-07 receipt family. Five legacy-family
controls (Q05, C01, C02, C07, IT1) therefore observed the successor baseline (CURRENT) instead of the legacy
incomplete binding. They evaluate the SAME live committed snapshot with the successor entry removed from the
EVALUATED index in memory (`LEGACY_INDEX_OVERRIDE` / `legacyBaseReport`), which restores exactly the legacy
family they are about. No repository mutation, no assertion weakened, no production code touched.
Result: 40/40 again (pre-publication count was also 40/40).

No AA01_DETAIL_INTEGRITY failures were encountered in these suites; VTK full suite was NOT run (out of scope).
