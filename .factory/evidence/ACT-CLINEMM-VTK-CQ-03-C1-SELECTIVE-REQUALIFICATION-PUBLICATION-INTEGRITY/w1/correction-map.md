# W1 — Correction map (confirmation against ENTRY, then bounded repair)

Subject file: `tools/formal-verification/status/selective-requalify.ts`
(the whole `status/` tree was verified blob-identical to predecessor d50fc5835 at ENTRY).

## F1 (P0) — Execution-subject conservation — DEFECT CONFIRMED, REPAIRED

Before (ENTRY, `executeSelectivePlan`): `deps.driftProbe()` ran BEFORE `deps.runner(invocation)` and never again.
After the gate completed the code went straight from `run.receiptText` to `validateCandidate` and the two
`writeFile` calls. Nothing revalidated HEAD/tree, the required-input closure or the execution context after the run.

Repair:
- `ExecuteDeps.postRunContextProbe(recordedInputs, requiredPaths)` runs AFTER the runner returns and BEFORE any
  acceptance is formed. Failure → `acceptance: "REFUSED"`, reason `POST_RUN_CONTEXT_DRIFT` plus the probe reasons,
  `candidateValidated: false`, `published: false`, `acceptanceStage: "NONE"`; the raw `run` result is conserved verbatim.
- Real CLI implementation `gitContextConservationProbe(repoRoot, snapshot, requiredPaths, recordedInputs)`:
  repeats `gitDriftProbe` (HEAD, HEAD^{tree}, `git status --porcelain --untracked-files=no` empty) and re-reads a
  FRESH `GitSnapshot` of the expected commit, requiring every registered required input to be RECORDED by the receipt
  and the recorded hash to equal the committed blob (`POST_RUN_INPUT_CLOSURE_UNRECORDED` /
  `POST_RUN_INPUT_UNOBSERVABLE` / `POST_RUN_INPUT_DRIFT`).
- Recorded custody assumption and limit (not claimed otherwise): the interval is bounded by two endpoint
  observations over a clean tracked worktree at the committed HEAD/tree. This is NOT a claim of continuous isolation
  against an out-of-band mutator; an unobservable or changed load-bearing input is a refusal.
- Incumbent isolated committed-source route retained (repo root at the committed clean tree); no new worktree was
  created and no foreign worktree was touched.

## F2 (P0) — Successor identity and evidence conservation — DEFECT CONFIRMED, REPAIRED

Before (ENTRY): `successorAcceptanceId(subjectId)` returned a fixed `ACC-CQ03-<KERNEL>-001`; the CLI wrote
`<receiptDir>/<subjectId>.qualify-receipt.json` with an unconditional `writeFileSync`; no destination confinement,
no no-clobber, no index-custody recheck, no failure typing, and one boolean (`published`) conflated four levels.

Repair:
- `successorEvidenceIdentity({subjectId, commit, tree, receiptSha256})` = first 12 hex of
  sha256(`${subjectId}\n${commit}\n${tree}\n${receiptSha256}`). Acceptance id =
  `ACC-CQ03-<KERNEL>-<token>`; receipt filename = `<receiptDir>/<subjectId>.<token>.qualify-receipt.json`.
  Derived from ACTUAL evidence + qualified subject, never from a predicted commit SHA and never from a counter.
  Identical evidence re-derives the identical identity (reuse without churn); distinguishable evidence yields
  distinguishable ids/paths (control Q3).
- `receiptDestinationReason(receiptPath, evidenceRoot)`: normalized relative path strictly inside
  `SELECTIVE_ACT_EVIDENCE_ROOT`; absolute / `..` / outside / root-itself are typed refusals
  (`PUBLICATION_EVIDENCE_ROOT_UNESTABLISHED`, `PUBLICATION_DESTINATION_INVALID`,
  `PUBLICATION_DESTINATION_OUTSIDE_EVIDENCE_ROOT`). The CLI additionally confines `--receipt-dir` with
  `evidenceDirectoryReason` (invalid arguments, exit 2).
- `publishCandidate`: incumbent index custody recheck (`indexCustodyProbe` → `INDEX_CUSTODY_CHANGED`, real impl
  `gitAcceptedIndexCustodyProbe` comparing live index bytes with the evaluated snapshot) → no-clobber receipt write
  (`writeDestination`: identical bytes = reuse, DIFFERENT bytes at the same destination =
  `PUBLICATION_DESTINATION_CONFLICT` and nothing is written) → index write last (`PUBLICATION_WRITE_FAILED` on
  throw). The persisted `acceptance` is `ACCEPTED` ONLY when the index was published.
- Levels kept distinct: `candidateValidated`, `candidateFilesPrepared`, `published`, `acceptanceStage`
  (`NONE | CANDIDATE_VALIDATED | CANDIDATE_FILES_PREPARED | INDEX_PUBLISHED`). The CLI never commits and never
  claims a committed acceptance; COMMITTED CURRENT is a separate re-evaluation (see W3).
- Superseded lineage: the predecessor ACCEPTED entry is replaced for THIS subject only, `supersedesAcceptanceId`
  recorded; all other subjects' entries and every historical receipt file are preserved byte-for-byte. The incumbent
  index schema/policy is unchanged (`cq02c1-accepted-receipts-index-v1`, same entry shape).

## F3 (P1) — Honest CLI result — DEFECT CONFIRMED, REPAIRED

Before (ENTRY): `if (plannedRuns === 0) return 0;` (a blocked selection exited 0) and
`accepted = outcomes.some(o => o.acceptance === "ACCEPTED") ? 0 : 1` (mixed outcomes could report success).

Repair: documented exit codes `SELECTIVE_EXIT_OK=0`, `SELECTIVE_EXIT_QUALIFICATION_FAILURE=1`,
`SELECTIVE_EXIT_INVALID_ARGUMENTS=2`, `SELECTIVE_EXIT_BLOCKED=3`, plus an explicit reported `CliStage`
(`PLAN_ONLY | REUSE_CURRENT | CANDIDATE_PREPARED | BLOCKED | FAILED | INVALID_ARGUMENTS`). A dry-run plan is
labelled `PLAN_ONLY` and never implies qualification or CURRENT; a candidate preparation is labelled
`CANDIDATE_PREPARED` with `committedAcceptance: false`; blocked/unsupported selections exit 3 with zero
invocations; unsupported/refused requests are rejected BEFORE the runner. No retry anywhere.

## F4 (P1) — Multi-subject coherence containment — CONTAINED BY EXECUTABLE TESTS

Before (ENTRY): `--select a,b` and `--limit N` were accepted in execution mode and the loop could publish multiple
successors derived from one immutable snapshot, silently truncating at the limit. Containment: in execution mode
`parseCliArgs` rejects more than one selected subject and any `--limit != 1` BEFORE snapshot/runner work
(exit 2, zero invocations, zero writes). The read-only plan still reports the whole roster and still accepts
multiple `--select` values. General multi-subject publication remains UNSUPPORTED.

## W2 control census (raw, executed)

- `/opt/homebrew/bin/bun test tools/formal-verification/status/selective-requalify.test.ts`
  → 17 pass / 0 fail / 190 expect() calls (incumbent CQ03-C04..C12 = 9, new CQ03-C1-Q1..Q8 = 8).
- `/opt/homebrew/bin/bun test tools/formal-verification/status/freshness-status.test.ts`
  → 40 pass / 0 fail / 285 expect() calls (incumbent unchanged, including CQ03-C01..C03).

Legacy assertions tightened to the new contract (not weakened):
- CQ03-C10 now expects `ACC-CQ03-RENEWAL-BUDGET-<derived token>` and the token-derived receipt destination.
- `w3SettledSnapshot` keys the published receipt by its ACTUAL destination instead of the removed fixed filename.

Honest RED/GREEN classification: the four defects were established by reading the ENTRY implementation and by the
new control assertions constructed against it; the GREEN evidence is the passing control suite. A separate
pre-repair failing log was not archived (the defects are structural and the controls are new tests). The controls are
SYNTHETIC fixtures layered on the REAL status/decision authority; Q5(b) exercises the REAL 21-subject roster
(read-only) for the unsupported-target refusal.

