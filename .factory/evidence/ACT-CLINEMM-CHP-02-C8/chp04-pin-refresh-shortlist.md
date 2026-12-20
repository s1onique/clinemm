# CHP-04 pin-refresh shortlist (claims that need a newer bound pin before a current public answer)

A pin refresh binds a new comparison pin with exact commit/tree identity before any claim or experiment that
depends on code newer than the frozen pin. Do not test a different version under an old identity.

1. cm.verification.baseline (HIGHEST priority — the only remaining UNQUALIFIED ID)
   - Conserve C2's UNQUALIFIED / KEEP decision at clinemm-current 20a7e051 (pure relation present, no established
     production settlement authority).
   - Newer BRQ production admission/settlement authority is a refresh lead ONLY; it was not used as authority here.
   - Required in CHP-04: independently bound successor ClineMM comparison pin + the authoritative admission/settlement
     production path, then re-adjudicate this single ID.

2. Recent host-gate work (ClineMM)
   - Any host-gate changes after 20a7e051 may change policy.directory / policy.permissions / cm.sandbox behavior and
     installed-default readings. Refresh before claiming installed behavior.

3. BRQ-adjacent verification/evidence mechanisms
   - Re-bind the verification/evidence surfaces actually implemented after 20a7e051 before comparing to C2's baseline.

4. CQ (ClineMM quality/verification work)
   - If a current public answer cites CQ, refresh to a pin containing it; it is not present at 20a7e051.

5. HAA / LQA work (ClineMM)
   - Re-bind HAA/LQA mechanisms to a successor pin before citing them; they are not adjudicated at 20a7e051.

6. OpenCode stable successor
   - opencode-v2.6.6 (bd15a6c1) is the frozen stable pin; opencode-dev 285ae0a4 was observed only and is NOT a
     comparison subject. A newer OpenCode stable release would need its own resolved commit/tree before any claim
     about managed policy, provider policy, sandbox, provider capture or provenance.

7. Installed/armed activation (both hosts)
   - C8 evidence is static. Installed defaults for the gated capabilities (cm.sandbox, cm.capture.provider,
     obs.trace, and ClineMM beta desktop UX) require a pinned installed artifact path in a later authorized step.

Note: no advance of any pin was performed in C8; all four pins were resolved and preserved.
