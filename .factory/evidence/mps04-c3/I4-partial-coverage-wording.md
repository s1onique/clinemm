# MPS-04-C3 I4g — partial coverage must NEVER be presented as a lower bound

`I4-PARTIAL-COVERAGE-NOT-A-LOWER-BOUND|WITNESS-EXECUTED`

## The defect (R02 residual)

`sdk/packages/core/src/extensions/config/skill-exposure-telemetry.ts` rendered a `partial` window as

> `observation: partial — the counts below are OBSERVED LOWER BOUNDS; N capacity overflow(s) omitted
> further observation`

That claim is UNSOUND, and the code proves it:

- `recordLoad` (line 508-511) DROPS an over-capacity load — a downward error, so loads really are
  bounded from below.
- `recordAttempt` (line 457-464) only ADDS an identity that fits the capacity; when
  `attributedAttemptIds.size >= limits.maxAttributedAttempts` it calls `downgrade()` and FALLS
  THROUGH, counting the attempt **without recording its identity**. A repeat of that same
  occurrence can therefore no longer be recognised and is counted AGAIN — an UPWARD error.

So a partial count can be inflated. Calling it a "lower bound" is a false claim, and the ACT
contract forbids claiming a lower bound where duplicate inflation is possible.

## The repair

`renderSkillExposureSection` now states, for a partial window:

> `observation: partial — the counts below are NOT exact and NOT a lower bound: N capacity
> overflow(s) either omitted further observation or exhausted the de-duplication identity sets, so
> a repeated occurrence may have been counted again`

The `SkillExposureCoverage` doc comment (line 46-52) was corrected with the same reasoning. No
structured field was added or changed, so `SKILL_EXPOSURE_SCHEMA_VERSION` stays 1 and no consumer
change is required.

## The witness

`sdk/packages/core/src/extensions/config/__tests__/skill-exposure-telemetry.test.ts`:

- the pre-existing `E08 coverage states are honest` assertion was updated to require
  `NOT a lower bound` and to REJECT `OBSERVED LOWER BOUNDS`;
- a NEW witness drives the real inflation path through the real accumulator:

  `R02 a SATURATED de-duplication set can INFLATE a count, so a partial count is never a lower bound`
  — with `maxAttributedAttempts: 1`: `a1` is admitted (identity recorded, attempts = 1); `a2` does
  not fit, so it is counted but NOT recorded; the SAME `a2` occurrence arrives again and cannot be
  recognised; `totals.attempts === 3` for 2 distinct occurrences, `coverage === "partial"`,
  `overflow > 0`, and the rendered section says `NOT exact and NOT a lower bound` while never
  containing `OBSERVED LOWER BOUNDS`.

Executed: `~/.bun/bin/bunx vitest run --root sdk/packages/core src/extensions/config/__tests__/skill-exposure-telemetry.test.ts`
→ **19 passed (19)** — `command-job:cmd_my6yeqpvq338cqxh`.

Honest incident: the FIRST run of the new witness failed
(`expected 1 to be 2`, 18 passed / 1 failed), because my first attempt used the SAME identity
twice: an identity that WAS recorded stays de-duplicated, so nothing inflated. The failure
exposed the real mechanism (the identity that does NOT fit is the one that is not recorded) and
the witness was rewritten to drive exactly that path; the 19/19 run above is the post-fix receipt.

## Honest limits

- This closes the WORDING/classification residual only. The underlying capacity behaviour
  (saturation permitting an inflated count, classified honestly as `partial`) is unchanged and is
  what the wording now discloses; separating omission-overflow from dedupe-loss in the STRUCTURED
  snapshot would be a schema change and is NOT part of this increment.
- No populated terminal report, no route closure (hub / trusted-slash), no E01-E12 / I5 receipt is
  established by this increment; `I3.md` and `I2.md` remain deliberately unwritten.
