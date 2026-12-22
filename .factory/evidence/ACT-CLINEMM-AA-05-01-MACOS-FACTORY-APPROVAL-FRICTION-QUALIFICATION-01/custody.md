# W0 — Custody and scope (ACT-CLINEMM-AA-05-01)

## Assigned checkout

| Field | Value |
| --- | --- |
| ENTRY_HEAD | `3619c8fa73c672a11318924dc6c3cb6624742c6d` |
| ENTRY_TREE | `8b59c848e4b5b5af7cb7260a8d3d538dfdd2ff0c` |
| Branch | `main` |
| Remotes | `origin git@github.com:s1onique/clinemm.git` (fetch/push), `upstream https://github.com/cline/cline.git` |
| Tracked / staged state at entry | clean (`git status --short` empty; no active git operation) |
| Protected stashes | `stash@{0}` `daf01-wip`, `stash@{1}` `WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02` — preserved untouched |
| Sibling worktrees | `/private/tmp/c5-baseline` (2767b0f37, the C5 historical comparator), `/private/tmp/*` prunable worktrees, and the separate clone `../clinemm-fourth` (88302da4a) |
| Unexpected tracked dirt | NONE at entry |

No reset, stash operation, force-push, cross-worktree change, package installation,
VSIX packaging or operator-environment reconfiguration was performed.

## Predecessor custody (verified, preserved)

**AA-02-C5** — accepted final `3619c8fa73c672a11318924dc6c3cb6624742c6d` (this entry
subject's predecessor chain). Evidence root present in this checkout;
`shasum -a 256 -c SHA256SUMS` in that root → **24/24 OK** (as reported).
Its `FINAL_HEAD.txt` records SUBJECT_HEAD `c15057f063cb8e82512b8b51d83c3557d63cf338` /
SUBJECT_TREE `68ce60299c83fd3fd7a17259335c85523f68b153` plus an evidence-only successor.

**AA-04-01** — accepted final `2e9c8db307d7223bf35523100416b21c6a0395bc`.
`git cat-file -t` in this checkout → **bad object** (the commit is not in this clone's
object store). The commit and its evidence root are present and readable in the sibling
checkout `../clinemm-fourth` (`git cat-file -t` → `commit`), where
`shasum -a 256 -c SHA256SUMS` → **12/12 OK** (as reported). Its `FINAL_HEAD.txt` records
SUBJECT_HEAD `3619c8fa73c672a11318924dc6c3cb6624742c6d` (= this ENTRY_HEAD),
SUBJECT_TREE `8b59c848e4b5b5af7cb7260a8d3d538dfdd2ff0c` (= this ENTRY_TREE) and
`PRODUCTION_DELTA=NONE`.

Custody disposition: the accepted AA-04-01 parent content is **available** (read-only, in
the sibling checkout) and was used as the authority map / platform matrix / workflow
inventory source. No opportunistic merge, no checkout modification, no parent file
altered. Both parent SHA256SUMS manifests verify byte-identical.

## Actual macOS runtime / artifact identity and freshness

Operator-custody extension directory (read only, no install/launch):

`~/.vscodium-clinemm/extensions/s1onique.clinemm-4.1.26-2767b0f37`

| Field | Observed value |
| --- | --- |
| package.json sha256 | `72f178dd7fd8554070964cdf5c6bf35cd5df45a2a7f021c553fe10989eb0ad99` |
| build-provenance.json `sourceHead` | `2767b0f3797b2278df961dd3edd9eeefcbe8f62c` |
| `sourceTree` | `1709f3ccda1f3d06c13c1dfe2dce2ecab3a4b71a` |
| `extensionVersion` | `4.1.26-2767b0f37` |
| `bundledExtensionSha256` | `0d42c8f0e80aef5d59567e8d9f787037a52c5baa827327e5131fcef777163643` |
| `sourceQualification` | `SOURCE_QUALIFIED` |
| `qualificationScopes` | `VSIX_ARTIFACT_IDENTITY=BOUND_BY_BUILD_RECEIPT`, `LIVE_RUNTIME_QUALIFICATION=NOT_CLAIMED` |
| `buildStartedAt` | `2026-12-20T14:55:43Z` |

**Binding to the compared source: NOT BOUND.** The installed runtime artifact is bound to
the *historical baseline* source `2767b0f37`, not to the compared current subject
`3619c8fa`. No artifact was produced or rebuilt in this ACT (`ARTIFACT_IDENTITY=NOT_PRODUCED`),
so `ARTIFACT_RUNTIME_CORRELATION=UNAVAILABLE` and the comparator measured here is labelled
**SOURCE_COMPARATOR** only. No source↔artifact equality is claimed.

## Bounded dogfood sample availability

The only session-scoped data in operator custody for this session is the host work-ledger
and executable-obligation set under
`~/.vscodium-clinemm/cline-data/sessions/1797923326915_tjuus*` (no approval-event log, no
redacted workload telemetry). No correlated approval-interruption sample of the current
dogfood profile exists in custody, so **no live workload rate and no paired live session
evidence is claimed**; no invented live rate is reported. The evidence class of every
measurement in this ACT is `SYNTHETIC_REAL` + `REAL_PRODUCTION_SEAM`, NOT LIVE.

## Scope honoured

- Read-only custody of parent evidence and of the operator extension directory.
- Disposable, non-sensitive fixtures only; no captured arbitrary shell command was executed
  against the operator workspace, no real credential read, no external resource contacted
  (the roster rows that name credentials/external hosts were evaluated **no-spawn**).
- No production authorization, policy, containment or routing source was modified.
