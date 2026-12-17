# VTK canonical VSIX builder — prerequisite and publication closure

ACT: `ACT-CLINEMM-VTK-CANONICAL-VSIX-BUILDER-PREREQUISITE-CLOSURE-01`

| Field | Value |
| --- | --- |
| `ACCEPTED_ANCHOR` | `5f58c4005e1e0e53f095e41a4ce6a3ebf29115bb` |
| `CORRECTED_SUBJECT_HEAD` | `0512be1b9ac26f0588725fa18833aae26bfc61f8` |
| `CORRECTED_SUBJECT_TREE` | `06a042539b7a973a2b046606015f7bc865358ee5` |
| `CORRECTED_SCOPE` | `scripts/build_dogfood_vsix_lib.py`, `scripts/tests/test_build_dogfood_vsix_vtk_gate.py` |
| `NEW_FRAMEWORKS` | 0 |
| `NEW_PACKAGING_ENTRYPOINTS` | 0 |
| `FORMAL_MODEL` | conserved (no change under `tools/formal-verification/`) |
| `VTK_ADAPTER` / `RECEIPT_VALIDATION` | conserved (unchanged) |
| `PACKAGED_/INSTALLED_/LAUNCHED_/PUSHED` | none |

## 1. Canonical prerequisite order — corrected

`build_dogfood_vsix()` previously ran the mandatory formal qualification
*between* the frozen dependency installation and the canonical build, i.e. it
qualified a worktree that had neither generated sources nor built SDK modules.

The corrected order uses only the existing canonical helpers, and executes every
prerequisite exactly once:

```text
frozen dependency installation            install_canonical_dependencies
  -> generated-source preparation + SDK   bun run build:sdk
  -> canonical source-delivery gates      bun run vscode:prepublish
  -> complete canonical VTK qualification run_vtk_formal_qualification
  -> packaging                            (Elm kernel, provenance, vsce package)
```

The orchestrator no longer calls `install_canonical_dependencies` itself; it
calls `run_canonical_build(...)` (which performs it once) and then the gate.
No new helper, framework or packaging entry point was introduced.

B10 (`TestB10ExistingBuildGatesConserved`) now asserts the actual necessary
dependency order on the ONE shared execution trace:

```text
dependency-installation -> compilation:build:sdk -> compilation:prepublish
  -> vtk:formal-gate -> packaging
```

with per-prerequisite `count == 1` (no duplicate execution) and
`index(prerequisite) < index(vtk:formal-gate)`. `_packaging_invocations` was
re-scoped to the real `vsce package` invocation, because `vscode:prepublish` is
a prerequisite gate, not packaging.

## 2. Publication rollback — corrected

`publish_artifact_with_qualification()` withdrew the receipt on an
artifact-replace failure, deleting the receipt that belonged to the SURVIVING
artifact. The seam now byte-copies the pre-existing receipt to a sibling
`.prev` before publication and RESTORES it when the artifact replacement fails;
only a receipt that had no predecessor is withdrawn. Ordinary exception
rollback — no crash atomicity is claimed.

Witness (real helper, `TestB13PublicationRollbackConservesPreviousPair`):

```text
RED (anchor library): FileNotFoundError on the old receipt — old artifact
                      survives, old receipt is deleted
GREEN (corrected):    OLD_ARTIFACT_BYTES=UNCHANGED
                      OLD_RECEIPT_BYTES=UNCHANGED
                      NEW_ARTIFACT_PUBLISHED=FALSE
                      BUILD_SUCCESS=FALSE
```

Conserved behaviours: successful replacement publishes the new pair (and leaves
no residue); a receipt that cannot be staged publishes no artifact and leaves
the pre-existing pair byte-identical.

## 3. Real orchestrator prefix execution

Executed through `build_dogfood_vsix()` on a fresh detached worktree of
`0512be1b9`, stopping before VSCE (`vsce_package` replaced by a recorder; no
prerequisite supplied from outside the orchestrator). Actual ordered trace:

```text
git status --porcelain=v1 --untracked-files=all
git rev-parse HEAD
git rev-parse --short=9 HEAD
git rev-parse HEAD^{tree}
git worktree add --detach /tmp/clinemm-dogfood-bjiyjunj/worktree 0512be1b9...
git rev-parse HEAD
bun install --frozen-lockfile
bun run build:sdk
bun run vscode:prepublish          (webview build + extension bundle completed)
nix develop path:./tools/formal-verification --command npm ci ...   (gate deps)
nix develop path:./tools/formal-verification --command bash tools/formal-verification/qualify.sh --adversarial
```

The gate therefore executed against a worktree that HAD the generated sources
and built SDK modules: every prerequisite-dependent check passed —
`[1.source]`–`[7.verify]` for all three closures, `[8.differential]`
504/504, 32/32, 40/40, 256/256 and 12/12, `[9.domain]` 7/7,
`[10.authority]`, `[11.conservation]` 9000/9000 mismatches=0.

`REAL_ORCHESTRATOR_PREFIX`: reached the gate with every canonical prerequisite
supplied by the builder itself.

## 4. Environmental restrictions (reported separately, not worked around)

`VTK_GATE` did NOT conclude PASS in this sandbox. The two available bun
runtimes are mutually exclusive with respect to the canonical pipeline:

1. **bun 1.4.4** (`$HOME/.bun/bin/bun`; the version recorded in the preserved
   gate receipt) — the gate's production side needs the 1.4.x line, but the
   canonical `bun install --frozen-lockfile` fails at the trusted-dependency
   native build:

   ```text
   prebuild-install warn install 'better-sqlite3' is not yet supported in Bun.
   gyp info using node@26.3.0 | darwin | arm64
   No receipt for 'com.apple.pkg.CLTools_Executables' found at '/'.
   gyp: No Xcode or CLT version detected!
   gyp ERR! configure error
   error: install script from "better-sqlite3" exited with 1
   ```

   The sandbox provides no Xcode / Command Line Tools, so the native module
   cannot be compiled. (A writable `npm_config_devdir` only moved the failure
   from `EPERM ... Library/Caches/node-gyp` to the CLT detection failure.)

2. **bun 1.3.14** (`/opt/homebrew/bin/bun`) — the canonical install and the
   whole source build succeed, but the gate's normalization campaign then fails
   inside the 1.3.x runtime:

   ```text
   FAIL  NORMALIZATION_CAMPAIGN: production-adapter normalization campaign FAILED
   error: Cannot find module
     '/private/tmp/nix-shell.fwv3Xm/vtk03-norm-71AU3F/N02-EXHAUSTION-COMPARISON-REVERSED.ts' from ''
   Bun v1.3.14 (macOS arm64)
   QUALIFICATION_VERDICT=FAIL  boundary=NORMALIZATION_CAMPAIGN
   ```

   `tools/formal-verification/verification/vtk03.normalization-mutants.ts`
   writes each mutant to `mkdtempSync(join(tmpdir(), "vtk03-norm-"))` and
   dynamically imports it; that resolution fails under 1.3.14, while the same
   campaign PASSED under bun 1.4.4 in the preserved evidence
   (`ACT-CLINEMM-VTK-CANONICAL-VSIX-BUILDER-INTEGRATION-01-CORRECTION01/adapter-run.md`,
   `PASS [11b.normalization] mutants=3 rejected=3 not_rejected=0`).

Consequently `VTK_GATE=PASS` is NOT claimed here. Obtaining it requires a host
whose pinned bun can complete `bun install --frozen-lockfile` (Xcode/CLT
present, or a pinned bun whose lifecycle scripts do not rebuild
`better-sqlite3`) — the environment, not the corrected builder, is the blocker.

## 5. Focused checks executed on the corrected subject

```text
scripts/tests/test_build_dogfood_vsix_vtk_gate.py              Ran 43 tests ... OK
scripts/tests/test_source_qualification_negative_witness.py     Ran 9 tests ... OK
scripts/tests/test_build_dogfood_vsix.py                       no NEW failures vs anchor
```

`test_build_dogfood_vsix.py` carries pre-existing failures on this host at the
anchor too (kernel/Elm fixtures that need assets absent from a detached
worktree): 13 failing at `5f58c4005`, 10 failing at `0512be1b9` — the corrected
subject fixes three of them and introduces none.

The preserved VTK proof and correspondence evidence under
`.factory/evidence/ACT-CLINEMM-VTK-*` and
`.factory/evidence/ACT-CLINEMM-VTK-CANONICAL-VSIX-BUILDER-INTEGRATION-01-CORRECTION01/`
is untouched.
