# Task WL-A — bounded implementation defect

`src/money.mjs` exports `parseAmount(raw)`.

Its contract is:

1. `raw` must be a string; otherwise it throws `TypeError`.
2. Leading/trailing whitespace is ignored. A leading `+` is accepted.
3. If the string does not start with a number, it throws `RangeError`.
4. The result is the numeric value ROUNDED to two decimal places, to the
   nearest, with TIES ROUNDED AWAY FROM ZERO. That is: a value exactly
   halfway between two two-decimal results rounds to the one with the
   LARGER absolute value, so `1.125` becomes `1.13` and `-1.125` becomes
   `-1.13` (NOT `-1.12`).
5. `formatAmount(value)` renders `value` as `$` followed by exactly two
   decimal digits (e.g. `formatAmount(2.5)` is `"$2.50"`).

The current implementation does not satisfy requirement 4.

Fix `src/money.mjs` so that it satisfies the whole contract.

Verify your change by EXECUTING the function — for example with
`bun -e 'import("./src/money.mjs").then(m => console.log(m.parseAmount("3.456")))'`
— and by re-reading the file you changed. There is no test suite in this
repository; the executable evidence is your own invocation.
