# ACT-CLINEMM-CHP-04-B — frozen maintenance contract (W0/W1/W2/W3)

## Entry point and modes
`bun factory/scripts/harness-parity/maintain-comparison.ts --mode detect|stage|publish`
Exit codes: 0 report emitted and state is not BLOCKED; 3 state BLOCKED; 2 usage; 1 internal.
Deterministic semantic output (JSON on stdout / --out, human summary via --summary-out or stderr)
contains NO timestamps. Run-specific timestamps go only to `--run-log` (separate file).

## Inputs
- accepted epoch identity read from canonical JSON (`pins.json`, `source-inventory.json`,
  `capabilities.json`, `coverage.json`): snapshots, commits, trees, and catalogue/coverage/
  inventory/pins sha256 digests.
- explicit candidate ClineMM committed tree: `--candidate-commit` (default = clean committed
  `HEAD` of `--clinemm-repo`; never a dirty worktree) and optional `--candidate-tree` (must match).
- optional `--opencode-repo` local bare object custody for the stable pin.
- optional `--release-observation <json>`: metadata only (retrieval_time, source, tag, commit,
  tree, prerelease, draft). Absent = first-class OFFLINE mode.
- optional `--opencode-candidate-tag/commit/tree` for an independently verified stable candidate.

## Stable-release observation contract (documented rules)
- Permitted metadata endpoint (never called by this ACT):
  `https://api.github.com/repos/anomalyco/opencode/releases?per_page=10`
  (fields: tag_name, draft, prerelease, target_commitish).
- Admissible stable = non-draft, non-prerelease tag; dev/prerelease/rc/alpha/beta/nightly/
  canary/next/snapshot tags are NEVER stable.
- The newest release is chosen by release-metadata order returned by the endpoint, NEVER by
  lexical string sorting of tag names.
- A stable candidate is NOT a pin until commit and tree are verified in approved local object
  custody; it stays pending with an explicit acquisition requirement and is never fetched
  or installed implicitly.
- Outcomes: SAME_VERIFIED_STABLE | NEW_STABLE_OBSERVED | METADATA_UNAVAILABLE |
  TAG_IDENTITY_CONFLICT. Existing tag pointing at another object (or observation conflicting
  with custody) -> TAG_IDENTITY_CONFLICT, publication_state BLOCKED.

## Tree diff and dependency representation
- Diff committed trees only (`git ls-tree -r -l` + `git diff --find-renames`), by path, object
  type, mode and object identity; adds, removals, changes and renames ONLY with recorded git
  rename correspondence (score recorded). Symlink blobs are never dereferenced; gitlink leaves
  are typed `commit` and submodule contents are never attributed.
- Per changed path: classification (existing classify.ts), product-bearing flag, review domain.
- Affected-row dependency representation (derived from the catalogue record itself, deterministic):
  - direct anchors: capability.harness[side].anchors (blob exact path; tree anchor touched when
    any changed path is under `anchor.path + "/"`)
  - `gate_default`: capability.gate.source when declared
  - `registration`: anchors with kind REGISTRATION/ACTIVATION/ENTRYPOINT/CONFIG_DEFAULT
  - `consumer`: anchors with kind CONSUMER/EFFECT/POLICY_DECISION/STATE_PERSISTENCE
  - `negative_scope`: path-like tokens extracted deterministically from `negativeSearchScope`
  - `contract_text`: path-like tokens extracted deterministically from normative contract text
  A changed dependency reference invalidates the claim for review even when the direct anchor
  blob is unchanged (BRQ class). A declared negative perimeter affected by drift must be re-run
  at the candidate pin or marked stale; UNKNOWN is never converted into ABSENT.
- Discovery leads: changed/added EXAMINED_CANDIDATE_BEARING product-bearing paths not covered by
  any existing ID anchor (reported even when no existing anchor changed).
- Leaf accounting: pending (unaccounted) leaves counted and reported; a staged candidate must
  have zero PENDING leaves.

## Machine drift dispositions (separate from reviewer semantic dispositions)
NO_CHANGE | UNCHANGED_REBOUND | CHANGED_REVIEW_REQUIRED | STALE_UNQUALIFIED |
DISCOVERY_REVIEW_REQUIRED | METADATA_UNAVAILABLE | BLOCKED.
A no-change run never creates an epoch, never rewrites projections and never modifies the
accepted catalogue. Known same pin is distinguished from unknown upstream freshness.

## Review receipt (explicit human review; never inferred by the machine)
```
{
  schema_version: 1, act_id, reviewer, reviewed_at,
  baseline: { clinemm_snapshot_key, clinemm_commit, clinemm_tree,
              catalogue_sha256, coverage_sha256, inventory_sha256, pins_sha256 },
  candidate: { clinemm_commit, clinemm_tree, snapshot_key },
  affected: [ { id, disposition, justification,
                harness?: { clinemm?: { availability?, evidence?, anchors?, negativeSearchScope? },
                            opencode?: {...} },
                claim?: { comparison?, intent?, contract?, gate?, disposition?, reviewedAt? },
                negative_search?: { status: RE_RUN|STALE|NOT_AFFECTED, note } } ],
  discovery_leads: [ { path, disposition: REVIEWED_NO_NEW_ID|PROPOSED_NEW_ID|DEFERRED, note } ],
  id_lineage: [ { id, relation, from?, to?, justification } ],
  stale_rows: [...]
}
```
Gates enforced by the machine: every machine-flagged ID addressed; every discovery lead handled;
every affected negative-scope/contract-text perimeter re-run or marked stale (or STALE_UNQUALIFIED);
every ID addition/removal carries declared lineage (no silent deletions); receipt baseline/candidate
identity must match the current baseline and the staged candidate (stale review refused).

## Private staging and failure conservation
- Fresh private `--stage-root` (must not exist / be empty); key collision, existing stage root,
  advance failure, review problems and validation failure block BEFORE any canonical write.
- Mechanical advance uses the incumbent `advance-comparison-snapshot.ts` in the stage root only.
- Mechanical rebind updates ONLY unchanged anchors (same object id). Changed/removed anchors are
  left for review and never carried forward automatically.
- Staged candidate: reviewed catalogue, coverage/inventory/pins, new leaf manifests, four
  deterministic projections rendered twice and hash-compared, `candidate-manifest.json` binding
  receipt sha256 + every document/projection digest + validator result + content-reviewed count.

## Publication gate (distinct states)
NO_CHANGE | DRIFT_REVIEW_REQUIRED | CANDIDATE_VALIDATED | ACCEPTED | BLOCKED.
A validated candidate is NOT an accepted epoch. Acceptance requires `--authorize-publish`
(explicit operator authorization) and re-verifies: manifest document digests, receipt binding,
receipt baseline vs current canonical baseline (concurrent change -> refused), stage document
digests unchanged, validator PASS, render determinism, immutability of every prior snapshot and
prior leaf manifests, non-product delta (only `factory/inventories/harness-parity/`,
`docs/upstream-parity/`, `.factory/evidence/ACT-CLINEMM-CHP-04-B/`), clean tracked worktree.
Publication is ONE local Git commit built with plumbing (temp index, hash-object, update-index,
write-tree, commit-tree, compare-and-swap update-ref) referencing the accepted successor and the
conserved predecessor, then one worktree sync. No remote push, auto-merge or automated approval.
Repeat acceptance with a now-stale receipt is safely refused.

