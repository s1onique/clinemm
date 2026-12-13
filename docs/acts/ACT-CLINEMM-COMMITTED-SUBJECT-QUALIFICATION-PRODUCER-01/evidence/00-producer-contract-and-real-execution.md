# CSQ-02A / 00 — Producer contract and the first real committed-subject execution

ACT: `ACT-CLINEMM-COMMITTED-SUBJECT-QUALIFICATION-PRODUCER-01`
Repository: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
Branch: `main`

## W0 — Source-bound inventory (what already existed, and what was reused)

| Boundary | File / symbol | Existing capability | Reuse decision |
| --- | --- | --- | --- |
| Execution facility | `apps/vscode/src/sdk/command-job-manager.ts` → `CommandJobManager.start/status/cancel` | argv-only structured spawn, terminal snapshot (`state`/`exitCode`/`signal`/`outputTruncated`), deadline clamping, cancellation, PGID containment | **REUSED as the only execution authority.** No scheduler introduced |
| Terminal-result authority | same → `status({ waitMs })` racing the job's own exit transition | authoritative terminal record | **REUSED**; the producer never infers a result from stdout |
| Existing qualification producer | `task-work-ledger/executable-qualification-producer.ts` | the EQI-03 experimental predicate: subject = file digests, experimental profile required | **NOT reused as the subject binding** (it binds files, not a commit); its in-process evidence-authority pattern informed the design |
| Qualification evidence contract | `executable-qualification-predicate.ts` (`TWLExecutableQualificationEvidence`) | condition-bound observation, producer capability | **Pattern reused**; the committed-subject record is a separate bounded type |
| Qualification authority separation | `activation-policy.ts` → `resolveQualificationCapability` / `resolveTaskQualificationRequirement` / `resolveQualificationAuthority` | capability ≠ requirement ≠ credit | **CONSUMED unchanged** (C19 observes it) |
| Evidence custody | `task-work-ledger/evidence-location.ts` | session-owned `<sessions>/<sessionId>.evidence` directory, incarnation-pinned | **NOT reused as destination**: this producer writes to a HOST-SUPPLIED evidence destination, and the limitation is recorded in the manifest (`workloadCanModifyEvidenceDirectory`) |
| Repository identity | Git itself (`rev-parse --show-toplevel`, `rev-parse --verify <rev>^{commit}/{tree}`, `rev-parse --show-object-format`) | canonical root, immutable commit/tree, object format | **REUSED**; no home-grown repository identity |
| Source materialization | `git archive --format=tar --output=…` + `/usr/bin/tar -xf` | committed-tree export, no checkout filters, no hooks, no `.git` in the workspace | **NEW bounded seam** (smallest mechanism satisfying the trust contract) |
| Containment | incumbent sandbox/seatbelt path inside `CommandJobManager` | kernel-level filesystem/network restrictions | **REUSED** where available; not claimed where not established |

`ACTUAL_EXECUTION_FACILITY_LOCATED=CommandJobManager` ·
`ACTUAL_QUALIFICATION_EVIDENCE_CONTRACT_LOCATED=executable-qualification-{predicate,producer}.ts` ·
`ACTUAL_REPOSITORY_IDENTITY_SEAM_LOCATED=git rev-parse (this module)` ·
`ACTUAL_EVIDENCE_CUSTODY_SEAM_LOCATED=host-supplied evidence destination + producer manifest`

## W0.4 — The ONE selected engineering-check family

```
CHECK_FAMILY = clinemm.commit-subject.bun-test.v1
```

* executable: resolved by the HOST to an **absolute** bun path, identity = SHA-256 of
  its bytes;
* argv: `test <selection…> --reporter=junit --reporter-outfile=<producer-owned path>`
  — argv only, no shell, no expansion, no model input;
* selection: relative, validated (`*.test.ts`, no absolute path, no `..`, no option
  shape) and required to EXIST in the materialized subject;
* success criteria: exit 0 **and** a parseable JUnit artifact whose counts agree
  with its own `<testcase>` elements **and** `tests ≥ minimumDiscoveredTests`
  **and** `failures = errors = 0`.

Exit zero alone is never sufficient. (`C12` proves it.)

## W1 — Exact committed-subject materialization (the mechanism that was chosen)

```
resolveCommittedSubject:  git rev-parse --show-toplevel
                          git rev-parse --verify <rev>^{commit}
                          git rev-parse --verify <commit>^{tree}
                          git rev-parse --show-object-format     // sha1 | sha256
materialize:              git archive --format=tar --output=<tmp> <COMMIT_OID>
                          /usr/bin/tar -xf <tmp>.tar -C <workspace>
verify:                   git ls-tree -r -z --full-tree <COMMIT_OID>
                          → every blob re-hashed with Git's OWN predicate
                            H("blob <len>\0" + bytes)   (mode 120000 → link text)
                          → full (path, mode, oid) manifest compared
```

Why this mechanism and not a worktree:

* `git archive` exports **committed content only**, so uncommitted tracked
  modifications, untracked files, ignored files and stale result reports cannot
  enter the workspace **by construction**;
* it runs no checkout filter and no hook, and extraction is a plain archive
  expansion — materialization executes no subject-controlled code;
* the workspace has **no `.git`**, so the workload cannot reach the operator's
  refs, index or objects. A detached shared-metadata worktree was rejected for
  exactly that reason.

Two defects were found by the real ClineMM subject and repaired at their cause:

1. **SYMLINKS.** Mode `120000` blobs are the *link target string*, so reading
   through the link hashed the target's bytes and reported 17 false mismatches out
   of 17,360 committed files. The verifier now hashes `readlink()` text for that
   mode. (Diagnostic: `csq02a-diag.mts`, `checked=17360 mismatched=17`, every
   mismatch a symlink or a symlink-to-directory.)
2. **REPOSITORY CORRELATION.** A path can name one repository in several ways, so
   the validation contract now canonicalizes both sides before deciding
   "same repository". This is a correlation decision, never an authority widening.

`EXACT_SUBJECT_RESOLVED=YES` ·
`SOURCE_MATERIALIZATION_VERIFIED=YES` ·
`DIRTY_TRACKED_CONTENT_EXCLUDED=YES (C03)` ·
`UNTRACKED_CONTENT_EXCLUDED=YES (C04)` ·
`STALE_GENERATED_ARTIFACTS_EXCLUDED=YES (C04)` ·
`SOURCE_INTEGRITY_CONSERVED=YES (pre/post blob-manifest re-verification)`

## W2 — The first real executions

### Real committed positive (`C01`)

| Fact | Value |
| --- | --- |
| Invocation | `inv-c01` |
| Check | `csq02a.fixture.bun-test.v1` |
| Terminal state / exit | `exited` / `0` |
| Structured result | `tests=1 assertions=? failures=0` |
| Producer outcome | `pass` |
| Evidence | manifest + JUnit artifact + execution log, each with host-computed size and SHA-256 |

### Real committed negative (`C02`)

Same family, same authorization, different committed implementation.

| Fact | Value |
| --- | --- |
| Invocation | `inv-c02` |
| Terminal state / exit | `exited` / non-zero |
| Structured result | `failures > 0` |
| Producer outcome | `fail` |
| Validation | `artifact` integrity passes, but `outcome_not_pass` — a FAIL manifest can never be consumed as qualification |

### Actual ClineMM subject (`W2.7`)

| Fact | Value |
| --- | --- |
| Repository | this checkout (`git rev-parse --show-toplevel`) |
| Subject commit | **discovered at execution time** (`HEAD` when the witness ran); the implementation SHA is never pre-baked |
| Check | `clinemm.incumbent.fwl02-source-refs-line-range.v1` |
| Selection | `factory/scripts/fwl02/source-refs-line-range.test.ts` |
| Committed files materialized and verified | 17,360 |
| Tests discovered / failed | **16** / **0** |
| Terminal state / exit | `exited` / `0` |
| Dependency strategy | `none_required_builtin_test_module` (`bun:test` + the module under test only) |
| Committed lockfile recorded | `bun.lock` + SHA-256 of the **materialized** lockfile |
| Hermeticity | `NOT_ESTABLISHED` (explicitly not claimed) |
| Producer outcome | `pass` |
| Repository conservation | HEAD, branch, `status --porcelain`, stash list and every ref identical before/after |

`REAL_POSITIVE_EXECUTION=YES` · `REAL_NEGATIVE_EXECUTION=YES` ·
`SAME_CHECK_FAMILY=YES` · `ACTUAL_TERMINAL_AUTHORITY_CONSUMED=YES` ·
`ACTUAL_CLINEMM_SUBJECT_EXECUTION=YES` · `NO_MODEL_MEDIATED_POLLING=YES`
