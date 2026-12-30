# ACT-CLINEMM-ALM-02-C4 — W3 fresh Dafny verify/audit and semantic mutants

Tool: Dafny 4.11.0 (`/run/current-system/sw/bin/dafny`).
Committed qualifying subject for the campaign: 6290e46b31a185af626ad306351fcbed1a4d9b43
(tree 7ba8079efa368c0e27db9a5ac44d91b0cc5c0be5). Repository sources are read-only in the
campaign; mutants run in isolated /tmp copies only.

## Fresh verify + audit (committed bytes)

| unit | verify | audit |
| --- | --- | --- |
| alm02c2.cwd-noop-composition.dfy | exit 0, 37 verified, 0 errors | exit 0, 0 findings |
| alm02c2.cwd-noop-composition.harness.dfy | exit 0, 23 verified, 0 errors | exit 0, 0 findings |
| alm02c3.approval-relation.dfy | exit 0, 16 verified, 0 errors | exit 0, 0 findings |
| alm02c3.correspondence-harness.dfy | exit 0, 3 verified, 0 errors | exit 0, 0 findings |
| alm02c4.observed-relation.dfy | exit 0, 25 verified, 0 errors | exit 0, 0 findings |
| alm02c4.relation-harness.dfy | exit 0, 4 verified, 0 errors | exit 0, 0 findings |

Per-unit transcripts: verify-*.txt, audit-*.txt in this directory.

## Renewed frozen mutants (fresh receipts, not historical counts)

- C2 M01–M11: 11/11 mutants produce verifier errors in the mutated model
  (model_exit=4); each harness run stays exit 0 (the harness is unaffected, as in C2).
  c2-mutants-renewed.txt.
- C3 MC01–MC07: 7/7 mutants produce verifier errors (model_exit=4).
  c3-mutants-renewed.txt. (These certify the C3 ABSTRACT predicate, not measured
  reservation/prepare correctness.)

## New C4 mutant catalog (frozen before results: run-mutants-c4.sh)

First run (pristine model at 03daa51a…): 9/10 killed; M4.8 SURVIVED (22 verified, 0
errors) — the exported `StartsWithinBound` was not referenced by any obligation, so a
bound disconnected from the observed start verified vacuously. That is a non-vacuity
gap in the model, not a mutant defect. Repair (additive, no obligation weakened): two
lemmas `StartsWithinBoundIsTheBound` and `TraceInBoundImpliesBound` tie the exported
relation to `observedStarts <= PermittedStarts`. Model committed at 6290e46b (model sha
570b3884673a1b272e1bf67bd4e1ed7811f995cac8b27b4226e87368a7c5953f), re-verified 25/0,
re-audited 0 findings, and the campaign re-run on the committed bytes.

Second run (committed bytes 6290e46b): 10/10 killed.

| mutant | intended cause | result |
| --- | --- | --- |
| M4.1 | interactions / handled-no treated as consent | killed (18 verified, 4 errors) |
| M4.2 | foreign/stale occurrence accepted | killed (21 verified, 1 error) |
| M4.3a | absent/failed prepare accepted | killed (20 verified, 2 errors) |
| M4.3b | wrong start order accepted (chronology guard removed) | killed (21 verified, 1 error) |
| M4.4a | failed Learn reservation admitted | killed (21 verified, 1 error) |
| M4.4b | missing Learn reservation admitted | killed (20 verified, 2 errors) |
| M4.5 | Learn revocation guard removed | killed (21 verified, 1 error) |
| M4.6 | human route conflated with Learn-only prerequisites | killed (21 verified, 2 errors) |
| M4.7 | positive approval reuse allowed | killed (18 verified, 5 errors) |
| M4.8 | trace relation disconnected from observed start | killed (23 verified, 2 errors) |

M4.3 was split into M4.3a/M4.3b and M4.4 into M4.4a/M4.4b because prepare and
chronology guards, and reservation-attempted and reservation-succeeded guards, are
independent causal guards requiring separate sites.

## Restore

No repository byte was mutated: the mutants ran on /tmp copies. The pristine digest
printed by the campaign matches the committed bytes (model 570b3884…, harness
885c53cd…); the fresh verify+audit above was executed on those restored/committed bytes.
