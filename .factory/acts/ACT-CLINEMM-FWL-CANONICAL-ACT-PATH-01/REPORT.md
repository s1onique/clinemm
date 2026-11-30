# ACT-CLINEMM-FWL-CANONICAL-ACT-PATH-01 — REPORT

**Disposition:** `CLOSED_CLEAN`

**Scope:** repository hygiene only. The Factory Work Ledger stays the sole
mutable engineering-state authority; ACT documents remain supporting artifacts
under the canonical root.

| Path | Role |
| --- | --- |
| `.leamas/ledger/` | canonical Factory Work Ledger |
| `.factory/acts/` | canonical ACT documents |
| `.factory/evidence/` | execution evidence |
| `.factory/generated/` | generated ledger projections |
| `factory/acts/` | forbidden — rejected by the validator |

## W0 — Reconnaissance

| Observation | Value |
| --- | --- |
| Repository HEAD at entry | `0f97c42bafed03c8bbe910e1053d6b343f4c8f23` |
| Working tree at entry | clean (`git status --porcelain` empty), no stashes |
| Tracked files under `factory/acts/` | 88 (14 ACT directories + 4 loose ACT documents) |
| Tracked files under `.factory/acts/` before | 275 |
| Destination collisions in the preflight | **0** |
| Duplicate ACT identifiers across the two roots | **0** |
| Untracked or ignored content under `factory/acts/` | **0** |
| Producers writing to the legacy root | **0** (all ACT producers already emit `.factory/acts/…`) |
| Validator implementation | **Leamas** (`internal/ledger/domain`, `cmd/leamas`), not ClineMM |
| Installed validator at entry | `leamas 0.1.0+dev.b0a2a42a9645`, artifact `b2e261b9…2448` |
| Ledger records referencing the legacy root | 45 evidence + 3 knowledge (48 active locators) |

The `factory/README.md`, `factory/{baselines,inventories,schemas,scripts}/`
content is unrelated and stays.

## W1 — The invariant lives in the real validation boundary

Implemented in Leamas, at `leamas ledger validate`, not in a wrapper:

- `internal/ledger/domain/validate_path_hygiene.go` — the
  `non_canonical_act_directory` finding, `ValidateRepositoryHygiene(repoRoot, l)`;
- `cmd/leamas/ledger_read.go` — the validate command now calls it;
- `cmd/leamas/ledger.go` — `resolveLedgerLocation` resolves the ledger root by
  walking up from the invocation directory and derives the **repository** root,
  so the invariant is repository-relative and not invocation-relative.

Rejected: the forbidden path as a directory (including **empty**), as a file,
and as a symlink (including a **dangling** one); plus ACTIVE ledger locators
(evidence, knowledge, ACT source refs, ACT evidence locators) that target it,
even when the path no longer exists. Archived records keep their historical
locators; prose is not a locator; unrelated `factory/` content is legitimate;
validation never mutates the repository.

## W2 — RED/GREEN qualification (real command)

| Witness | Expectation | Result |
| --- | --- | --- |
| V01 only canonical root | ACCEPT | PASS |
| V02 both roots | REJECT | PASS |
| V03 only forbidden root | REJECT | PASS |
| V04 forbidden root empty | REJECT | PASS |
| V05 forbidden root with untracked/ignored content | REJECT | PASS |
| V06 forbidden path is a symlink / dangling symlink | REJECT | PASS |
| V07 neither root | ACCEPT | PASS |
| V08 unrelated `factory/` content | ACCEPT | PASS |
| V09 invoked from a repository subdirectory | REJECT | PASS |
| V10 active ledger reference to the forbidden root | REJECT | PASS |

RED is witnessed twice, on the migration state (`factory/acts/` present, 48
active locators):

- pre-fix artifact `b2e261b9…2448` → `ledger validation PASSED` (exit 0)
  — `red-witness-prefix-accepts.txt`;
- qualified artifact `7dcaea3b…2502` → `ledger validation FAILED` (exit 1, 49
  `non_canonical_act_directory` findings)
  — `red-witness-qualified-rejects.txt`.

GREEN after migration and reconciliation: `ledger validation PASSED` from the
repository root **and** from `apps/vscode`
(`green-witness-repository-root.txt`, `green-witness-subdirectory.txt`).

V02 and V10 demonstrated genuine pre-fix acceptance, so neither is recorded as
"already enforced".


## W3 — Migration

Collision preflight: 88 source paths, 0 destinations present, no ACT-ID
duplicates → no deduplication and no `HALT_ACT_PATH_COLLISION`.

`git mv -- <source> <destination>` for all 88 paths, relative paths preserved.
All 88 renames are detected at **100% similarity**:

```
git diff --cached --summary --find-renames=100%   # 88 rename entries, all (100%)
```

`rmdir` removed the emptied directories, including `factory/acts/` itself.
`factory/{README.md,baselines,inventories,schemas,scripts}` are untouched.
No `git mv -f`, no `rm -rf`, no blanket `git add`.

Conservation (`conservation.txt`): 88/88 present at the canonical path, 0
missing, 0 content or mode mismatches (mode `100644` throughout).

## W4 — References and producers

No active producer, agent instruction or template wrote to the legacy root, so
nothing had to be re-pointed there. `AGENTS.md` gained the explicit path
authority so the convention is stated where agents read it. Historical prose,
frozen evidence checksums, historical commit references and negative controls
were preserved unchanged; the repository-wide grep is not zero and must not be.

### The 13 preserved historical references under `.factory/evidence/`

The repository-wide sweep resolves to 13 references that are deliberately
**not** rewritten:

- 12 are transcript text inside frozen execution evidence
  (`03-diff-stat.txt`, `05-gates.txt`, and the upstream-divergence
  `fork-delta-name-status.tsv` / `fork-files.txt` listings) — historical facts
  about what a past run saw;
- 1 is a machine-readable historical pointer,
  `.factory/evidence/ACT-CLINEMM-BACKGROUND-COMMAND-LIFECYCLE-OWNERSHIP01-CORRECTION03/result.json`
  → `"vscode_prepublish_witness": "../../../factory/acts/…/vscode-prepublish-green-witness.txt"`.
  That relative path now resolves to nothing. It is **frozen historical
  evidence of a run that did resolve it**, not an active ledger locator and not
  an ACT-document locator: `leamas ledger validate` does not read
  `.factory/evidence/`, and the same artifact remains byte-identical at
  `.factory/acts/ACT-CLINEMM-BACKGROUND-COMMAND-LIFECYCLE-OWNERSHIP01-CORRECTION03/vscode-prepublish-green-witness.txt`.

Rewriting either class would falsify a historical record to make a grep return
zero, which this ACT explicitly forbids. The dangling pointer is recorded here
instead, with its canonical target named.

## W5 — FWL reconciliation

The filesystem move did not become a second import: no `leamas ledger create`,
no re-import of archived ACT records, no new identities.

| Invariant | Evidence |
| --- | --- |
| No work-item identity disappeared or duplicated | `.leamas/ledger/{items,acts,epics,decisions,migrations}` show **0** changes |
| ACT identifiers / terminal dispositions unchanged | no ACT record modified |
| Evidence bindings remain valid | `ledger validate` PASS (evidence references resolve) |
| Active locators resolve canonically | 45 evidence + 3 knowledge repointed |
| Relocation through supported mutation | `leamas ledger evidence repoint`, `leamas ledger knowledge repoint` |
| Only locator + revision changed | 48/48 records: exactly `relative_path, revision` |
| Generated projection | `ledger-render-board.sh --check` → OK (no drift) |

`evidence repoint` re-verifies the recorded byte size and SHA-256 at the new
path, so a relocation can never substitute different bytes
(`witness-repoint-mutation.txt`).

## W6 — Terminal qualification

```
test -z "$(git ls-files -- factory/acts)"          # PASS
test ! -e factory/acts                             # PASS
test ! -L factory/acts                             # PASS
git diff --cached --summary --find-renames=100%    # 88 renames, 100%
git diff --cached --check                          # PASS
```

Also executed: the Leamas ledger regression suites. `internal/ledger/{domain,
service,store,render,boardmd,fwmi}` → all `ok`. `cmd/leamas` → **8 failures, all
attributable to the environment, none to the invariant**:

| Failing tests (4) | Cause |
| --- | --- |
| `TestClosureCLIV2R2CRExactTipDogfood`, `TestClosureCLIV2VerifierMacHandoff{,Correction01,Correction02A}` | the tests require a **clean caller worktree**; this Leamas checkout is read-only here, so the invariant change cannot be committed and the worktree stays dirty. The failure lists exactly the 10 changed files. |

| Failing tests (4) | Cause |
| --- | --- |
| `TestAdoptionGraphHasNoSemanticDeadlock`, `TestKEligibilityAfterLAcceptance`, `TestDeferredRecordsAreActuallyDeferred`, `TestDeferredRecordsAreNotReady` | `open .leamas/ledger/.lock: operation not permitted` — the sandbox denies write-open of the repository's own ledger lock, independently of this change (`python3 -c "open('.leamas/ledger/.lock','a')"` fails the same way). |

One further pre-existing environment failure: `internal/ledger/importer` →
`TestIECRFixtureIsWrittenToTestdata` writes a fixture into `testdata/`, which is
not writable in this sandbox. The ClineMM stub repository suites `scripts/tests`
(`unittest discover`) pass.

### Live recurrence control on this repository

```
mkdir -p factory/acts
leamas ledger validate
# FAILED (exit 1):
#   factory/acts: non_canonical_act_directory: forbidden ACT path "factory/acts"
#   is present as a directory; canonical ACT path is ".factory/acts": migrate the
#   ACT documents to the canonical directory and remove the forbidden path
rmdir factory/acts
leamas ledger validate        # PASSED (exit 0)
```

An **empty** recreated directory is refused, and the refusal disappears with the
directory: the invariant is enforced on this repository, not only in fixtures.

## Qualification of the validator artifact

| Field | Value |
| --- | --- |
| Source HEAD (Leamas) at build time | `d37b8ec2c61ed48403e95051e136adf0a5da8b6f` (the checkout is concurrently written by another process and advanced during this run; no concurrent commit touches the changed files or is included in the artifact) |
| Working-tree change | uncommitted (`dirty: true`) — the Leamas checkout is not writable in this environment, so no Leamas commit could be created |
| Changed/added source files | 10, per-file SHA-256 recorded in `qualification.txt` |
| Artifact | `/tmp/leamas-qualified` |
| Artifact SHA-256 | `7dcaea3be6df9e687f7945bc4c8bb6e6832c7ad2fa3f110ad591fbeba4d42502` |
| `--version` | `0.1.0+dev.d37b8ec2c61e`, `commit: d37b8ec2…b6f`, `dirty: true` |
| Build | `go build -ldflags "-X …version.Commit=d37b8ec… -X …BuildTime=… -X …version.Dirty=true" ./cmd/leamas` |

**Unqualified surfaces, stated plainly.** The provisioned location
(`/usr/local/bin/leamas`, artifact `b2e261b9…2448`, commit `b0a2a42`) is
root-owned and could not be replaced in this environment, and
`factory/scripts/fwl/leamas-provision.lock` still pins upstream commit
`6af59a5…875`. ClineMM therefore enforces the invariant through the qualified
artifact above; the pin must be advanced (and the Leamas change published)
before a CI runner provisions the invariant from source. This report does not
claim otherwise.

## W7 — Commits

```
docs(factory): declare the canonical ACT document path authority
chore(factory): consolidate ACT documents under .factory/acts
```

The migration commit records **88 renames at 100% similarity** (`R100`), 48
ledger locator modifications and the ACT-record files; it is independently
reviewable from the documentation commit that precedes it.

No push, no release, no tag. The Leamas source change is left uncommitted and
identified by HEAD + per-file digests, because that checkout is read-only here.

