# ACT-CLINEMM-AA-05-26 — W1 seven-row scoreboard

Corpus denominator: **78 -> 85** unique positive occurrence keys (S01..S07 appended;
predecessor 78 preserved JSON-deep-equal).  Supporting observations excluded: **6**.
New occurrences 7; new objectives 4 (S02 index projection, S05 nine-subject strict
status, S06 per-subject keyed map, S07 check-mode report integrity); reused families 3.

`DELIVERED` below means the *modelled capability seam* for the sub-objective was
exercised in this ACT (Dafny obligation + oracle row). It is NOT a live dogfood
execution claim. `BOUNDARY` = the fact is not expressible by the incumbent surface.
`OPEN` = not exercised in this bounded ACT (exact reopen condition stated).

| Key | Card shape / observed state | Authority + identity fields | Material sub-objectives | Existing feature / seam | Classification | Original-shell admission |
|---|---|---|---|---|---|---|
| S01 | pending approval card under displayed task-scoped ALL (08.59.11, 00:08) | request bytes / governing decision / owner / grant / publication / terminal = UNAVAILABLE_FROM_TRACE; waits UNKNOWN; artifact UNBOUND | parent project-dir listing; select authorized repo; git root/branch/HEAD/tree; short status <=50; stash list <=20; worktrees; operation markers; index.lock | `inspect_git` (F2 boundedness + F2 absence truthfulness exercised) | parent-dir step **BOUNDARY** (outside authorized repo, not granted by repository read); full stash/worktree ENTRY lists **OPEN** (inspect_git exposes counts + primary worktree only); marker truth **DELIVERED** (F2-FailureNeverBecomesAbsence) | UNAVAILABLE_FROM_TRACE |
| S02 | pending card (08.59.21, 00:17) | as above | exact SHA-256 of accepted-receipts.index.json; top-level keys/count; per-row acceptanceId/subjectId/acceptanceState/scope; bounded inventories | real raw-byte sha256 (witness `f3-digest`) + model F3 index fidelity | exact RAW-byte digest **DELIVERED** (observed: raw==raw, reserialised != raw, truncated != raw); incomplete/malformed/ambiguous projection **DELIVERED** (F3-BrokenProjectionNeverFaithful); ACCEPTED != CURRENT **DELIVERED** (F3-AcceptedNeverImpliesCurrent); complete multi-row projection **OPEN** (incumbent structured inspection expressiveness) | UNAVAILABLE_FROM_TRACE |
| S03 | pending card (08.59.29, 00:25) | as above | Bun dir enumeration; bun/node version checks; node lookup; Homebrew candidate; same-repo index projection | toolchain readiness (F4-B readiness admission) + S02 index | readiness **DELIVERED** (F4: only context-matched TRUSTED evidence admits; discovery/version-string yields UNKNOWN); external home/Homebrew enumeration **BOUNDARY** (own authority, never repository discovery); index projection reuses S02 | UNAVAILABLE_FROM_TRACE |
| S04 | pending card then displayed **Skipped** (08.59.37, 00:33) | as above | grouped evidence-dir discovery (CQ-06-C4-C2 / VTK-CQ-05-C6 / OPD); per-group <=5; combined case-insensitive <=40 | `list_repository_files` / `glob_workspace_files` family (F2 absence/refusal distinct) | grouped bounded membership **DELIVERED** in the model (F2 absent/refused/truncated distinct, out_of_scope != unsupported); exact shell-regex equivalence **OPEN** (not claimed); **listing is not manifest verification** | Skipped display is a supporting observation only (OBS-02) |
| S05 | pending card; a later completed shape shows `"recorded": null`, `"required": "4.16.0"`, EXIT=0 (08.59.43, 00:40) | as above | strict freshness verdict for the exact nine subject IDs at one bound snapshot; producer exit independent of display limit | generic execution/result fidelity (F5) | **DELIVERED (generic)**: wrapper displayed zero is NOT producer success (F5-DisplayedZeroIsNotProducerSuccess); transport ack != process success; truncated/evicted/malformed/absent output not complete even at exit zero; nonzero/timeout/cancel/unknown never success. CQ nine-subject strict run on the live snapshot **OPEN** (no live/paid provider run; fixture-only) | UNAVAILABLE_FROM_TRACE; the displayed EXIT=0 is a SHELL WRAPPER exit (OBS-04), neither success nor failure of the freshness check |
| S06 | pending card then displayed **Skipped** (09.00.29, 01:26) | as above | per-subject keyed applicability map over the same nine subjects; real per-invocation exit or single batch exit | exact member binding (F6) | **DELIVERED (generic)**: exact unique expected keys required (missing/duplicate/extra/incomplete all break projection); duplicate display labels stay distinct; one process reporting many keys never establishes independent exits; foreign-owner fact invisible. CQ per-subject live invocation **OPEN** | Skipped display supporting observation only (OBS-03) |
| S07 | pending card only (09.00.35, 01:32) | as above | CQ CI check-mode report projected by exact keys (policy/guard/gaps, counters, disposition, per-subject status) with process terminal fact separate | report projection (F7 domain independence) | **DELIVERED (generic)**: application FAIL after successful transport+process projects as `application_failure`; observation validity independent of verdict; an application verdict mints no receipt/authority/proof/publication; same relation for CQ and non-CQ reports. Real CQ `runCiCli` check-mode execution **OPEN** (no prepare/publish run; exact reopen: a bounded fixture through the incumbent check source) | UNAVAILABLE_FROM_TRACE; pending-only |

## Cross-domain (non-CQ) reuse evidence
- F7 oracle rows project the SAME generic relation for `cq_report` and `non_cq_report`
  (`f7-domains`: `sameRelation=true`).
- The witness observes REAL OS process terminal states from non-CQ disposable fixture
  programs (exit 0 / exit 3 / timeout / SIGKILL) with stderr separated.
- No CQ-specific runtime code, no new tool, no approval exemption, no workflow DSL,
  no proof evaluator was added by this ACT.

## Honest evidence classes
- MODEL_ONLY rows (10): f2-authority, f2-protected, f2-absence, f3-accepted, f4-mixed,
  f6-binding, f6-identity, f6-batch, f7-domain, f7-domains.
- OBSERVED rows (5): f1-corpus, f1-supporting, f3-digest, f5-result, f5-wrapper
  (real ledger file, real raw-byte sha256 over the real index, real child processes).
- MODEL_SELECTION NOT_EXECUTED; LIVE NOT_OBSERVED; ARTIFACT UNBOUND; UX_IMPROVEMENT UNMEASURED.
