#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-24 W2 — semantic mutant generator.

Each mutant is ONE semantic weakening of aa0524.context-bound-toolchain-readiness.dfy.
The base model is copied and ONE textual change applied; the include path is
rewritten for the mutants/ directory. A mutant that fails to PARSE is a failed
mutant, not a rejected property, so the runner records the error line.
"""
import pathlib

ROOT = pathlib.Path("tools/formal-verification/verification")
BASE = ROOT / "aa0524.context-bound-toolchain-readiness.dfy"
OUT = ROOT / "mutants"

text = BASE.read_text()
text = text.replace('include "aa0523.sdt-dogfood-workload.dfy"', 'include "../aa0523.sdt-dogfood-workload.dfy"')

MUTANTS = [
    ("aa0524_m1.duplicate_key_instead_of_nine", "R1",
     '["N03", "N04", "N05", "N06", "P03", "P04", "Q03", "Q04", "Q05"]',
     '["N03", "N04", "N05", "N06", "P03", "P04", "Q03", "Q04", "Q04"]'),
    ("aa0524_m2.source_gate_removed", "R2",
     "  if obs.source != CbTrustedHost then CbUnknown\n  else if obs.tool != tool then CbUnknown",
     "  if obs.tool != tool then CbUnknown"),
    ("aa0524_m3.configuration_revision_ignored", "R3",
     "  else if obs.context.configurationRevision != c.configurationRevision then CbUnknown\n",
     ""),
    ("aa0524_m4.exit_zero_is_evidence", "R4",
     "  if obs.source != CbTrustedHost then CbUnknown\n",
     "  if obs.source != CbTrustedHost && obs.source != CbExitCode(0) then CbUnknown\n"),
    ("aa0524_m5.diagnostic_grants_authority", "R5",
     "function DiagnosticGrants(v: CbVerdict): set<string> {\n  // A diagnostic confers NO grant, whatever verdict it carries.\n  {}\n}",
     "function DiagnosticGrants(v: CbVerdict): set<string> {\n  // MUTANT: a verified-ready verdict claims a grant.\n  if v == CbVerifiedReady then {\"execute\"} else {}\n}"),
    ("aa0524_m6.no_tests_is_success", "R6",
     "predicate CbWorkloadSucceeded(r: CbWorkloadResult) {\n  r.CbVerifiedTestsPassed? && r.count > 0\n}",
     "predicate CbWorkloadSucceeded(r: CbWorkloadResult) {\n  (r.CbVerifiedTestsPassed? && r.count > 0) || r.CbNoTestFiles?\n}"),
    ("aa0524_m7.path_label_disclosed", "R7",
     "function CbSanitize(s: string): string {\n  if PathLike(s) then \"REDACTED\" else s\n}",
     "function CbSanitize(s: string): string {\n  s\n}"),
]

for name, prop, old, new in MUTANTS:
    if old not in text:
        raise SystemExit("MUTANT_ANCHOR_MISSING " + name)
    mutated = text.replace(old, new, 1)
    if mutated == text:
        raise SystemExit("MUTANT_NO_CHANGE " + name)
    (OUT / (name + ".dfy")).write_text(mutated)
    print(f"WROTE {name} {prop}")
