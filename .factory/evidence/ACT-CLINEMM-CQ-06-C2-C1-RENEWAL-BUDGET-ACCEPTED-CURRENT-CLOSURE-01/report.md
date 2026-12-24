# ACT-CLINEMM-CQ-06-C2-C1-RENEWAL-BUDGET-ACCEPTED-CURRENT-CLOSURE-01

Terminal disposition: **D1 CQ06_C2_C1_RENEWAL_BUDGET_ACCEPTED_CURRENT_CLOSED**

Production runtime delta: **NONE**.

## 1. Entry custody (W0)

- repository root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`
- origin: `git@github.com:s1onique/clinemm.git`, branch `main`
- ENTRY_HEAD `38f58fa4ed5fc2bff26a4e8256a9947205360611` / ENTRY_TREE `215b40ceb01235d327f651bd42c07c033375caac`
- tracked/staged state clean, no stash, single worktree, no active git operation
- C2 evidence manifest `SHA256SUMS` verified 15/15 OK from the repository root
- prior acceptance custody intact: `ACC-CQ03-RENEWAL-BUDGET-4c934ed61388` receipt sha256
  `4c6c5b12563394ddcc2fdf051508936e64d0134ae71d8cffa2f6b2128c1cdb64` matches the index entry

Entry baseline (this subject, `RENEWAL_BUDGET_PROOF_RECEIPT`):

- `freshness-status.ts --strict --require vtk-kernel.renewal-budget` exit 1, applicability `UNKNOWN`
- typed reasons: `ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE` (b0108faa9bb9615b846db095f4d13f70e23db74e),
  `LEGACY_UNRECORDED_REQUIRED_INPUTS` (gate/kernels.ts, gate/vtk-qualify.ts),
  `TOOLCHAIN_IDENTITY_INCOMPLETE` (solver, pinned_environment, pinned_environment_lock)
- `ci-qualification.ts --mode check` exit 1, `CI_MANDATORY_NOT_CURRENT`
- `selective-requalify.ts --select vtk-kernel.renewal-budget` read-only plan: `UNKNOWN action=DIAGNOSE`

Raw entry observation: `entry-strict-freshness-status.json`, `entry-ci-mandatory-check.json`,
`entry-selective-plan.txt`.

## 2. W1 — bounded admission corrections (RED -> GREEN)

Both blockers reproduced against the incumbent code before editing:

1. `evidenceDirectoryReason(repoRoot, <this ACT receipt dir>)` returned
   `PUBLICATION_DESTINATION_OUTSIDE_EVIDENCE_ROOT`; `SELECTIVE_ALLOWED_EVIDENCE_ROOTS` held only
   older ACT roots.
2. `buildSelectivePlan` (real report + explicit selection + admitted environment + `execute: true`)
   returned `DIAGNOSE` with `SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD`.

Corrections in `tools/formal-verification/status/selective-requalify.ts`:

- added `SELECTIVE_CQ06_C2_C1_EVIDENCE_ROOT` as a fourth **exact** confined entry in
  `SELECTIVE_ALLOWED_EVIDENCE_ROOTS`; existing confinement, traversal/absolute-escape, sealed-root and
  overwrite protections unchanged; no `**` wildcard admission
- added `admitsUnavailableHistoricalSubject()` / `RENEWAL_BUDGET_FRESH_CANDIDATE_CODES`: the extra
  understood UNKNOWN code `ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE` is admitted **only** for
  `subjectId = vtk-kernel.renewal-budget` **and** `declaredScope = RENEWAL_BUDGET_PROOF_RECEIPT`
  **and** a `gate-canonical-receipt-json` binding, through the incumbent `diagnosisUnderstood()`

Focused tests in `tools/formal-verification/status/selective-requalify.test.ts`:
`CQ06-C2-C1-D1` (exact root admitted; sibling/outside/traversal refused),
`CQ06-C2-C1-D2` (exact admission; unselected and dry-run stay blocked),
`CQ06-C2-C1-D3` (unexpected reason, wrong scope, other subject all refuse).

Targeted suites on the qualifying revision: selective-requalify 20 pass / 0 fail,
freshness-status 44 pass / 0 fail, ci-qualification 14 pass / 0 fail, proof-coverage 15 pass / 0 fail.

## 3. W2 — one genuine selective qualification

- QUALIFYING_HEAD `7dde9a08a55813b111a83b2ffe1125ca8ff6bbfc` / tree `df357185c8c98459a1c93c4b283e39f5823c74aa`
- admitted toolchain (pinned flake): dafny `4.11.0`, z3 `4.16.0`, node `v22.22.3`, bun `1.4.4`,
  nixpkgs rev `8c91a71d13451abc40eb9dae8910f972f979852f`,
  flake.lock sha256 `28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8`
- invocation: `env -u FORCE_COLOR -u NO_COLOR XDG_CACHE_HOME=/tmp/cq06c1-xdg-cache \
  bun tools/formal-verification/status/selective-requalify.ts --ref <QUALIFYING_HEAD> --execute \
  --select vtk-kernel.renewal-budget --limit 1 --receipt-dir <this ACT>/renewal-budget`
- **invocation count 1**, exit 0, stage `CANDIDATE_PREPARED`
- gate phases: source / contract / regenerate / generated / coverage / audit / verify PASS,
  differential 504/504, domain 7, conservation 9000/0 mismatches, normalization 3/3,
  correspondence 12/12 and 32/32, `BASE_PROOF_QUALIFICATION` + `EXECUTABLE_QUALIFICATION` +
  `FINAL_COMPOSED_QUALIFICATION` all PASS, `QUALIFICATION_VERDICT=PASS`
- candidate validated and accepted-index published by the incumbent authority

Raw run: `renewal-budget.selective.out`, `renewal-budget.selective.exit`,
`pinned-environment.preflight.log`.

## 4. W3 — committed acceptance and exact CURRENT

- receipt: `.factory/evidence/ACT-CLINEMM-CQ-06-C2-C1-RENEWAL-BUDGET-ACCEPTED-CURRENT-CLOSURE-01/renewal-budget/vtk-kernel.renewal-budget.7be2bb5113f1.qualify-receipt.json`
- receipt sha256 `2881e54c992ef8ea287401a1dc4849584179cfc3f5e4447fb67ffa34a9b74447`
- acceptanceId `ACC-CQ03-RENEWAL-BUDGET-7be2bb5113f1`, supersedes `ACC-CQ03-RENEWAL-BUDGET-4c934ed61388`
  (prior receipt bytes and every other index entry conserved)
- required scopes: `BASE_PROOF_QUALIFICATION`, `EXECUTABLE_QUALIFICATION`, `FINAL_COMPOSED_QUALIFICATION`
- inputFingerprint `137ee46d0a87eb28fd9d3025b12cad96a9c460fbce4cd9bc465ae2cb8e6633d1`
- receipt+index commit `bab4bb3b16437b65fd8e32009e689504966835b7` / tree `406fb3bcbf74245bdde1517b815462a5721f4f3f`

On that committed HEAD:

- `freshness-status.ts --ref HEAD --strict --require vtk-kernel.renewal-budget` **exit 0**,
  applicability `CURRENT`, scope `RENEWAL_BUDGET_PROOF_RECEIPT`, reasons `[]`,
  selection source `ACCEPTED_INDEX_ENTRY`, source freshness `MATCHED` / `COMPLETE_WHOLE_FILE`
  (6 required, 6 recorded, 0 unrecorded)
- `ci-qualification.ts --mode check --ref HEAD` **exit 0**, freshness verdict `PASS`, stage `REUSE_CURRENT`,
  reasonCodes `[]`

Raw final observation: `final-strict-freshness-status.json`, `final-ci-mandatory-check.json`.

## 5. Gates and limits

- `bun run verify:repository-hygiene` exit 0 (26359 tracked paths, 0 ephemeral root fixtures)
- extension typecheck (`apps/vscode: bun run check-types`) exit 0
- untracked gate-generated Dafny/Python artifacts under
  `tools/formal-verification/verification/harness_vtk05_correspondence-py/` were left unstaged and untracked
- no remote push, no VSIX packaging/build/install, no live dogfood
- scope of this claim is this single mandatory subject only; no claim about ESPC enrollment,
  proof-coverage guard activation, aggregate/full coverage or hosted enforcement

REOPEN_CONDITION_OR_GO: no reopen required. Reopen only if this subject's committed receipt or index
entry identity changes, or the recorded required inputs move against a later committed subject.
