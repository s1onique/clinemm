// VTK-03 W5.1 — EXECUTION HARNESS over the GENERATED classification model.
//
// This file is NOT the verified algorithm: it includes kernel.dfy (the model
// mechanically translated from the production TypeScript) and only ENUMERATES
// all 2^5 = 32 abstract inputs and PRINTS the result. The algorithm under test
// is the generated one.
//
// Output format, one case per line: ownedWait,externalBlocker,coverageUnknown,creditsFinite,creditsPositive,classification
include "kernel.dfy"

function ClassName(c: TWLProgressClassification): string {
    match c
    case observation_recorded => "observation_recorded"
    case no_observation_recorded => "no_observation_recorded"
    case observation_unknown => "observation_unknown"
    case owned_wait => "owned_wait"
    case external_blocker => "external_blocker"
}

method Main() {
    var bs := [false, true];
    for a0 := 0 to |bs| {
        for a1 := 0 to |bs| {
            for a2 := 0 to |bs| {
                for a3 := 0 to |bs| {
                    for a4 := 0 to |bs| {
                        var facts := RenewalProgressFacts(bs[a0], bs[a1], bs[a2], bs[a3], bs[a4]);
                        var r := classifyRenewalProgressCore(facts);
                        print bs[a0], ",", bs[a1], ",", bs[a2], ",", bs[a3], ",", bs[a4], ",", ClassName(r), "\n";
                    }
                }
            }
        }
    }
}
