// ACT-CLINEMM-VTK-04 — EXECUTION HARNESS over the GENERATED host execution-policy
// decision core.
//
// NOT the verified algorithm: it includes kernel.dfy (the model mechanically
// translated from the ACTUAL production TypeScript `evaluateEditAutoApproval`)
// and only ENUMERATES the complete declared finite domain (2 x 2 x 3 = 12) and
// PRINTS the results. It proves nothing.
//
// Every row is `inputs|outputs`, so the case KEY is unambiguous and the two
// execution streams can be compared key-by-key.
include "kernel.dfy"

function ClassName(c: EditTargetClassification): string {
    match c
    case inside => "inside"
    case outside => "outside"
    case unavailable => "unavailable"
}

// The COMPLETE observable result: the decision kind AND, for a deferred
// decision, the exact reason payload. A correct kind carrying an incorrect
// reason would not compare equal.
function DecisionName(d: EditApprovalDecision): string {
    match d
    case allow => "allow"
    case ask(reason) => "ask:" + reason
}

method Main() {
    var bs := [false, true];
    var cs := [inside, outside, unavailable];

    for editFiles := 0 to 2 {
        for editFilesExternally := 0 to 2 {
            for ci := 0 to |cs| {
                var ctx := EditApprovalContext(bs[editFiles], bs[editFilesExternally], cs[ci]);
                print bs[editFiles], ",", bs[editFilesExternally], ",", ClassName(cs[ci]), "|",
                      DecisionName(evaluateEditAutoApproval(ctx)), "\n";
            }
        }
    }
}
