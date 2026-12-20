# ACT-CLINEMM-CHP-04-B-C1 — publication contract, operator handoff and workflow

## W1 publication contract (frozen after RED)

`--mode publish` is now a **non-mutating proposal gate**.

- With `--authorize-publish` the tool prepares ONE immutable local **proposal commit object**
  using plumbing only: `read-tree <reviewed base>` into a **temporary** index,
  `hash-object -w`, `update-index`, `write-tree`, `commit-tree -p <base>`.
- It **never** updates a ref, **never** writes the operator's index,
  **never** touches or resets the worktree and **never** pushes.
- The **commit point** is `commit-tree`. After it the outcome is `PROPOSAL_READY` with
  `publication.status = PROPOSAL_PREPARED` and a recoverable identity (`proposal_commit`,
  `proposal_tree`, `base_commit`, `base_tree`, `candidate_digest`, `review_receipt_sha256`,
  `files`, `operator_handoff`). Any ancillary failure after the commit point is reported as
  `publication.ancillary_failure` and the state remains `PROPOSAL_READY` — never an unchanged
  `BLOCKED`.
- Before the commit point any failure returns `BLOCKED` with the accepted
  HEAD / ref / index / worktree / epoch untouched.
- The legacy sequence (branch `update-ref` followed by `reset --hard`) is **removed** from the
  source (`W1-f` asserts `["reset","--hard"` and `update-ref` are absent).
- `--authorize-publish` keeps its name but its semantics are explicitly changed: it authorizes
  **proposal preparation only**. No `ACCEPTED` state is ever emitted.
- The proposal commit OID is deterministic: fixed tool identity
  (`ClineMM maintenance <maintenance@clinemm.invalid>`) and a date taken from the reviewed base
  commit's committer timestamp, so re-running the authorized gate over the same reviewed base
  and candidate yields the SAME object (no duplicate acceptance).

### Gates re-verified at the proposal step
- manifest document digests for **every** staged document and the four deterministic
  projections (re-rendered twice and compared), validator PASS, immutability of every prior
  snapshot / leaf manifest / superseded epoch / successor pin, non-product delta prefixes.
- reviewed base binding: `manifest.baseline.git_head` / `git_tree` must equal the current
  `HEAD` / `HEAD^{tree}` (`BASE_MOVED` / `BASE_TREE_MISMATCH` otherwise) — a concurrent actor
  commit (even outside canonical files) is refused.
- clean tracked worktree (`WORKTREE_DIRTY`), untracked files untouched/allowed.
- no symlinks in the staged candidate (`STAGE_SYMLINK_FORBIDDEN`), no manifest document outside
  the allowed prefixes (`MANIFEST_PATH_OUTSIDE_ALLOWED`), no undeclared deletion of an accepted
  substrate document (`UNDECLARED_DELETE`).
- receipt binding: receipt bytes must match the manifest (`REVIEW_BINDING_MISMATCH`),
  baseline/candidate binding re-checked (`STALE_REVIEW`), explicit reviewer identity required.
- report destinations may not target the accepted canonical substrate (exit 2); a stage root
  may not be inside the accepted canonical substrate (`STAGE_ROOT_IN_ACCEPTED_SUBSTRATE`).

### Exact safe operator-handoff (operator-owned integration)
1. `git rev-parse HEAD` must equal `publication.base_commit`.
2. `git merge --ff-only <publication.proposal_commit>` — fast-forward only; it refuses on a
   dirty worktree or a moved HEAD and never resets. (No force, no `update-ref`, no push.)
3. Verify `git rev-parse HEAD` == `publication.proposal_commit`,
   `git status --porcelain --untracked-files=no` empty, and re-run
   `bun factory/scripts/harness-parity/validate.ts`.
The maintenance tool performs none of these steps; the disposable fixture executes them to
qualify the handoff (`maintain-comparison.test.ts` fixtures 6/8b).

## W2 review receipt contract
- every `affected` entry needs a **recognized disposition** (`REVIEW_MISSING_DISPOSITION` /
  `REVIEW_BAD_DISPOSITION`) and a **non-empty reason/justification**
  (`REVIEW_MISSING_JUSTIFICATION`); an ID-only or annotation-only entry never satisfies
  coverage.
- duplicate/contradictory entries for one ID are refused (`REVIEW_DUPLICATE_ID`), never
  last-writer-wins; unknown IDs (`REVIEW_UNKNOWN_ID`), unknown discovery leads
  (`UNKNOWN_DISCOVERY_LEAD`) and duplicate leads (`DUPLICATE_DISCOVERY_LEAD`) are refused; a
  lead needs a disposition and a non-empty note.
- `STALE_UNQUALIFIED` must be an actual downgrade of the resulting candidate record:
  `comparison == UNQUALIFIED` (`STALE_REQUIRES_UNQUALIFIED`), no positive availability on the
  stale side (`STALE_NOT_DOWNGRADED`), the removed anchor path no longer asserted
  (`STALE_ANCHOR_RETAINED`), qualifying evidence kept only on a negative-search basis
  (`STALE_EVIDENCE_NOT_DEMOTED`).
- a claimed `negative_search.status` `RE_RUN`/`STALE` needs a non-empty note bound to the
  candidate scope (`NEGATIVE_SCOPE_RECEIPT_UNBOUND`); the whole receipt remains bound to the
  candidate/base identities (`STALE_REVIEW` / `MISSING_REVIEWER_IDENTITY`).
- the incumbent validator (`validate.ts`) is reused unchanged; no general schema rewrite.

## W3 read-only stable-release observation
- `factory/scripts/harness-parity/observe-release.ts` performs ONE bounded, unauthenticated,
  read-only metadata read against the fixed canonical endpoint
  `https://api.github.com/repos/anomalyco/opencode/releases/latest` (repository
  `anomalyco/opencode`, confirmed by `pins.json`).
- constant endpoint, no credentials (no Authorization header, no env token), `redirect: error`,
  hard timeout (default 5 s, max 30 s), response size bound (default 64 KiB, max 1 MiB), no
  retries, no pagination, no source fetch/install/execution.
- metadata only: `tag` = `tag_name`; `commit`/`tree` stay `null`; `target_commitish` is recorded
  only inside `metadata` and is never read as a commit identity.
- retrieval time is recorded ONLY in the observation file, never in the deterministic report.
- statuses: `OBSERVED | UNAVAILABLE | TIMEOUT | HTTP_ERROR | RATE_LIMITED | INVALID_RESPONSE`.
  Every non-OBSERVED status maps to `METADATA_UNAVAILABLE` with freshness UNKNOWN, so the
  offline local drift report is retained.
- detector outcome vocabulary extended with `STABLE_METADATA_UNVERIFIED`: release metadata
  naming the accepted stable tag WITHOUT a verified commit identity is NOT
  `SAME_VERIFIED_STABLE`; a different admitted stable tag is `NEW_STABLE_OBSERVED` pending
  custody; conflicting custody tag identity still yields `TAG_IDENTITY_CONFLICT` and blocks.
- live observation (2026-12-20, one bounded read permitted by the environment): see
  `live-metadata-observation.json` — status OBSERVED, tag `v2.6.6`, `target_commitish: "dev"`,
  commit/tree null; observation only, not a verified pin.

## Workflow `.github/workflows/harness-parity-drift.yml` (existing workflow, modified)
- triggers unchanged: `schedule: "37 7 * * 1"` (weekly Monday 07:37 UTC, locally defined
  cadence) and `workflow_dispatch`; `permissions: contents: read`; no secrets; no write; no
  publication.
- new step runs `observe-release.ts --out ${{ runner.temp }}/chp04b-release-observation.json`;
  the detect step passes `--release-observation` when the file exists and omits it otherwise
  (offline fallback). Only runner-temp report files are written; the observation file is
  uploaded as a build artifact alongside the report (transport only).
- HONEST ACTIVATION STATUS: the workflow definition is committed LOCALLY ONLY. It was not
  pushed, not enabled and no hosted job exists; hosted activation remains NOT_EXECUTED and
  requires a separate operator decision (push + readiness review). A weekly schedule is a
  proposal, not a hosted execution claim.
