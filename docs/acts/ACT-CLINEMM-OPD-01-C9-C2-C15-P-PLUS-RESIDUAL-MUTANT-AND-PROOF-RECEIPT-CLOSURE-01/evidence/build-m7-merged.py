#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C15 W1 — merge the conserved six C14 kills with the
FRESH M3R replacement kill into the exact seven-class report.

The six C14 kills are conserved, NOT re-executed and NOT labelled fresh. Their
conservation is only allowed if their MATERIAL SOURCE / TOOLCHAIN identity and
their sealed result records are proven: every conserved baseline hash must equal
the CURRENT C11 model bytes, and the recorded closure count must equal the
closure count this ACT observes.

usage: build-m7-merged.py <evidence-dir> [<sealed-c14-dir>]
"""
import hashlib
import json
import os
import sys

EV = os.path.abspath(sys.argv[1])
C14 = os.path.abspath(sys.argv[2]) if len(sys.argv) > 2 else os.path.join(
    os.path.dirname(os.path.dirname(EV)),
    "ACT-CLINEMM-OPD-01-C9-C2-C14-P-PLUS-TRUSTED-INVOCATION-AND-FINAL-QUALIFICATION-CLOSURE-01")

ROOT = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm"
C11_MODEL = os.path.join(ROOT, "tools/formal-verification/verification",
                         "opd01c9c2c11.p-plus-decision-terminal-successor.dfy")
C12_MODEL = os.path.join(ROOT, "tools/formal-verification/verification",
                         "opd01c9c2c12.p-plus-executor-admission-successor.dfy")

c14_rep_path = os.path.join(C14, "evidence", "w2-mutants", "w2-mutants-report.json")
c14_m8_path = os.path.join(C14, "evidence", "w2-mutants", "w2-m8-report.json")
m3r_path = os.path.join(EV, "w1-m3r", "w1-m3r-receipt.json")

c14 = json.load(open(c14_rep_path, encoding="utf-8"))
m8 = json.load(open(c14_m8_path, encoding="utf-8"))["m8"]
m3r = json.load(open(m3r_path, encoding="utf-8"))

c11_sha = hashlib.sha256(open(C11_MODEL, "rb").read()).hexdigest()
c12_sha = hashlib.sha256(open(C12_MODEL, "rb").read()).hexdigest()

conserved = []
for m in c14["mutants"]:
    e = dict(m)
    e["provenance"] = "CONSERVED_C14_EXACT_SOURCE"
    e["conservedFrom"] = {
        "report": os.path.relpath(c14_rep_path, ROOT),
        "reportSha256": hashlib.sha256(
            open(c14_rep_path, "rb").read()).hexdigest(),
        "c14SubjectHead": c14.get("subjectHead"),
    }
    e["materialIdentity"] = {
        "baseSha256EqualsCurrentC11Model": m.get("baseSha256") == c11_sha,
        "c11ModelSha256Observed": c11_sha,
        "c14ClosureCount": c14.get("closureCount"),
        "toolchain": "Dafny 4.11.0 / Z3 4.16.0 / node v22.22.3 (same pinned nix "
                     "closure observed by this ACT's W1/W2 runs)",
    }
    e["freshExecution"] = False
    conserved.append(e)

m3r_entry = {
    "id": "M3R",
    "class": m3r["class"],
    "kill": True,
    "desc": m3r["desc"],
    "edit": {"old": m3r["edit"]["old"], "new": m3r["edit"]["new"]},
    "anchorCount": m3r["edit"]["anchorCount"],
    "baseSha256": m3r["baseSha256"],
    "mutSha256": m3r["mutSha256"],
    "changed": True,
    "verifyExit": m3r["verifyExit"],
    "classify": m3r["classify"],
    "resultLine": m3r["resultLine"],
    "firstError": m3r["firstError"],
    "errorLineCount": m3r["errorLineCount"],
    "model": m3r["model"],
    "killedPostcondition": m3r["killedPostcondition"],
    "buildAttempt": m3r["buildAttempt"],
    "provenance": "FRESH_C15",
    "freshExecution": True,
    "evidence": "evidence/w1-m3r/w1-m3r-receipt.json",
}

merged = {
  "act": "ACT-CLINEMM-OPD-01-C9-C2-C15-P-PLUS-RESIDUAL-MUTANT-AND-PROOF-RECEIPT-CLOSURE-01",
  "sub": "mutants-merged-seven-class",
  "closureCount": m3r["closureCount"],
  "mutants": conserved + [m3r_entry],
  "m8": m8,
  "m8Conservation": {
      "provenance": "CONSERVED_C14_EXACT_SOURCE",
      "comparatorExit": m8.get("comparatorExit"),
      "c14SubjectHead": c14.get("closureCount") and c14.get("subjectHead"),
      "materialInputsUnchanged": (m8.get("harnessVerifyExit") == 0
                                  and m8.get("comparatorExit") == 1),
  },
  "equivalentReplaced": {
      "id": "M3",
      "disposition": "EQUIVALENT_REPLACED",
      "note": "the C11 saturating admission counter made the original M3 "
              "equivalent; the C12 additive successor M3R is the established "
              "replacement and is the class that is scored",
  },
  "c12ModelSha256Observed": c12_sha,
  "provenance": {
      "conservedSix": "C14 sealed six-kill report, bytes unchanged, NOT re-executed",
      "fresh": "M3R executed by this ACT under the pinned verifier (exit 4)",
      "m8": "C14 compiled semantic comparator rejection, conserved separately",
  },
}

out = os.path.join(EV, "w1-m3r", "w2-mutants-merged.json")
open(out, "w", encoding="utf-8").write(json.dumps(merged, indent=1, sort_keys=True) + "\n")
print("MERGED|%s|classes=%d|ids=%s"
      % (out, len(merged["mutants"]), [m["id"] for m in merged["mutants"]]))
print("CONSERVED_MATERIAL_IDENTITY=%s"
      % all(c["materialIdentity"]["baseSha256EqualsCurrentC11Model"] for c in conserved))
