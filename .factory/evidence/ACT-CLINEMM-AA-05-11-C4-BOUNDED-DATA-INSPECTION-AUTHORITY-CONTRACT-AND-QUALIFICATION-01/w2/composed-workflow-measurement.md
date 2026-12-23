# W2 — measured composed workflow (paired, inert fixtures, NOT LIVE)

## Sources
`aa0511c2.composed-workflow.test.ts` (incumbent production seams only: `buildToolPolicies` /
`isReadTool` / `isToolAutoApproved` / `resolveEffectiveAutoApproval` /
`SdkInteractionCoordinator` + `SdkMessageCoordinator` + `runStructuredDataInspection*` over
INERT fixture text).

## Measured paired key (this subject, after the correction)
`w2/paired-scoreboard.json` / `w2/w2-composed-scoreboard.log`:

```
PAIRED key=P3-INSPECTION-WORKFLOW
  beforePublications=1  beforeAwaitingPhaseWrites=2  beforeSteps=1
  afterPublications=0   afterAwaitingPhaseWrites=0   afterSteps=2
  strictDecrease=true   elapsedMs=UNMEASURED
```

Reading, stated honestly:
- BEFORE route = the interpreter request (`run_commands` with a python3 heredoc string, never
  executed — only its approval decision is observed): 1 approval publication, 2 raw
  `awaiting_approval` phase writes.
- AFTER route = incumbent `read_files` + the bounded `inspect_json` transform: 2 steps,
  0 publications, 0 raw phase writes.
- `elapsedMs` was not measured → UNMEASURED (no time claim).
- distinct committed waits remain UNKNOWN: the incumbent `setTurnPhase` observation carries no
  occurrence identity, so no distinct-wait count is claimed anywhere.

## What this is and is not
- It is a measured interaction delta on a COMPLETE, EQUIVALENT, AUTHORIZED synthetic workflow with
  setup steps counted (2 steps after, 1 step before) and no change to consent or protection.
- It is NOT a live measurement, NOT a historical reconstruction, and NOT a claim about OS
  enforcement. The historical 25 occurrences stay CONTEXT_UNAVAILABLE; the parent 24 ASK / 1 ALLOW
  SAFE_ONLY counterfactual is not used as a reconstruction.

## P1–P4 / N1–N10 on this subject
`w1/w1-w2-focused-tests.log`: C2 14/14 PASS.
- P1 lawful in-workspace inert fixture inspection: complete material output, declared scope, terminal.
- P2 bounded transform of already-supplied selected JSON: exact record/count/bounds/truncation.
- P3 complete equivalent eligible workflow end to end (setup + consent counted) — now 0 publications.
- P4 honest malformed / missing / oversized / ambiguous results.
- N1 absent authority (readFiles=false) → 1 card, refused.
- N2 owner/session invalidation → 0 publications (with authority: no card prepared; without
  authority: rebound session refuses publication).
- N3 stale/replayed decision refused; foreign id cannot settle a live wait.
- N4 resource field refused before any data work.
- N5 interpreter request stays ASK even with executeSafeCommands (argo/shell authority unchanged).
- N6 archive/import metadata route rejected (no extraction/import exists).
- N7 protected-data non-disclosure (selection returns only requested fields).
- N8 no new shell/network/write authority: only the readFiles decision is conferred.
- N9 bounds enforced and bounded result truthful.
- N10 comparator perturbation — protection-equivalence breach is not counted as an improvement.
