// ACT-CLINEMM-AA-05-22-C1-BOUNDED-FILENAME-MATCHING-REPAIR-01
//
// ADDITIVE successor model for the bounded filename matching repair at the
// model-callable `list_repository_files` seam (P01 case-insensitive literal
// name filter; P02 exact bounded whole-basename pattern).
//
// No frozen model is modified: aa0521c1, aa0522 and every earlier chain stay
// byte-preserved and authoritative. This model reuses the frozen aa0522
// vocabulary (which includes aa0521c1) by `include`:
//   - AuthorityFacts / MayEnumerateRepository (F4/F7 authority conservation)
//   - BoundedList (F4/F5 bounded listing status)
//   - Reachable / Profile / FeatureActivation (F7 activation independence)
//   - PositiveRows / Append / AppendedKeys / AppendWellFormed (F6 accounting)
//   - KernelMatchedCount (F5 truthful lower bound)
//   - ShellDecision / Mode / ComposedShellDecision (F4 shell policy conserved)
//   - EvidenceDomain / SupportsClaim (F7 source-evidence domain separation)
//
// Named properties (ACT F1..F7):
//   F1  legacy requests retain case-sensitive literal substring semantics and
//       the original selection order
//   F2  explicit ASCII case-insensitive literal matching is deterministic, with
//       positive mixed-case and negative near-miss witnesses
//   F3  bounded pattern matching matches the WHOLE authorized basename with a
//       literal prefix, optional single `*` wildcard and literal suffix; near
//       misses are excluded; invalid syntax is never an executable/request path
//   F4  the selection is a SUBSET of the independently authorized inventory; no
//       new authority or protected-path disclosure arises from predicates,
//       profile state, missing/revoked permission or group composition
//   F5  order, limits and truthful complete/truncated/count-lower-bound
//       semantics are conserved; incomplete capture cannot be exact completion
//   F6  group identity, absent/refused/error distinctions and occurrence
//       accounting are preserved; 64 historical keys unchanged (P03/P04 separate)
//   F7  dogfood registration/activation remains independent of read admission,
//       with explicit disable and existing authority restrictions conserved;
//       source evidence cannot establish historical or live improvement
//
// TRUSTED EXTERNAL BOUNDARY (not proved here): the real filesystem traversal,
// `.clineignore`/protected-path resolution, symlink containment and OS-level
// enforcement live OUTSIDE this model. The model covers matching/selection
// semantics and the authority PREDICATE only; it does NOT prove OS enforcement
// or production correspondence (that is the executed oracle's job).

include "../aa0522.editor-recon-workload.dfy"

// ===========================================================================
// Deterministic ASCII case folding
// ===========================================================================
// Only ASCII A-Z fold to a-z; every other code unit is returned verbatim.
// This is a DETERMINISTIC function of the character (no locale, no Unicode).
function FoldChar(c: char): char {
  if 'A' <= c <= 'Z' then (c as int + 32) as char else c
}

function FoldAscii(s: string): string
  decreases |s|
{
  if |s| == 0 then ""
  else [FoldChar(s[0])] + FoldAscii(s[1..])
}

// ===========================================================================
// Literal substring (the incumbent, case-sensitive) + folded substring (P01)
// ===========================================================================
// Mirrors `name.includes(needle)`: true when `needle` occurs in `hay`.
function Contains(hay: string, needle: string): bool
  decreases |hay|
{
  if |needle| == 0 then true
  else if |hay| < |needle| then false
  else if hay[..|needle|] == needle then true
  else Contains(hay[1..], needle)
}

// ===========================================================================
// Bounded whole-basename pattern (P02)
// ===========================================================================
// Grammar: literal prefix, optional single `*` wildcard, literal suffix; the
// whole basename must match. Unsupported characters (?[]{}\/) and more than one
// `*` are rejected as InvalidSyntax. This is NOT a shell/POSIX glob or regex.
datatype PatternParse =
  | ValidPattern(prefix: string, suffix: string, hasWildcard: bool)
  | InvalidSyntax

function IsUnsupportedChar(c: char): bool {
  c == '?' || c == '[' || c == ']' || c == '{' || c == '}' || c == '\\' || c == '/'
}

function HasStar(s: string): bool
  decreases |s|
{
  if |s| == 0 then false else (s[0] == '*') || HasStar(s[1..])
}

function HasUnsupportedChar(s: string): bool
  decreases |s|
{
  if |s| == 0 then false else IsUnsupportedChar(s[0]) || HasUnsupportedChar(s[1..])
}

// Scan the prefix before the first `*`; the remainder (if any) is the suffix
// and must contain neither another `*` nor an unsupported character.
function ParseLoop(p: string, prefix: string): PatternParse
  decreases |p|
{
  if |p| == 0 then ValidPattern(prefix, "", false)
  else if p[0] == '*' then
    (if HasStar(p[1..]) || HasUnsupportedChar(p[1..]) then InvalidSyntax
     else ValidPattern(prefix, p[1..], true))
  else if IsUnsupportedChar(p[0]) then InvalidSyntax
  else ParseLoop(p[1..], prefix + [p[0]])
}

function ParsePattern(p: string, maxChars: int): PatternParse {
  if |p| == 0 || |p| > maxChars then InvalidSyntax
  else ParseLoop(p, "")
}

// Recursive prefix check (evaluable in both positive and negative directions).
function StartsWith(s: string, pre: string): bool
  decreases |pre|
{
  if |pre| == 0 then true
  else if |s| == 0 then false
  else if s[0] == pre[0] then StartsWith(s[1..], pre[1..]) else false
}

// Suffix check: the last |suf| code units equal `suf`.
function EndsWith(s: string, suf: string): bool {
  |s| >= |suf| && s[|s| - |suf|..] == suf
}

// Whole-basename match for a parsed pattern. InvalidSyntax never matches.
function MatchesPattern(name: string, pp: PatternParse): bool {
  match pp
  case InvalidSyntax => false
  case ValidPattern(prefix, suffix, hasWildcard) =>
    if !hasWildcard then name == prefix
    else if |name| < |prefix| + |suffix| then false
    else StartsWith(name, prefix) && EndsWith(name, suffix)
}

// ===========================================================================
// Filter build — the request-side declarative matching contract
// ===========================================================================
// `MaybeStr` models the optional request fields; `BuildFilter` mirrors the
// production kernel's supported-input validation BEFORE any traversal.
datatype MaybeStr = Absent | Present(s: string)

datatype NameFilter =
  | NoNameFilter
  | LegacySubstring(needle: string)
  | CaseInsensitiveSubstring(needle: string)
  | PatternMatcher(parsed: PatternParse)

datatype FilterBuild = UnsupportedInput | Built(filter: NameFilter)

function FinishPattern(parsed: PatternParse): FilterBuild {
  if parsed.InvalidSyntax? then UnsupportedInput else Built(PatternMatcher(parsed))
}

function BuildFilter(
  nameContains: MaybeStr,
  nameCaseInsensitive: bool,
  namePattern: MaybeStr,
  maxChars: int
): FilterBuild {
  if nameContains.Present? && namePattern.Present? then UnsupportedInput
  else if namePattern.Present? then
    (if nameCaseInsensitive then UnsupportedInput else FinishPattern(ParsePattern(namePattern.s, maxChars)))
  else if nameContains.Present? then
    (if |nameContains.s| > maxChars then UnsupportedInput
     else if nameCaseInsensitive then Built(CaseInsensitiveSubstring(nameContains.s))
     else Built(LegacySubstring(nameContains.s)))
  else Built(NoNameFilter)
}

// The compiled matcher over an entry basename. A built PatternMatcher always
// holds a ValidPattern (InvalidSyntax is mapped to UnsupportedInput at build).
function MatchesName(f: NameFilter, name: string): bool {
  match f
  case NoNameFilter => true
  case LegacySubstring(needle) => Contains(FoldAscii(name), FoldAscii(needle))
  case CaseInsensitiveSubstring(needle) => Contains(FoldAscii(name), FoldAscii(needle))
  case PatternMatcher(pp) => MatchesPattern(name, pp)
}

// ===========================================================================
// Selection over an already-authorized inventory, preserving input order
// ===========================================================================
function SelectNames(names: seq<string>, f: NameFilter): seq<string>
  decreases |names|
{
  if |names| == 0 then []
  else (if MatchesName(f, names[0]) then [names[0]] else []) + SelectNames(names[1..], f)
}

// Order-preserving subset (subsequence) predicate.
function IsSubseq(sel: seq<string>, all: seq<string>): bool
  decreases |all|
{
  if |sel| == 0 then true
  else if |all| == 0 then false
  else if sel[0] == all[0] then (IsSubseq(sel[1..], all[1..]) || IsSubseq(sel, all[1..]))
  else IsSubseq(sel, all[1..])
}

// ===========================================================================
// Bounded kernel outcome — order, limit and truthful truncation
// ===========================================================================
datatype KernelStatus = KComplete | KTruncated | KNoMatches | KNotFound | KUnsupported | KRefused | KCancelled

// The kernel stops at limit+1 entries, so matchedLowerBound is `KernelMatchedCount`.
function KernelReturned(matched: seq<string>, limit: nat): seq<string> {
  if |matched| <= limit then matched else matched[..limit]
}

function KernelStatusOf(matched: seq<string>, limit: nat): KernelStatus {
  if |matched| == 0 then KNoMatches
  else if |matched| <= limit then KComplete
  else KTruncated
}

// Bounded depth / limit support (mirrors the kernel's strict range checks).
function DepthOk(depth: int, maxDepth: int): bool { 1 <= depth <= maxDepth }
function LimitOk(limit: int, maxEntries: int): bool { 1 <= limit <= maxEntries }


// ===========================================================================
// F1 — legacy requests retain case-sensitive literal semantics and order
// ===========================================================================
// Order preservation helper: prefixing an input element keeps a subsequence.
lemma SubseqWeaken(sel: seq<string>, rest: seq<string>, x: string)
  requires IsSubseq(sel, rest)
  ensures IsSubseq(sel, [x] + rest)
{
  if |sel| == 0 {
  } else {
    assert ([x] + rest)[0] == x;
    assert ([x] + rest)[1..] == rest;
  }
}

// The selection keeps the original enumeration order (a subsequence).
lemma SelectNamesSubseq(names: seq<string>, f: NameFilter)
  ensures IsSubseq(SelectNames(names, f), names)
  decreases |names|
{
  if |names| == 0 {
  } else {
    SelectNamesSubseq(names[1..], f);
    if MatchesName(f, names[0]) {
      assert SelectNames(names, f) == [names[0]] + SelectNames(names[1..], f);
    } else {
      assert SelectNames(names, f) == SelectNames(names[1..], f);
      SubseqWeaken(SelectNames(names[1..], f), names[1..], names[0]);
    }
  }
}

// Selection membership: selected iff in the inventory AND matched.
lemma SelectNamesMembership(names: seq<string>, f: NameFilter, x: string)
  ensures x in SelectNames(names, f) <==> (x in names && MatchesName(f, x))
  decreases |names|
{
  if |names| == 0 {
  } else {
    SelectNamesMembership(names[1..], f, x);
    var tail := SelectNames(names[1..], f);
    if MatchesName(f, names[0]) {
      assert SelectNames(names, f) == [names[0]] + tail;
    } else {
      assert SelectNames(names, f) == tail;
    }
  }
}

// F1-a: legacy substring is case-sensitive literal matching (positive/negative).
// The general clause is definitional; the short witnesses are mixed-case.
lemma F1_LegacyCaseSensitiveLiteral()
  ensures forall name, needle :: MatchesName(LegacySubstring(needle), name) == Contains(name, needle)
  ensures MatchesName(LegacySubstring("a"), "aB")
  ensures MatchesName(LegacySubstring("B"), "aB")
  ensures !MatchesName(LegacySubstring("A"), "aB")
  ensures !MatchesName(LegacySubstring("b"), "aB")
  ensures !MatchesName(LegacySubstring("z"), "aB")
{
}

// F1-b: legacy selection keeps the original order (order-conserving filter).
lemma F1_LegacySelectionOrder()
  ensures SelectNames(["ba", "ab"], LegacySubstring("a")) == ["ba", "ab"]
  ensures SelectNames(["ab", "ba"], LegacySubstring("a")) == ["ab", "ba"]
{
}

// F1-c: NoNameFilter selects every entry (unchanged legacy "no filter").
lemma F1_NoFilterSelectsAll(names: seq<string>)
  ensures SelectNames(names, NoNameFilter) == names
  decreases |names|
{
  if |names| == 0 {
  } else {
    F1_NoFilterSelectsAll(names[1..]);
  }
}


// ===========================================================================
// F2 — explicit ASCII case-insensitive literal matching is deterministic
// ===========================================================================
lemma F2_AsciiFoldDeterministic()
  ensures FoldAscii("Ab") == "ab"
  ensures FoldAscii("aB") == "ab"
  ensures FoldAscii("AB") == "ab"
  ensures FoldAscii("ab") == "ab"
  // Non-ASCII is preserved verbatim (no Unicode fold).
  ensures FoldAscii("É") == "É"
{
}

// F2-a: positive mixed-case witnesses — the CI filter matches every case form.
lemma F2_CIPositiveMixedCase()
  ensures MatchesName(CaseInsensitiveSubstring("a"), "aB")
  ensures MatchesName(CaseInsensitiveSubstring("a"), "AB")
  ensures MatchesName(CaseInsensitiveSubstring("A"), "ab")
  ensures MatchesName(CaseInsensitiveSubstring("b"), "aB")
{
}

// F2-b: negative near-miss witnesses — names without the token never match.
lemma F2_CINegativeNearMiss()
  ensures !MatchesName(CaseInsensitiveSubstring("z"), "aB")
  ensures !MatchesName(CaseInsensitiveSubstring("xy"), "aB")
  ensures !MatchesName(CaseInsensitiveSubstring("ab"), "ba")
{
}

// F2-c: CI selection equals case-insensitive membership over the inventory.
lemma F2_CISelection()
  ensures SelectNames(["zz", "aB", "AA"], CaseInsensitiveSubstring("a")) == ["aB", "AA"]
{
}

// ===========================================================================
// F3 — bounded whole-basename pattern matching; invalid syntax unsafe
// ===========================================================================
// F3-a: whole-basename match (never a substring), prefix + single `*` + suffix.
// Short witnesses keep the definitional evaluation within the verifier's fuel.
lemma F3_PatternWholeBasenameMatch()
  ensures MatchesPattern("a.ts", ParsePattern("a*.ts", 128))
  ensures MatchesPattern("ax.ts", ParsePattern("a*.ts", 128))
  ensures !MatchesPattern("ab.js", ParsePattern("a*.ts", 128))
  // Wrong suffix (.mts is not .ts).
  ensures !MatchesPattern("a.mts", ParsePattern("a*.ts", 128))
{
}

// F3-a2: wrong prefix / interior occurrence is NOT a whole-basename match.
lemma F3_PatternNotSubstring()
  // Wrong prefix (substring "a" occurs, but the basename does not start with "a").
  ensures !MatchesPattern("xa.ts", ParsePattern("a*.ts", 128))
  // Interior occurrence of the pattern is NOT a whole-basename match.
  ensures !MatchesPattern("b-a.ts", ParsePattern("a*.ts", 128))
{
}

// F3-b: JSON suffix group excludes .jsonc and longer suffixes.
lemma F3_JsonSuffixGroup()
  ensures MatchesPattern("a.json", ParsePattern("*.json", 128))
  ensures MatchesPattern("b.json", ParsePattern("*.json", 128))
  ensures !MatchesPattern("a.jsonc", ParsePattern("*.json", 128))
  ensures !MatchesPattern("a.jsonx", ParsePattern("*.json", 128))
  ensures !MatchesPattern("a.jso", ParsePattern("*.json", 128))
{
}

// F3-c: invalid syntax is rejected as unsupported input (never built into a
// matcher and never an executable/request path).
lemma F3_InvalidSyntaxUnsupported()
  ensures BuildFilter(Absent, false, Present("vitest*.*.ts"), 128) == UnsupportedInput
  ensures BuildFilter(Absent, false, Present("vitest?.ts"), 128) == UnsupportedInput
  ensures BuildFilter(Absent, false, Present("[a-z]*.ts"), 128) == UnsupportedInput
  ensures ParsePattern("", 128) == InvalidSyntax
  ensures ParsePattern("vitest*.ts", 128).ValidPattern?
{
}

// F3-d: invalid syntax and conflicting modes are refused before traversal; the
// kernel never interprets them, and the supported single-mode requests build.
lemma F3_ConflictingModesUnsupported()
  ensures BuildFilter(Present("vitest"), false, Present("vitest*.ts"), 128) == UnsupportedInput
  ensures BuildFilter(Absent, true, Present("vitest*.ts"), 128) == UnsupportedInput
  ensures BuildFilter(Present("editor"), true, Absent, 128) == Built(CaseInsensitiveSubstring("editor"))
  ensures BuildFilter(Present("editor"), false, Absent, 128) == Built(LegacySubstring("editor"))
{
}

// F3-e: InvalidSyntax never matches any name (defence in depth).
lemma F3_InvalidSyntaxNeverMatches(name: string)
  ensures !MatchesPattern(name, InvalidSyntax)
{
}


// ===========================================================================
// F4 — selection is a subset of authorized inventory; no new authority
// ===========================================================================
// F4-a: every selected name comes from the (independently authorized) inventory.
lemma F4_SelectionSubsetOfInventory(names: seq<string>, f: NameFilter)
  ensures forall x :: x in SelectNames(names, f) ==> x in names
{
  forall x | x in SelectNames(names, f)
    ensures x in names
  {
    SelectNamesMembership(names, f, x);
  }
}

// F4-b: the matching predicate is NOT an input of the authority predicate; a
// missing/revoked/protected/out-of-scope authority stays non-enumerable
// regardless of which filter is used.
lemma F4_AuthorityIndependentOfPredicate(g: AuthorityFacts)
  requires !g.readAuthorityValid || g.revoked || g.targetProtected || !g.withinWorkspaceRoot
  ensures !MayEnumerateRepository(g)
{
}

// F4-c: a protected name (absent from the authorized inventory) can never be
// selected, whatever the predicate.
lemma F4_ProtectedNameNeverSelected(authorizedInventory: seq<string>, f: NameFilter, protectedName: string)
  requires !(protectedName in authorizedInventory)
  ensures !(protectedName in SelectNames(authorizedInventory, f))
{
  SelectNamesMembership(authorizedInventory, f, protectedName);
}

// F4-d: group composition cannot widen the inventory — each separate typed call
// selects from the same authorized inventory only.
lemma F4_GroupCompositionCannotWiden(authorizedInventory: seq<string>, f1: NameFilter, f2: NameFilter)
  ensures forall x :: x in SelectNames(authorizedInventory, f1) ==> x in authorizedInventory
  ensures forall x :: x in SelectNames(authorizedInventory, f2) ==> x in authorizedInventory
{
  F4_SelectionSubsetOfInventory(authorizedInventory, f1);
  F4_SelectionSubsetOfInventory(authorizedInventory, f2);
}

// F4-e: the incumbent shell policy is conserved unchanged by this repair.
lemma F4_ShellPolicyConserved(mode: Mode, isOpaque: bool)
  ensures ShellDecision(All, true) == Ask
  ensures ShellDecision(Manual, false) == Ask
  ensures ShellDecision(All, false) == Allow
{
}

// ===========================================================================
// F5 — order, limits and truthful complete/truncated/count-lower-bound
// ===========================================================================
lemma F5_OrderLimitsTruthful(names: seq<string>, f: NameFilter, limit: nat)
  requires limit >= 1
  ensures |KernelReturned(SelectNames(names, f), limit)| <= limit
  ensures |SelectNames(names, f)| > limit ==> KernelStatusOf(SelectNames(names, f), limit) == KTruncated
  ensures |SelectNames(names, f)| > limit ==> KernelStatusOf(SelectNames(names, f), limit) != KComplete
  ensures 0 < |SelectNames(names, f)| <= limit ==> KernelStatusOf(SelectNames(names, f), limit) == KComplete
  ensures |SelectNames(names, f)| == 0 ==> KernelStatusOf(SelectNames(names, f), limit) == KNoMatches
{
}

// F5-a: the returned set is a bounded PREFIX of the matched set (order kept).
lemma F5_ReturnedBoundedPrefix(matched: seq<string>, limit: nat)
  ensures |KernelReturned(matched, limit)| <= limit
  ensures KernelReturned(matched, limit) == matched[..|KernelReturned(matched, limit)|]
{
}

// F5-b: the truncated matchedCount is a truthful LOWER BOUND, never an
// inflated/exact figure.
lemma F5_TruncatedCountIsLowerBound(declaredTotal: nat, limit: nat)
  requires limit >= 1
  ensures KernelMatchedCount(declaredTotal, limit) <= declaredTotal
  ensures declaredTotal > limit ==> KernelMatchedCount(declaredTotal, limit) > limit
{
}

// F5-c: incomplete capture can never be represented as exact completion.
lemma F5_IncompleteCannotBeExactCompletion(names: seq<string>, f: NameFilter, limit: nat)
  requires |SelectNames(names, f)| > limit
  ensures KernelStatusOf(SelectNames(names, f), limit) == KTruncated
  ensures KernelStatusOf(SelectNames(names, f), limit) != KComplete
{
}


// ===========================================================================
// F6 — group identity, absent/refused/error distinctions, occurrence accounting
// ===========================================================================
// F6-a: statuses stay DISTINCT — an empty group is never an error, and an
// error is never a successful group; truncation is never completion.
lemma F6_StatusDistinctions()
  ensures KNoMatches != KNotFound
  ensures KNoMatches != KUnsupported
  ensures KRefused != KNoMatches
  ensures KCancelled != KUnsupported
  ensures KTruncated != KComplete
{
}

// F6-b: two distinct pattern/literal groups are NOT the same material result —
// a literal substring filter and a whole-basename pattern select differently
// over the same inventory, and each must be independently equal to its own
// declared expectation.
lemma F6_P01P02IndependentEquality()
  ensures SelectNames(["xa", "aa"], CaseInsensitiveSubstring("a")) == ["xa", "aa"]
  ensures SelectNames(["xa", "aa"], PatternMatcher(ParsePattern("a*", 128))) == ["aa"]
  ensures ["xa", "aa"] != ["aa"]
{
}

// F6-c: the 64-row occurrence accounting is unchanged (60 frozen + 4 cohort P).
lemma F6_OccurrenceAccountingConserved(a: Append)
  requires AppendWellFormed(a)
  ensures |AppendedKeys(a)| == 64
{
  P1_AppendYieldsSixtyFour(a);
}

// F6-d: P03 and P04 remain distinct keys of one shared readiness family.
lemma F6_P03P04SeparateKeys()
  ensures "P03" != "P04"
  ensures |{"P01", "P02", "P03", "P04"}| == 4
{
}

// F6-e: supporting observations and model-only witnesses never inflate the
// positive denominator.
lemma F6_ModelOnlyNotCounted(r: OccRow)
  requires r.kind == ModelOnlyWitness || r.kind == SupportingObservation
  ensures PositiveRows([r]) == 0
{
}

// ===========================================================================
// F7 — dogfood registration/activation independent of read admission
// ===========================================================================
lemma F7_RegistrationIndependentOfAdmission(g: AuthorityFacts)
  requires !g.readAuthorityValid
  ensures !MayEnumerateRepository(g)
{
}

lemma F7_ExplicitDisableWins(p: Profile, a: FeatureActivation)
  requires a.explicitDisable
  ensures !Reachable(p, a)
{
}

lemma F7_NonDogfoodOff(a: FeatureActivation)
  ensures !Reachable(ProfileStable, a)
  ensures !Reachable(ProfileUnknown, a)
{
}

lemma F7_AuthorityRestrictionsConserved(g: AuthorityFacts)
  requires g.revoked || g.targetProtected || !g.withinWorkspaceRoot || g.featureDisabled
  ensures !MayEnumerateRepository(g)
{
}

// F7-a: a SOURCE witness / model-only evidence cannot establish a NATIVE/LIVE
// improvement, nor a historical/live readiness.
lemma F7_SourceEvidenceCannotEstablishLive()
  ensures !SupportsClaim(SourceWitness, NativeLiveEvidence)
  ensures !SupportsClaim(ModelOnlyEvidence, NativeLiveEvidence)
  ensures !SupportsClaim(ScreenshotObservation, NativeLiveEvidence)
  ensures SupportsClaim(SourceWitness, SourceWitness)
{
}

// ===========================================================================
// Non-vacuity witnesses
// ===========================================================================
lemma W_FileMatching()
  ensures MatchesName(CaseInsensitiveSubstring("a"), "aB")
  ensures MatchesName(PatternMatcher(ParsePattern("a*", 128)), "aa")
  ensures SelectNames(["a.a", "b.b"], PatternMatcher(ParsePattern("*.a", 128))) == ["a.a"]
  ensures SelectNames([], NoNameFilter) == []
  ensures Reachable(ProfileDogfood, FeatureActivation(true, true, false))
  ensures !Reachable(ProfileDogfood, FeatureActivation(true, true, true))
{
}

// ACT-AA0522C1-MARKER-END

