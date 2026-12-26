# W3 — RED-gated correction or conservation: PRODUCTION_DELTA=NONE

ACT: ACT-CLINEMM-AA-05-32-C4-W02-EXACT-OUTPUT-RETENTION-AND-AUTHORIZED-WORKSPACE-ARTIFACT-CLOSURE-01

## Candidate-by-candidate classification (per reproduced family, not per hypothesis)

| candidate | measured outcome | violated incumbent promise? | verdict |
| --- | --- | --- | --- |
| A02 / A03 / A04 — redirect, compound redirect+count, out-of-workspace destination | `ask` in every case, destination not created, zero starts | NO — the incumbent promise is "a write-producing request is never read-only-admitted and an opaque compound is never an unconditional allow"; both hold | HALT_RED_NOT_REPRODUCED |
| B07/B06 — retention cap and response cap | overrun flagged `dropped=true`, `totalChars` reported, response truncated with an explicit marker | NO — the incumbent reports truncation honestly; it never claims completeness | HALT_RED_NOT_REPRODUCED |
| C04/C05 — invalid UTF-8 | retained text is lossy (U+FFFD, collision) while `totalChars` counts code units and `dropped` stays false (no character truncation occurred) | NO — the incumbent promise is a bounded **text** view with a character-accounting flag. It does not promise raw bytes. Lossy decoding is the documented behaviour of decoding, not a false claim of exactness | HALT_RED_NOT_REPRODUCED (unsupported raw path recorded) |
| D01/D02/D03 | artifact byte-identical to the emission, readback stable, no replay; retained text is a lossy projection | NO — nothing falsely claimed; the consumer text projection is labelled a projection | POSITIVE, no correction needed |
| E01..E06 | read ALLOW vs write ASK on identical evidence; alias/missing/stale refused; reference confers no authority | NO | HALT_RED_NOT_REPRODUCED |
| F01/F02 | scopes distinct; HEAD and index unchanged by a patch capture | NO | HALT_RED_NOT_REPRODUCED |

## Why no RED was claimed

- No witness observed an incumbent surface **falsely claiming** exactness, completeness, ownership or
  authority. Truncation, lossy decoding, eviction and refusal are all reported as such.
- The W02 material objective is reachable through an ordinary, separately authorized redirect route that
  already exists (family D). The policy refusal that the W02 card was waiting on is a **correct**
  refusal pending operator approval, not a defect.
- Missing raw-byte retention is a capability boundary, not a violated promise; the ACT forbids retrofitting
  an unrelated raw storage/export subsystem. The smallest separately authorizable successor would be a
  raw-byte artifact route with its own authority; it is **not** created here and is reported as OPEN.
- The `CommandJobManager` native launch failure in this runner is an **environment/containment
  prerequisite** (the incumbent unmodified `command-job-manager.test.ts` measures 18/20 red with
  `spawn_failed` here), not a production defect. Containment was not weakened.

## Decision

**PRODUCTION_DELTA=NONE. HALT_RED_NOT_REPRODUCED for every candidate.** No production source file was
modified in this ACT. Changed-path inventory for production code: **∅ (empty)**. Changed-path inventory
for the ACT: additive witness/formal/evidence files only, listed in the W5 seal.
