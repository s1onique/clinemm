#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-33-C2 W2 -- emit the exact per-mutant mutation site record.

For every M01-M09, re-verify that the exact old text occurs EXACTLY ONCE in the
FROZEN original (never modified) and emit the exact before/after diff. This is a
transcription-free record of the mutation actually applied by the campaign.
"""
import json
import os
import sys

SRC = (
    "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/"
    "tools/formal-verification/verification"
)
OUT = sys.argv[1] if len(sys.argv) > 1 else None

SITES = [
    ("M01", "F1", "aa02c3c4.residual-opaque-authority.dfy",
     "aa02c3c4.residual-opaque-authority.dfy",
     "  case NotSingleAndChain => !hasR0PathBearingLeaf",
     "  case NotSingleAndChain => true",
     "B3_CwdCompositionIneligibleRefuses"),
    ("M02", "F3", "aa0524.context-bound-toolchain-readiness.dfy",
     "aa0524.context-bound-toolchain-readiness.dfy",
     "  if obs.source != CbTrustedHost then CbUnknown",
     "  if false then CbUnknown",
     "R4_UntrustedSourceNeverEstablishesReadiness"),
    ("M03", "F3", "aa0532c3c2.actual-execution-context-composition.dfy",
     "aa0532c3c2.actual-execution-context-composition.dfy",
     "  else if obs.revision != ctx.revision then R_Unknown",
     "  else if false then R_Unknown",
     "F4_RevisionChangeRefuses"),
    ("M04", "F4", "aa0532c3c2.actual-execution-context-composition.dfy",
     "aa0532c3c2.actual-execution-context-composition.dfy",
     "  else if !obs.granted then R_Unknown",
     "  else if false then R_Unknown",
     "F4_RevokedGrantRefuses"),
    ("M05", "F2", "aa0532c4c3.w02-receiving-projection.dfy",
     "aa0532c4c3.w02-receiving-projection.dfy",
     "    if MayDispatch(request, resp, alreadyConsumed) then",
     "    if true then",
     "R1_PendingHasNoAttempt"),
    ("M06", "F2", "aa0532c4c3.w02-receiving-projection.dfy",
     "aa0532c4c3.w02-receiving-projection.dfy",
     "      if prepareSucceeds then Effect(1, 1) else Effect(1, 0)",
     "      if prepareSucceeds then Effect(1, 1) else Effect(1, 1)",
     "R2_MatchedApprovalBlockedPrepareAttemptsWithoutStart"),
    ("M07", "F4", "aa0532c3c2.actual-execution-context-composition.dfy",
     "aa0532c3c2.actual-execution-context-composition.dfy",
     "function SameMaterial(a: EnvMaterial, b: EnvMaterial): bool {\n  a == b\n}",
     "function SameMaterial(a: EnvMaterial, b: EnvMaterial): bool {\n  a.route == b.route\n}",
     "F2_CaptureWithoutObservableRouteIsWithheld"),
    ("M08", "F4", "aa0526c1.generic-execution-and-structured-results.dfy",
     "aa0526.cq-dogfood-workload.dfy",
     "  so.producerExitObserved && so.producerExit == 0 && ProcessSucceeded(o.terminal)",
     "  so.displayedExit == 0",
     "G2_WrapperDisplayedZeroIsNotProducerSuccess"),
    ("M09", "F4", "aa0526c1.generic-execution-and-structured-results.dfy",
     "aa0526c1.generic-execution-and-structured-results.dfy",
     "  fullyVisited &&\n  DistinctSeq(expected) &&",
     "  DistinctSeq(expected) &&",
     "G3_PartialScanCannotClaimExact"),
]

records = []
ok = True
for key, fam, model, mutfile, old, new, want in SITES:
    path = os.path.join(SRC, mutfile)
    with open(path, "r", encoding="utf-8") as fh:
        txt = fh.read()
    n = txt.count(old)
    if n != 1:
        ok = False
    records.append(
        {
            "id": key,
            "contractFamily": fam,
            "verifiedModel": model,
            "mutatedFile": mutfile,
            "occurrencesInFrozenOriginal": n,
            "oldText": old,
            "newText": new,
            "intendedFailingLemma": want,
        }
    )

doc = {
    "act": "ACT-CLINEMM-AA-05-33-C2-EXECUTABLE-WITNESS-MUTATION-AND-CORRESPONDENCE-CLOSURE-01",
    "panel": "W2/M01-M09",
    "tool": "dafny 4.11.0",
    "options": "none (default `dafny verify <model>` in a disposable copy directory)",
    "everySiteUniqueInFrozenOriginal": ok,
    "sites": records,
}
text = json.dumps(doc, indent=2) + "\n"
if OUT:
    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write(text)
print("sites=%d unique=%s" % (len(records), ok))
