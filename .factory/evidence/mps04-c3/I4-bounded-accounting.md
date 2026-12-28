# MPS-04-C3 — I4c bounded accounting (R02/R06) tranche

`I4C-BOUNDED-ACCOUNTING|WITNESS-EXECUTED`

Commit: `aacc412e7` — fix(mps04c3): I4c bound per-event skill-exposure
accounting (saturating omissions, bounded traversal, validate-before-key)

## Defects found on the real source seam

`sdk/packages/core/src/extensions/config/skill-exposure-telemetry.ts`
(`SkillExposureAccumulator`) had four unbounded/unchecked accounting paths even
though the collection capacities were bounded:

1. `downgrade()` did `this.overflowCount += 1` — an UNCHECKED increment. A flood
   of rejected events grew the projected `overflow` without bound, past the
   declared `maxCounter` ceiling and eventually into a lossy Number.
2. `recordRequestExposure` walked `input.versions` with NO per-event bound: one
   handoff event could demand unbounded traversal and an unbounded temporary
   dedupe `Set`.
3. `recordRequestExposure` called `skillVersionKey(version)` on the RAW input
   BEFORE any length validation — an oversized identity drove an unbounded
   string concatenation and key construction.
4. `recordDiscovery` walked `snapshot.modelAddressable` / `userOnly` with no
   per-event bound.

## Repair (bounded, no policy change)

- `downgrade()` now uses the incumbent `saturatingIncrement(...,
  limits.maxCounter)`, so the omission counter is a CHECKED aggregate.
- `recordRequestExposure` caps the per-event traversal at `limits.maxVersions`
  (so the temporary dedupe set is bounded too) and downgrades coverage when the
  list is over-long; and it length-validates `id`/`source`/`digest` via
  `boundedKey` BEFORE building any key.
- `recordDiscovery` routes both buckets through one bounded recorder that walks
  at most `limits.maxAvailable` entries and counts an over-long array as one
  omission.

No change to dedupe, union, canonical projection, freeze or coverage semantics.

## Executable evidence

Command: `~/.bun/bin/bunx vitest run --root sdk/packages/core
src/extensions/config/__tests__/skill-exposure-telemetry.test.ts`
Result: **18/18 passed** (command job `cmd_my6xqqyixe9sn71r`), including four new
witnesses in `describe("skill-exposure accumulator — bounded per-event
accounting (I4c/R02)")`:

1. overflow SATURATES at the declared ceiling (`maxCounter: 3` → `overflow === 3`,
   safe integer, coverage `partial`);
2. an over-long single `versions` list is bounded: only `limits.maxVersions`
   entries traversed/stored, coverage `partial`, the request still counts once in
   the true union;
3. an over-long identity inside a handoff event is never keyed and never stored;
   the valid sibling version is still admitted and coverage degrades to `partial`;
4. an over-long discovery snapshot is bounded at `limits.maxAvailable` and
   counted as an omission.

## Honest limitations

- This tranche closes the per-event traversal, temporary-set, key-construction
  and checked-aggregate obligations. Still open within I4: the remaining routes
  (hub receiving composition, trusted user-only slash expansion, model-facing
  catalogue vs trusted discovery, no double counting on slash pass-through), the
  failed/cancelled receiving paths and history restore of the report, and the
  connected host→webview populated-report witness (which needs I3).
- The `partial` Markdown wording still says "OBSERVED LOWER BOUNDS"; a lost
  dedupe identity can also over-count, so that wording is a residual honesty item
  (its existing assertion at `skill-exposure-telemetry.test.ts:214` was left
  unchanged in this tranche).
- `@cline/core` dist was not rebuilt in this commit; the extension typecheck
  consumes dist and is gated separately.
