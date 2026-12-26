# W4 — residual Dafny composition model / harness / mutants: NOT_EXECUTED

Disposition: **NOT EXECUTED**. No new `.dfy` model, no compiled correspondence harness, no fresh
mutation campaign and no fresh residual-oracle/direct rows were produced in this bounded continuation.

Not claimed:
- no fresh `dafny verify` / `dafny audit` of the parent model+harness was run in this ACT (the parent's
  byte-bound 28/0 verify + clean audit and its 17/17 semantic-mutant receipt are INHERITED from the
  frozen parent evidence, whose manifest re-verified 31/31 at HEAD 9b86bbb8);
- no residual model `aa0532c4c1.w02-residual-composition.dfy` exists;
- no L1–L5 relations, no non-vacuity witnesses and no M01–M09 semantic mutants were authored;
- no strict-comparator consumption of FRESH residual model/direct rows (B09/B10, W3 panel) exists:
  the W1 strict comparator was validated on the FROZEN parent data only.

Concrete missing prerequisites:
1. the W3 approval→dispatch→artifact panel must first produce its measured rows (see W3), because
   the residual correspondence is defined over those real receiving-seam fields;
2. a residual model + compiled harness under the pinned Dafny 4.11.0 must be authored additively
   (no `assume`/`axiom`/`extern`/`{:verify false}`), with non-vacuity witnesses;
3. one-site semantic mutants (at minimum M01 evicted receipt creates retained output, M02 foreign
   owner admitted, M03 status increments launch, M04 pending starts, M05 stale/unrelated decision
   authorizes dispatch, M06 denied mutation allowed, M07 mismatched/partial readback exact,
   M08 receipt grants write, M09 model-only counted as matched if L5 modeled) need the residual
   model to exist.

Standing constraints respected: the parent formal files are byte-unchanged; no production edit;
no unrelated mutant campaign; Dafny was NOT silently substituted (measured path
/run/current-system/sw/bin/dafny).
