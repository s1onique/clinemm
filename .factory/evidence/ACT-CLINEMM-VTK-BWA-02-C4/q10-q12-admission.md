# ACT-CLINEMM-VTK-BWA-02-C4 — C4-05 / Q10–Q12 honest admission

Rule applied: admit already-executed evidence ONLY where the harness actually
drives the production cancellation / intervention / recovery seam on THIS
subject. Where a claim would require an event the seam cannot produce (restart
durability, compaction-driven replacement, unsupported user events), the claim
is NOT admitted and the residual is stated.

All harnesses below were RE-EXECUTED on this subject (not merely cited).

| Claim | Harness (executed on subject) | What it actually drives | Disposition |
| --- | --- | --- | --- |
| Q10 — model-facing cancellation of an admitted join is truthful (no unauthorized detach) | `structured-command-join01.bwa02c1.w1.test.ts` C08 (7/7 run) | REAL `createCancelCommandTool` (the production cancel route the model owns) against a joined invocation; observed truthful `cancelled`, one disposition, manager status `cancelled` | ADMITTED |
| Q10 — caller abort (retained abort ownership) cancels the command truthfully | C1 w1 C05; C4 Q09 CANCEL arm (`q09.test.ts`) | REAL caller `AbortSignal` through the production tool seam; joined invocation settles once, `cancelled`, one launch | ADMITTED |
| Q10 — production proceed-while-running abort-ownership release | `background-command-proceed-abort-ownership-release01.pwaor01.test.ts` (1/1) | REAL `createVscodeRunCommandsTool` + REAL `CommandJobManager` foreground→background handoff and the bounded `releaseForegroundAbortOwnership` repair | ADMITTED (yield/handoff seam; the join path retains ownership by construction, see C1 C05) |
| Q11 — an await non-OK result never falls through to a running envelope / success / guessed state | C1 w1 C03 (injected non-OK at the manager boundary), C3 U01 (3/3 re-run), C4 Q06/Q07 DISPOSAL + EVICTION (REAL producers) | REAL seam; the C4 arms replace the injected producer with real disposal and real bounded-FIFO eviction | ADMITTED |
| Q11/Q12 — unavailable terminal fact admits ONE truthful error-recovery provider request, no terminal fact/success, ownership conserved, no relaunch | `structured-command-join01.bwa02c3.u01.test.ts` (3/3 re-run) | REAL `AgentRuntime` + REAL `run_commands` + REAL `CommandJobManager` + REAL coordinator/manager seam | ADMITTED |
| Q12 — in-memory interruption truthful, no stale wake, no relaunch | C1 w1 C05, C1 w1 C04 (retention pressure, ≤1 terminal wake) | REAL seam, controlled supervisor | ADMITTED |
| Q12 — bounded repeated-unavailable recovery and intervention through the REAL BCB consumers | `terminal-recovery-and-intervention-c5.probe.test.ts` (5/5 re-run) | REAL `BackgroundNotifyCoordinator`, REAL `CommandJobManager` (real bounded-FIFO eviction — the real producer of unavailability), REAL committed-handoff settlement, REAL BCB re-evaluation consumer; provider transport scripted | ADMITTED |
| Compaction / replacement guard while a joined invocation is pending | NOT EXECUTED in this seam | The join holds a synchronous in-memory suspension (`awaitTerminal`) with retained abort ownership; no compaction/replacement event was produced against it, and none is fabricated here | NOT ADMITTED — residual |
| Restart durability of a pending join | NOT EXECUTED / NOT CLAIMED | A pending join is an in-memory suspension; a host restart cancels the job through the manager's own cancellation authority (Q06/Q07 DISPOSAL arm shows the truthful cancelled outcome). No durable-join claim is made | NOT ADMITTED — out of scope |

Residual claims stay NOT ADMITTED and are not promoted into the D1 disposition.
