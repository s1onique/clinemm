# W1 — bounded review/probe of the admission guard (one cycle)

Subject: `a79237825a9a636580e60af5d1f601365625f64c` / `15c570eae5be93f21717ff9fc9c9adca8f39f93b`
(same witness source as `7d5ee183`; the W1 witness is committed there).

## W1a — scope-completeness discriminator (candidate review finding)

Candidate under test: the coordinator composes its owner/session+epoch predicate only when
`commandEval.admissionRevalidation` exists, and the controller supplies that callback only to live
bound-ALL approvals; so a safe-only / base-authority ALLOW might not carry a last-point owner/epoch
guard.

Executed discriminator: `R11-P5f` in
`apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c2-c3.r11p5-residual.host.test.ts`.

- Persisted settings are safe-only (`executeSafeCommands=true`), `boundOverride() === "none"`, no ALL
  override, genuine eligible ordinary read-only fixture command; the ALLOW is produced by the real
  production path (not a bypass).
- From the existing synchronous decision observer, an actual host cancellation/owner invalidation is
  scheduled with `queueMicrotask` through the real host ingress, and the committed epoch fence is
  recorded BEFORE the counted executor entry.
- Observed result: stale A admissions = 0. Named failure token only on actual invariant failure:
  `RP06_BASE_AUTO_OWNER_INVALIDATED_ADMISSION`.
- Lawful control (same path, no invalidation): admits exactly once.

Outcome: **GREEN**. The incumbent guard/session cancellation already blocks the base-authority
occurrence: base-authority ALLOW late cancellation is blocked by the committed epoch fence, not by
a scoped-ALL-only predicate. Per the ACT instruction ("If the incumbent guard/session cancellation
already blocks the occurrence, conserve that path and proceed") there is NO speculation-driven
production delta in this ACT.

Raw source-bound report: `r11p5-source-bound-report.json` (6 tests, 6 passed, 0 skipped, 0 failed)
and `r11p5-run.log`, re-run on the qualification subject (`a792378` / `15c570ea`) under
`apps/vscode/vitest.config.aa01-agents-source.ts`.

## W1b — small source/provenance checks

Performed with the existing fixture seam (`fixtures/aa01-c3-c3-c2-host-response-seam.ts`) extended
only with transparent observations (no production instrumentation):

- `ExecutorAdmission.runId/sessionId/iteration` read from the real `AgentToolContext`;
- `DecisionRecord.inputDigest`;
- `authorityWriteObserver` with observed `op` and `generation` including `clearActiveOverride`;
- `setEpochFenceObserver` and `authorityGeneration()`.

These observations are consumed by the W2 SP cases (see `../w2-sp-identity-order/sp-receipt-notes.md`).

- Cumulative `authorityGeneration` advance and ABA is exercised in `SP-AIO-3` (R11-P5d) using the
  actual store write observer, including the terminal-case epoch advance. Writes/generation are
  recorded from the observer after the original store write, not from callback-entry chronology.
- The `admissionRevalidation` callback remains an in-process host-owned typed approval result
  (`ToolApprovalResult.admissionRevalidation`), not model input/tool metadata/serialized request;
  no public wire change was made; the prebuilt `@cline/...` type-only import remains type-only and
  does not affect runtime behavior (source-bound config loads real `sdk/packages/agents/src`).

## Conservation controls (no new production delta)

- Existing `R11-P5a..e` (5) plus new `R11-P5f` (1): source-bound suite 6/6 PASS, zero skips.
- Incumbent `R11-P` suite: source-bound 8/8 PASS.
- `P09` readmission suite: 13/13 PASS.
- `approval-lifecycle` suite (manual matched YES admitted once, NO zero, pending owner not stolen):
  12/12 PASS.
- Hard DENY and manual controls remain fail-closed (asserted inside the R11-P5 and R11-P suites).
