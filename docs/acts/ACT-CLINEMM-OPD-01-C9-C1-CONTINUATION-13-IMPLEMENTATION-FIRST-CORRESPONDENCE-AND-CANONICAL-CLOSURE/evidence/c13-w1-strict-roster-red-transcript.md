# C13 milestone 1 — preserved RED (honest classification)

Classification: **TRANSCRIBED SESSION OUTPUT.** The raw log file of this run was
written to a scratch directory that was later reset before the C13 successor
oracle was built, so the file no longer exists; the text below is the verbatim
tool output observed during that run. The GREEN log
(`c13-w1-strict-roster-green.log`) is the authoritative current evidence and is
an actual captured command log.

Run: strict corrected roster against the FRESH **C11** harness oracle receipt
(`opd01c9c1c11.harness.dfy`, frozen `92abb3a4…`, compiled JS `237391d8…`),
before the one bounded cause-projection correction.

```
OPD01C9C1C13_ORACLE_PROBLEMS=[]
OPD01C9C1C13_CONSERVATION_PROBLEMS=[]
OPD01C9C1C13_ROSTER={"required":10,"executed":10,"compared":10,"passed":8,"skipped":0,"duplicateIds":[],"duplicateObservations":[],"extraOracleIds":[]}
OPD01C9C1C13_MISMATCHES=[
 {"id":"C11_F6_5_RELEASE_INTERRUPTED_RESUMABLE_CORRECTED","field":"postCause","expected":"unavailable","observed":"execution_stagnation_exhausted"},
 {"id":"C11_F6_6_DUPLICATE_RELEASE_NOOP_CORRECTED","field":"preCause","expected":"unavailable","observed":"execution_stagnation_exhausted"},
 {"id":"C11_F6_6_DUPLICATE_RELEASE_NOOP_CORRECTED","field":"postCause","expected":"unavailable","observed":"execution_stagnation_exhausted"}]
OPD01C9C1C13_MALFORMED=[]
Tests  1 failed | 55 skipped (56)
ROSTER_EXIT=1
```

Observed pre/post evidence from that run (raw production boundary snapshots):

```
C11_F6_5 pre = {truthfulPhase:"Streaming", seq:2, causeTag:"unavailable",
                 writerId:"session-event-pending-prompt-submitted", markerBound:"true", effective:0, raw:1}
C11_F6_5 post = {truthfulPhase:"Resumable", seq:5, causeTag:"execution_stagnation_exhausted",
                 writerId:"session-event-turn-complete-interrupted-resumable", markerBound:"false", effective:1, raw:2}
C11_F6_6 pre/post = {truthfulPhase:"Resumable", seq:5, causeTag:"execution_stagnation_exhausted",
                 writerId:"session-event-turn-complete-interrupted-resumable", markerBound:"false", effective:1, raw:2}
```

Diagnosis (evidence-driven): `cause` is a FREE MODEL INPUT of `Release10`; the
frozen C11 harness instantiates it as `C3.Unavailable` for every release row,
while the REAL production release writer genuinely commits the interrupted
terminal's own cause. Production behaviour is legitimate — this is a
qualification-model input-projection defect, not a production P0. The one
bounded correction is the versioned C13 successor harness
(`opd01c9c1c13.harness.dfy`) projecting the observed cause.
