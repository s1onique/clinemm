# W3 — Controls and genuine witness status

- The 10 C3 synthetic controls (`canonical-v2-acceptance.test.ts`) were updated
  for the strengthened v2 contract: the positive fixture now carries the 12
  `evidence.rawArtifacts` entries and a SYNTHETIC fixture observation
  (`fixtureObservation`, labelled as fixture context only — every digest is the
  fixture's own). Result: 10/10 pass.
- `C3-02` assertion adjusted from `sourceFreshness.changed` to
  `[...changed, ...unrecordedRequired]` because the historical v1 baseline
  records no complete closure; the property asserted (changed proof input is
  never matched and never CURRENT) is unchanged. Truthful strengthening, not a
  blanket relaxation.
- New C4 controls for missing binding / source membership (RED/GREEN) were NOT
  authored: the negative paths are only present as typed refusal codes in the
  status authority, unexercised by a dedicated C4 control.
- E01–E12: NOT_EXECUTED for this ACT. No genuine selective invocation was run.
- GENUINE COMMAND: NOT_EXECUTED.
- Reopen condition: author and execute the C4 RED/GREEN controls, exercise a
  bounded disposable build + loader-path discriminator and the hold/plan-only
  controls, then remove `CANONICAL_SELECTIVE_EXECUTION_HOLD`, commit, and run
  the single genuine
  `bun tools/formal-verification/status/selective-requalify.ts --execute --select vtk10.elm-obligation-eligibility --receipt-dir .factory/evidence/ACT-CLINEMM-VTK-CQ-05-C4-CANONICAL-SELECTIVE-QUALIFICATION-CLOSURE/w3`.
