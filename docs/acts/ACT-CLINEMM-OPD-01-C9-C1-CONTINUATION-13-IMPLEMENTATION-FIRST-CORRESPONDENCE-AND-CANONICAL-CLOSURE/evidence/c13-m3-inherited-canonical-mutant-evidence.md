# C13 M3 — inherited mutant evidence accepted as evidence (not re-authored)

ACT: ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13. Qualification-only, `PRODUCTION_DELTA=NONE`.

The ACT directs: *"accept evidence of 24 prior self-authored kills and 25 inherited
canonical rejects, do not invent new copies of already effective mutants"*. This file
records the **inherited-canonical** component and the **prior self-authored** component
as cited evidence from the predecessor ACT (C11), rather than re-authoring copies.

## Inherited canonical mutants — 25 rejects (cited, counted from the logs)

Read from `ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-11-…/evidence/`:

| Source log | Entries | Observed |
| --- | --- | --- |
| `c11-w3c-inherited-canonical-c3c3-mutants.log` | 10 | each verifier run reports errors, e.g. `opd01c3c3_m1.session_only_lookup.dfy` 2 verified / 1 error, `opd01c3c3_m2.request_treated_as_applied.dfy` 0 verified / 1 error, `opd01c3c3_m3.false_detail_linkage.dfy` 1 verified / 1 error, `opd01c3c3_m10.invalid_scalar_discards_siblings.dfy` 2 verified / 1 error |
| `c11-w3c-inherited-canonical-c5c5-mutants.log` | 12 | each reports errors, e.g. `opd01c5c5_m1.digest_ignored.dfy` 57 verified / 4 errors, `opd01c5c5_m10.empty_roster_passes.dfy` 59 / 2, `opd01c5c5_m11.idle_predicate_generalized.dfy` 59 / 2, `opd01c5c5_m12.diagnostic_side_effect.dfy` 58 / 4 |
| `c11-w3c-inherited-canonical-c8-mutants.log` | 3 | each reports 1 error: `opd01c3c8_m1.late_filter_after_translation.dfy` 31 / 1, `opd01c3c8_m2.wrong_generation_marker.dfy` 31 / 1, `opd01c3c8_m3.single_predecessor_start_adoption.dfy` 31 / 1 |
| **Total** | **25** | all rejected (non-zero errors) |

These 25 are accepted **as evidence**; no copies were authored in C13.

## Prior self-authored kills — 24 (cited)

`c11-w3c-mutant-summary.txt` enumerates the predecessor's own C11 mutant set (M1…M6c),
each with its observed outcome, e.g. `M1-omit-valid-pending-start-transfer` 46 verified
/ 3 errors, `M2-admit-displaced-start` 48 / 1, `M3-admit-non-aborted-terminal` 69 / 1,
`M4b-authority-generation-ignored` 21 / 1, `M6c-publish-on-discard` 19 / 4, plus the
two **survivor** classifications reproduced in C13
(`M3-admits-SURVIVOR-c8model` 31 / 0; `M4-NOT-INVOKED-survivor` 58 / 0) and the
executable-mismatch kill `M6b-conflation-EXECUTABLE-MISMATCH`. The 24 entries are the
prior self-authored kills the ACT says to accept rather than duplicate.

## What C13 itself added (not a copy of the above)

Four mutants were re-authored **only** because the ACT names them explicitly as still
outstanding on the final closure, and because they target relations this ACT's models
are built on:

| C13 mutant | Observed on the current subject | Outcome |
| --- | --- | --- |
| M1 `TrustedActivation` omits the `CommittedStreaming` leg (c5) | c5 41 verified / 7 errors (exit 4); c10 21 / 1 (exit 4) | **KILLED** |
| M2 displaced slot wrongly rejects any run id ≤ displaced (c8 `BindStart`) | c6 40 verified / 1 error (exit 4); c10 22 / 0 unaffected | **KILLED** at the F2 model |
| M3 `C8.Admits` always-true | 31 verified / 0 errors | **vacuity survivor** (discharged in `c13-m3-m3-m4-survivor-discharge.md`) |
| M4 `ReleaseEligible` generation equality removed | c4 58 / 0, c10 22 / 0, harness 9 / 0 | **NOT INVOKED** (no call site in the closure) |

All four ran on disposable scratch trees under `/tmp/c13-m3/mut*`, with repository bytes
untouched (working tree clean after every run), and the M2 first attempt was
ill-formed (type-resolution error, EXIT=2) and was discarded — **not** counted as a kill.

## Notes carried forward

* `dafny verify <harness>` does **not** re-verify included modules; the closure receipt
  `c13-m3-closure/c13-closure-identity-receipt.json` therefore binds per-module verify
  and audit results for all 9 closure modules.
* Compilation is deterministic: the C13 harness rebuilds to the same 172818-byte
  artifact with SHA-256 `d250bd9758d6d33e7c4eb4cbdb8e71b77fb04e4a3c56ee105a57e8e122bc59c6`.
