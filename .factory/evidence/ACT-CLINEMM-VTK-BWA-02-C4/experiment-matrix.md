# ACT-CLINEMM-VTK-BWA-02-C4 — Experiment matrix

Evidence class labels: SYNTHETIC_REAL = real production tool/manager/builder/
coordinator/runtime with a controlled supervisor or scripted model transport;
REUSED = inherited C1/C3/incumbent evidence re-executed on THIS subject.

## W0 — minimal entry check

| Item | Observed | Evidence |
| --- | --- | --- |
| HEAD at entry | `d84c5b08aabf35b6848624bc21bb07314959dcec` (tree `d3396507898e3f0fdcaaa0dac026dc9967865102`) | `git rev-parse HEAD HEAD^{tree}` |
| C3 source admitted | `b40003b1d02e08ebc8da9b4a3c72c4618c027f28` / tree `1309aa10ba26ef1503fc3aacef87064e96181eb8` = HEAD's parent (exact ancestry) | `git log -1 --format='%H %T' b40003b1d` |
| C3 evidence admitted | `d84c5b08aabf35b6848624bc21bb07314959dcec` = HEAD | `git rev-parse HEAD` |
| C3 SHA256SUMS | `shasum -a 256 -c SHA256SUMS` from `.factory/evidence/ACT-CLINEMM-VTK-BWA-02-C3` → all 24 entries OK | entry check output |
| Working tree | clean (`git status --short` empty) | entry check output |
| Protected stash | `stash@{0}` OID `2419b000f533af247bce3457bbfa29118e96eb35` "On main: SEP01-baseline-vscode" — preserved, untouched | `git stash list` |
| Exempt untracked path | `tools/formal-verification/verification/harness_vtk05_correspondence-py/` does not exist in this worktree; nothing touched | `ls` |
| External stray file | untouched (out of scope, not read or modified) | — |

## W1 — runtime campaign rows

| Row | Claim | Class | Test | Receipt |
| --- | --- | --- | --- | --- |
| C4-01 / Q15 | dogfood profile + backgroundExec resolves `join` through the REAL builder/host; joined J (pending) + detached K settle out of order with a competing wake while J pending: 0 premature J provider dispatches, exactly 1 J terminal-fact publication/continuation, 0 duplicate wake, K identity/authority conserved, truthful settlement counters | SYNTHETIC_REAL FRESH | `structured-command-join01.bwa02c4.q15.test.ts` (1/1) | `receipts/c4-runtime-campaign.log` |
| C4-02 / Q09 | composition of builder → wrapper → managed subprocess: crosses the incumbent 30 s transport limit (`MAX_STATUS_WAIT_MS=30000`) for real (elapsed_ms=33028 — bounded real execution), preserves the command's own deadline; timeout/cancel truthful; stable/yield control keeps 60 s ceiling | SYNTHETIC_REAL FRESH | `structured-command-join01.bwa02c4.q09.test.ts` (4/4) | `receipts/c4-runtime-campaign.log` |
| C4-03 / Q06+Q07 | REAL producer paths (not injected `unknown_job`): host disposal during an admitted join → one truthful cancelled disposition, no relaunch, no invented wake, disposed record truthfully unavailable; real bounded-FIFO eviction of the TARGET terminal record → join consumes its OWN identity once, no wrong-identity read, post-eviction observation truthfully `unknown_job` | SYNTHETIC_REAL FRESH | `structured-command-join01.bwa02c4.q06q07.test.ts` (2/2) | `receipts/c4-runtime-campaign.log` |
| C4-04 / Q13 | provider dispatch, monitoring tool execution and REAL logical-ledger debit counted separately: JOIN = 2 dispatches / 2 admitted debits / 0 monitoring executions / 0 denials; YIELD control = 3 dispatches / 3 admitted debits / 1 monitoring execution | SYNTHETIC_REAL FRESH | `structured-command-join01.bwa02c4.q13.test.ts` (2/2) | `receipts/c4-runtime-campaign.log` |
| C4-05 / Q10–Q12 | admission of already-executed evidence — see `q10-q12-admission.md` | REUSED (re-executed on this subject) | `structured-command-join01.bwa02c1.w1.test.ts` (7/7), `background-command-proceed-abort-ownership-release01.pwaor01.test.ts` (1/1), `structured-command-join01.bwa02c3.u01.test.ts` (3/3), `terminal-recovery-and-intervention-c5.probe.test.ts` (5/5) | `receipts/c4-incumbent-q10-q12.log`, `receipts/c4-u01.log`, `receipts/c4-c5-probe.log` |
| Q14 | inherited executable guard necessity (guard bypass = removal) | REUSED (C3, source unchanged) | `structured-command-join01.bwa02c3.q14.test.ts` | C3 receipt preserved; source identical to C3 subject |
| Q01/Q03 | inherited monitoring-tool proposal discriminator | REUSED (C3) | `structured-command-join01.bwa02c3.w2.test.ts` | C3 receipt preserved; source identical to C3 subject |
| SJ01–SJ09 + 7 mutants | formal core + correspondence target preserved and re-verified by the canonical gate | REUSED (C2/C3) | canonical VTK gate | `receipts/canonical-vtk-gate.log` |
