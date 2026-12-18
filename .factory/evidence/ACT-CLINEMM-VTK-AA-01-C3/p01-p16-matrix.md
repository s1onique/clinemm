# P01–P16 + auxiliary controls — C3 correspondence matrix (honest status)

This session did NOT execute a new C3 production-correspondence harness. Prior C1 component evidence is
retained (it counted coordinator affirmative returns, not irreversible execution). The rows below record
that accurately: only `DECISION` observations inherited from C1 exist; `EXECUTION` and `PROJECTION` are
NOT_ESTABLISHED. Source chain read at the qualification subject (see terminal report).

| ID | Status | Note |
| --- | --- | --- |
| P01 | PARTIAL | C1 production-seam test P02/P03 pass on corrected subject; C1 M-CAUSAL lower-level reversion preserved; controller-level reversion through dispatch boundary NOT executed in C3 |
| P02 | PARTIAL | C1: 7/7 suite passes (coordinator returns allow, no pending) — irreversible execution not counted |
| P03 | PARTIAL | C1: model requires_approval=true stripped under ALL — coordinator-level only |
| P04 | PARTIAL | C1 P04 conservation: hard deny deny, approved false — no real launch counted |
| P05 | PARTIAL | C1: real pending card; YES settles + allow; NO rejected. Dispatch boundary not counted |
| P06 | NOT_ESTABLISHED (source-derived exclusion) | no production BlockedAsk / separate-authority seam identified; production encodes non-waivable classes as DENY; no C3 executed boundary control |
| P07 | NOT ESTABLISHED | committed projection not exercised in C3 |
| P08 | PARTIAL | C1 P08 stale session binding -> ASK (mode binding only) |
| P09 | NOT ESTABLISHED | duplicate response / retry at dispatch boundary not executed in C3 |
| P10 | NOT ESTABLISHED | same-text distinct occurrences at dispatch boundary not executed in C3 |
| P11 | NOT ESTABLISHED | pre-boundary cancel/revoke not executed in C3 |
| P12 | NOT ESTABLISHED | completed background job + subsequent eligible command not executed in C3 |
| P13 | NOT ESTABLISHED | independent pending surviving auto-dispatch not executed in C3 |
| P14 | PARTIAL | C1 P14 outside-workspace operand -> ask (subset only) |
| P15 | NOT ESTABLISHED | projection provenance not executed in C3 |
| P16 | NOT ESTABLISHED | fresh subsequent occurrence after settlement not executed in C3 |
| C-SAFE-ONLY | PARTIAL | C1 safe-only passes |
| C-MANUAL-NO-OVERRIDE | PARTIAL | C1 manual base without override ASK |
| C-DENY | PARTIAL | C1 P04 hard deny |
| C-SEATBELT | NOT ESTABLISHED in C3 | no C3 run |
| C-PATH-MISSING / C-PATH-OUTSIDE | PARTIAL | C1 P14 subset only |
| C-MKTEMP-EVIDENCE-SCOPE | NOT ESTABLISHED in C3 | no C3 probe-count evidence |
| C-BASELINE | ESTABLISHED for source gates | hygiene PASS, typecheck PASS, AA vitest 14/14 |

Consequence: parent D2 NOT reached; disposition D6 with reopen condition in `terminal-report.md`.
