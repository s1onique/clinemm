# VTK canonical builder — real adapter execution (bounded closure correction)

Execution of the ACTUAL `run_vtk_formal_qualification()` adapter against a real
isolated detached worktree using the PINNED Nix toolchain. **No VSIX was built,
installed or launched**, and **no qualification caching was introduced**.

## Subject (evidence is bound to exactly this source)

| Field | Value |
| --- | --- |
| `ACCEPTED_ANCHOR` | `907cf1bb03bbdc5f7e1e5b9732b2bce0ce051e97` |
| `QUALIFIED_SUBJECT_HEAD` | `45746c30ce0552a3e6ff42c2aad57db0e8fa13c2` |
| `QUALIFIED_SUBJECT_TREE` | `0596b6a15eedc4df4a8aad2aa42ab5aa4d7788f8` |

The subject HEAD is the commit that carries the correction itself: the fail-closed
receipt validation, the unified timeout classification, and the paired
artifact/receipt publication in `scripts/build_dogfood_vsix_lib.py`, together with
the repaired B09/B10 and the new B11/B12 witnesses in
`scripts/tests/test_build_dogfood_vsix_vtk_gate.py`.

## Canonical gate receipt (consumed and validated by the adapter)

| Field | Value |
| --- | --- |
| `FORMAL_GATE_STATUS` | `PASS` |
| `FORMAL_GATE_EXIT_CODE` | `0` |
| `FORMAL_GATE_DURATION_MS` | `58727` (58.7 s — the actual formal-gate duration) |
| `FORMAL_GATE_SCOPES` | `ADVERSARIAL_QUALIFICATION`, `BASE_PROOF_QUALIFICATION`, `EXECUTABLE_QUALIFICATION`, `FINAL_COMPOSED_QUALIFICATION` |
| `RECEIPT_SHA256` | `2ed030b77b580dae5c689a2bb254f2c26c509186bc9ce9baf87d8543b3cf51d4` |
| `RECEIPT_BYTES` | `30115` |
| `production_source_sha256` | `979cc8ae22cd292c740b5fdc2306c649125471a33ee1ec6f2fb3fb878e7689f6` |

Receipt toolchain identity (all six required fields resolved, none a placeholder):

```text
bun             = 1.4.4
dafny           = 4.11.0        (/nix/store/n51w75qr...-Dafny-4.11.0)
z3_path         = /nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3
node            = v22.22.3      (/nix/store/k1yy2d1h...-nodejs-22.22.3)
lemmascript     = 0.6.21
lockfile_sha256 = 2cff087794adce98b917143c84d034c36b2802dc755dbf624f27ce0317dbbf7e
```

Gate check outcomes observed in the run (excerpt):

```text
PASS  [8.differential] (flat) 504/504 (504 unique keys, sha 2b40cbc275ff)
PASS  [8.differential] #CLASSIFY 32/32 (32 unique keys, sha 393aa2bcd20e); #DECISION 40/40 (40 unique keys, sha 90f12252a9d8); #COMPOSE 256/256 (256 unique keys, sha 84a5e3b02f94)
PASS  [8.differential] (flat) 12/12 (12 unique keys, sha fbfe1c2d8621)
PASS  [9.domain] 7 intended out-of-domain fixtures rejected by the executed guard
PASS  [10.authority] production authority witnessed: apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts(2 delegation(s), 1 consumer(s)) apps/vscode/src/sdk/editor-auto-approval-policy.ts(0 delegation(s), 2 consumer(s))
PASS  [11.conservation] CONSERVATION cases=9000 classifications=9000 mismatches=0
PASS  [11b.normalization] NORMALIZATION_CAMPAIGN mutants=3 rejected=3 not_rejected=0
PASS  [14.correspondence] 12/12 cases compared (12 unique keys, outputs sha e19d4862127d); controls 8 verified; DM01–DM03 3 rejected; model 0f059ca89bff reference 8b95a0c4f641
QUALIFICATION_VERDICT=PASS
RESULT=PASS
VTK_ADAPTER_PASS=TRUE
```

The `14.correspondence` line is the evidence the corrected validator now
*requires*: an executed population (12 of 12 cases compared on both sides) bound
to a compared-output digest, not merely the presence of a key.

## Prerequisites supplied inside the isolated worktree

The adapter itself was NOT modified. What the adapter legitimately needs in a
fresh detached worktree was prepared from the committed lockfile and the
repository's own canonical steps:

```text
INSTALL_EXIT=0                     bun install --frozen-lockfile --ignore-scripts
GENERATED_SYNC-PARSER-HELPER_EXIT=0
GENERATED_PROTOS_EXIT=0
SDK_BUILD_EXIT=0                   bun run build:sdk
TOTAL_SECONDS=209.0
```

## Honest limitations

- **Dependency preparation is not byte-identical to the orchestrator's.** This
  sandbox has no Xcode CLT, so `better-sqlite3`'s node-gyp postinstall cannot
  configure (`gyp: No Xcode or CLT version detected`). The frozen lockfile was
  therefore installed with `--ignore-scripts`. This affects only native
  postinstall artefacts, not the gate's production differential, which passed.
- **The generated-source preparation and the SDK build were performed before the
  adapter** because the gate's production differential imports the SDK workspace
  packages and generated modules through their built/emitted entry points in a
  worktree that has no prior build output. Both are canonical repository steps
  (`sync-parser-helper`, `protos`, `build:sdk`); neither is a new entrypoint.
- **Progression is recorded, not hidden.** Attempt 1 and 2 never started the gate
  (node-gyp cache `EPERM`, then the missing Xcode CLT). Attempt 3 started the
  pinned gate and failed closed at `boundary=DIFFERENTIAL` (no built SDK).
  Attempt 4 advanced to `boundary=CORRESPONDENCE` (unprepared generated sources).
  Attempt 5 composed `PASS` with every required scope. Each failure was a genuine
  prerequisite, and each fail-closed propagation behaved as designed.

## Run transcript digest

The full adapter transcript (including the complete gate output and the adapter's
result document) hashes to:

```text
502d94d4247c3bfd8def99de33a02df36381cb1a28c3cf7ee66f70c9cc17f82d  vtk-adapter-5.log
```
