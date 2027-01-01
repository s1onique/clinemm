# W5 — Exact-subject seal and terminal disposition

ACT: `ACT-CLINEMM-WTR-01-C1-AUTHORITY-IDENTITY-ASYNC-AND-LATENCY-CLOSURE-01`

## Disposition

**D1 — `WTR01_C1_AUTHORITY_IDENTITY_ASYNC_AND_LATENCY_SOURCE_QUALIFIED`**

**SOURCE_QUALIFIED, NOT_LIVE_QUALIFIED.** No push, no VSIX, no installation, no GUI/dogfood launch
was performed. The lane was **not** enabled in the active extension and no global PATH was touched.

## Source identity

| role | commit | tree |
| --- | --- | --- |
| ENTRY_HEAD (C1 entry, WTR-01 as delivered) | `b98b06a2ce0ffe2a3f99d3aebde579028739fa73` | `b74425712f32e90173ff32f6908addef3d63cb1b` |
| baseline B (isolated detached worktree of the entry) | `b98b06a2ce0ffe2a3f99d3aebde579028739fa73` | `b74425712f32e90173ff32f6908addef3d63cb1b` |
| qualifying C — **committed subject of this ACT** | `e4274ed004f3dd5be4ebbbf51b27b74c4b09423f` | `d95073ec4e8075ab339fe4128c0048d8b74982d7` |

Branch `main`, single worktree, **0 stashes**, tracked status clean at the qualifying commit.
The temporary baseline worktree was retired (`git worktree remove`) — custody restored.
Historical WTR-01 delivered subject `36ee8e7b53b3` was never an ancestor and was not
re-attested on another HEAD; it remains historical evidence only.

The seal document you are reading is a documentary commit on top of the qualifying source
subject; it changes no production behaviour.

## Bounded diff (source subject)

```
 apps/vscode/src/sdk/command-job-manager.ts         |  130 ++-
 apps/vscode/src/sdk/trusted-toolchain-configuration.ts |  35 +
 apps/vscode/src/sdk/workspace-toolchain-resolution.ts   | 1005 ++++++++++++-----
 ...workspace-toolchain-resolution.families.test.ts |  192 ++--
 ....workspace-toolchain-resolution.witness.test.ts |   35 +-
 5 files changed, 1065 insertions(+), 332 deletions(-)
```

Plus new witnesses/measurement harnesses and this evidence directory. No unrelated production,
TWL, model, prompt or CQ change; no global PATH, shell-profile or ambient-env mutation.

## Evidence inventory

| file | content |
| --- | --- |
| `w0-custody-and-benchmark-freeze.md` | entry custody + benchmark protocol frozen BEFORE measurement |
| `w1-red.json` | pre-repair RED (6 failed / 1 passed) |
| `w1-green.log` | post-repair GREEN (7/7) |
| `w2-installed-identities-and-delegated-solver.md` | installed identities, provenance, Dafny delegation |
| `w3/w3-summary.md`, `w3/baseline-b.json`, `w3/corrected-c.json`, `w3/baseline.measure.test.ts` | matched latency campaign |
| `w4-affected-gates-and-acceptance.md` | acceptance suites + affected gates + pre-existing failure proof |

## Protected evidence conservation

The frozen WTR-01 evidence directory
`.factory/evidence/ACT-CLINEMM-WTR-01-DETERMINISTIC-WORKSPACE-TOOLCHAIN-RESOLUTION-01/`
(including `measure.ts`) is untouched. Protected stashes: 0 before, 0 after. Historical ACT
records and `.leamas/ledger/` were not hand-edited. No secret, ambient environment dump or
machine-private selection file was published.

## Minimal operator setup and refresh (real, not enabled by this ACT)

The lane stays OFF unless the operator grants it explicitly. Nothing here is automatic.

1. **Operator authority** — point the incumbent trusted-toolchain authority at a JSON file
   that pins each tool's exact version and content identity:
   ```sh
   export CLINEMM_TRUSTED_TOOLCHAIN_CONFIGURATION=/absolute/path/toolchain.json
   ```
   ```json
   {
     "configurationRevision": "cfg:my-host-1",
     "pathProjection": ["/canonical/dir/of/each/resolved/executable"],
     "required": [
       { "tool": "node", "expectedVersion": "v22.22.3", "expectedIdentity": "<sha256 of the executable>" }
     ]
   }
   ```
   `pathProjection` must contain the **canonical directory of the resolved executable**
   (`dirname(realpath(executable))`) — a symlinked store path resolves elsewhere.
2. **Workspace request** — a git-ignored `.cline-toolchain.local.json` in the workspace root
   declaring `tools[{ tool, executable, expectedVersion }]`. This is a REQUEST: it confers no
   authority. Its presence is not approval.
3. **Workspace Trust** — the editor's trust fact must be granted
   (`vscode.workspace.isTrusted === true`).
4. **Refresh** — after editing the declaration, replacing an executable, or changing the
   authority, an observed change invalidates to typed `STALE` and stays rejected until the
   authorized refresh path establishes the new approved identity. There is no implicit
   downgrade to ambient lookup.
5. **No declaration ⇒ unchanged behaviour.** A workspace without the declaration keeps the
   legacy lane byte-identically; unconfigured workspaces never become toolchain-dependent.

## Honoured limitations

- **Source qualification only.** The affected command-manager suites cannot pass in this
  execution context because the host containment backend is unavailable
  (`CONTAINMENT_UNAVAILABLE`); the identical 18/20 and 2/18 failure counts on the untouched
  baseline prove this is a host prerequisite, not a C1 defect. Live/dogfood qualification
  requires a host where containment is available.
- Two host-verified obligations (`repository-hygiene`, `extension-typecheck`) are host-owned;
  the agent ran the same checks locally (clean status; typecheck exit 0) but cannot attest them.
- Fixture timings are inert shims, never presented as installed-tool timings; installed
  identities are recorded separately (W2).
