# AA-05-34-C4 — W3 SEMANTIC MUTATION CAMPAIGN (M01–M10 + M05b)

ACT: ACT-CLINEMM-AA-05-34-C4-PAIRED-EFFECTIVENESS-AND-FORMAL-QUALIFICATION-CLOSURE-01

Driver: `tools/formal-verification/verification/aa0534c4-mutation-campaign.sh`
Subject (frozen, never modified): `tools/formal-verification/verification/aa0534c4.dafny-readiness-and-effective-projection.dfy`
Subject SHA-256: `389272f60dbac155d871367f85db99deed1a258d97253893c0b4cd2944e56157`

## Discipline applied

- Every mutant is ONE-SITE semantic change on an ISOLATED, ACT-OWNED TEMP COPY
  (`_aa0534c4_mut_.dfy`) beside the successor (so the relative `include` chain
  resolves). The copy is removed on exit and is never committed — no
  intentionally-failing Dafny file exists in the tree, so no default gate can
  pick one up.
- KILLED = `dafny verify` exits non-zero with a **VERIFICATION** error AND the
  mapped intended lemma is among the failing lemmas. A parse/type error, timeout,
  crash or unrelated ambient failure is classified `PARSE_OR_TYPE` / `OTHER` and
  never counted as a kill.
- The campaign re-runs the unmutated baseline verify AND a separate audit at the
  end and compares the SHA-256 with the start value.

## Result (final run, command job cmd_my6d1s9oz1sitlo3)

`AA0534C4_MUT|summary|total=11|kills=11`

| ID | Essential semantic mutation applied | Mutant sha (16) | exit | kind | KILLED | Intended lemma hit |
| --- | --- | --- | --- | --- | --- | --- |
| M01 | `DCatalog()` loses the sixth identity | 2b841924b63ff48f | 4 | VERIFICATION | YES | D1_CatalogIsOldUnionDafny |
| M02 | launch gate ignores argv / shell / path boundary | 35205fc28f4f38f5 | 4 | VERIFICATION | YES | D1_ArbitraryArgvNeverLaunches |
| M03 | grant membership no longer required for a sixth-identity start | 672f26d63f47ab3a | 4 | VERIFICATION | YES | D2_OldSubsetGrantNeverStartsDafny |
| M04 | `dafny` identity evidence no longer required for a positive | 65ab5feed7619246 | 4 | VERIFICATION | YES | D4_MalformedDafnyEvidenceIsNotPositive |
| M05 | effective-context binding comparison removed (foreign same-label positive) | 405e27e6de725185 | 4 | VERIFICATION | YES | D5_ForeignBindingWithEqualLabelsNeverPositive |
| M05b | independently resolved request binding never stated (C2 false-negative) | 6fbe323e45d61d7a | 4 | VERIFICATION | YES | D5_MatchedAcceptedFreshBindingProjectsKnownAvailable |
| M06 | provider lifecycle presentability no longer enforced | cd3318592a8fc392 | 4 | VERIFICATION | YES | D5_DisposedProviderNeverPositive |
| M07 | passive trigger allowed to start a verification | 6cb5574ad9414b68 | 4 | VERIFICATION | YES | D6_StatusReadTriggerStartsNoVerification |
| M08 | readiness status confers an execution grant | bcc78f7ea39a2eb7 | 4 | VERIFICATION | YES | D6_StatusConfersNoAuthority |
| M09 | unestablished effective context admitted instead of withheld | e408ef461a936e04 | 4 | VERIFICATION | YES | D5_UnestablishedNativeContextStaysUnknownEvenWithHostPositive |
| M10 | unaccepted observation may be visibly ready | dabe4912ff2efbce | 4 | VERIFICATION | YES | D5_UnacceptedObservationNeverPositive |

Counts: 11 primary required families attempted, 11 KILLED, 0 SURVIVED,
0 INVALID (parse/type), 0 NOT_RUN (site missing). No extra variant was counted
in place of a family.

## Two bounded ACT-owned campaign corrections (both comparator/roster defects, not proof weakening)

1. Lemma capture bound: the classifier originally read only the first 8 failing
   error lines, so for M04 the expected lemma (reported later in the output) was
   missed and the run read 9/11. Bound raised to 80. The mutant's verification
   failure was genuine in both runs.
2. M05b expected-lemma mapping: M05b was mapped to `D5_MatchedPositiveIsLive`.
   That general lemma stays provable under M05b because its premise
   `r.effectiveBinding == DBindingOf(req.effective)` forces the record binding to
   the empty string, which the mutated projection still matches. The mutation
   genuinely kills the CONCRETE matched-positive reachability proof
   (`D5_MatchedAcceptedFreshBindingProjectsKnownAvailable`, the E01 liveness
   lemma), so the mapping now names that lemma. No proof, model or contract was
   weakened and no expected outcome was relaxed; the mutant's semantics are
   unchanged between runs (same mutant sha 6fbe323e45d61d7a).

## Baseline restoration and independent re-verification

- `AA0534C4_MUT|restored|modelSha256=389272f60dbac155d871367f85db99deed1a258d97253893c0b4cd2944e56157|unchanged=YES`
- Fresh `dafny verify` on the restored frozen successor:
  "Dafny program verifier finished with 86 verified, 0 errors".
- Separate `dafny audit` on the restored frozen successor:
  "Dafny auditor completed with 0 findings".

The wrapper diagnostic `outcome=CONTAINMENT_UNAVAILABLE / readiness=UNKNOWN`
persists on these invocations and is recorded separately from the child exit in
`w2-formal/roster.md`; no containment PASS is claimed.
