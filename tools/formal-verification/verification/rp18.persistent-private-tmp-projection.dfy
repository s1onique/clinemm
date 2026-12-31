// ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01
//
// Formal model + proof of the PURE persistent fixed-root authority projection.
//
// PROVED (this file): the projection is exactly existing validated temporary
// roots UNION the singleton fixed canonical root, and ONLY when an explicit
// well-formed true grant is present on macOS AND the resolved canonical
// identity equals the fixed root. Otherwise the roots are unchanged. The
// persistent flag is time-independent and the timed-lease expiry predicate
// (including its exact boundary) is conserved. No other root is introduced.
//
// NOT PROVED HERE (premises owned by production / the OS):
//   * filesystem resolution of "/private/tmp" (production witness P04),
//   * single durable-file read per occurrence (production witness P07),
//   * downstream policy hardening: hard deny / Seatbelt / sensitive-file /
//     write / network / SSH (existing policy composition — witness P05).
//
// No `assume`, no `axiom`, no unchecked shortcut.

module PersistentPrivateTmpProjection {

  // The SINGLE fixed canonical macOS root (mirrors PRIVATE_TMP_FIXED_CANONICAL_ROOT).
  const FIXED: string := "/private/tmp"

  // Raw persisted flag categories. ONLY VLiteralTrue is a well-formed true
  // grant. This mirrors the strict JS decoder
  // isPersistentPrivateTmpGrantEnabled(raw) := raw === true.
  datatype RawValue = VLiteralTrue | VLiteralFalse | VAbsent | VMalformed

  predicate IsWellFormedTrueGrant(v: RawValue)
    { v == VLiteralTrue }

  predicate IsValidFixedRootIdentity(resolved: string)
    { resolved == FIXED }

  predicate IsMacOS(platform: string)
    { platform == "darwin" }

  // The PURE authority projection under test (mirrors
  // projectPersistentPrivateTmpCanonicalRoots).
  function Project(
    base: set<string>,
    rawFlag: RawValue,
    platform: string,
    resolvedFixedRoot: string
  ): set<string>
  {
    if IsWellFormedTrueGrant(rawFlag)
       && IsMacOS(platform)
       && IsValidFixedRootIdentity(resolvedFixedRoot)
    then base + {FIXED}
    else base
  }

  // --- Core projection lemmas -------------------------------------------------

  // When the grant conditions are NOT all satisfied, the roots are unchanged.
  lemma Project_Unchanged_When_NotGranted(
    base: set<string>, rawFlag: RawValue, platform: string, resolvedFixedRoot: string
  )
    requires !(IsWellFormedTrueGrant(rawFlag)
               && IsMacOS(platform)
               && IsValidFixedRootIdentity(resolvedFixedRoot))
    ensures Project(base, rawFlag, platform, resolvedFixedRoot) == base
  { }

  // Explicit well-formed true grant + macOS + matching canonical identity
  // yields EXACTLY base UNION {FIXED}.
  lemma Project_Union_When_Granted(
    base: set<string>, rawFlag: RawValue, platform: string, resolvedFixedRoot: string
  )
    requires IsWellFormedTrueGrant(rawFlag)
    requires IsMacOS(platform)
    requires IsValidFixedRootIdentity(resolvedFixedRoot)
    ensures Project(base, rawFlag, platform, resolvedFixedRoot) == base + {FIXED}
  { }

  // No OTHER root is ever introduced.
  lemma Project_Introduces_No_Other_Root(
    base: set<string>, rawFlag: RawValue, platform: string, resolvedFixedRoot: string
  )
    ensures Project(base, rawFlag, platform, resolvedFixedRoot) <= base + {FIXED}
  { }

  // The projection never removes an already-validated root.
  lemma Project_Preserves_Base(
    base: set<string>, rawFlag: RawValue, platform: string, resolvedFixedRoot: string
  )
    ensures base <= Project(base, rawFlag, platform, resolvedFixedRoot)
  { }

  // Absent / malformed / literal-false grants ADD NOTHING: the roots are
  // exactly the already-validated temporary roots (unchanged). Note the fixed
  // root may already be present in `base` via an independent timed lease — the
  // claim is that this feature introduces nothing new, not that the fixed root
  // can never appear.
  lemma NoGrant_NoFixedRoot(
    base: set<string>, rawFlag: RawValue, platform: string, resolvedFixedRoot: string
  )
    requires rawFlag != VLiteralTrue
    ensures Project(base, rawFlag, platform, resolvedFixedRoot) == base
  { }

  // Non-macOS never adds the fixed root, even with an explicit true.
  lemma NonMacOS_NoFixedRoot(
    base: set<string>, rawFlag: RawValue, platform: string, resolvedFixedRoot: string
  )
    requires !IsMacOS(platform)
    ensures Project(base, rawFlag, platform, resolvedFixedRoot) == base
  { }

  // Mismatched / failed canonical identity never adds the fixed root.
  lemma MismatchedIdentity_NoFixedRoot(
    base: set<string>, rawFlag: RawValue, platform: string, resolvedFixedRoot: string
  )
    requires !IsValidFixedRootIdentity(resolvedFixedRoot)
    ensures Project(base, rawFlag, platform, resolvedFixedRoot) == base
  { }

  // --- Time-independence of the persistent flag ------------------------------

  // ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C1 (W3a) — RETIRED.
  //
  // The predecessor's `Persistent_Flag_Is_Time_Independent` asserted
  // `Project(...) == Project(...)` and `TempLease_Predicate_Conserved_By_Projection`
  // asserted `TempEntryActive(...) <==> TempEntryActive(...)`. Both are
  // REFLEXIVE expressions: they are true for ANY function and therefore proved
  // nothing about the transition being conserved. They are REMOVED (not kept
  // as decoration) and replaced by the F02 obligations below, which relate
  // DISTINCT terms across two arbitrary clock readings.

  // The persistent fixed root does NOT expire with time (contrast with the
  // timed lease below) — kept: this is a genuine membership claim about a
  // projection whose premises are the grant conditions.
  lemma Persistent_FixedRoot_DoesNotExpire(
    base: set<string>, rawFlag: RawValue, platform: string, resolvedFixedRoot: string,
    t1: nat, t2: nat
  )
    requires IsWellFormedTrueGrant(rawFlag) && IsMacOS(platform)
    requires IsValidFixedRootIdentity(resolvedFixedRoot)
    ensures FIXED in Project(base, rawFlag, platform, resolvedFixedRoot)
  { }

  // --- Conservation of the timed-lease expiry predicate ----------------------

  // Mirrors filterActiveTemporaryExternalPathEntries: an entry is ACTIVE iff
  // now < expiry (now >= expiry drops; exact boundary drops) AND
  // expiry <= now + 24h (the 24h hard ceiling).
  const HOUR_MS: int := 3600000
  const MAX_HOURS: int := 24

  predicate TempEntryActive(expiry: int, now: int)
    { now < expiry && expiry <= now + MAX_HOURS * HOUR_MS }

  // Exact-boundary conservation: at now == expiry the entry is INACTIVE; one
  // millisecond earlier it is ACTIVE.
  lemma TempLease_ExactBoundary(expiry: int)
    ensures !TempEntryActive(expiry, expiry)
    ensures TempEntryActive(expiry, expiry - 1)
  { }

  // The 24h ceiling is conserved: an expiry beyond now + 24h is INACTIVE.
  lemma TempLease_Ceiling(expiry: int, now: int)
    requires expiry > now + MAX_HOURS * HOUR_MS
    ensures !TempEntryActive(expiry, now)
  { }

  // --- Combined contract (what production witnesses P01..P07 exercise) -------

  lemma Projection_Exact_Contract(
    base: set<string>, rawFlag: RawValue, platform: string, resolvedFixedRoot: string
  )
    ensures Project(base, rawFlag, platform, resolvedFixedRoot)
         == (if IsWellFormedTrueGrant(rawFlag)
                && IsMacOS(platform)
                && IsValidFixedRootIdentity(resolvedFixedRoot)
             then base + {FIXED} else base)
    ensures Project(base, rawFlag, platform, resolvedFixedRoot) <= base + {FIXED}
    ensures base <= Project(base, rawFlag, platform, resolvedFixedRoot)
  { }

  // ===========================================================================
  // ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C1 (W3a)
  //
  // F02 — LEASE/TIME CONSERVATION (REAL transition conservation)
  //
  // The predecessor's `Persistent_Flag_Is_Time_Independent` and
  // `TempLease_Predicate_Conserved_By_Projection` proved `X == X` and
  // `P <==> P` — reflexive expressions, not conservation. They are REPLACED
  // here by obligations over two ARBITRARY clock readings t1 <= t2, the actual
  // lease filter, and DISTINCT before/after projection terms. We deliberately
  // do NOT assert global root-set equality across advancing time (timed leases
  // CAN expire); we assert the singleton's persistence and the exact expiry
  // boundaries of the TIMED contribution.
  // ===========================================================================

  datatype Lease = Lease(path: string, expiry: int)

  // The incumbent production filter (`filterActiveTemporaryExternalPathEntries`)
  // applied to the modelled lease set at a clock reading.
  function TimedRootsAt(leases: seq<Lease>, now: int): set<string>
  {
    set l: Lease | l in leases && TempEntryActive(l.expiry, now) :: l.path
  }

  // The full production root set at a clock reading: the timed contribution
  // filtered at `now`, then the pure persistent projection.
  function RootsAt(
    leases: seq<Lease>, rawFlag: RawValue, platform: string, resolved: string, now: int
  ): set<string>
  {
    Project(TimedRootsAt(leases, now), rawFlag, platform, resolved)
  }

  // Distinct before/after terms at two arbitrary readings t1 <= t2: the
  // persistent singleton survives the clock advance even though the timed
  // contribution may shrink.
  lemma F02_Persistent_Singleton_Persists_Across_Clock_Advance(
    leases: seq<Lease>, rawFlag: RawValue, platform: string, resolved: string,
    t1: int, t2: int
  )
    requires t1 <= t2
    requires IsWellFormedTrueGrant(rawFlag)
    requires IsMacOS(platform)
    requires IsValidFixedRootIdentity(resolved)
    ensures FIXED in RootsAt(leases, rawFlag, platform, resolved, t1)
    ensures FIXED in RootsAt(leases, rawFlag, platform, resolved, t2)
    ensures RootsAt(leases, rawFlag, platform, resolved, t1)
         == TimedRootsAt(leases, t1) + {FIXED}
    ensures RootsAt(leases, rawFlag, platform, resolved, t2)
         == TimedRootsAt(leases, t2) + {FIXED}
  { }

  // The timed contribution is elapsed-time MONOTONE SHRINKING: a lease active
  // at the later reading was active at the earlier one — stated on the ACTUAL
  // filter predicate, then lifted to the contribution sets.
  //
  // NON-VACUITY / HONESTY (found by Dafny, not assumed): the shrinking is NOT
  // unconditional. `TempEntryActive` conjoins an expiry bound WITH the 24h
  // ceiling, so a lease that becomes valid within the ceiling only LATER (e.g.
  // expiry > t1 + 24h while expiry <= t2 + 24h) is inactive at t1. The
  // obligation therefore carries the explicit ceiling premise at the earlier
  // reading. Without it the claim is FALSE and the verifier rejects it.
  lemma F02_Timed_Contribution_Shrinks(
    leases: seq<Lease>, t1: int, t2: int
  )
    requires t1 <= t2
    requires forall l: Lease | l in leases && TempEntryActive(l.expiry, t2)
               :: l.expiry <= t1 + MAX_HOURS * HOUR_MS
    ensures forall l: Lease | l in leases && TempEntryActive(l.expiry, t2)
              :: TempEntryActive(l.expiry, t1)
    ensures TimedRootsAt(leases, t2) <= TimedRootsAt(leases, t1)
  {
    forall l: Lease | l in leases && TempEntryActive(l.expiry, t2)
      ensures TempEntryActive(l.expiry, t1)
      ensures l.path in TimedRootsAt(leases, t1)
    { }
  }

  // EXACT-BOUNDARY: at now == expiry the timed contribution DROPS the entry;
  // one millisecond earlier it ADMITS it. Stated on the filter predicate AND on
  // the contribution set (for a uniquely-pathed lease, so the set membership is
  // decided by THIS lease's expiry and not by a sibling with the same path).
  lemma F02_Timed_Drops_At_Expiry(leases: seq<Lease>, now: int, l: Lease)
    requires l in leases
    requires l.expiry == now
    requires forall m: Lease | m in leases && m.path == l.path :: m == l
    ensures !TempEntryActive(l.expiry, now)
    ensures TempEntryActive(l.expiry, now - 1)
    ensures l.path !in TimedRootsAt(leases, now)
    ensures l.path in TimedRootsAt(leases, now - 1)
  { }

  // BEYOND CEILING: a lease whose expiry exceeds now + 24h is DROPPED even
  // though it is in the future (the runtime defense-in-depth backstop).
  lemma F02_Timed_Drops_Beyond_Ceiling(leases: seq<Lease>, now: int, l: Lease)
    requires l in leases
    requires l.expiry > now + MAX_HOURS * HOUR_MS
    requires forall m: Lease | m in leases && m.path == l.path :: m == l
    ensures !TempEntryActive(l.expiry, now)
    ensures l.path !in TimedRootsAt(leases, now)
  { }

  // The persistent projection does NOT change the timed contribution at all
  // (distinct terms: the filtered set vs the projected set).
  lemma F02_Projection_Conserves_Timed_Contribution(
    leases: seq<Lease>, rawFlag: RawValue, platform: string, resolved: string, now: int
  )
    ensures TimedRootsAt(leases, now) <= RootsAt(leases, rawFlag, platform, resolved, now)
  { }

  // ===========================================================================
  // ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C1 (W3a)
  //
  // F03 — COMMITTED PATCH CONSERVATION
  //
  // PROOF ABSTRACTION of the REPAIRED shared publication operation
  // (`ClineFileStorage.setBatch`): under the bounded cross-process lock the
  // writer re-reads the AUTHORITATIVE document and applies ONLY its intended
  // patch keys. This is NOT a new production state machine — it is the
  // abstraction of the ONE repaired operation plus the incumbent overwrite it
  // replaces.
  //
  // PREMISES (owned by production, not proved here):
  //   * SUPPORTED WRITERS: every active writer is upgraded and publishes
  //     through this protocol. An unmodified older binary that still writes a
  //     whole cached document is an explicit UNSUPPORTED mixed-writer premise —
  //     see the C1 mixed-version note. Nothing here claims compatibility with it.
  //   * LINEARIZATION: the bounded lock (O_CREAT|O_EXCL sibling file) admits at
  //     most one writer into the read-modify-publish critical section, so the
  //     committed order is the lock acquisition order.
  // ===========================================================================

  datatype DocValue = DTrue | DFalse | DOther(value: string)

  type Document = map<string, DocValue>

  const FLAG_KEY: string := "clinemmAlwaysAllowPrivateTmpR0"

  // The THREE-WAY flag category of a committed document: literal true, literal
  // false, or ABSENT — the absent case is never conflated with false.
  function FlagOf(d: Document): RawValue
  {
    if FLAG_KEY in d then
      (match d[FLAG_KEY]
       case DTrue => VLiteralTrue
       case DFalse => VLiteralFalse
       case DOther(_) => VMalformed)
    else VAbsent
  }

  type Patch = map<string, DocValue>

  // The REPAIRED publication: authoritative document + ONLY the patch keys.
  function PublishRepaired(authoritative: Document, patch: Patch): Document
  {
    authoritative + patch
  }

  // The INCUMBENT (defective) publication: the writer's STALE cached document
  // overwrites the whole file.
  function PublishIncumbent(staleLocalDoc: Document): Document
  {
    staleLocalDoc
  }

  // F03.1 — a patch that does NOT mention the flag preserves the authoritative
  // flag exactly, in all three categories.
  lemma F03_Repaired_Preserves_Authoritative_Flag(
    authoritative: Document, patch: Patch
  )
    requires FLAG_KEY !in patch
    ensures FlagOf(PublishRepaired(authoritative, patch)) == FlagOf(authoritative)
    ensures PublishRepaired(authoritative, patch).Keys == authoritative.Keys + patch.Keys
  { }

  // F03.2 — every unrelated key the patch did not mention survives unchanged.
  lemma F03_Repaired_Preserves_Unrelated_Key(
    authoritative: Document, patch: Patch, k: string
  )
    requires FLAG_KEY !in patch
    requires k !in patch
    requires k != FLAG_KEY
    requires k in authoritative
    ensures k in PublishRepaired(authoritative, patch)
    ensures PublishRepaired(authoritative, patch)[k] == authoritative[k]
  { }

  // F03.3 — COUNTEREXAMPLE to the incumbent cached-document overwrite: a stale
  // writer holding an explicit `true` RE-PUBLISHES a revoked grant, while the
  // repaired publication preserves the revocation. This is the formal witness
  // for M01 (restore cached whole-document overwrite) and E01.
  lemma F03_Incumbent_CachedOverwrite_Resurrects(
    authoritative: Document, staleLocalDoc: Document, patch: Patch
  )
    requires FLAG_KEY !in patch
    requires FlagOf(authoritative) == VLiteralFalse || FlagOf(authoritative) == VAbsent
    requires FlagOf(staleLocalDoc) == VLiteralTrue
    ensures FlagOf(PublishIncumbent(staleLocalDoc)) == VLiteralTrue
    ensures FlagOf(PublishRepaired(authoritative, patch)) != VLiteralTrue
  { }

  // F03.4 — the SEQUENCE obligation (not a single step): for a sequence of
  // admitted transactions, after the committed authority is false/absent and
  // until the next EXPLICIT committed true, unrelated patches cannot restore
  // granted authority.
  datatype Tx = UnrelatedPatch(patch: Patch) | ExplicitFlag(value: DocValue)

  function ApplyTx(authoritative: Document, tx: Tx): Document
  {
    match tx
    case UnrelatedPatch(patch) => authoritative + patch
    case ExplicitFlag(value) => authoritative[FLAG_KEY := value]
  }

  function RunTx(authoritative: Document, txs: seq<Tx>): Document
    decreases |txs|
  {
    if |txs| == 0 then authoritative
    else RunTx(ApplyTx(authoritative, txs[0]), txs[1..])
  }

  lemma F03_UnrelatedSequence_CannotRestoreGrant(authoritative: Document, txs: seq<Tx>)
    requires FlagOf(authoritative) != VLiteralTrue
    requires forall i :: 0 <= i < |txs| ==> txs[i].UnrelatedPatch? && FLAG_KEY !in txs[i].patch
    ensures FlagOf(RunTx(authoritative, txs)) != VLiteralTrue
    decreases |txs|
  {
    if |txs| != 0 {
      F03_UnrelatedSequence_CannotRestoreGrant(ApplyTx(authoritative, txs[0]), txs[1..]);
    }
  }

  // F03.5 — after a committed EXPLICIT false, the grant is genuinely gone; the
  // next explicit committed true is the ONLY way back.
  lemma F03_ExplicitFalse_Revokes_And_ExplicitTrue_Regrants(authoritative: Document)
    ensures FlagOf(authoritative[FLAG_KEY := DFalse]) == VLiteralFalse
    ensures FlagOf(authoritative[FLAG_KEY := DTrue]) == VLiteralTrue
  { }

  // ===========================================================================
  // ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C1 (W3a)
  //
  // F04 — ACKNOWLEDGEMENT / FAILURE
  //
  // PROOF ABSTRACTION of the repaired acknowledgement contract: the settings
  // ingress acknowledges ONLY a successful durable publication; a publication
  // failure leaves the COMMITTED authority unchanged (so a failed enable is
  // never a grant, and a failed disable never claims the old grant revoked),
  // and the confirmed projection is derived from the COMMITTED value, never
  // from the uncommitted intent.
  //
  // PREMISES: durability is the committed backing-file state (no OS
  // crash/power-loss claim); a competing writer's commit is never rolled back
  // by our reconciliation (the reconciler only writes its own cache).
  // ===========================================================================

  datatype Outcome = AckCommitted(committed: Document) | AckFailed(prior: Document)

  // The confirmed projection: derived ONLY from the committed document.
  function ConfirmedFlag(outcome: Outcome): RawValue
  {
    match outcome
    case AckCommitted(committed) => FlagOf(committed)
    case AckFailed(prior) => FlagOf(prior)
  }

  // F04.1 — a FAILED publication cannot grant authority.
  lemma F04_FailedEnable_Is_Not_A_Grant(authoritative: Document, desired: DocValue)
    requires FlagOf(authoritative) != VLiteralTrue
    ensures ConfirmedFlag(AckFailed(authoritative)) != VLiteralTrue
    ensures ConfirmedFlag(AckFailed(authoritative)) == FlagOf(authoritative)
  { }

  // F04.2 — a FAILED disable never claims revocation: honestly still true.
  lemma F04_FailedDisable_Does_Not_Claim_Revocation(authoritative: Document, desired: DocValue)
    requires FlagOf(authoritative) == VLiteralTrue
    ensures ConfirmedFlag(AckFailed(authoritative)) == VLiteralTrue
  { }

  // F04.3 — the confirmed projection NEVER substitutes uncommitted intent.
  lemma F04_Confirmed_Never_Substitutes_Intent(
    authoritative: Document, desired: DocValue
  )
    requires desired == DTrue
    requires FlagOf(authoritative) != VLiteralTrue
    ensures ConfirmedFlag(AckFailed(authoritative)) == FlagOf(authoritative)
    ensures ConfirmedFlag(AckFailed(authoritative)) != VLiteralTrue
  { }

  // F04.4 — a FAILED publication leaves the COMMITTED document unchanged, so a
  // competing writer's commit is never rolled back by our failed intent.
  lemma F04_Failure_Leaves_Committed_Authority_Unchanged(
    authoritative: Document, desired: DocValue
  )
    ensures AckFailed(authoritative).prior == authoritative
    ensures FlagOf(AckFailed(authoritative).prior) == FlagOf(authoritative)
  { }

  // F04.5 — a committed enable/disable IS the acknowledged outcome.
  lemma F04_Committed_Is_Acknowledged_As_Committed(
    authoritative: Document, desired: DocValue
  )
    ensures ConfirmedFlag(AckCommitted(authoritative[FLAG_KEY := desired]))
         == FlagOf(authoritative[FLAG_KEY := desired])
  { }

  // F04.6 — NO HIDDEN REPLAY: the pending set no longer carries the failed
  // intent, so a later unrelated flush cannot replay it.
  function PendingAfterFailure(pending: set<string>, failedKeys: set<string>): set<string>
  {
    pending - failedKeys
  }

  lemma F04_Failed_Intent_Is_Not_Replayed(pending: set<string>, failedKeys: set<string>)
    requires FLAG_KEY in failedKeys
    ensures FLAG_KEY !in PendingAfterFailure(pending, failedKeys)
  { }

  // ===========================================================================
  // ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C1 (W3a)
  //
  // F05 — SNAPSHOT COMPOSITION
  //
  // One occurrence captures the durable root set ONCE and that SAME snapshot
  // feeds BOTH the evidence and the admission decision across the async
  // evaluation boundary; the NEXT occurrence reads the latest committed state.
  //
  // NOT PROVED HERE (production/OS premises): the single backing-file read per
  // occurrence (witness E12), the canonical identity resolution and the
  // filesystem race between resolution and use.
  // ===========================================================================

  datatype Occurrence = Occurrence(capturedRoots: set<string>)

  function EvidenceRoots(o: Occurrence): set<string> { o.capturedRoots }

  function DecisionRoots(o: Occurrence): set<string> { o.capturedRoots }

  // F05.1 — within ONE occurrence the evidence roots and the decision roots are
  // the SAME set: a durable change landing during the async boundary cannot make
  // them disagree, and there is no mid-occurrence re-read.
  lemma F05_SameOccurrence_IdenticalRoots(o: Occurrence)
    ensures EvidenceRoots(o) == DecisionRoots(o)
  { }

  // F05.2 — the NEXT occurrence observes a durable disable committed between
  // occurrences: two DISTINCT projection terms (not a reflexive claim).
  //
  // HONEST PREMISE (found by Dafny): a TIMED lease may independently grant the
  // same path, so "the fixed root is absent" after a disable holds only when no
  // independent timed lease contributes it. That is exactly the production
  // contract (the persistent grant and the timed list are independent).
  lemma F05_NextOccurrence_Sees_Disable(
    leases: seq<Lease>, platform: string, resolved: string, now: int
  )
    requires IsMacOS(platform)
    requires IsValidFixedRootIdentity(resolved)
    requires FIXED !in TimedRootsAt(leases, now)
    ensures FIXED in RootsAt(leases, VLiteralTrue, platform, resolved, now)
    ensures FIXED !in RootsAt(leases, VLiteralFalse, platform, resolved, now)
    ensures FIXED !in RootsAt(leases, VAbsent, platform, resolved, now)
  { }

  // F05.3 — no authority is resurrected by an unrelated later operation: the
  // occurrence after an unrelated patch (flag untouched) still denies.
  lemma F05_UnrelatedPatch_DoesNot_Resurrect(
    authoritative: Document, patch: Patch, leases: seq<Lease>,
    platform: string, resolved: string, now: int
  )
    requires FLAG_KEY !in patch
    requires FlagOf(authoritative) != VLiteralTrue
    requires IsMacOS(platform)
    requires IsValidFixedRootIdentity(resolved)
    requires FIXED !in TimedRootsAt(leases, now)
    ensures FIXED !in RootsAt(leases, FlagOf(PublishRepaired(authoritative, patch)),
                              platform, resolved, now)
  { }
}
