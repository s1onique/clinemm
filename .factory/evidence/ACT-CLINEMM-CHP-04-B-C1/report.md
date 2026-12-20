# ACT-CLINEMM-CHP-04-B-C1 — terminal report

ACT_ID=ACT-CLINEMM-CHP-04-B-C1

TERMINAL_DISPOSITION=D1 CHP04B_C1_PUBLICATION_AND_OBSERVATION_SOURCE_QUALIFIED
(publication failure-conservation and review receipt contracts closed at the actual seam;
read-only release adapter connected and exercised; required tests/gates pass; hosted
activation remains NOT_EXECUTED)

ENTRY_HEAD=2d3c2a0c296f1612dd134b412f9853717c6ec31e
ENTRY_TREE=d33b4d3e1ff26af310a2cf24c03f2b0d80cc8293
SUBJECT_HEAD=842cfc4cbac41c0b9b271be8f46f50ecf96360b6
SUBJECT_TREE=6d5de7e2c56da5c3f29b314f067a572fdea03b5e
FINAL_HEAD=the evidence-closure commit enclosing this report (recorded in the terminal report;
report.md cannot contain the hash of the commit that contains it)

PARENT_CUSTODY_MANIFEST_AND_CANONICAL_EPOCH=
  parent FINAL_HEAD ccbfe40233dbcbfe849b7ce33f0c360591aa3ed3 (tree aa2fc497e9c2eaab243d7d12fe5dc07eec9ce12a)
  verified present and an ancestor of ENTRY; parent SUBJECT_HEAD bc4425f6dc3f611f87f75b630afd42993f3a14aa
  (tree 39de36f6240f568853237e34dea1f9651d903aad) matches; parent evidence SHA256SUMS verifies OK and is preserved;
  accepted epoch unchanged: clinemm 2767b0f3797b2278df961dd3edd9eeefcbe8f62c/1709f3ccda1f3d06c13c1dfe2dce2ecab3a4b71a,
  opencode v2.6.6 bd15a6c20e7fc1af357e209f5627f184e644c40c/2ecf21f6f88ff20ee383e342f582af77cd90c9a2;
  97 capabilities (1 UNQUALIFIED, 80 PARTIAL_OVERLAP, 8 CLINEMM_ONLY, 8 OPENCODE_ONLY); 22 coverage rows.
  Independent work had advanced past the parent (AA-02, TDP-01, TDP-01-C1); no implicit epoch advance.

W0_PUBLICATION_RED_CAUSAL_WITNESS=.factory/evidence/ACT-CLINEMM-CHP-04-B-C1/w0-publication-red-witness.json
  Deterministic injection at `git reset --hard` (after a successful `update-ref`) in a disposable
  fixture: CLI exit 3, state BLOCKED (WORKTREE_SYNC_FAILED), publication.status NOT_PUBLISHED, yet
  HEAD/refs/heads/main moved 24d3b89fbb3a816d013b07dccd9a238417fae1cd -> d136105c09576bdbc5216f83603bf4670eafe600
  while the index (94fa4753…) and tracked worktree bytes (2dcf7d2d…) stayed at the baseline and the
  untracked sentinel was preserved. Disputed mismatch REPRODUCED.

W0_REVIEW_RECEIPT_RED_WITNESS=.factory/evidence/ACT-CLINEMM-CHP-04-B-C1/w0-review-receipt-red-witness.json
  b1 (no disposition/justification) -> CANDIDATE_VALIDATED; b3b (duplicate contradictory entries) ->
  CANDIDATE_VALIDATED; b5 (no reviewer identity) -> CANDIDATE_VALIDATED; b6b (STALE_UNQUALIFIED
  annotation-only on a non-decisive row) -> CANDIDATE_VALIDATED with the removed anchor still
  asserted; b7 (empty justification) -> CANDIDATE_VALIDATED; b4 unknown ID -> REVIEW_UNKNOWN_ID
  (already correct); stale binding already refused (fixture 8a).

W1_PUBLICATION_CONTRACT_COMMIT_POINT_AND_OPERATOR_HANDOFF=
  commit point = `commit-tree` in a temporary index (objects only). `--authorize-publish` now
  authorizes a non-mutating proposal; outcome PROPOSAL_READY / publication.status PROPOSAL_PREPARED
  with proposal_commit/proposal_tree/base_commit/base_tree/candidate_digest/review_receipt_sha256.
  No ref update, no index/worktree write, no reset, no push; legacy update-ref + reset --hard removed.
  Operator-owned integration: verify HEAD == base_commit, `git merge --ff-only <proposal_commit>`,
  verify and re-run validate.ts. (See workflow-and-handoff.md.)

W1_FAILURE_CONSERVATION_BEFORE_AFTER_IDENTITIES=
  W1-a (write-tree failure before the commit point): BLOCKED, HEAD/ref/index (ls-files -s sha256)/
  tracked worktree digest/canonical snapshot all unchanged. W1-b (cat-file failure after commit-tree):
  PROPOSAL_READY with ancillary_failure PROPOSAL_VERIFICATION_FAILED and a recoverable proposal_commit
  that exists in the object store; HEAD/index/worktree unchanged. W1-c concurrent base move ->
  BASE_MOVED refusal; W1-d dirty tracked state -> WORKTREE_DIRTY refusal; W1-e mutated candidate
  document -> STALE_CANDIDATE_DOCUMENT, mutated receipt -> REVIEW_BINDING_MISMATCH; W1-f asserts the
  legacy update-ref/reset sequence is absent from the source.

W1_CONCURRENT_HEAD_INDEX_WORKTREE_AND_PROPOSAL_WITNESSES=
  maintain-comparison.test.ts 8b: proposal prepared with HEAD/HEAD^{tree}/index sha/wsSnapshot identical
  and sentinel preserved; proposal tree bytes equal the staged candidate bytes for every changed file;
  repeat authorized gate returns the SAME proposal_commit; fixture-only `git merge --ff-only` yields
  exactly one commit whose parent is the reviewed base and whose history conserves prior leaves;
  repeat acceptance afterwards is refused (BLOCKED). Fixture 6 exercises a second advance with all
  prior snapshot records and leaf manifests conserved.

W2_RECEIPT_BINDING_AND_STALE_CLASSIFICATION_WITNESSES=
  integrity tests W2-a..W2-i: positive control validates; missing disposition/justification, ID-only
  entry, duplicate contradictory ID, unknown ID, invented lead, missing reviewer identity,
  annotation-only STALE (STALE_ANCHOR_RETAINED), promoted comparison under STALE
  (STALE_REQUIRES_UNQUALIFIED) and un-noted RE_RUN (NEGATIVE_SCOPE_RECEIPT_UNBOUND) are refused;
  a genuinely downgraded stale row validates. Incumbent validator reused unchanged.

W3_STABLE_RELEASE_ADAPTER_AND_DETECTOR_CONNECTION=
  factory/scripts/harness-parity/observe-release.ts -> --release-observation of maintain-comparison.ts.
  Fixed endpoint https://api.github.com/repos/anomalyco/opencode/releases/latest, no credentials,
  redirect: error, timeout (5s default/max 30s), size bound (64KiB default/max 1MiB), metadata only
  (commit/tree null; target_commitish recorded as metadata only). Detector adds
  STABLE_METADATA_UNVERIFIED for same-name metadata without a verified commit identity; different
  stable tag -> NEW_STABLE_OBSERVED pending custody; draft/prerelease excluded; custody tag conflict
  -> TAG_IDENTITY_CONFLICT and BLOCKED. Tests W3-a..W3-h cover same/different tag, unexpected/invalid
  shape, prerelease/draft, HTTP error/rate limit/timeout/oversize, same tag unverified, conflicting
  identity and offline fallback.

W3_METADATA_OBSERVATION_STATUS_AND_OBJECT_CUSTODY=
  One bounded live read executed 2026-12-20: observation_status OBSERVED, tag v2.6.6,
  target_commitish "dev", published_at 2026-12-20T07:28:46Z, commit/tree null
  (live-metadata-observation.json). Observation only: no source fetched, no object custody claimed,
  no pin advance; freshness remains unverified.

W3_SCHEDULE_SOURCE_AND_HOSTED_ACTIVATION_STATUS=
  Weekly Monday 07:37 UTC + workflow_dispatch remains the locally defined cadence in the existing
  .github/workflows/harness-parity-drift.yml (contents: read, no secrets, runner-temp report files
  only, observation produced and consumed, offline fallback). Hosted activation NOT_EXECUTED: the
  definition is committed locally only; no push, no enablement, no hosted job. No new workflow or
  third-party dependency added.

REAL_DRY_RUNS_AND_ACCEPTED_EPOCH_CONSERVATION=
  accepted pin (2767b0f…): NO_CHANGE; committed candidate (2d3c2a0c…): DRIFT_REVIEW_REQUIRED
  (16 CHANGED_REVIEW_REQUIRED, 81 UNCHANGED_REBOUND, 13 discovery leads). Canonical substrate hashes
  (canonical-before-dryruns.sha256) unchanged across both dry-runs and both render passes; HEAD
  unchanged at 2d3c2a0c296f1612dd134b412f9853717c6ec31e; accepted epoch bytes and Git state conserved.

VALIDATOR_TESTS_AND_REAL_CLI=
  validate.ts PASS (97 capabilities, 22 coverage rows, 0 failures).
  bun test factory/scripts/harness-parity/ -> 79 pass / 0 fail / 386 expect() calls across 6 files
  (baseline 56 tests conserved + 23 new C1 witnesses; 15 maintenance fixtures preserved).

RENDER_DETERMINISM=
  render-matrix.ts executed twice: identical sha256 for all four projections
  (render-hashes-run1.txt == render-hashes-run2.txt).

MANDATORY_HOST_GATES=
  subject 842cfc4cbac41c0b9b271be8f46f50ecf96360b6 (tree 6d5de7e2c56da5c3f29b314f067a572fdea03b5e):
  - repository-hygiene: exit 0 (PASS: 23019 tracked paths, 0 ephemeral root fixtures)
  - apps/vscode check-types (extension-typecheck): exit 0

EVIDENCE_ROOT_AND_SHA256SUMS=.factory/evidence/ACT-CLINEMM-CHP-04-B-C1/SHA256SUMS
  manifest covers every evidence file; verified with `shasum -a 256 -c SHA256SUMS` at the evidence root.

WORKTREE_AND_PROTECTED_STASHES=
  protected stashes preserved (stash@{0} daf01-wip, stash@{1} DURABLE-JOB-OBSERVATION-01-CORRECTION-02);
  predecessor evidence bytes preserved; no pull/rebase/stash-pop/prune; no upstream checkout/hooks.
  Working tree clean after the evidence-closure commit; only the evidence root is added by this closure.

PRODUCTION_DELTA=
  ACT-owned Factory maintenance tooling only (maintain-comparison.ts, extracted fixture,
  maintain-comparison.integrity.test.ts, observe-release.ts, existing drift workflow, this evidence
  root). No product delta; no src/ or sdk/ change.

NO_REAL_EPOCH_PUBLICATION_NO_PUSH_NO_RELEASE_NO_VSIX=true
NO_UPSTREAM_EXECUTION_NO_UNAUTHORIZED_HOSTED_ACTIVATION=true
CHP03_DEFERRED_EXECUTION_STATUS=9 planned / 0 executed comparative cases, zero promotions (unchanged)

UNRESOLVED_DIMENSIONS_AND_EXACT_REOPEN=
  - a newer custody-verified OpenCode stable object (tag + commit + tree in approved local object
    custody) and an OpenCode-side advance path in the snapshot helper — distinct reopen condition;
  - actual semantic review of the outstanding ClineMM drift (16 CHANGED_REVIEW_REQUIRED + 13
    discovery leads at the current committed candidate) — operator decision;
  - hosted workflow activation (operator push + readiness decision) — NOT_EXECUTED;
  - CHP-03 offline comparative testbed execution — separately admitted.

NEXT_ACT_ADMISSION=
  CHP moves into routine maintenance: the publication safety invariant is established (proposal-only,
  truthful post-commit-point outcome, failure conservation, receipt integrity). MCPA-01 and other
  independent product engineering are NOT blocked.
