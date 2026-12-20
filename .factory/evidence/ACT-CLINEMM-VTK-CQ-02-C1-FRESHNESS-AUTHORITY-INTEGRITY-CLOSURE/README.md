# ACT-CLINEMM-VTK-CQ-02-C1 — Freshness Authority Integrity Closure (evidence index)

DEVELOPMENT-ONLY, bounded corrective qualification. Closes the CQ-02 status
authority integrity boundaries F1–F5 and establishes ONE genuine end-to-end
CURRENT qualification witness. No push, no VSIX, no CI activation, no default
gate change, no automatic requalification.

| Identity | Value |
| --- | --- |
| ENTRY_HEAD | `3c4a4124b16817e3717aad8bb25703fb7d6b4825` |
| ENTRY_TREE | `b10ccf652e3c3a1f19058d57caa0cc64a8a88ed2` |
| SUBJECT_HEAD (qualified source subject) | `56ed97478cfc0a2a56cb1973c44075e720e795a1` |
| SUBJECT_TREE (qualified source subject) | `6c4c3aa50894448f1a600b86eebb6704207cb3a5` |
| Evidence-only publication commit | `e6226d64dcd3988bc95c1b291a566afadeb26ad3` |
| Evidence-only publication tree | `33a4d4f6174fb3a2b315d80de1528d714075e802` |

The qualified source subject is `56ed9747`; `e6226d64` is the later
evidence-only publication (genuine receipt + accepted-receipt index). The
status authority reuses the accepted scope across that change because the
EXACT required inputs agree (verified below).

## Contents

- `w1/custody-and-correction-map.md` — custody + F1–F5 semantic correction map.
- `w2/controls-census.md` — frozen 37-case expected census (27 prior + C1-01…C1-10).
- `w2/controls-observed.txt` — raw executed control output (37 pass, 0 fail).
- `w3/qualify-receipt.json` — the genuine qualification receipt (immutable bytes).
- `w3/qualify-run.log` — the genuine gate invocation log (RESULT=PASS, EXIT=0).
- `w3/qualify-receipt.sha256.txt` — receipt whole-file sha256.
- `w3/status-observation.json` / `status-observation-human.txt` — read-only CURRENT observation.
- `w3/controls-fixture-results.json` — changed-input negative + unrelated-input reuse controls.
- `w3/negative-control-receipt-sha-before.txt` / `-after.txt` — receipt unchanged by the controls.
- `w4/inventory-after-publication.txt` — full 21-subject inventory after publication.
- `w4/gate-repository-hygiene.txt` — `verify:repository-hygiene` (PASS).
- `w4/gate-extension-typecheck.txt` — extension typecheck gate.
- `w4/limitations-and-final-report.md` — legacy limitations + required final report.
