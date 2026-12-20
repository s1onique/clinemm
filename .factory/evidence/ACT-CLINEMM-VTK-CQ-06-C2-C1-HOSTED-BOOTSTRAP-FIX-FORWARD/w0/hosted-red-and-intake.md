# W0 — real hosted RED and intake

ACT: ACT-CLINEMM-VTK-CQ-06-C2-C1-HOSTED-BOOTSTRAP-FIX-FORWARD (2026-12-20)

## Canonical repository state at intake (observed locally)

| Field | Value |
| --- | --- |
| Repository | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Branch / HEAD | `main` @ `e057d234a04df8a8dd8806e7cc7a9460e0110e80` |
| Tree | `a7c9143e164fc1f298d51aa238d696f3ecde3ffe` |
| Tracked / staged state | clean (`git status --porcelain` → 0 lines) |
| Worktrees | single worktree (`git worktree list`) |
| Protected stashes | none recorded (`git stash list` → 0 entries) |
| Active Git operation | none (no `.git/rebase-*`, `MERGE_HEAD`, etc.; `git status` clean) |

## Custody of the C2 identities

- The hosted run's evaluated source `2767b0f3797b2278df961dd3edd9eeefcbe8f62c`
  is an **ANCESTOR** of the intake HEAD (`git merge-base --is-ancestor` → true).
  Its subject is `ACT-CLINEMM-VTK-CQ-06-C2: host gate receipts
  (repository-hygiene, extension-typecheck) on committed subject 398c236ae`.
- The C2 implementation commit `398c236ae2b6296cc7890cdade008b9cd42f1d6c` and the
  evidence commit `640123546c53b850d1b077c49f7139292fdd79ba` are **not present as
  objects** in this clone (`git cat-file` → `bad object`). Their **content is
  present** through the `6fafaed9b` / `2767b0f37` lineage that is contained in
  intake HEAD (verified by reading the actual working files, not by assuming the
  SHA). No attempt was made to reconstruct or rewrite either SHA.
- Predecessor evidence roots remain untouched:
  `.factory/evidence/ACT-CLINEMM-VTK-CQ-06-C1-HOSTED-RUNNER-QUALIFICATION-AND-UNATTENDED-ACTIVATION`,
  `.factory/evidence/ACT-CLINEMM-VTK-CQ-06-C2-HOSTED-RUNNER-BOOTSTRAP-AND-OPERATIONAL-CLOSURE`,
  `.factory/evidence/ACT-CLINEMM-VTK-CQ-06-UNATTENDED-CONTINUOUS-QUALIFICATION-ACTIVATION`.

## Hosted RED — provenance and observed failure

Provenance class: **REAL hosted execution**, reported and quoted by the operator
into this ACT. The sandbox could not fetch the run itself, so the run/job
identity and the quoted log text below are preserved exactly as supplied and are
NOT re-created (the defective SHA was not re-dispatched).

| Field | Value |
| --- | --- |
| Repository | `s1onique/clinemm` |
| Workflow | `vtk-qualification-freshness.yml` (event `workflow_dispatch`, `mode=runner-admission`) |
| Run ID | `50640663627` |
| Evaluated source in run | `2767b0f3797b2278df961dd3edd9eeefcbe8f62c` |
| Enrolled freshness job | `156262507060` |
| Dedicated read-only runner-admission job | `156262507489` |

Quoted observed failure (dedicated admission job log, read from GitHub Actions):

```
... while fetching the input 'path:/private/var/folders/.../T/tmp.eAO6tCtPZ6/tools/formal-verification'
error: opening file ".../T/tmp.eAO6tCtPZ6/tools/formal-verification": No such file or directory
CQ06_BOOTSTRAP_REFUSED: disposable Elm dependency warm-up build failed
Process completed with exit code 1.
```

Classification: P1 deterministic bootstrap **path-resolution** defect. Not a
failed theorem, not build-proof correspondence, not proof-source rebinding. The
separate CQ-04 renewal-budget jobs failed for receipt provenance / toolchain
incompleteness — an existing, distinct issue that is OUT OF SCOPE here.

## Source defect observed in the intake tree (W0 read)

`tools/formal-verification/status/ci-runner-bootstrap.sh` at intake:

- `DEVSHELL_PATH="path:./tools/formal-verification"` (relative to the CURRENT
  working directory);
- the disposable Elm warm-up ran `( cd "$DISPOSABLE" && nix develop
  "$DEVSHELL_PATH" --command bash apps/vscode/elm/task-work-ledger/scripts/build-elm.sh )`
  after `git archive HEAD -- apps/vscode/elm/task-work-ledger
  apps/vscode/elm/completion-authority/vendor scripts/elm_toolchain.sh | tar -x
  -C "$DISPOSABLE"` — an archive that does **not** contain
  `tools/formal-verification`. The relative reference therefore resolved to the
  nonexistent `<tmp>/tools/formal-verification`, exactly as the hosted log shows.
- Nix discovery / installation (`/nix/var/nix/profiles/default/bin`,
  `${HOME}/.nix-profile/bin`, or the official installer) exported `PATH` only
  inside the bootstrap's own shell. `ci-admitted-command.sh` runs in a LATER
  Actions step (a separate process) and requires `command -v nix` when
  `CQ06_PINNED_DEVSHELL=1`; nothing carried the discovered directory to that
  step. This second defect (F2) is SOURCE-DERIVED; it produced no hosted
  observation because F1 aborted the job first.

## Causal discriminator executed locally on the intake source (red, no code change)

`git archive HEAD -- <elm paths> | tar -x -C "$D"` then, from `$D`:

| Command (CWD = `$D`) | Observed |
| --- | --- |
| `nix develop path:./tools/formal-verification --command bash -c 'echo WARMUP_OK'` | exit **1** — `… while fetching the input 'path:/private/var/folders/…/tmp.UvVcp9w4vr/tools/formal-verification'` / `error: path '//private/var/folders/…/tmp.UvVcp9w4vr/tools/formal-verification' does not exist` |

The message reproduces the hosted RED mechanism verbatim (nonexistent path
resolved against the disposable extraction).

## Retired / not repeated

- C1 A05/A06 and C6 genuine canonical proof/publication evidence are historical
  and were NOT re-run.
- The old defective SHA was NOT re-dispatched.
- `CQ06_UNATTENDED_ACTIVATION` was NOT set, and no publication path was touched.
