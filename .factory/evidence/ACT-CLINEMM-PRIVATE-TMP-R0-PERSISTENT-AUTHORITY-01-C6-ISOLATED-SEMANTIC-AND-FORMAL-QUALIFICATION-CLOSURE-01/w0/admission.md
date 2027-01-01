# W0 — admission, custody and frozen-input closure
(ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C6-ISOLATED-SEMANTIC-AND-FORMAL-QUALIFICATION-CLOSURE-01)

QUALIFICATION_ONLY. PRODUCTION_DELTA=NONE. FORMAL_MODEL_DELTA=NONE. PUSH=NONE.

## 1. Observed custody (read-only, 2027-01-01)

| Fact | Value |
| --- | --- |
| Authorized checkout (absolute) | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| `git rev-parse --show-toplevel` | identical to the absolute root above |
| Branch | `main` |
| Origin fetch/push | `git@github.com:s1onique/clinemm.git` |
| **`C6_ENTRY_HEAD`** | `7b338d6247c18fc483691e584226c3af9a2c00ef` |
| **`C6_ENTRY_TREE`** | `92708daa8712478e52dcf8065cc37748c6412f13` |
| `git status --porcelain --untracked-files=all` | **empty** (clean tracked, staged and untracked) |
| Divergence vs `origin/main` | `git rev-list --left-right --count origin/main...HEAD` = `0 0` |
| Active Git operation markers | none (`MERGE_HEAD` / `REBASE*` / `CHERRY_PICK_HEAD` / `BISECT_*` absent) |
| `stash@{0}` | `On main: SEP01-baseline-vscode` — **preserved, never popped** |
| Foreign prunable worktrees | `/private/tmp/acos-base-0f9` (`0f9ef44c7`), `/private/tmp/ci03-absence` (`580476706`), `/private/tmp/ci03-red` (`580476706`), `/private/tmp/wt-bjcc04c1` (`1381f4118`) — **all four preserved, never pruned** |
| Bun | `$HOME/.bun/bin/bun` = **1.4.4** (matches `packageManager = bun@1.4.4`) |
| Node | `/opt/homebrew/bin/node` = **v26.0.0** |

No `pull` / `rebase` / `reset` / `clean` / `stash pop` / `push` / `worktree prune` was
executed by this ACT.

### 1.1 Foreign untracked paths named by the ACT — reconciliation

The ACT states that at authoring time two **untracked** foreign OPD files were
observed: `apps/vscode/src/sdk/__tests__/opd02c4.executable-correspondence.witness.test.ts`
and `apps/vscode/vitest.config.opd02c4.ts`.

Actual state at `C6_ENTRY_HEAD`: **both are TRACKED** (`git ls-files --error-unmatch`
exits 0 for both) — they were committed by the intervening foreign ACT
`ACT-CLINEMM-OPD-02-C4` before C6 admission. They are therefore **not** untracked
foreign dirt and need no hash exemption. They remain foreign committed work:
**not added, not edited, not run, not removed** by C6.

`git status --porcelain --untracked-files=all` is empty, so there is **no**
subsequently observed foreign untracked path and **no** blanket exemption claimed.

## 2. C5 anchor lineage — honest reconciliation

| ACT anchor | SHA | Object present | Ancestor of `C6_ENTRY_HEAD` |
| --- | --- | --- | --- |
| C5 fixture-corrected input | `cacb9d6208f40b6c8a49060c67a84b9c616c4e52` | yes | **no** |
| C5 final / observed C6 baseline | `8e6c6c28aec35904a0fa6953a9d2b3785cb3c9bf` | yes | **no** |
| C5 final tree | `2949cdb248338afaa9d7f4e32105a01d20948cac` | yes (`8e6c6c28^{tree}`) | n/a |

`git merge-base --is-ancestor 8e6c6c28… HEAD` is **false**. Merge-base of `HEAD`
and `8e6c6c28` is `d65d4f494039424dc9bb6d14aba7c68826c4a63a`
(`ACT-CLINEMM-OPD-03 W0/W1 …`).

**Cause (observed, not inferred):** `git reflog show main` records
`7b338d624 main@{2027-01-01 16:39:34 +0300}: pull --rebase: Fast-forward` plus two
earlier `pull --rebase (finish)` entries. The local C5 commits were **rewritten by
rebase** onto the advanced upstream line; content was conserved, commit ids were not.

**Path-level reconciliation actually performed (blob identity):**

| C5 anchor content | Blob in `8e6c6c28` | Blob in `C6_ENTRY_HEAD` | Equal |
| --- | --- | --- | --- |
| C5 evidence root (`…C5-FROZEN-WORKTREE-AND-ISOLATED-SEMANTIC-CLOSURE-01`, whole subtree) | `d29e6e0b282912753f55610cb928e52994e88d8d` | `d29e6e0b282912753f55610cb928e52994e88d8d` | **yes** |
| `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts` (C5 fixture correction) | `3647d3a7a0f6a3ae0c7ce08a57fb4fe72b80b419` | `3647d3a7a0f6a3ae0c7ce08a57fb4fe72b80b419` | **yes** (also `cacb9d620`'s blob) |

The C5 fixture correction and the whole C5 evidence set are present
**byte-identically** in `C6_ENTRY_HEAD`; the correction is conserved and is **not**
repaired again by C6. C5's canonical host file therefore hashes to
`6210256d4e4c8759ffe368eb8d300a31d1194465a175d1d661928c6d7c94ca0b` in the working
tree, which is the rebased carrier of the same content.

**Intervening non-evidence changes `8e6c6c28 → C6_ENTRY_HEAD`:** 39 paths, all from
foreign committed work (OPD-02, OPD-03, TWL-TL01). NONE is an RP-18
persistent-private-tmp authority input. Two touch C6-relevant infrastructure and are
reconciled individually:

* `apps/vscode/src/sdk/SdkController.ts` (`+13/−2`): adds a `terminalOutcome`
  parameter to `writerIdentity` / `setTurnPhase` (ACT-CLINEMM-OPD-03-C1). No relation
  to the temporary-external-path authority, resolver, storage or durable publication
  seam. Blob `16b665220 → 2f0674e1f`.
* `apps/vscode/vitest.config.ts` (`+10`): adds one `exclude` entry
  (`src/sdk/__tests__/opd02c4.executable-correspondence.witness.test.ts`) for its own
  ACT-owned route config. It does not touch the `AFV_C2_MODULE_OBSERVATION_FILE` /
  `AFV_C2_MODULE_OBSERVATION_TARGETS` hook (still present at lines 7/13/16/78), the
  aliases, or any C6-designated selector. Blob `e4d0633df → d627a5bf2`.

**Verdict:** no meaningful source or oracle drift in the C6 frozen input set
(see §3). `HALT_CUSTODY` is **not** triggered; the ancestry failure is recorded
truthfully as a rebase-rewrite fact and not concealed.

## 3. Frozen input closure

`w0/frozen-inputs.sha256` freezes **44** whole-file SHA-256 digests (actual
`shasum -a 256` output on the working tree at `C6_ENTRY_HEAD`):

* the 14-file C4 frozen baseline, **unchanged** — including
  `tools/formal-verification/verification/rp18.persistent-private-tmp-projection.dfy`
  = `29db4bb92f881901123bc526ebfe099d0c2f27e49d6f4823e112560b45944e01`
  (the ACT-required historical model hash, **equal**);
* dependency manifests and the lockfile (`package.json`, `bun.lock`,
  `apps/vscode/package.json`, `sdk/packages/{core,shared,policy-host,agents,llms}/package.json`);
* configs (`apps/vscode/vitest.config.ts`, `apps/vscode/tsconfig.json`);
* the C5 canonical host file, the C1/C3/C4 witnesses, the incumbent resolver
  (`temporaryExternalPathAuthorities.ts`), its cross-instance unit suite
  (`apps/vscode/src/shared/storage/__tests__/temporaryExternalPathAuthorities.test.ts`),
  the `c2-production-seam` witness and the webview spec
  (`apps/vscode/webview-ui/src/components/settings/sections/TemporaryExternalPathsSection.spec.tsx`);
* the AA-01 roster (`aa01c3c4.roster.ts`, `aa01c3c4.production-mutants*`,
  `aa01c3c4.correspondence.ts`);
* actual production authorization consumers (`command-policy-host.ts`,
  `command-policy.ts`, `path-authority-evidence-builder.ts`, `path-authority.ts`,
  `extensions/tools/helpers.ts`, `extensions/tools/schemas.ts`);
* formal definitions/tools and CQ inputs (`flake.nix`, `flake.lock`,
  `gate/kernels.ts`, `gate/vtk-qualify.ts`, `status/freshness-status.ts`,
  `status/registrations.ts`, `status/selective-requalify.ts`,
  `status/accepted-receipts.index.json`).

Independent CQ script drift recorded by C5 stays **outside scope** and is untouched.

## 4. Predecessor evidence read (recon input only)

Committed `C2`, `C3` (`mutant-campaign.json`, `mutant-campaign-followup.json`,
`mutation-driver.py`, `mutation-driver2.py`), `C4` (`frozen-baseline.sha256`,
`F01-F05-premise-audit-c4.md`, `correspondence-matrix-c4.md`, `w1/*.out`,
`w5/cq-handoff.md`) and `C5` (`w0/admission.md`, `w1/fixture-correction.md`,
`w2/worktree-install.md`) evidence is present and read. C3's 13 historical kills and
C1's three historical kills are **recon input only** — no C6 kill and no native
CURRENT is claimed from them.

C5's historical W2 report predates its own receipt settlement; C6 adds a successor
reconciliation in `w2/` and does **not** rewrite the C5 document.

## 5. Scope freeze

Original scope frozen before execution. The only permitted permanent delta is this
C6 evidence root plus, if strictly required by the E10/E12 residuals, ONE new
ACT-owned focused qualification test module under `apps/vscode/src/sdk/__tests__/`.
No edit to existing canonical fixtures, webview or unrelated tests. If a real new
production defect surfaces, C6 halts (`HALT_NEW_P0`) and does not repair production.
