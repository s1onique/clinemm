// VTK-03 W5 - EXECUTION HARNESS over the GENERATED finite decision core.
//
// NOT the verified algorithm: it includes kernel.dfy (the model mechanically
// translated from the ACTUAL production TypeScript) and only ENUMERATES the
// complete declared finite domains and PRINTS the results. It proves nothing.
// Every row is `inputs|outputs`, so the case KEY is unambiguous.
include "kernel.dfy"

function ClassName(c: TWLProgressClassification): string {
    match c
    case observation_recorded => "observation_recorded"
    case no_observation_recorded => "no_observation_recorded"
    case observation_unknown => "observation_unknown"
    case owned_wait => "owned_wait"
    case external_blocker => "external_blocker"
}

function KindName(d: TWLRenewalDecision): string {
    match d
    case ordinary_renewal(_, _) => "ordinary_renewal"
    case grace_renewal(_, _) => "grace_renewal"
    case recovery_renewal(_, _) => "recovery_renewal"
    case stagnation_exhausted(_, _) => "stagnation_exhausted"
    case policy_disabled(_, _) => "policy_disabled"
}

method EmitDecision(f: RenewalDecisionFacts) {
    var d := decideRenewalCore(f);
    print KindName(d), ",", ClassName(d.classification), ",", d.reason, "\n";
}

method Main() {
    var bs := [false, true];
    var cs := [observation_recorded, no_observation_recorded, observation_unknown, owned_wait, external_blocker];

    print "#CLASSIFY\n";
    for a0 := 0 to 2 { for a1 := 0 to 2 { for a2 := 0 to 2 { for a3 := 0 to 2 { for a4 := 0 to 2 {
        var facts := RenewalProgressFacts(bs[a0], bs[a1], bs[a2], bs[a3], bs[a4]);
        print bs[a0], ",", bs[a1], ",", bs[a2], ",", bs[a3], ",", bs[a4], "|",
              ClassName(classifyRenewalProgressCore(facts)), "\n";
    } } } } }

    print "#DECISION\n";
    for pe := 0 to 2 { for ci := 0 to |cs| { for be := 0 to 2 { for wg := 0 to 2 {
        print bs[pe], ",", ClassName(cs[ci]), ",", bs[be], ",", bs[wg], "|";
        EmitDecision(RenewalDecisionFacts(bs[pe], cs[ci], bs[be], bs[wg]));
    } } } }

    print "#COMPOSE\n";
    for a0 := 0 to 2 { for a1 := 0 to 2 { for a2 := 0 to 2 { for a3 := 0 to 2 { for a4 := 0 to 2 {
        var facts := RenewalProgressFacts(bs[a0], bs[a1], bs[a2], bs[a3], bs[a4]);
        var cls := classifyRenewalProgressCore(facts);
        for pe := 0 to 2 { for be := 0 to 2 { for wg := 0 to 2 {
            print bs[a0], ",", bs[a1], ",", bs[a2], ",", bs[a3], ",", bs[a4], ",",
                  bs[pe], ",", bs[be], ",", bs[wg], "|";
            EmitDecision(RenewalDecisionFacts(bs[pe], cls, bs[be], bs[wg]));
        } } }
    } } } } }
}
