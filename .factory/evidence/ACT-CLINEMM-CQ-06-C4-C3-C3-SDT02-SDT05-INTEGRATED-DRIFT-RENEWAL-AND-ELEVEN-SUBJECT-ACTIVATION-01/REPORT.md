# ACT-CLINEMM-CQ-06-C4-C3-C3 — SDT02/SDT05 integrated-drift renewal and eleven-subject mandatory cohort activation

ACT_ID=ACT-CLINEMM-CQ-06-C4-C3-C3-SDT02-SDT05-INTEGRATED-DRIFT-RENEWAL-AND-ELEVEN-SUBJECT-ACTIVATION-01
TERMINAL_DISPOSITION=CQ06_C4_C3_C3_SDT02_SDT05_RENEWED_AND_ELEVEN_SUBJECT_MANDATORY_COHORT_CLOSED
PRODUCTION_RUNTIME_DELTA=NONE
VTK10_REQUALIFIED=NO
VTK10_INSTALLED_ARTIFACT=NOT_OBSERVED
HOSTED_ENFORCEMENT=OPERATOR_HANDOFF_PENDING_UNLESS_ACTUALLY_OBSERVED
DOGFOOD_BUILD_AND_LIVE=OPERATOR_HANDOFF

## Admission (W0)

- Write checkout: /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review
- origin git@github.com:s1onique/clinemm.git; branch main; clean tree; 1 worktree; no stash
- admission HEAD 32c4f8bcba876a4fa76959552db587d09b91f928 / tree 2708091bf68965d6cf4bc2ddc328bc0ec421d616
- baseline accepted index SHA256 be852d6281b5967c009ef3cf458837d37e4a6bb55cad72ec85aa6a3c959d50c8, 11 rows
- freshness-status --ref HEAD: 25 registrations; among 11 supported subjects exactly 9 CURRENT + 2 STALE
  (sdt05.exact-content-search, sdt02.revision-safe-formatter; COMPLETE_WHOLE_FILE + INPUT_CHANGED)

## W1 — historical read authority + fresh write rebind (commit fb2afe64a80fdf3f0b06d3b978f449708c2a4faa / tree 18e37580370fbc728ad1dce3f63ef43d721a23d2)

- SDT05: SDT05_HISTORICAL_SOURCE_INPUTS_156 stable alias (no copied list); historical READ context for
  ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-b8e6920eda8e; old C3-C2-C3 root sealed; fresh write identity rebound.
- SDT02: SDT02_HISTORICAL_SOURCE_INPUTS_772 conserved; current roster derived 773 (one real closure member
  apps/vscode/src/sdk/repository-custody-publication.ts, value-import:extension-sdk); historical READ context
  for both old 07411289433e tuple and current 1214bf96a83e tuple; accepted-READ validation uses the
  authorized 772 roster; fresh candidate always uses the full 773.
- selective-requalify: new ACT evidence root admitted; SDT05/SDT02 selective transport roots rebound.
- Tests repaired (state-dependent fixtures only, no semantic negative assertion weakened).

## W2a — SDT05 exact-content-search genuine renewal (commit c029e01479306b709441093f7b3f1cf073788b00 / tree 86af053833cc2bded17aeb2520437e034ab49f4e)

- qualifying subject: fb2afe64a80fdf3f0b06d3b978f449708c2a4faa / tree 18e37580370fbc728ad1dce3f63ef43d721a23d2
- pinned offline toolchain: Dafny 4.11.0 / Z3 4.16.0 / node v22.22.3 / bun 1.4.4
- receipt invocation-fb2afe64a80f/campaign-receipt.json
  SHA256 570ddd6dd495fdb86e1333fe96703ceb34c3d673d40c8497bad07eda30acc1ee
  inputFingerprint f3118688bb88196b4574ae5ff0184b4d84959cef4ddfbd28950df107346a0c36
- verdict COMPOSED_PASS; evidenceLabel SYNTHETIC_REAL
- phases MODEL_VERIFY_AUDIT(10 cmds)/ORACLE_GENERATION(3)/CORRESPONDENCE_WITNESS(1)/ADVERSE(9) all PASS
- finalComposedQualification PASS, reasons []
- 156 whole-file inputs before==after (closureRoster 156, drift 0, failures 0)
- 31 phase artifacts + receipt
- new acceptance ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-ed916b5bbde9, supersedes ...-b8e6920eda8e

## W2b — SDT02 revision-safe-formatter genuine renewal (commit a92ec4da68a3ab7aac710d02cac194907c17447f / tree 8f9cb1a6e5845b64b0a027d5f87e724a0ba8a877)

- qualifying subject: c029e01479306b709441093f7b3f1cf073788b00 / tree 86af053833cc2bded17aeb2520437e034ab49f4e
- receipt invocation-c029e0147930/campaign-receipt.json
  SHA256 f4ef7f6398abb5deeda65967d5d48b23f8f626db029a575ef2bf241af39a749d
  inputFingerprint 719975acc12a9f94e1259fbfe85ddedf4dd9231d7f79a58830ab6ec919b5c3eb
- verdict COMPOSED_PASS; evidenceLabel SYNTHETIC_REAL
- phases MODEL_VERIFY_AUDIT(20 cmds)/ORACLE_GENERATION(5)/CORRESPONDENCE_WITNESS(1)/ADVERSE(12) all PASS
- finalComposedQualification PASS, reasons []
- 773 whole-file inputs before==after (closureRoster 773, drift/failures empty)
- 38 commands; 49 phase artifacts + receipt
- new acceptance ACC-CQ03-SDT02-REVISION-SAFE-FORMATTER-ad168a93d6b5, supersedes ...-1214bf96a83e

## Index conservation

- accepted index 11 rows / 11 unique subjects, SHA256 f4e5a4ef8fa45afad5996a7f3476ef8a1f598adead3f1f18e9aba5ce0f569221
- exactly two legitimate supersessions (SDT05 + SDT02); the other nine rows unchanged
- superseded predecessor receipts byte-conserved (unchanged admission->final):
  SDT05 predecessor 33936111ffd130dfc0e4f85dea633ea0ea2a7b005b9760fd6c12bd5a429f2a64
  SDT02 predecessor 83689621b5b8a4c1ab486e2fee4f7746b8d66f76729a6b0e91dd0b9001142ee1
- VTK10/ESPC/VTK07 and other kernel rows/receipts conserved

## W3 — eleven-subject mandatory CI cohort activation (commit a62cb144bc2f743c2f4ef45c0f010c95a64af0ff / tree a47e2b3f622b8e786726d8fe58f6726d21f1e8df)

- CI_MANDATORY_COHORT_POLICY_VERSION = cq06-eleven-subject-mandatory-cohort-v1
- appended exactly: VTK07_MULTI_TARGET_AGGREGATION_SUBJECT_ID / VTK07_MULTI_TARGET_AGGREGATION_CANONICAL_SCOPE
  and VTK10_CANONICAL_SUBJECT_ID / VTK10_CANONICAL_SCOPE; prior nine conserved in order; no auto-enrollment
- focused ci-qualification.test.ts repaired and 37/37 pass

## W4 — final gates on final committed subject

- strict eleven (freshness-status --ref HEAD --strict --require <11>): CURRENT 11/11, exit 0
- ci-qualification --mode check --ref HEAD: stage REUSE_CURRENT, exit 0, denominator 11, resolved true,
  guard.ok true, gaps [], proofInvocations 0, publicationCount 0, committedAcceptance false
- bun run verify:repository-hygiene: PASS (27576 tracked paths)
- cd apps/vscode && bun run check-types: EXIT 0

## Census (proof-coverage, before=admission 32c4f8bc / after=a62cb144b)

- supported 11 / refused 14 / classifications 437 / ok false / gapCount 406
- gapCodes { PROOF_ROUTE_MISSING:196, CQ_ENROLLMENT_MISSING:196, ROUTE_UNSUPPORTED:14 }
- trackedDfy 437; byRole { ACTIVE_MODEL:222, ACTIVE_SUPPORT:0, NEGATIVE_CONTROL:111, FROZEN_HISTORICAL:104, UNCLASSIFIED:0 }
- uniqueDfyProofPaths 26
- No full-coverage claim; pending out-of-cohort gaps remain classified pending.

## Failed attempts (preserved truthfully)

- Two initial SDT05 background invocations returned stage BLOCKED, 0 invocations, reasons
  SELECTION_STALE_CANDIDATE + PINNED_ENVIRONMENT_NOT_RESOLVED:1 (nix fetcher-cache readonly under shell
  backgrounding). No receipt was written; no partial artifact persisted. The successful run used the
  harness background job (foreground-equivalent environment) with a writable mktemp XDG_CACHE_HOME.

## Scope

- No production runtime source delta. No proof re-execution of VTK10/VTK07/ESPC/other families.
- VTK10 remains genuinely CURRENT from the predecessor acceptance; not requalified here.
- Hosted required-check enforcement and remote reachability remain operator handoff.
