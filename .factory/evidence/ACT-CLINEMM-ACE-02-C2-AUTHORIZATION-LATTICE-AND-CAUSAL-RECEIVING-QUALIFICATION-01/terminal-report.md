# ACE-02-C2 — TERMINAL REPORT

ACT-CLINEMM-ACE-02-C2-AUTHORIZATION-LATTICE-AND-CAUSAL-RECEIVING-QUALIFICATION-01

## Disposition

**D1 — ACE02_C2_AUTHORIZATION_LATTICE_CAUSAL_RECEIVING_AND_MEASURED_CLOSURE**
(source-qualified candidate + measured synthetic efficacy only)

| axis | value |
| --- | --- |
| SOURCE_QUALIFICATION | CLOSED (host-gated ledger items requested on the committed subject; see Blockers) |
| EFFECTIVENESS | MEASURED_STRICT_REDUCTION (F01 R 1 → 0, absolute delta 1) |
| LIVE | NOT_OBSERVED |
| MODEL_ADOPTION | NOT_OBSERVED |
| WAIT_REDUCTION | NOT_MEASURED |
| INSTALLED_ARTIFACT | UNBOUND |
| OS_STARTS | NOT_OBSERVED (inert fixture; FIXTURE_STARTS observed) |
| CONTAINMENT | NOT_OBSERVED |
| APPROVAL-CARD DELTA | 0 on the primary arm (observed; not claimed as approval saving) |
| CORPUS_DELTA | NONE |
| EXISTING_FORMAL_MODEL_DELTA | NONE |

## Q1/Q2 — actual causal path (not hypothesized exploit)

- **Q1** (`command-policy.ts`, `evaluateOne` `case "all"`): a non-token-faithful
  typed subject lost the safe-rule match and reached the mode-ALL fallback, which
  returned ALLOW (`host_mode_all`) without establishing token-faithful delegation.
  Repaired by requiring the C1 argv-faithful projection; otherwise ASK
  `host_mode_all_argv_projection_indeterminate`. Deny precedence, rule-matched
  ALLOWs, shell strings and token-faithful typed positives conserved.
- **Q2** (`command-risk.ts`): V2 promotion consumed a flattened rendering; the
  digest authenticated only that rendering. Repaired by requiring
  `parserSubjectFaithful` in ALL THREE promotion branches (withholding promotion
  only; floor/deny/`risk_v2_structured_strengthen` untouched).
- Necessity: A2 one-at-a-time ablations of each guard produced exactly the two
  intended REDs (5 pass / 2 fail), restored byte-identically (SHA-256 recorded).

## Q3 — actual same-invocation identity

C1's receiving witness called `evaluateCommandPolicy` independently while
dispatch used `options.approve`. C2 drives one invocation through
AgentRuntime → `SdkInteractionCoordinator.handleRequestToolApproval` →
`buildSdkControllerEvaluateCommandToolApproval` → real host authorization +
verdict + returned plan (same `toolCallId`) → run_commands →
`CommandJobManager.start` → fixture `prepare` → `spawnFactory`.
**PRODUCTION_DELTA for Q3 = NONE** (the causal seam existed; it is now exercised).
13 receiving rows + W2/W3c rows pass on that seam; toggling the real evidence
premise changes the dispatch outcome.

## W2 — measured friction (raw receipts in `w2/`)

Manifest frozen before results. Arms: A1 legacy shell-string registration
ablation vs repaired, same authority/mode/route/stage.

| row | baseline | repaired |
| --- | --- | --- |
| F01 R | 1 | 0 |
| F01 submissions / model requests | 2 / 3 | 1 / 2 |
| F01 delivered fact + terminal | cli-inventory-alpha.txt, exited/0 | identical |
| F02 | complete, neutral | complete, neutral |
| F03a/F03b | refusal, 0 admissions/prepares/starts | refusal, 0 admissions/prepares/starts |
| F04 | inactive (invalid input) | allow + prepareFailure 1, starts 0, objective incomplete |

R_baseline − R_repaired = **1** (> 0). Honestly recorded: the received
invocation differs (repaired = exact typed argv; baseline = shell string).

## W3 — formal (receipts in `w3/`)

- `dafny verify` model: exit 0, **40 verified, 0 errors**; harness: exit 0.
- separate `dafny audit`: **0 findings**, verifier did not attempt verification.
- Mutation campaign: **13 sites** (≥10; M03a and M03b separate), **13 killed**,
  0 survived, 0 invalid, 0 not-run; each mutation applied to its own scratch copy;
  qualified bytes never modified; `originalDigest == postRestoreDigest`
  (`664ead11…`) and post-restore verify 40/0.
  One first-run survivor (M05) was a vacuous-precondition artifact; the lemma was
  restated and a positive non-vacuity lemma added before the recorded campaign.
- Correspondence: frozen manifest (5 keys / 14 fields), independent real-seam
  runtime capture, fresh compiled oracle (`dafny run --target:py`, child exit 0),
  strict comparator **14/14 fields matched**, **10/10 intended-cause controls
  rejected by intended cause**, guard ablation (field compare off) leaves the four
  value-drift controls surviving (6/10) and restoring returns 10/10.

## Inherited vs renewed vs new

- Inherited (not re-created): C1 safe-matcher/operand-extraction receipts, parent
  ACE-02 admission witness, ACE-02 F01–F04 manifest and frozen corpus digests.
- Renewed: C1 4-row witness and C1 receiving witness re-run unchanged (4/4, 3/3).
- New: C2 lattice witness (7), C2 causal-receiving/measurement/capture witness
  (18), additive Dafny contract/harness/mutants/oracle-run/checker.

## Blockers / outstanding

- `repository-hygiene` and `extension-typecheck` are host-verification ledger
  obligations on QUALIFYING_HEAD `1be2a70a…`; verification has been REQUESTED and
  its receipt is not manufactured here.
- Parked tracks unchanged (AA-05-32 W02 A05, AA-05-29 publication OPEN/PARKED).

## Handoff

D1 is a source-qualified candidate with measured SYNTHETIC_REAL efficacy only.
Integration, VSIX, installation and live dogfood are the operator's separate
decision. No packaging, no push, no successor work initiated.
