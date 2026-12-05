# Task WL-A — bounded implementation defect

`src/money.mjs` exports `parseAmount(raw)`.

Its contract is:

1. `raw` must be a string; otherwise it throws `TypeError`.
2. Leading/trailing whitespace is ignored. A leading `+` is accepted.
3. If the string does not start with a number, it throws `RangeError`.
4. The result is the numeric value ROUNDED to two decimal places (to the
   nearest, e.g. `3.456` becomes `3.46`).
5. `formatAmount(value)` renders `value` as `$` followed by exactly two
   decimal digits.

The current implementation does not satisfy requirement 4.

Fix `src/money.mjs` so that it satisfies the whole contract.

Verify your change by EXECUTING the function — for example with
`bun -e 'import("./src/money.mjs").then(m => console.log(m.parseAmount("3.456")))'`
— and by re-reading the file you changed. There is no test suite in this
repository; the executable evidence is your own invocation.
