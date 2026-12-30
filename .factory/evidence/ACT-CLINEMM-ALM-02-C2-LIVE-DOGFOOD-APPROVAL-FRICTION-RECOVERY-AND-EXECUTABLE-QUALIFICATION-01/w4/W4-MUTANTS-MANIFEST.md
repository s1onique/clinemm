# ALM-02-C2 W4a — semantic mutant manifest (PREDECLARED before the campaign)

Target: `tools/formal-verification/verification/alm02c2.cwd-noop-composition.dfy`
(additive C2 contract; the frozen C1 model `alm02c1.global-learn-activation.dfy`
is included unmodified).

Method: ONE semantic mutation per mutant, applied to an ISOLATED copy under
`/tmp/alm02c2-mut/Mxx/`; repository bytes are never mutated. Each mutant must
fail REAL Dafny verification at its intended obligation (a postcondition that
cannot be proved), not parse/build failure and not a timeout.

| Mutant | One-line mutation site (isolated copy) | Intended violated obligation | Family |
| --- | --- | --- | --- |
| M01 | `IsNoOpCd(t, cwd) { t == cwd }` → `{ true }` | host no-op proof dropped: a non-no-op cd must stay Protected | authority-required |
| M02 | `InventoryCompleteC2` forall → `|c.transitions| == 0` (repair withdrawn / baseline rule) | repaired `cd <cwd>; …` compositions must be zero-card | repair withdrawn |
| M03 | `BoundC2(c, cwd) { c.cleanBound && … }` → drop `c.cleanBound &&` | an unresolved/uncontained operand must never bind | exact subject/binding |
| M04 | `ShadowOf` `if bound && !pathBearing` → `if bound` | shadow verdict preserved: `ls f` stays an ASK, not ALLOW | enforcement/route |
| M05 | `RefusalOf` `if !bound then NonAvoidable` → `OnlyAvoidable` | protected verdict (path-authority-unbound) conserved | protected verdict |
| M06 | `FactsC2Unreserved` last arg `false` → `true` | record/reservation before suppression | record/reservation |
| M07 | `PromotedSession` `… OvNone, owner)` → `… OvNone, owner + 1)` | owner/epoch revalidation at admission | owner/epoch |
| M08 | `Cards` ordinary-ALLOW branch `then 0` → `then 1` | objective/card relation: allow must not publish a card | objective/card |
| M09 | `Starts` final `else 0` → `else 1` | final start guard: protected occurrence must not start | final-start guard |
| M10 | `Cards` final `else 1` → `else 0` | blanket suppression without admission/route (Learn ⇒ ALLOW) | enforcement/route |
| M11 | `FactsFor` occurrenceReserved `true` → `false` | admission requires a reserved occurrence | record/reservation |

Required result: every mutant is killed at its intended obligation; post-restore
`dafny verify` (zero errors) and `dafny audit` (zero findings) pass on restored
bytes, byte-identical to the pre-campaign copies.
