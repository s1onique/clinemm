// VTK-02 W3.2/W3.4 — EXECUTION HARNESS over the GENERATED model.
//
// This file is NOT the verified algorithm: it `include`s kernel.dfy (the model
// mechanically translated from the production TypeScript) and only ENUMERATES
// inputs and PRINTS results. The algorithm under test is the generated one.
//
// Output format is one case per line: enabled,grace,recovery,credits,budget
// Dafny `int` prints as an exact decimal string, so arbitrary-precision
// values are NOT coerced into a JavaScript number before comparison.
include "kernel.dfy"

method Main() {
    var enables := [false, true];
    var graces := [-2, -1, 0, 1, 2, 3];
    var recoveries := [-2, -1, 0, 1, 2, 3];
    var credits := [-2, -1, 0, 1, 2, 3, 4];
    for e := 0 to |enables| {
        for g := 0 to |graces| {
            for r := 0 to |recoveries| {
                for c := 0 to |credits| {
                    var policy := ProgressSensitiveRenewalPolicy(enables[e], graces[g], recoveries[r]);
                    var budget := renewalBudget(policy, credits[c]);
                    print enables[e], ",", graces[g], ",", recoveries[r], ",", credits[c], ",", budget, "\n";
                }
            }
        }
    }
}
