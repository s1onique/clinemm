# W4 — adjudication of the four RED incumbent C5C5 correspondence rows

ACT-CLINEMM-OPD-02-C7-SEMANTIC-ORACLE-AND-TRUSTED-DISPATCH-RESIDUAL-NATIVE-CURRENT-CLOSURE-01

## What was observed (actual native run)

Running the REAL native scoped gate

```
nix develop path:./tools/formal-verification --command \
  bash tools/formal-verification/qualify.sh --adversarial \
  --target opd02c7-canonical-adversarial-gate
```

on committed subject `ad307a2617b24446083f372e93ccc3236190397c` PASSED the five model
verifications, 25/25 semantic mutants and `OPD_A02 63 source subjects admitted`,
then FAILED at the retained incumbent correspondence gate
(`tools/formal-verification/verification/opd01c5.formal-verify.ts`). That driver
ADMITTED the successor manifest (`A02_CHECKED=56`, `A02_MISMATCHES=0`) but its
frozen C5C5 corpus reported `CORP_ROWS_FAILED: B01b, B01i, B01q, D02b` (4 of 27).

Raw: `native-gate-successor-accepted-a02-reached-correspondence-raw.txt`,
`native-correspondence-receipt-red-4rows.txt`,
`native-correspondence-process-red-4rows.log`.

Exact observed values (from the driver's own process log):

| Row | Expectation (frozen C5C5) | Observation (current production) |
| --- | --- | --- |
| B01b | cause `execution_stagnation_exhausted`, sourceOccurrence `runA` | cause `unavailable`, sourceOccurrence `null` |
| B01i | cause `execution_stagnation_exhausted`, sourceOccurrence `runA` | cause `unavailable`, sourceOccurrence `null` |
| B01q | cause `execution_stagnation_exhausted`, sourceOccurrence `runA` | cause `unavailable`, sourceOccurrence `null` |
| D02b | label `Paused — reason unavailable` | label `Paused — diagnosis fault: no matching applied terminal` |

`B01a`, which supplies a UNIQUE matching request for the applied terminal, still
PASSES with `execution_stagnation_exhausted` — the divergence is not a general
breakage of the seam.

## Cause — the already-committed OPD-02 typed pause authority

The four fixtures differ from `B01a` only in their request evidence:

* `B01b` — no request at all (`requests: []`);
* `B01i` — two identical requests for the same occurrence;
* `B01q` — a request naming a FOREIGN run (`otherRun`);
* `D02b` — no snapshot/evidence at all.

Under the current production semantics these are NOT borrowable stagnation
causes: they are diagnosis faults. `apps/vscode/src/shared/pause-reason.ts`
(line 221) defines

```
no_matching_applied_terminal: "Paused — diagnosis fault: no matching applied terminal"
```

and `no_matching_applied_terminal` / `ambiguous_applied_terminal` are members of
the typed diagnosis-fault union (lines 87–88). The seam that produces them is
the pause-reason authority changed by

```
519eba85c ACT-CLINEMM-OPD-02: total typed pause authority (Elm pause-authority
kernel + strict bridge + atomic commit + formal/correspondence qualification)
```

`apps/vscode/src/shared/pause-reason.ts` is one of the nine A02 mismatch
subjects (`2a8bacba…` -> `9e8fb3a5…`, see `a02-mismatch-map.md`), i.e. one of the
ALREADY-COMMITTED integrated production deltas.

Independent conservation witness — the incumbent production suite itself asserts
exactly this behaviour:

```
apps/vscode/src/sdk/__tests__/opd02.w3-conservation-matrix.test.ts:417
  it("F5/F6: a rejected command / request-only evidence is NOT an applied TWL stop
      — it yields the SPECIFIC no_matching_applied_terminal fault", ...)
:434  expect(state.pauseReason?.diagnosis).toEqual({ kind: "integrity_fault",
        fault: "no_matching_applied_terminal" })
:437  expect(surfaces.header).toBe(FAULT_LABELS.no_matching_applied_terminal)
```

## Verdict

The four rows are SUPERSEDED PREDECESSOR EXPECTATIONS, not a new production
defect: the frozen C5C5 corpus encodes the pre-OPD-02 pause semantics in which an
applied terminal plus a writer was sufficient to borrow
`execution_stagnation_exhausted`. The integrated OPD-02 repair (commit
`519eba85c`, qualified and accepted in its own track) deliberately replaced that
with total typed pause authority in which non-unique / absent / foreign request
evidence yields the specific diagnosis fault. No production change is in scope
here (`PRODUCTION_DELTA=NONE`) and none is needed.

## Consequence for the successor target

The C7 successor target must NOT require the frozen C5C5 corpus to be green on
the current subject — it is red for the same integrated deltas that the frozen
C5C5 A02 manifest is red for (11 subjects, including `gate:kernels`,
`gate:vtk-qualify` and the nine production files). The successor correspondence
is executed instead by the SHARED W1b trusted dispatcher
(`opd02c7.trusted-invocation.ts`), which compares the current model-derived
expectations against actual production observations — executed GREEN in the
native phase (`c7-native-phase-pinned-node-path-raw.txt`): 49 rows across
C7-semantic 12/12, C7-wrapper-publication 9/9 and C4-additive+C6-length 28/28,
zero mismatches, one comparison dispatch and one observed acquisition.

Accordingly `OPD_C7_TARGET.externalGates` binds the C7 native phase gate as the
successor correspondence authority. The inherited gate is NOT deleted: it is
preserved byte-exact in `OPD_TARGET`, still reachable, and its four superseded
row expectations are recorded here with their exact observed values.
