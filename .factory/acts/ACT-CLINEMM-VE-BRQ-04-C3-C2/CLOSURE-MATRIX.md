# ACT-CLINEMM-VE-BRQ-04-C3-C2 — S01–S07 / Q01–Q12 closure matrix

Label: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL (disposable local git fixtures, genuine committed-subject Bun runs, real compiled Elm kernel + TS bridge + durable v4 sidecar). NOT LIVE.
Final subject: SUBJECT_HEAD `fbe2fef7d189692c49171b88ce368116ab874efa`, SUBJECT_TREE `2146d681a8c4512bdb313701930c25c5a8363f9f`.
All rows were executed on this exact source (`/tmp/c3c2-final-ts.log` -> `raw-ts-suites.log`, 8 files / 85 tests green; CSQ02A 29/29 -> `raw-csq02a.log`).

Predecessor correspondence: C3 roster Q01–Q12 (labels and normative definitions preserved from `.factory/acts/ACT-CLINEMM-VE-BRQ-04-C3/Q-MATRIX.md`); C3-C1 repaired the settlement authority and added S04/S05; C3-C2 adds S02/S03/S06 composed witnesses and closes the roster.

| S / Q | Requirement (normative) | Production owner | Witness (file :: test) | Expected / observed | Effect / receipt |
| --- | --- | --- | --- | --- | --- |
| S01 = Q01 | Clean comparable pair -> PASS, one typed relative receipt, not absolute; repeat-consistency satisfied | coordinator + settlement mapping + Elm `consume_verification` | brq04c3 :: Q01 | PASS committed | `rel-receipt-q01`, `relativeResult=pass`, criterion `baseline_relative`, epoch 1, transition `session-brq04c3-q01:4:consume_verification` |
| S01 = Q02 | Genuine failing pair -> BASELINE_PRESERVED; absolute validator still refuses BOTH failing manifests; durable readback; repair PASS does not advance admitted baseline | same + `validateCommittedSubjectQualificationEvidence` | brq04c3 :: Q02 | BASELINE_PRESERVED committed; absolute validator returns valid=false for baseline AND candidate; new coordinator restores criterion/result/full binding | `rel-receipt-q02`, `relativeResult=baseline_preserved`; absolute refused |
| S01 = Q03 | Repair/reduction -> PASS; no baseline replacement / epoch advance | settlement mapping | brq04c3 :: Q03 | PASS; `comparisonEpoch=1`; authority epoch unchanged | committed `rel-receipt-q03` |
| S02 (new) | Composed assurance + evidence compatibility: unsupported applicable assurance FAIL-CLOSED; adjacent admitted host-verification control settles; repeat consistency; environment identity bounded, not OS isolation | baseline-relative-settlement + observation authority | brq04c3c2 :: S02 (2 tests) | (a) `executable_verification` obligation (admitted under kernel gate `qualificationRequirement=executable_qualification_required`) refuses `relative_settlement_ineligible:no host-owned assurance mapping for requirement: executable_verification`, zero effect; adjacent `host_verification` control commits PASS. (b) contradictory baseline observations refused `baseline_observations_inconsistent`; environment identity `bro-owned-environment:<policy>:<executableDigest>:<checkDefinitionDigest>`; altered retained artifact refuses `relative_settlement_authority_unresolved:observation_not_host_bound`, zero effect | refusal zero-effect / control committed |
| S03 (new) | Composed competing/duplicate consumption: at-most-one committed relative receipt; duplicate has zero effect; separate valid request remains eligible; durable readback | coordinator `consume_verification` serialization | brq04c3c2 :: S03 (+ retained Q10) | first commits (`session-brq04c3c2-s03:5:consume_verification`, revision 5, state verified, cardinality 1); duplicate refused `verification_request_required:rel-1` with revision unchanged; rel-2 commits; new coordinator restores exactly one receipt per item | one receipt each |
| S04 | Prior obligation association bound BEFORE candidate evaluation; obsolete association refuses; fresh successor settles | observation authority `authorizeComparison` + `resolveSettlementEvidence` | brq04c3c1 :: S04 | obsolete `requestRevision-1` -> `relative_settlement_binding_stale:rel-1`, zero effect; fresh successor commits with current association | refusal zero-effect / committed |
| S05 | Currentness at the actual consuming effect; ordering of authority/policy changes relative to the consuming event | coordinator `runBaselineRelativeConsume` (effect-time re-resolve + re-derive) | brq04c3c1 :: S05 (+ Q09 supersession/disable) | intervening legitimate authorization AFTER decision, BEFORE serialized effect -> `relative_settlement_authority_stale:<eval>` (resolution calls==2), zero effect; adjacent valid control commits pass (resolution calls==2) | refusal zero-effect / committed |
| S06 (new) | Composed inventory conservation + authorized additive coverage; refusal of incomparable/scope-inconsistent evidence; PASS/BASELINE_PRESERVED/REGRESSION/INDETERMINATE conserved | observation authority `admitPairedEvidence` + decision | brq04c3c2 :: S06 (2 tests) | authorized additive: requiredInventory 2, inventoryPolicy `authorized_additive`, admittedCaseKeys 3, additive row baselineOutcome `absent`/candidateOutcome `pass`, settlement commits a relative PASS (not absolute); unauthorized additional case refused `unauthorized_additional_case` then settlement refused with zero effect | committed / refused |
| S07 / roster | Q01–Q12 close | — | see Q rows | all green on final subject | — |

### Original Q01–Q12 roster (C3 labels preserved)

| Q | Witness | Observed on final subject |
| --- | --- | --- |
| Q01 | brq04c3 :: Q01 | PASS committed (typed relative receipt) |
| Q02 | brq04c3 :: Q02 | BASELINE_PRESERVED + absolute refusal + durable readback |
| Q03 | brq04c3 :: Q03 | PASS, no epoch advance |
| Q04 | brq04c3 :: Q04 | REGRESSION, zero credit, zero effect |
| Q05 | brq04c3 :: Q05 | single baseline observation -> ineligible, zero effect |
| Q06 | brq04c3c2 :: S06 + BRQ-03-C1 / BRQ-04-A / 81-81 correspondence | inventory conserved; additive authorized; unauthorized refused |
| Q07 | brq04c3 :: Q09 + BRQ-03-C1 G07/G08 | superseded refuses; fresh successor authorized |
| Q08 | BRQ-03-C1 binding guards + brq04c3c1 :: S04 + brq04c3c2 :: S02 | bound obligation required; mismatch refuses |
| Q09 | brq04c3 :: Q09 (2) | supersession / disable at effect -> zero effect |
| Q10 | brq04c3 :: Q10 + brq04c3c2 :: S03 | at most one receipt |
| Q11 | Q02 absolute refusal + CSQ02A 29/29 | relative never satisfies absolute |
| Q12 | brq04c3 :: Q12 (2) + brq04c2 :: A07 | dogfood default ON settles; explicit OFF refuses; stable/default/unset OFF |

### Gate summary on the final subject

- canonical formal + correspondence target: PASS (exit 0) — `raw-canonical-target.log`.
- compiled Elm suite: 83/83 — `raw-elm-suite.log`.
- repaired C3/C3-C1 + composed + conservation TS suites: 85/85 (8 files) — `raw-ts-suites.log`.
- CSQ02A absolute suites: 29/29 — `raw-csq02a.log`.
- repository hygiene: PASS (22813 tracked paths, 0 ephemeral root fixtures) — `raw-repository-hygiene.log`.
- extension typecheck: exit 0 (empty output) — `raw-extension-typecheck.log`.

### Inherited vs new (no relabelling)

Inherited witnesses (C3/C3-C1, re-executed on the final subject, not re-labelled as new): Q01/Q02/Q03/Q04/Q05/Q09/Q10/Q12 (C3), S04/S05 (C3-C1), BRQ-03-C1, BRQ-04-A, brq04bc2, brq04bc3, CSQ02A.
New composed witnesses authored in C3-C2: S02 (2 tests), S03 (1 test), S06 (2 tests) in `task-work-ledger.brq04c3c2.composed-controls.test.ts`.

