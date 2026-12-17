# ACT-CLINEMM-EAC-TOCA-C4 — Experiment Matrix

Subject: HEAD `1470090334b87516ae4ae701f97330d60190eb03` / tree `0a9b1279462050f9b129ac66f3949dab47086b7a`
(qualification subject; evidence-only closure commit follows).
Entry: HEAD `3a694a286a910de92915124e62f6e0d9cec2291f` / tree `26d842ebfeed036508855d22dfb2cddcc248053d`.

## D01–D08

| ID | Status | Label | Evidence pointer |
| --- | --- | --- | --- |
| D01 | PASS | REAL_PRODUCTION_SEAM + SYNTHETIC_REAL populations | receipt-c4-probes-vitest.log (pressure probe D01) |
| D02-A legacy no-permit | PASS boundary characterization | REAL_PRODUCTION_SEAM + STRUCTURAL (S3 boundary) | receipt-c4-probes-vitest.log (pressure probe D02-A) |
| D02-B legacy no-permit reclaimed | PASS boundary characterization | REAL_PRODUCTION_SEAM + STRUCTURAL | receipt-c4-probes-vitest.log (pressure probe D02-B) |
| D02-C real permit admission | PASS | REAL_PRODUCTION_SEAM | receipt-c4-probes-vitest.log (pressure probe D02-C) |
| D03 | RED (unchanged) → PASS (repair) | REAL_PRODUCTION_SEAM | receipt-c4-probes-vitest.log (pressure probe D03); repair §3 of terminal-report.md |
| D04 | PASS | REAL_PRODUCTION_SEAM | receipt-c4-probes-vitest.log (pressure probe D04) |
| D05 | NOT_EXECUTED | — | reopen: drive real BCB continuation policy with repeated unavailable |
| D06 | PASS | CONNECTED_PRODUCTION_SEAM | receipt-c4-probes-vitest.log (composition probe D06) |
| D07 | PASS | CONNECTED_PRODUCTION_SEAM | receipt-c4-probes-vitest.log (composition probe D07) |
| D08 | NOT_EXECUTED | — | reopen: real same-task successor with deferred observation |

## K01–K14 (C4 obligations)

| Req | Status | Evidence / note |
| --- | --- | --- |
| K01 owned/foreign settlement control | PASS (partial) | C2 probe A01 control; D06 (owned-only); foreign control in D01 |
| K02 primary/secondary bounds + exact membership | PASS | C2/C3 controls + D01 exact counts |
| K03 all-backed A09 + forced no-evidence | PASS | C3 probe RED-U / RED-U forced no-evidence re-run GREEN |
| K04 unbacked inverse ordering | PASS | C2/C3 controls + D02-B/C |
| K05 mixed population + delayed registration | PASS (real admission) | D02-C; D02-A/B boundary |
| K06 receipt absent, snapshot present | PASS | C2 controls; D04 |
| K07 receipt retained, snapshot evicted | PASS (incumbent) | C2/C3 controls; D07 eligible identity |
| K08 both sources absent typed unavailable | PASS | C3 probes; D01; K12 unavailable arm |
| K09 duplicate/wrong-tool/error/owner/stale, once settlement | PASS (partial) | C2/C3 probes + D04 repeat; D08 not executed |
| K10 D05 BCB bounded recovery/intervention | NOT_EXECUTED (mandatory) | reopen: real continuation decision loop; incumbent chrj01 RJ-04 12/12 PASS |
| K11 D04 legitimate recovery / intervention-only | PASS (partial) | D04; operator-only contract not driven |
| K12 real runtime-builder + callback both arms | PARTIAL | D06 + K12 unavailable arm EXECUTED; runtime-builder `defaultElmAuthority` not exercised (legacy authority in harness) |
| K13 D01–D04 bounds/conservation/precedence/cleanup | PASS | D01–D04 |
| K14 Branch B regression + C3 38-witness coverage | PARTIAL | affected incumbent 29/31 pass (hbop01 8 known baseline failures); Branch B 26/26 NOT_EXECUTED in C4 |

## W4 original A arms (A01–A09)

| Arm | Status | Note |
| --- | --- | --- |
| A01 | REUSED (C2 probe GREEN on C4 subject) | not re-authored |
| A02 | REUSED (D06 allOutstanding:true, 5 jobs) | — |
| A03 | PARTIAL | D04 repeat / D01 controls; no explicit duplicate reordering matrix |
| A04 | PARTIAL | D01/D02 pressure supplements C2/C3 cap controls |
| A05 | NOT_EXECUTED | — |
| A06 | NOT_EXECUTED | — |
| A07 | PARTIAL | D07 mixed unavailable/eligible |
| A08 | NOT_EXECUTED | — |
| A09 | REUSED (C3 all-backed probe GREEN) | not composed with five measured jobs |

ORIGINAL_RED_A = NOT_EXECUTED.
Historical causality = UNESTABLISHED.

## Gates

| Gate | Result | Receipt |
| --- | --- | --- |
| Probes (C2+C3+C4) | 22/22 PASS exit 0 | receipt-c4-probes-vitest.log |
| Incumbent suites | 29 pass, hbop01 8 known baseline failures | receipt-c4-incumbent-vitest.log |
| Extension typecheck | exit 0 | receipt-c4-typecheck.log |
| Repository hygiene | PASS exit 0 | receipt-c4-repo-hygiene.log |
