/**
 * ACT-CLINEMM-ALM-03-C3 (W4) — compiled oracle harness for the additive total
 * Learn-decision model.
 *
 * It evaluates the SAME total decision function over a declared roster of raw
 * pre-effect fact vectors and prints one deterministic row per vector. The
 * rows are the oracle input for executable correspondence (W5): no expected
 * answer is imported into the model, and the model is not fed a pre-projected
 * boolean — each row is computed from the raw Facts value.
 */

include "alm03.total-learn-decision.dfy"

datatype NamedFacts = NamedFacts(name: string, facts: Facts)

function DirectiveName(d: Directive): string {
  match d
  case Execute => "Execute"
  case Ordinary => "Ordinary"
  case Reformulate => "Reformulate"
  case Refuse => "Refuse"
}

function BoolName(b: bool): string {
  if b then "true" else "false"
}

function Row(n: NamedFacts): string {
  var f := n.facts;
  n.name + "\t" + DirectiveName(Decide(f)) + "\t" + BoolName(CompleteAuthority(f))
}

method Main() {
  var roster := [
    // Q01 — all positive facts for an opaque ASK under selected Learn.
    NamedFacts("Q01_all_positive", Facts(Ask, Opaque, true, true, true, true, true, true, false, true, false)),
    // Q02 — the same facts with a STALE/foreign owner.
    NamedFacts("Q02_stale_owner", Facts(Ask, Opaque, true, true, false, true, true, true, false, true, false)),
    // Q03 — the same facts with NO independent authority (attempt not yet used).
    NamedFacts("Q03_no_authority_first", Facts(Ask, Opaque, true, true, true, false, true, true, false, true, false)),
    // Q04 — an ordinary Allow shadow: the ordinary route, never a Learn decision.
    NamedFacts("Q04_ordinary_allow", Facts(Allow, Opaque, true, true, true, true, true, true, false, true, false)),
    // Q05 — no authority with the reformulation attempt already consumed.
    NamedFacts("Q05_no_authority_consumed", Facts(Ask, Opaque, true, true, true, false, true, true, true, true, false)),
    // Q06 — no authority, attempt not used: one bounded reformulation.
    NamedFacts("Q06_no_authority_first_again", Facts(Ask, Opaque, true, true, true, false, true, true, false, true, false)),
    // FLOOR — a hard-floor obligation is never promoted.
    NamedFacts("F01_hard_floor", Facts(Ask, Opaque, true, true, true, true, true, true, false, true, true)),
    // DENY — an explicit DENY is conserved.
    NamedFacts("D01_deny", Facts(Deny, Structured, true, true, true, true, true, true, false, true, false)),
    // OFF — the Learn selection is conclusively OFF.
    NamedFacts("O01_off", Facts(Ask, Opaque, false, true, true, true, true, true, false, true, false)),
    // NOT READY — selected but the binding is not ready.
    NamedFacts("R01_not_ready", Facts(Ask, Opaque, true, false, true, true, true, true, false, true, false)),
    // NO RESERVATION — evidence reservation failed.
    NamedFacts("E01_no_reservation", Facts(Ask, Opaque, true, true, true, true, false, true, false, true, false)),
    // STALE GENERATION — consent/envelope generation moved.
    NamedFacts("G01_stale_generation", Facts(Ask, Opaque, true, true, true, true, true, false, false, true, false)),
    // OUTSIDE ENVELOPE — the exact plan is not inside the authorized envelope.
    NamedFacts("V01_outside_envelope", Facts(Ask, Opaque, true, true, true, true, true, true, false, false, false)),
    // UNKNOWN PARSER with complete current authority — still not prohibited.
    NamedFacts("U01_unknown_parser_authorized", Facts(Ask, Unknown, true, true, true, true, true, true, false, true, false)),
    // UNKNOWN PARSER with incomplete authority — never admitted.
    NamedFacts("U02_unknown_parser_unauthorized", Facts(Ask, Unknown, true, true, true, false, true, true, false, true, false)),
    // STRUCTURED opaque-equivalent ASK with complete authority.
    NamedFacts("S01_structured_authorized", Facts(Ask, Structured, true, true, true, true, true, true, false, true, false))
  ];
  var i := 0;
  while i < |roster| {
    print Row(roster[i]), "\n";
    i := i + 1;
  }
}
