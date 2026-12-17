# ACT-CLINEMM-VTK-TOCA-01-C1 — W0 Model-Level Discriminator Reproduction

Date: 2026-12-17. Subject: ENTRY_HEAD `40c4ce6de1ff6338f69a90afe923d8f70423e12a`,
ENTRY_TREE `635726b9d7c5f9344b561c1509de3a4f3504d67b`, branch `main`, clean tree.

Incumbent model (unchanged, byte-for-byte conserved copy):
`vtk_toca.terminal-authority.dfy` SHA-256
`70f86bca326f212bf459bc1064e1a053df549bc1fc075218c03336e7b1ae5335`
(52 verified, 0 errors — matches predecessor).

## Execution method

- Disposable harness `/tmp/c1-w0/w0.dfy` (copied to `w0/w0.dfy`), `include`s the
  **unchanged** incumbent model and executes its own `Run`/`Next` functions.
- Built with pinned `dafny 4.11.0.0` (`dafny build --target:js`), executed with
  Bun (`~/.bun/bin/bun`), `NODE_PATH` = `tools/formal-verification/node_modules`.
- Raw observations: `w0/raw-observations.txt` (29 rows). No failing default
  tests were introduced; the harness is not part of the default test suite.

## Reproduction classification

ALL TEN discriminator candidates REPRODUCE on the incumbent model as model-level
facts. None is a production counterexample; several are source-backed trust
boundaries rather than production defects. Classification per row:

| ID | Confirmed incumbent behaviour (raw evidence) | Class |
| --- | --- | --- |
| R01 | `R01a`: `Admit(1),Admit(1),PhaseWrite(7,1,Stalled)` → `gen=2 owner=1 phase=Stalled writer=7` (same-owner stale phase write mutates new generation). `R01b`: `Admit(1),Admit(1),RunEnd(1)` → `activeRun=false` (stale RunEnd clears successor run). Generation is absent from both events. | MODEL DEFECT |
| R02 | `R02a`/`R02f`: `SnapshotObserve(1,10,3)` then `CommitHandoff(3,10)` settles (`held=0 observed=1 settlements=1`). `R02b` (handoff, no snapshot) → `held=1` (REFUSED — no "labels alone" settlement). `R02c` duplicate → settles once. `R02d` mismatched inv → no settle. `R02e` foreign observer snapshot → no deferral. The Deferral state guards handoff, but neither `SnapshotObserve` nor `CommitHandoff` carries any authentic-producer provenance / evidence class. | MODEL DEFECT (trust boundary; "labels alone" clause NOT reproduced) |
| R03 | `R03a`: `RegisterObligation(20),RecordReceipt(20),ContainmentFail(20),Observe(1,20,20)` → `held=0 observed=1 settlements=1 containment=1` (observation discharges while containment remains). `R03b` adds `RunEnd(1),Authorize(1),Commit(1,1)` → `completed=true commits=1 containment=1` (completion commits with containment outstanding). | MODEL DEFECT |
| R04 | `R04`: `Reconcile(20,99,99,777,777)` → `containment=0` (requester-supplied recordedOwner=99 and origPgid=777 forge a resolve; independent authoritative state not consulted). | MODEL DEFECT |
| R05 | `R05`: `Admit(1),RegisterObligation(10),RecordReceipt(10),Admit(2),Observe(2,10,10)` → `observed=1 settlements=1 owner=2` (global owner transfers ownership of previously registered debt 10 to new owner 2). | MODEL DEFECT |
| R06 | `R06a`: `Admit(1),RunEnd(1),Authorize(1),Admit(2),RunEnd(2),Commit(2,2)` → `completed=true commits=1 gen=2` (old authorization survives admission and permits new-generation commit). `R06b`: after one completed scope, `Admit(2)..Commit(2,2)` → `commits=1` (global completion latch permanently blocks a legitimate new scope). | MODEL DEFECT |
| R07 | `R07`: `pendingPrompt=false schedCont=false runningBg=false` across a rich trace; no transition sets them true (source scan: only `Admit` writes `pendingPrompt:=false`; `scheduledContinuation`/`runningBackgroundJob` are never assigned). HoldReasons reaches only `ActiveRun` and `TerminalObservation`. | MODEL DEFECT |
| R08 | `R08a`: `PublishIntervention(1,1,1,0,1)` then `PublishIntervention(2,1,1,0,1)` → `publishes=2 keys{1,2}` (two caller-chosen keys defeat dedupe for the same canonical tuple). `R08b`: key `7` published in epoch 0, then legitimate new epoch `epoch=1` with key `7` → `publishes=1` (suppressed). | MODEL DEFECT |
| R09 | `R09a`: `Admit(1),RecoveryInstruction(1)` → `episode=1 total=1 held=0` (recovery consumed with no obligation/eligibility). `R09b`: after `total=4`, `Admit(2),RecoveryInstruction(2)` → `total=4` (absolute ceiling carries across new run/owner and blocks legitimate new run). | MODEL DEFECT |
| R10 | `R10a`: `FillReceipts` on `Admit(1)` → `receipts=128 secondary=128 held=0` (receipts fill with no obligations). `R10b/e` `RecordReceipt(501)` at both-cap → `refused={501}`. `R10f` redelivery → `refused={501}`. `R10g` `RetainUnretained(501)` → `unretained={501}` **and** `refused={501}` (single job holds two dispositions; dispositions unbounded). `R10h` `Observe` refused job → `held=1` (correctly refuses settlement). `R10i` `Reserve(1,true),ReleaseAuthorized(1)` → `reservations=0` (protected reservation released with no authorization evidence). | MODEL DEFECT |

## Source-backed trust boundary vs production defect

- No production counterexample is established. All ten are model omissions or
  explicit trusted-input abstractions; the production producers that authenticate
  these inputs (handoff `committedResultCarriesObservation`, disposition
  eviction, etc.) are not modelled.
- `R02b` is an important negative result: the incumbent model already requires a
  recorded `Deferral` before `CommitHandoff` settles. The candidate claim
  "positive settlement from event labels alone" therefore does NOT reproduce for
  the no-snapshot path; the residual omission is provenance/evidence class.

## Next (W1)

Correct only the confirmed model omissions listed above, preserve T01–T10 intent,
re-prove, and re-execute R01–R10 against the corrected model to demonstrate
old-vs-new discrimination.
