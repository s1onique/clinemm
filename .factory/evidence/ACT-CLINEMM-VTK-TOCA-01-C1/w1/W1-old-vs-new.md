# ACT-CLINEMM-VTK-TOCA-01-C1 — W1 corrected-model old-vs-new discrimination

Date: 2026-12-17.

- Corrected model: `tools/formal-verification/verification/vtk_toca.terminal-authority.dfy`
  SHA-256 `fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f`
- Corrected harness: `tools/formal-verification/verification/vtk_toca.execution-harness.dfy`
  SHA-256 `0619be4c3f4249ea202f9f81164f0758e42366e8a8ca1fac9884402d710b12ad`
- Gate: `vtk_toca.formal-verify.ts` SHA-256 `4a216b6190412ceddf5b735691bbd6beb4a6f1c24ab93f88f139f4ce099ead4d`
- Incumbent model (unchanged W0 subject): SHA-256
  `70f86bca326f212bf459bc1064e1a053df549bc1fc075218c03336e7b1ae5335` (52 verified).
- W0 raw incumbent observations: `w0/raw-observations.txt` (29 rows).
- W1 corrected harness rows: `w1/harness-rows.txt` (35 rows; 34 state rows
  all `safe=true`; `C30-flags` is a non-state reservation-flag row).
- Toolchain: `dafny 4.11.0` (`dafny verify` 130 verified / 0 errors,
  `dafny audit` 0 findings), `dafny build --target:js`, Bun execution with
  `NODE_PATH=tools/formal-verification/node_modules`, Node v22.22.3 on PATH.

All R01–R10 applicable rows executed against the corrected model. Every
corrected produced state satisfies the inductive `Safety` predicate.

| ID | Incumbent (W0 raw) | Corrected model (W1 rows) | Old-vs-new discrimination |
| --- | --- | --- | --- |
| R01 | `R01a` Admit(1),Admit(1),PhaseWrite(7,1,Stalled) → `gen=2 owner=1 phase=Stalled writer=7`; `R01b` stale RunEnd(1) → `activeRun=false`. | `C02-stale-phase-after-successor`: `gen=2 owner=1 phase=Streaming writer=1` (stale write is a frame); `C03-stale-runend-after-successor`: `activeRun=true` (stale end is a frame); `C04`: valid gen=1 write `phase=Stalled writer=7`; `C05`: valid RunEnd `activeRun=false`. | `PhaseWrite`/`RunEnd` now carry `capturedGen`; stale same-owner callbacks are refused frames while valid writes still mutate. |
| R02 | `R02b` handoff without snapshot → `held=1 observed=0 settlements=0` (already refused); `R02a`/`R02f` snapshot then handoff → `observed=1 settlements=1`; `R02d` mismatched inv → `held=1 deferrals=1`; `R02e` foreign snapshot → `held=1`. | `C07-handoff-settles`: `observed=1 settlements=1` with `obOwnerMap=map[10:=1] obPgidMap=map[10:=5]`; `C08-handoff-no-snapshot-refused`: `held=1 observed=0 settlements=0`; `C09-handoff-foreign-owner-refused`: `held=1 observed=0 deferrals=1 deferralsSet={Deferral(3,10,1)}`. | Positive settlement requires matching recorded `Deferral(inv,job,owner)` provenance, held obligation, canonical owner, and no containment. R02b negative result preserved (no-snapshot already refused). |
| R03 | `R03a` observe while containing → `observed=1 settlements=1 containment=1`; `R03b` complete while containing → `completed=true commits=1 containment=1`. | `C10-containment-blocks-observe`: `held=1 observed=0 settlements=0 containment=1 containmentSet={20}`; `C11-containment-blocks-completion`: `observed=0 settlements=0 commits=0 completedScopes=0 containment=1`; `C12-reconcile-then-discharge`: valid Reconcile then Observe → `observed=1 settlements=1 containment=0`. | Containment now blocks both observation and completion; only independent reconciliation permits discharge. |
| R04 | `R04` `Reconcile(20,99,99,777,777)` → `containment=0` (requester-asserted owner/PGID forged a resolve). | `C13-reconcile-forged-owner-refused`: `Reconcile(20,99,5)` → `containment=1`; `C14-reconcile-stale-pgid-refused`: `Reconcile(20,1,7)` → `containment=1`; `C12` `Reconcile(20,1,5)` → `containment=0`. | Reconcile consults state-backed `obOwner[20]=1`/`obPgid[20]=5`; claimed owner and original PGID must match authoritative recorded identity. |
| R05 | `R05` job 10 registered under owner 1; `Admit(2)` then `Observe(2,10,10)` → `observed=1 settlements=1 owner=2` (implicit debt transfer). | `C15-distinct-scope-no-transfer`: `owner=2 held=1 observed=0 settlements=0 obOwnerMap=map[10:=1]`; `C16-same-owner-successor-settles`: `Admit(1)` successor → `gen=2 observed=1 settlements=1`. | Ownership is recorded per obligation at registration; `Admit` does not transfer debt; same-owner successor can settle its own obligation. |
| R06 | `R06a` old auth survives Admit and commits new gen → `completed=true commits=1 gen=2`; `R06b` global latch blocks legitimate second scope → `commits=1`. | `C17-old-auth-cannot-commit-new-gen`: `Admit(1),RunEnd(1),Authorize(1),Admit(2),RunEnd(2),Commit(2,2)` → `completedScopes=0 commits=0`; `C18-new-scope-completes`: two scopes → `completedScopes=2 commits=2 completedSet={Scope(1,1), Scope(2,2)}`. | Authorization bound to `(authOwner, authGen)` and cleared on `Admit`; per-scope `completedScopes` replaces the global completion latch. |
| R07 | `R07` hold fields stay false (`pendingPrompt=false schedCont=false runningBg=false`) across a rich trace; only ActiveRun and TerminalObservation reachable. | `C19` `activeRun=true`; `C20` `pendingPrompt=true`; `C21` `schedCont=true`; `C22` `runningBg=true`; `C23` terminal obligation `held=1 heldSet={10}` with `activeRun=false`. | All five Elm hold reasons are reachable through authoritative transitions (`PromptEnqueued`, `ContinuationScheduled`, `BackgroundJobStarted`, `Admit`, `RegisterObligation`). |
| R08 | `R08a` two caller keys for same canonical tuple → `publishes=2 keys{1,2}`; `R08b` repeated key in new epoch suppressed → `publishes=1`. | `C06-intervention-idempotent`: repeated `PublishIntervention(1,1,0,1)` → `publishes=1 publishedKeys={InterventionKey(1,0,1)}`; `C34-composed-trace` shows the derived canonical key published once. | Intervention identity is derived (`InterventionKey(owner,epoch,reason)`); caller-chosen keys removed; duplicate publication is idempotent. |
| R09 | `R09a` recovery on empty held set consumes episode → `episode=1 total=1 held=0`; `R09b` absolute total=4 carried into new run/owner blocks recovery. | `C24-recovery-no-eligibility`: `Admit(1),RecoveryInstruction(1)` → `episode=0 total=0`; `C25-recovery-eligible`: `StagnationDetected(1),RecoveryInstruction(1)` → `episode=1 total=1`; `C26-new-run-budget`: after consuming budget, new `Admit(2)`+eligibility → `episode=1 total=1` (per-run reset). | Recovery requires `StagnationDetected` eligibility; allowance (`2`) and absolute ceiling (`4`) are modeled and per-run budget resets on `Admit`. |
| R10 | `R10a` receipts fill with no obligations → `receipts=128 secondary=128 held=0`; `R10g` single job holds both `unretained={501}` and `refused={501}` (unbounded, dual kind). | `C27-both-at-cap`: stores fill to 128+128; `C28-refused-disposition`: next receipt → `dispositionsMap=map[501 := CapacityRefused]`; `C29-single-kind-disposition`: obligation 502 retained only when receipts full (`heldSet={502}`, one disposition domain); `C30-flags`: `prot1=true has1=true has2=false` (protected survives pressure); `C31` wrong-owner release → `reservations=1`; `C32` owner release → `reservations=0`. | Dispositions are a bounded single-kind map (128), deferrals bounded (12), release is owner-bound, pressure preserves protected reservations. |

## Proof and audit status (W1)

- `dafny verify`: `130 verified, 0 errors`; `dafny audit`: `0 findings`
  (`dafny-verify.txt`, `dafny-audit.txt`). No `assume`, `axiom`,
  `verify false`, or `decreases *` escapes; static no-bypass scan CLEAN.
- T01–T10 theorem intent preserved. T10 is decomposed into per-event
  `T10_Step_*` lemmas plus `T10_Preservation`, `T10_Induction`,
  `T10_AllHistoriesSafe`, and the `NoObservedHeld` helper. 91 lemmas total
  (`proof-roster.txt`).
- Positive reachability witnesses exist for every hold class, legitimate
  repeated runs, valid reconciliation, protected release, distinct-scope
  noninterference, same-owner successor settlement, multi-obligation partial
  settlement, and single-kind dispositions (`Reach_*` roster).
- No production counterexample is established by any row; all ten remain
  model-level omissions corrected in the formal contract only. W3 must project
  actual production-seam states into this corrected model.

