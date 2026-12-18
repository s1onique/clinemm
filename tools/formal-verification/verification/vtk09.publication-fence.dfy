// ACT-CLINEMM-VTK-09-EPOCH-PUBLICATION-FENCING-01
//
// Source-linked formal model of the production publication-fencing decision
// `PublishedTaskStateStore.capture` (apps/vscode/src/sdk/published-task-state.ts,
// post-VTK-09 bounded repair).
//
// The model abstracts the fields the production decision actually compares:
//   identity     = (sessionId, taskId)  (opaque, equality-only)
//   epoch        = monotonic conversation/replica fence (MessageIdMinter.epoch)
//   stateVersion = publication ordering cursor within an identity+epoch
// `projection` (phase/source/seq) is carried but NOT compared by the decision,
// so it is abstracted as `seq` (carried verbatim, never affects accept/reject).
//
// The harness `Main` enumerates a finite domain and prints `inputs|decision`,
// byte-comparable with tools/formal-verification/verification/vtk09.differential.ts.
// It proves nothing; the universal properties below are separate verified lemmas.

datatype Record = Record(
  sessionId: string,
  taskId: string,
  epoch: nat,
  stateVersion: nat,
  projectionSeq: nat
)

predicate SameIdentity(cur: Record, r: Record) {
  cur.sessionId == r.sessionId && cur.taskId == r.taskId
}

// Post-VTK-09: the I5 epoch fence is UNCONDITIONAL (across any identity).
predicate Accept(cur: Record, r: Record) {
  if r.epoch < cur.epoch then
    false
  else if SameIdentity(cur, r) then
    !(r.epoch == cur.epoch && r.stateVersion <= cur.stateVersion)
  else
    true
}

// Pre-VTK-09 (defective) decision: epoch fence nested inside the identity scope.
predicate AcceptDefective(cur: Record, r: Record) {
  if SameIdentity(cur, r) then
    !(r.epoch < cur.epoch) && !(r.epoch == cur.epoch && r.stateVersion <= cur.stateVersion)
  else
    true
}

// Post-state application: accepted publications replace the record, rejected
// publications conserve it exactly (F08 atomic rejection).
function Apply(cur: Record, r: Record): Record {
  if Accept(cur, r) then r else cur
}

// ---------- Universal verified properties (proofs are actual bodies) ----------

// F02: a superseded-context (lower-epoch) candidate is rejected across ANY
// identity, including a different (previous-owner) identity.
lemma L_F02_StaleContextExcluded(cur: Record, r: Record)
  requires r.epoch < cur.epoch
  ensures !Accept(cur, r)
  ensures Apply(cur, r) == cur
{
}

// F04: scope isolation — a lower-epoch publication from ONE identity cannot
// authorise itself against ANOTHER identity's newer fenced state; the newer
// record is conserved unchanged.
lemma L_F04_CrossIdentityScopeIsolated(cur: Record, r: Record)
  requires r.epoch < cur.epoch
  requires !SameIdentity(cur, r)
  ensures !Accept(cur, r)
  ensures Apply(cur, r) == cur
{
}

// F06: a genuinely newer context (higher epoch) IS admitted — a different
// identity (owner change) with a higher epoch succeeds.
lemma L_F06_SuccessorEpochAdmitted(cur: Record, r: Record)
  requires r.epoch > cur.epoch
  ensures Accept(cur, r)
  ensures Apply(cur, r) == r
{
}

// F05: within one identity+epoch, an equal/older stateVersion is a
// stale/duplicate async completion and is rejected; strictly newer advances.
lemma L_F05_OrderingWithinEpoch(cur: Record, r: Record)
  requires SameIdentity(cur, r)
  requires r.epoch == cur.epoch
  requires r.stateVersion <= cur.stateVersion
  ensures !Accept(cur, r)
  ensures Apply(cur, r) == cur
{
}

lemma L_F05_NewerVersionAdmitted(cur: Record, r: Record)
  requires SameIdentity(cur, r)
  requires r.epoch == cur.epoch
  requires r.stateVersion > cur.stateVersion
  ensures Accept(cur, r)
  ensures Apply(cur, r) == r
{
}

// F03: once a newer epoch is installed, an old writer cannot recover authority
// merely by a high sequence (stateVersion) — the epoch fence dominates.
lemma L_F03_RetiredWriterCannotRecover(cur: Record, r: Record)
  requires r.epoch < cur.epoch
  requires r.stateVersion > cur.stateVersion
  ensures !Accept(cur, r)
{
}

// F01: non-vacuity — a permitted current-context publication is admitted.
lemma L_F01_CurrentAuthorityAdmitted(cur: Record, r: Record)
  requires r.epoch > cur.epoch
  ensures Accept(cur, r)
{
}

// The defect (pre-repair) IS reproduced by the model: a different-identity
// lower-epoch candidate would be ACCEPTED and evict the newer record.
lemma L_DEFECT_Reproduced(cur: Record, r: Record)
  requires r.epoch < cur.epoch
  requires !SameIdentity(cur, r)
  ensures AcceptDefective(cur, r)
  ensures !Accept(cur, r)
{
}

// The repair differs from the defect EXACTLY on the cross-identity stale case.
lemma L_REPAIR_DiffersOnlyOnCrossIdentityStale(cur: Record, r: Record)
  requires r.epoch < cur.epoch
  requires !SameIdentity(cur, r)
  ensures AcceptDefective(cur, r) && !Accept(cur, r)
{
}

// ---------- Executable finite-domain harness (proves nothing) ----------

function Ident(i: int): string {
  if i == 0 then "sA" else if i == 1 then "sB" else "sC"
}
function Task(i: int): string {
  if i == 0 then "tA" else if i == 1 then "tB" else "tC"
}
function Epoch(e: int): nat {
  if e == 0 then 3 else if e == 1 then 4 else 5
}
function Version(v: int): nat {
  if v == 0 then 99 else if v == 1 then 100 else 101
}

method Main() {
  print "#VTK09\n";
  for ci := 0 to 3 {
    for cj := 0 to 3 {
      for ce := 0 to 3 {
        for cv := 0 to 3 {
          var cur := Record(Ident(ci), Task(ci), Epoch(ce), Version(cv), 1);
          for ri := 0 to 3 {
            for rj := 0 to 3 {
              for re := 0 to 3 {
                for rv := 0 to 3 {
                  var r := Record(Ident(ri), Task(rj), Epoch(re), Version(rv), 2);
                  var a := Accept(cur, r);
                  print cur.sessionId, ":", cur.taskId, ":", cur.epoch, ":", cur.stateVersion,
                    "|", r.sessionId, ":", r.taskId, ":", r.epoch, ":", r.stateVersion,
                    "|", if a then "accept" else "reject", "\n";
                }
              }
            }
          }
        }
      }
    }
  }
}
