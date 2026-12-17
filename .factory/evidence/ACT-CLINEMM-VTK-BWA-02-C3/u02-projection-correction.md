# ACT-CLINEMM-VTK-BWA-02-C3 — U02 projection correction (executed)

Date: 2026-12-17
Scope: bounded correction of the C2 correspondence projection (NOT a model rewrite).

## What C2 claimed and what was wrong

C2 TS correspondence printed `phaseOf(disposition)`, a LITERAL `conserved`, and
`completionOf(disposition)`; the Dafny harness printed the literal `conserved`
too. That was decision-class correspondence only — the literal field measured
nothing, and the `completion` label conflated local continuation eligibility
with runtime completion eligibility. Also `startRunning=false` mapped to
`yield_running`/`Running`, claiming a running envelope for a fast-terminal start
that in fact bypasses the join branch and returns terminal output.

## Corrected projection (same 32-key domain)

| field | meaning | production source | model source |
| --- | --- | --- | --- |
| 0 | `path_class` (5-way) | `resolveStructuredJoinDisposition` (+ inputs) | `PathClassOf(notify,startRunning,phase)` |
| 1 | `phase_class`: `Terminal`/`Unavailable`/`Incumbent` | `phaseClassOf(disposition)` | `PhaseClassOf(phase)` (Running → neutral `Incumbent`) |
| 2 | `settled` | `settledOf(disposition)` | `IsSettled(phase)` (replaces literal `conserved`) |
| 3 | `local_continuation` (`enabled`/`blocked`) | `localContinuationOf(disposition)` | `EnablesContinuation(phase)` (LOCAL eligibility, not runtime completion) |

`path_class` values: `join_terminal`, `join_unavailable`,
`incumbent_fast_terminal` (startRunning=false), `incumbent_detached`
(notify=true), `incumbent_yield_running`.

Production disposition `yield_running` renamed → neutral `not_joined`
(`structured-command-join-policy.ts`). The TS differential also binds the real
`isStructuredJoinAdmitted` guard and asserts guard/decision agreement.

## Executed results

- Model reverify: `dafny verify bwa02.structured-join-authority.dfy` →
  **23 verified, 0 errors** (EXIT 0). Receipt: `receipts/u02-model-reverify.log`.
  Model unchanged (sha 2da75493dff1); SJ lemmas unchanged.
- Canonical BWA correspondence target (`checkFormalCorrespondence(BWA_CORRESPONDENCE)`,
  via `run_bwa_correspondence_focus.ts`):
  `PASS [14.correspondence] 32/32 cases compared (32 unique keys, outputs sha 6e7c987ee2f0);
  controls 19 verified; DM01–DM03 7 rejected; model 2da75493dff1 reference bef24600eec6; dafny 4.11.0`.
  All 7 decision mutants REJECTED (DM01..DM07). Receipt:
  `receipts/u02-bwa-correspondence-target.log`.
- Streams agree: `receipts/u02-reference-rows.txt` == `receipts/u02-production-rows.txt`
  (32 rows, MATCH).
- Negative control (real policy mutation, all admitted awaits → `join_terminal`):
  6 differing rows (the 3 `join_unavailable` keys flipped for each of yield/join
  polarity — see receipt) → differential failure confirmed, source restored
  exactly. Receipts: `receipts/u02-negative-control-*.txt`, `...-test.log`.

## Residual honestly bounded

This remains a decision-CLASS correspondence (not measured identity conservation
or runtime publication/wake). Runtime evidence for identity/publication/wake/
deadline/compaction is W2 (Q01–Q15) and U01.
