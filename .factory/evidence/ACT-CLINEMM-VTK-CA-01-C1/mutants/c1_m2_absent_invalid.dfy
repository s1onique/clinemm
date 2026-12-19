// ACT-CLINEMM-VTK-CA-01 (VTK-CA-01) — Cache and Token Accounting Formal
// Qualification.
//
// Source-linked formal model of the CANONICAL LOGICAL-PROMPT NORMALIZATION
// decision in `apps/vscode/src/shared/getApiMetrics.ts::
// getLastApiReqContextInputObservation`, the consumer that projects the
// provider-reported context occupancy for the TaskHeader ("Prv" badge).
//
// THE DEFECT THIS SUBJECT QUALIFIES
// ---------------------------------
// The OpenAI-compatible INCLUSIVE profile reports `prompt_tokens` as the FULL
// input (the cache read is a COMPONENT of it). The producer
// (`message-translator.ts::normalizeUsageEvent`) publishes `totalInputTokens`
// as the provider's inclusive total, while the legacy disjoint `tokensIn` is a
// FABRICATED zero whenever the cache-write counter is unreported. The
// pre-repair consumer ignored `totalInputTokens` and summed the disjoint
// buckets (`0 + 6965 + 0 = 6965` => "7.0k Prv"). The repair makes the inclusive
// total AUTHORITATIVE and never adds the cache read on top of it.
//
// DOMAIN ABSTRACTION
// ------------------
//   Optional     = Absent | Present(int)   (a counter that may be unreported)
//   Normalized   = Exact(int) | Unknown | Invalid
//   MAX_SAFE     = 2^53 - 1 (the JS safe-integer ceiling; runtime domain)
//   ValidTokenCount(v) = 0 <= v <= MAX_SAFE
//
// EXTERNAL SEMANTIC ASSUMPTIONS (production witnesses listed in the evidence)
// -------------------------------------------------------------------------
//   A1. AI SDK `@ai-sdk/openai-compatible` reports `usage.prompt_tokens` as the
//       INCLUSIVE input total and carries `cached_tokens` as a subset.
//   A2. The producer `normalizeUsageEvent` (CE-01-C02) copies the provider's
//       inclusive total verbatim into `totalInputTokens` and leaves `tokensIn`
//       fabricated-zero when `cacheWrites` is unreported.
//   A3. The runtime numeric domain is the JS double; the safe-integer range is
//       the exact-integer domain modelled here.
// These assumptions are NOT proved here; they are external premises with
// production witnesses recorded in the VTK-CA-01 evidence bundle.

datatype Optional = Absent | Present(value: int)

datatype Normalized =
  | Exact(value: int)
  | Unknown
  | Invalid

const MAX_SAFE: int := 9007199254740991

predicate ValidTokenCount(v: int) {
  v >= 0 && v <= MAX_SAFE
}

// ---------------------------------------------------------------------------
// INCLUSIVE profile (OpenAI-family): the provider total is authoritative.
// Optional cache detail (read / write) NEVER alters the logical prompt.
// ---------------------------------------------------------------------------
function NormalizeInclusive(total: Optional, cacheRead: Optional, cacheWrite: Optional): Normalized {
  match total
  case Absent => Unknown
  case Present(v) => if ValidTokenCount(v) then Exact(v) else Invalid
}

// P01 — INCLUSIVE PRESERVATION: a valid inclusive total IS the logical prompt,
// regardless of any permissible cache breakdown.
lemma P01_InclusivePreservation(t: int, r: Optional, w: Optional)
  requires ValidTokenCount(t)
  ensures NormalizeInclusive(Present(t), r, w) == Exact(t)
{}

// P03 — CACHE INDEPENDENCE: for the same valid inclusive total, every valid
// cache read/write detail leaves the logical prompt UNCHANGED.
lemma P03_CacheIndependence(t: int, r1: Optional, w1: Optional, r2: Optional, w2: Optional)
  requires ValidTokenCount(t)
  ensures NormalizeInclusive(Present(t), r1, w1) == NormalizeInclusive(Present(t), r2, w2)
  ensures NormalizeInclusive(Present(t), r1, w1) == Exact(t)
{}

// P05 — UNKNOWN / INVALID PRESERVATION (inclusive path).
// An ABSENT required total is UNKNOWN, never exact zero.
lemma P05_AbsentTotalIsUnknown(r: Optional, w: Optional)
  ensures NormalizeInclusive(Absent, r, w) == Unknown
  ensures NormalizeInclusive(Absent, r, w) != Exact(0)
{}

// A malformed total (negative, or beyond the safe-integer domain) is INVALID,
// never promoted to an exact occupancy (no optimistic context headroom).
lemma P05_InvalidTotalIsInvalid(v: int, r: Optional, w: Optional)
  requires !ValidTokenCount(v)
  ensures NormalizeInclusive(Present(v), r, w) == Invalid
{}

// ---------------------------------------------------------------------------
// DISJOINT profile (Anthropic Messages): mutually exclusive buckets; the
// logical prompt is the sum of the UNIQUE buckets, each counted exactly once.
// ---------------------------------------------------------------------------
function NormalizeDisjoint(uncached: Optional, read: Optional, write: Optional): Normalized {
  match (uncached, read, write)
  case (Present(u), Present(r), Present(w)) =>
    if ValidTokenCount(u) && ValidTokenCount(r) && ValidTokenCount(w) && ValidTokenCount(u + r + w)
    then Exact(u + r + w)
    else Invalid
  case _ => Unknown
}

// P02 — DISJOINT CONSERVATION: a complete valid disjoint partition normalizes to
// exactly the sum of its unique buckets (no double counting).
lemma P02_DisjointConservation(u: int, r: int, w: int)
  requires ValidTokenCount(u) && ValidTokenCount(r) && ValidTokenCount(w)
  requires ValidTokenCount(u + r + w)
  ensures NormalizeDisjoint(Present(u), Present(r), Present(w)) == Exact(u + r + w)
{}

// P05 — a missing required disjoint bucket is UNKNOWN, not a fabricated zero.
lemma P05_MissingBucketIsUnknown(r: Optional, w: Optional)
  ensures NormalizeDisjoint(Absent, r, w) == Unknown
  ensures NormalizeDisjoint(Absent, r, w) != Exact(0)
{}

// P04 — PROVIDER EQUIVALENCE: an equivalent complete inclusive representation
// (total = u + r + w) and disjoint representation produce the SAME logical
// total. Only the logical total is asserted equivalent — not billing or
// read/write semantics (those are profile-specific).
lemma P04_ProviderEquivalence(u: int, r: int, w: int)
  requires ValidTokenCount(u) && ValidTokenCount(r) && ValidTokenCount(w)
  requires ValidTokenCount(u + r + w)
  ensures NormalizeDisjoint(Present(u), Present(r), Present(w))
        == NormalizeInclusive(Present(u + r + w), Present(r), Present(w))
  ensures NormalizeDisjoint(Present(u), Present(r), Present(w)) == Exact(u + r + w)
{}

// ---------------------------------------------------------------------------
// The PRODUCTION SELECTOR correspondence: the consumer prefers the inclusive
// `totalInputTokens` when present; a valid one is Exact, a malformed one is
// skipped (not trusted, not replaced by a fabricated bucket sum); when ABSENT
// it falls back to the legacy disjoint reconstruction.
// ---------------------------------------------------------------------------
function defaultZero(o: Optional): int {
  if o.Present? then o.value else 0
}

// ACT-CLINEMM-VTK-CA-01-C1 (VTK-CA-01-C1): the EXPLICIT legacy
// missingness/domain contract.
//
// The legacy disjoint profile's runtime numeric contract is the SAME
// exact-integer domain admitted by `ValidTokenCount`:
//
//   - `tokensIn` is the REQUIRED bucket: ABSENT is UNKNOWN (no observation),
//     PRESENT-but-invalid is INVALID (refused, never an exact occupancy);
//   - `cacheReads` / `cacheWrites` are OPTIONAL legacy detail: ABSENT is the
//     established legacy default of zero, but a PRESENT bucket must itself be
//     a valid token count — a MALFORMED PRESENT bucket is NOT an absent bucket
//     and is refused rather than coerced to zero;
//   - the SUM is checked against the same domain: an aggregate outside it
//     (overflow/rounding) is INVALID rather than an exact value.
predicate OptionalBucketValid(o: Optional) {
  match o
  case Absent => false
  case Present(v) => ValidTokenCount(v)
}

function LegacyDisjointSum(tokensIn: Optional, read: Optional, write: Optional): Normalized {
  match tokensIn
  case Absent => Unknown
  case Present(ti) =>
    if !ValidTokenCount(ti) then Invalid
    else if !OptionalBucketValid(read) || !OptionalBucketValid(write) then Invalid
    else
      var total := ti + defaultZero(read) + defaultZero(write);
      if ValidTokenCount(total) then Exact(total) else Invalid
}

// P05 (legacy domain correspondence) — a valid admitted legacy record (valid
// required bucket, valid-or-absent optional buckets, valid sum) normalizes to
// EXACTLY the sum of its buckets, which is itself inside the formal range.
lemma P05_LegacyValidSumIsExact(ti: int, read: Optional, write: Optional)
  requires ValidTokenCount(ti)
  requires OptionalBucketValid(read) && OptionalBucketValid(write)
  requires ValidTokenCount(ti + defaultZero(read) + defaultZero(write))
  ensures LegacyDisjointSum(Present(ti), read, write)
        == Exact(ti + defaultZero(read) + defaultZero(write))
  ensures LegacyDisjointSum(Present(ti), read, write).Exact?
  ensures 0 <= LegacyDisjointSum(Present(ti), read, write).value
  ensures LegacyDisjointSum(Present(ti), read, write).value <= MAX_SAFE
{}

// P05 (legacy missingness) — an ABSENT required legacy bucket is UNKNOWN,
// never exact zero.
lemma P05_LegacyMissingRequiredIsUnknown(r: Optional, w: Optional)
  ensures LegacyDisjointSum(Absent, r, w) == Unknown
  ensures LegacyDisjointSum(Absent, r, w) != Exact(0)
{}

// P05 (legacy domain) — a PRESENT but malformed required bucket is INVALID,
// even when the remaining buckets would sum into a plausible range.
lemma P05_LegacyInvalidRequiredIsInvalid(ti: int, r: Optional, w: Optional)
  requires !ValidTokenCount(ti)
  ensures LegacyDisjointSum(Present(ti), r, w) == Invalid
{}

// P05 (legacy domain) — a PRESENT but malformed OPTIONAL bucket is refused:
// a malformed present bucket is NOT an absent bucket, so the record is
// INVALID rather than coerced to zero. Both optional positions are covered.
lemma P05_LegacyInvalidOptionalIsInvalid(ti: int, bad: int, other: Optional)
  requires ValidTokenCount(ti)
  requires !ValidTokenCount(bad)
  ensures LegacyDisjointSum(Present(ti), Present(bad), other) == Invalid
  ensures LegacyDisjointSum(Present(ti), other, Present(bad)) == Invalid
{}

// P05 (legacy compatibility) — the established legacy default: ABSENT
// optional cache detail with a valid required bucket is still an EXACT
// observation of that bucket (valid legacy no-cache records are not broken).
lemma P05_LegacyAbsentOptionalIsZero(ti: int)
  requires ValidTokenCount(ti)
  ensures LegacyDisjointSum(Present(ti), Absent, Absent) == Exact(ti)
  ensures LegacyDisjointSum(Present(ti), Absent, Present(0)) == Exact(ti)
  ensures LegacyDisjointSum(Present(ti), Present(0), Absent) == Exact(ti)
{}

// P05 (legacy overflow) — individually valid buckets whose SUM leaves the
// exact safe-integer domain are INVALID, never an exact aggregate.
lemma P05_LegacySumOverflowIsInvalid(u: int, r: Optional, w: Optional)
  requires ValidTokenCount(u)
  requires OptionalBucketValid(r) && OptionalBucketValid(w)
  requires u + defaultZero(r) + defaultZero(w) > MAX_SAFE
  ensures LegacyDisjointSum(Present(u), r, w) == Invalid
{}

// P05 (legacy component-isolation) — validating ONLY the sum hides an invalid
// component behind cancellation: a negative component that cancels a valid
// one yields a plausible numeric total, yet the record is INVALID.
lemma P05_LegacyCancellingComponentIsInvalid(positive: int, read: int)
  requires ValidTokenCount(positive)
  requires ValidTokenCount(read)
  requires read > positive
  ensures !ValidTokenCount(positive - read)
  ensures LegacyDisjointSum(Present(positive), Present(-(read - positive)), Absent) == Invalid
{}

// The selector: totalInputTokens authoritative when present, legacy otherwise.
function SelectOccupancy(total: Optional, tokensIn: Optional, read: Optional, write: Optional): Normalized {
  match total
  case Present(v) => if ValidTokenCount(v) then Exact(v) else Unknown // invalid is skipped
  case Absent => LegacyDisjointSum(tokensIn, read, write)
}

// P06/P09 (selector correspondence): a valid inclusive total is NEVER
// double-added with the cache read, and a valid inclusive total yields the
// total regardless of the legacy buckets.
lemma Selector_PrefersInclusiveTotal(t: int, ti: Optional, r: Optional, w: Optional)
  requires ValidTokenCount(t)
  ensures SelectOccupancy(Present(t), ti, r, w) == Exact(t)
{}

// When the cache read is NON-ZERO, the inclusive result is strictly NOT the
// double-added sum: the cached subset is already a component of the total.
lemma Selector_NoDoubleAdd(t: int, ti: Optional, r: Optional, w: Optional)
  requires ValidTokenCount(t)
  requires defaultZero(r) > 0
  ensures SelectOccupancy(Present(t), ti, r, w) == Exact(t)
  ensures SelectOccupancy(Present(t), ti, r, w) != Exact(t + defaultZero(r))
{}

// The live-incident witness, as a CONSEQUENCE of the universal statements:
// the repaired selector returns 46769, never the cached-only 6965.
lemma Incident_RepairedTotal()
  ensures SelectOccupancy(Present(46769), Present(0), Present(6965), Absent) == Exact(46769)
  ensures SelectOccupancy(Present(46769), Present(0), Present(6965), Absent) != Exact(6965)
{}

