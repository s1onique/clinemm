# W4 — affected formal executable renewal and semantic mutations

ACT: AA-05-34-C5 W4 (`c5-formal-renewal`). Dafny 4.11.0.

## Fresh verify + separate audit on new/changed C5 files

All fresh on the actual governing C5 composition (C4 model BYTE-IDENTICAL,
unmodified; includes resolved from the same directory):

| File | dafny verify | dafny audit |
| --- | --- | --- |
| `aa0534c5.correspondence-adapter.dfy` (job `cmd_my6emu4nshwp08nx`) | **8 verified, 0 errors**, child exit 0 | **0 findings** (job `cmd_my6emu4n4h5u4wom`) |
| `aa0534c5.correspondence-harness.dfy` (job `cmd_my6emu4n1m67k4cn`) | **5 verified, 0 errors**, child exit 0 | **0 findings** (job `cmd_my6emu4n0rwfnbs1`) |

Verification and audit are different checks (Dafny Reference): the audit is
reported separately and shows 0 findings; no suppression applied.

Honest toolchain classification: the two verify invocations emitted wrapper
`CONTAINMENT_UNAVAILABLE reported=OTHER_COMMAND_FAILURE readiness=UNKNOWN`
(distinct from the measured child exit 0 / verified counts). Containment PASS
is NOT claimed.

## Mandatory 11 semantic mutants (M01–M10 + M05b) — fresh, 11/11 killed

Command: `bash tools/formal-verification/verification/aa0534c4-mutation-campaign.sh`
(job `cmd_my6en1p0pdq7rw7d`). Each mutant is ONE semantic site change applied to
an ISOLATED temp copy (`_aa0534c4_mut_.dfy`) of the C4 model (the underlying C4
semantics the C5 composition includes byte-identically); the frozen model is
never modified and the temp copy is removed on exit.

```
AA0534C4_MUT|baseline|modelSha256=389272f6... (unchanged)
M01 catalog loses sixth identity                 killed=YES (D1_CatalogIsOldUnionDafny)
M02 launch gate ignores argv/shell/path          killed=YES (D1_ArbitraryArgvNeverLaunches)
M03 grant membership not required                killed=YES (D2_OldSubsetGrantNeverStartsDafny)
M04 dafny identity evidence not required         killed=YES (D4_MalformedDafnyEvidenceIsNotPositive)
M05 binding comparison removed                   killed=YES (D5_ForeignBindingWithEqualLabelsNeverPositive)
M05b resolved request binding never stated       killed=YES (D5_MatchedAcceptedFreshBindingProjectsKnownAvailable)
M06 lifecycle presentability no longer enforced  killed=YES (D5_DisposedProviderNeverPositive)
M07 passive trigger may start                    killed=YES (D6_StatusReadTriggerStartsNoVerification)
M08 readiness confers execution grant            killed=YES (D6_StatusConfersNoAuthority)
M09 unestablished admitted instead of withheld   killed=YES (D5_UnestablishedNativeContextStaysUnknownEvenWithHostPositive)
M10 unaccepted observation visibly ready         killed=YES (D5_UnacceptedObservationNeverPositive)
AA0534C4_MUT|summary|total=11|kills=11
AA0534C4_MUT|restored|modelSha256=389272f6...|unchanged=YES
restored verify: 86 verified, 0 errors; audit: 0 findings
```

No survivor, no invalid/parse kill, no not-run; every kill is a VERIFICATION
failure at the mapped intended lemma.

Birthday-counter for the C5 ADAPTER's NEW invariants (separate numerator from the
mandatory 11). Command: `bash tools/formal-verification/verification/aa0534c5-mutation-check.sh`
(job `cmd_my6epbchjrz7abaz`); isolated temp copy `_aa0534c5_mut_.dfy`, frozen
C5 adapter never modified:

```
CM1 label-only branch removed                       killed=YES (C5LabelOnlyNeverPromotes)
CM2 C5FromC4 loses bound binding                    killed=YES (C5Conservation)
restored|adapterSha256=12e67f97...|unchanged=YES ; restored verify 8 verified, 0 errors
```

So the C5 successor's added invariants (conservation + label-only discrimination)
are executable-proof sensitive at their real sites.

## Conservation of frozen artifacts

- C4 model sha256 `389272f60dbac155d871367f85db99deed1a258d97253893c0b4cd2944e56157`
  — unchanged before/after the campaign.
- C5 adapter sha256 `12e67f978a2fb8813376172a9ef68cdef21d3c2d970185e3130075cbac619ac9`
  — unchanged before/after the C5 check.
- No production blob, corpus or prior C4 evidence was modified.
