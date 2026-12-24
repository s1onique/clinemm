# ACT-CLINEMM-CQ-06-C3-C2-REUSABLE-COMPOSED-CQ-TRANSPORT-AND-SDT05-ACCEPTED-CURRENT-01

TERMINAL DISPOSITION = D1 `CQ06_C3_C2_SDT05_ACCEPTED_CURRENT_AND_MANDATORY_COHORT_CLOSED` (source-side only).

## Entry custody
- checkout `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`, branch `main`, origin `git@github.com:s1onique/clinemm.git`.
- entry HEAD `1982950681640f4b29c1f2619c20c249df85bb90` / tree `8ba48c62481468341acd46b6fe204eeebb04dbd4`, clean tree, no stashes, single worktree, no in-progress git op; anchor `afbce5a3…` an ancestor; one sibling commit landed (SDT-06 C1 evidence + `apps/vscode/src/sdk/git-history-inspection.ts` + sdt06c1 witness test).
- accepted index at entry: 4 entries (editor-auto-approval, vtk10 canonical, renewal-budget, espc02).

## W1 — one narrow shared typed dispatch
- `f6c19bc74221e2496083aa29a58496183649b81a` — shared typed composed-proof dispatch `tools/formal-verification/status/composed-proof-family.ts`, keyed ONLY by the registered binding discriminator, exactly two adapters (`espc-composed-proof-receipt`, `sdt05-composed-proof-receipt`); SDT-05 enrollment across registrations / selective-requalify / freshness-status / proof-coverage. All canonical identities imported from the family modules (no second roster, no copied 154-file list).
- `7d084c9e02760b5707ab32e727c0232b0ed6a038` — SDT-05 integration discriminators + composed closure execution-owner / confined-evidence-root guard.
- `f1484b0e836e2a4055f95fee7dba2c8a71859c43` — spawn hands the confined evidence-root channel.

## W2 — genuine selective qualification + committed acceptance
- Attempt 1 (clean `f1484b0e`): campaign PASS (4 phases, derived FINAL PASS, verdict `COMPOSED_PASS`, 23 child execs, 31 artifacts, 154/154 inputs) but incumbent candidate validation REFUSED `CANDIDATE_NOT_CURRENT` (sdt05 `UNKNOWN`). Read-only probe over the candidate overlay established the exact cause: parse `acceptanceValid=true`, selection `ACCEPTED_INDEX_ENTRY`, fingerprint matched, baseline reasons `[]`; the SOLE `UNKNOWN` reason was `TOOLCHAIN_IDENTITY_INCOMPLETE: solver,pinned_environment` — the SDT-05 typed parser recorded `recordedTools.z3` + `flake_lock_sha256` but not the identities the status authority reads (`recordedTools.solver_version`, `recordedPinnedEnv.nixpkgs_rev`).
  - failed attempt artifacts moved OUTSIDE the checkout (`/tmp/cq06-c3c2-w2-failed-attempt-f1484b0e836e`); log kept in `selective/attempt-1-refused.campaign.log`.
- Bounded causal repair: `4dbbded18877b9bec7736694914fa7491f24d2ae` / tree `7bfcfd181b509d7a868d6d36076a430d640ccdbc`. `sdt05.composed.receipt.ts` now records `solver_version` (normalized from the receipt z3 version), `solver_kind=z3`, `z3_path`, and derives `recordedPinnedEnv.nixpkgs_rev` from the EXECUTION subject's `flake.lock` blob through independent Git provenance (mirrors ESPC; no existing check weakened — an absent rev now refuses `SDT05_EXECUTION_NIXPKGS_REV_ABSENT`).
- Attempt 2 (clean `4dbbded1`): EXIT 0 / `CANDIDATE_PREPARED`. `acceptanceId=ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-436e17d5ebc5`; receipt `.factory/evidence/ACT-CLINEMM-CQ-06-C3-C2-…/invocation-4dbbded18877/campaign-receipt.json` sha256 `b1ea2d5e8ae5104cadde4a4a396d7400ac077df77a1f12f0d175594a1fb14574`; `inputFingerprint=8d2b41a9eb371b10c0f0ef8dc482c9761d8a6837be564616f2c8f396a4469cdd`; `requiredScopes=[MODEL_VERIFY_AUDIT, ORACLE_GENERATION, CORRESPONDENCE_WITNESS, ADVERSE, FINAL_COMPOSED_QUALIFICATION]`; `acceptedByAct=ACT-CLINEMM-VTK-CQ-03-SELECTIVE-AUTOMATIC-REQUALIFICATION`; `qualifiedSubjectCommit=4dbbded18877b9bec7736694914fa7491f24d2ae` / `tree=7bfcfd181b509d7a868d6d36076a430d640ccdbc`.
  - spawned argv: `--ref 4dbbded18877b9bec7736694914fa7491f24d2ae --out-dir .factory/evidence/ACT-CLINEMM-CQ-06-C3-C2-…/invocation-4dbbded18877`; CLI argv: `--ref <HEAD> --execute --select sdt05.exact-content-search --limit 1 --receipt-dir .factory/evidence/<ACT>/sdt05`. Log: `selective/attempt-2-prepared.campaign.log`.
- Acceptance commit `e7e1fd8f5a95a3f61f10cfaf02d370d231a9016f` / tree `943838da78fb8bce2f233de075a8d7999d854369`: receipt + 31 bound artifacts + incumbent-published index entry committed together (no hand-authored row).
- Strict 3/3 on committed HEAD: exit 0 — renewal / ESPC-02 / SDT-05 all `CURRENT` via `ACCEPTED_INDEX_ENTRY`, `MATCHED` / `COMPLETE_WHOLE_FILE`, no prior receipt re-execution (gate output `gates/freshness-status-strict.json`).

## W3 — explicit three-member mandatory cohort (after 3/3 accepted CURRENT)
- Policy commit `0b2b0c9c61bfe69b71c46d6bfb1b5c90dcc7c9fe` / tree `50e43faefb334bddc4845a797583e87fd751904d`: `CI_MANDATORY_COHORT_POLICY` appended exactly ONE SDT-05 member importing canonical `SDT05_SUBJECT_ID` / `SDT05_CANONICAL_SCOPE` from registrations; renewal + ESPC conserved; version `cq06-three-family-mandatory-cohort-v1`; guard / fatal-gap semantics unchanged. Workflow identity, job/context, triggers untouched.
- No-selector `ci-qualification.ts --mode check --ref HEAD`: exit 0, denominator 3, all three `CURRENT`, `guard.ok=true`, `fullCensusOk=false` (classified pending out-of-cohort), `proofInvocations=0`, `publicationCount=0` (gate output `gates/ci-qualification-check.json`).
- Focused SDT-05 cohort refusal discriminators COHORT-09..11: missing accepted entry → UNKNOWN refusal; source drift → STALE refusal; policy refusal cases → BLOCKED.
- Test alignment commit `1b10562511139a28c28ba8d83ea33d7553fda9f3` / tree `032b42c1b4ab6f48e8135b1fc65dbb0bf4f19e0c`: SDT-05 W1 discriminators aligned with the committed accepted CURRENT baseline via an in-memory not-indexed overlay.

## Census reconciliation (incumbent guard, read-only)
- supported routes: 10 with SDT-05 enrollment vs 9 without → **+1** (composed: espc02.epistemic-progress-authority, sdt05.exact-content-search).
- tracked `.dfy` 401; byRole unchanged: ACTIVE_MODEL 186, NEGATIVE_CONTROL 111, FROZEN_HISTORICAL 104, UNCLASSIFIED 0.
- gaps 354 vs 364 → **pending −10**: 5 `PROOF_ROUTE_MISSING` + 5 `CQ_ENROLLMENT_MISSING`, exactly the five SDT-05 model/harness paths (sdt05.exact-content-search.dfy, sdt05c1.authority-read-budget-exact-content.dfy, sdt05c1.correspondence-harness.dfy, sdt05c2.native-read-and-publication-boundary.dfy, sdt05c2.correspondence-harness.dfy); added gaps 0. (The contract anticipated −5; observed is −10 because each of the five paths carried two gap types. Reported as observed.) Full census remains RED with pending `CQ_ENROLLMENT_MISSING`, `PROOF_ROUTE_MISSING`, `ROUTE_UNSUPPORTED` — no whole-population claim.

## Conservation
- predecessor SDT-05 manifest 37/37 OK (`provenance/predecessor-manifest-verification.txt`); predecessor receipt bytes untouched, never re-bound to a new owner/root.
- accepted index entries: 5 (renewal, espc02, editor-auto-approval, vtk10 canonical, sdt05); prior entries and receipt identities preserved.
- PRODUCTION_RUNTIME_DELTA = NONE.

## Gates (on W3b HEAD 1b105625; evidence-only commit follows)
- strict 3/3: exit 0; aggregate mandatory check: exit 0; focused suites: 166 pass / 0 fail across 9 files; `bun run verify:repository-hygiene`: exit 0; `apps/vscode: bun run check-types`: exit 0. See `gates/`.

## Hosted enforcement
OPERATOR_HANDOFF_PENDING_UNLESS_ACTUALLY_OBSERVED — hosted Git reachable-object custody and the required status check remain operator-owned; no push, ref/ruleset, remote dispatch or privilege contact was performed.

## Reopen condition / GO
After D1: SDT-02 enrollment through the same common transport. Continue bounded waves to reduce unconsumed active proof paths; do not claim all recently added Dafny proofs mandatory until the entire active population is reconciled, qualified and enforced.
