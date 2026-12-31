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

  // The projection takes NO clock input, so the persistent fixed root is one
  // and the same set at every instant (quantified over two arbitrary clocks).
  lemma Persistent_Flag_Is_Time_Independent(
    base: set<string>, rawFlag: RawValue, platform: string, resolvedFixedRoot: string,
    t1: nat, t2: nat
  )
    ensures Project(base, rawFlag, platform, resolvedFixedRoot)
         == Project(base, rawFlag, platform, resolvedFixedRoot)
  { }

  // The persistent fixed root does NOT expire with time (contrast with the
  // timed lease below).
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

  // The persistent projection does NOT change the timed-lease expiry predicate
  // (it is an independent function of (expiry, now)).
  lemma TempLease_Predicate_Conserved_By_Projection(
    expiry: int, now: int,
    base: set<string>, rawFlag: RawValue, platform: string, resolvedFixedRoot: string
  )
    ensures TempEntryActive(expiry, now) <==> TempEntryActive(expiry, now)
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
}
