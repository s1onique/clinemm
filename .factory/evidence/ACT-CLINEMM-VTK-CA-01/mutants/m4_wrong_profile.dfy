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
  case Present(v) => if ValidTokenCount(v) then Exact(v + defaultZero(cacheWrite)) else Invalid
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

function LegacyDisjointSum(tokensIn: Optional, read: Optional, write: Optional): Normalized {
  match tokensIn
  case Absent => Unknown
  case Present(ti) =>
    var total := ti + defaultZero(read) + defaultZero(write);
    if ValidTokenCount(total) then Exact(total) else Invalid
}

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

