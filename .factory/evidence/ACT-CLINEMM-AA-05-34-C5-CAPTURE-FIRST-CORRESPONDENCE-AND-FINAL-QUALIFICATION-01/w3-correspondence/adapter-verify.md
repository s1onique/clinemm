# W3 — narrow versioned C5 rendering/successor adapter: verified

ACT: AA-05-34-C5 W3 (`c5-correspondence`).

## Artifact

`tools/formal-verification/verification/aa0534c5.correspondence-adapter.dfy`
(additive; includes the BYTE-IDENTICAL C4 model
`aa0534c4.dafny-readiness-and-effective-projection.dfy`, unmodified).

It adds ONLY the discriminator the independent W1 capture proved the C4 abstract
state cannot represent (the C2 label-only effective context), plus the
production-facing rendering and conservation on the old C4 domain:

- `C5Effective = C5_LabelOnly | C5_Unestablished | C5_Bound(binding)` and
  `C5RequestContext`.
- `C5FromC4 : DEffective -> C5Effective` — total carrier; every old `DE_Bound`/
  `DE_Unestablished` maps unchanged; `C5_LabelOnly` is the NEW capture-supplied
  discriminator (never produced by the old model).
- `C5Project` — successor projection; bound/unestablished branches mirror
  `DProject` exactly; the only new branch is `C5_LabelOnly -> WRONG_EFFECTIVE_CONTEXT`.
- `C5StatusReason`/`C5ReasonRename` — production-facing tokens: explicit
  trusted-observation provenance for known statuses, and the declared renames
  (`EFFECTIVE_BINDING_MISMATCH -> WRONG_EFFECTIVE_CONTEXT`,
  `CONTEXT_MISMATCH -> WRONG_ENVIRONMENT`,
  `OBSERVATION_NOT_ACCEPTED`/`OBSERVATION_NOT_PRESENTABLE -> NO_TRUSTED_OBSERVATION`);
  `EFFECTIVE_CONTEXT_UNESTABLISHED` and `WRONG_EFFECTIVE_CONTEXT` pass through.

## Verified proof obligations (fresh dafny verify 4.11.0)

Command: `dafny verify tools/formal-verification/verification/aa0534c5.correspondence-adapter.dfy`
(child job `cmd_my6ej7dpwr3b9ut9`).

Measured child result: **7 verified, 0 errors**; child exit code 0.

Proved obligations:
- `C5Conservation` — on the whole old C4 domain (`e: DEffective`),
  `C5Project(..., C5FromC4(e), ...) == DProject(..., e, ...)`. Conservation holds.
- `C5LabelOnlyNeverPromotes` / `C5LabelOnlyNotKnownAvailable` — the new
  discriminator reports `WRONG_EFFECTIVE_CONTEXT` and never `KNOWN_AVAILABLE`.
- `C5MatchedPositiveIsLive` — positive reachability is preserved through the C5
  successor (non-vacuous).
- `C5RenderingKnownStatusesNonVacuous`, `C5RenderingDeclaredReasons` — the
  production rendering of the declared statuses/reasons is exact.
- `C5LabelOnlyRendersWrongEffectiveContext`.

## Honest toolchain classification

The wrapper emitted `CONTAINMENT_UNAVAILABLE reported=OTHER_COMMAND_FAILURE
readiness=UNKNOWN` for the occurrence. This is the WRAPPER's containment/readiness
status (distinct from the measured child exit/output): the child process output
observed is "7 verified, 0 errors" with child exit code 0. This evidence does NOT
claim containment PASS; it records the measured child verification result and the
distinct wrapper readiness UNKNOWN.

## Status

This completes the W3 narrow versioned successor/adapter with verified
conservation and rendering. NOT yet built in this pass: the compiled C5 oracle
harness that emits all 47 rows through this adapter (exact-integer NatToken), the
strict value comparator over the independent runtime t02 envelope and the C5
oracle, 47/47 GREEN agreement, and the ~30 sensitivity controls. The C4 model,
harness and evidence remain byte-identical and unmodified.
