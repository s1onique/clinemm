# C6 terminal account — **D2**

`PRIVATE_TMP_R0_PERSISTENT_AUTHORITY_C6_LOCAL_QUALIFICATION_RESIDUAL`

Qualification only. `PRODUCTION_DELTA=NONE`. `MODEL_DELTA=NONE`. `PUSH=NONE`.
No VSIX build/install, no GUI launch, no device action, no live exercise.
**No C6 root attestation of D1 is made.**

## 1. Identities (observed, never predicted)

| Role | Commit | Tree |
| --- | --- | --- |
| `C6_ENTRY` | `7b338d6247c18fc483691e584226c3af9a2c00ef` | `92708daa8712478e52dcf8065cc37748c6412f13` |
| `QUALIFYING_INPUT` | `6d1a2a6d121ca3652c0abcc0f6928fb864650a13` | `10f43c3b9fe00bb6480a6143529d20466bf2fae6` |
| evidence (W2+W4) | `796ec3c1cda42b465d71ca375f617168aae80a6b` | `dfc69b99a02b751f4cb960a71741c3e480ab3276` |
| final-identity record | `7b3ea857c06e59be30b0f9503e14e654ef486f4e` | `7bc77e76bf7ea9c60df2bb7a3de7b7e5e46e05c3` |
| W5 evidence | `8e052bbed8dc7bd1f4b73b78338346e282431e13` | `61b385115a858657a75248d37bd5e608b0d2878f` |

Allowed delta vs `C6_ENTRY`: the C6 evidence root and ONE ACT-owned witness
(`apps/vscode/src/sdk/__tests__/act-clinemm-private-tmp-r0-persistent-authority01-c6.e10-hard-deny-e12-rebinding.test.ts`).
Nothing else. No mutation or temporary dependency file is staged.

## 2. Integration reconciliation of the C5 anchors

`8e6c6c28` / `cacb9d620` exist as objects but are **not ancestors** of HEAD —
`pull --rebase` rewrote local ids (reflog observed). Lineage reconciled by blob/tree
identity: the C5 evidence subtree (`d29e6e0b…`) and the C5 canonical host fixture
blob (`3647d3a7…`) are **identical** in `8e6c6c28` and `C6_ENTRY_HEAD`. All 39
intervening non-evidence paths enumerated; the two C6-relevant ones reconciled
individually and shown unrelated to the RP-18 authority. No source or oracle drift
in the frozen input set. `HALT_CUSTODY` not triggered.

## 3. What was actually executed

* **W1 witnesses (Bun 1.4.4 runtime, locked vitest v4.1.10):** C1 5/5, C3 9/9,
  C4 10/10, c2-production-seam 19/19, `temporaryExternalPathAuthorities` 64/64,
  canonical AA-01 host file **51/51** (T02 GREEN), combined 158/158 exit 0;
  canonical **T04** selector 5 passed / 46 filtered exit 0 reaching all three
  RP18 tokens. **C6 witness 2/2** exit 0.
* **Webview:** 14 passed / **4 failed (18)** — exactly the pre-existing baseline
  failures (mocked `VSCodeButton`/`VSCodeTextField` do not forward `data-testid`);
  7 P09 + 3 E14-C4 arms PASS; no false global GREEN.
* **Dafny 4.11.0:** verify exit 0, `35 verified, 0 errors`; audit exit 0,
  `0 findings`; model `29db4bb9…` unchanged.
* **Gates (host-verified):** repository-hygiene exit 0 (`32625 tracked paths, 0
  ephemeral root fixtures, 0 non-portable tracked paths`) — receipt
  `executable-evidence:cmd_myd234791mhftds2`; extension-typecheck exit 0 (locked
  tsc) — receipt `executable-evidence:cmd_myd2434r74kl3bvj`.
* **Native CQ:** one fresh observation on `7b3ea857…` — exit 0, readiness
  `REGISTERED`, applicability **`STALE`** (INPUT_CHANGED, LEGACY_UNRECORDED_REQUIRED_INPUTS,
  TOOLCHAIN_IDENTITY_INCOMPLETE), next action `qualify.sh --target
  vtk-aa-01-auto-approval-authority`. Not CURRENT.

## 4. What was NOT executed — the D2 residual

**W3: all 15 semantic arms = 0 / 15 killed.** `ISOLATED_ENV_GREEN` was **not
admitted**. The detached worktree at `QUALIFYING_INPUT_HEAD` was admitted clean
and the authorized script-free frozen install **succeeded** (2380 packages, exit 0,
lockfile/manifest hashes unchanged) with a **complete** workspace link set — the
C5 link deficit did not recur. The baseline still fails at SUITE LOAD:
`Cannot find package '@cline/shared' imported from …/sdk/packages/core/src/types/common.ts`,
because the committed `apps/vscode/vitest.config.ts` aliases `@cline/shared*` to the
`.gitignore`d compiled `dist/` payload, which a fresh worktree does not have.
C3's 13 and C1's 3 historical kills are recon input only and are **not** counted.
No mutation was ever applied to the active checkout.

**Minimal reopen condition (operator decision required):** explicit operator
authority to produce the workspace `dist/` generated payload inside the detached
root via the packages' own declared `build` scripts with the already-locked
Bun 1.4.4 / TypeScript 5.9.3; then re-run W2.2 admission and the 15-arm campaign in
the designated order (M12 → M14 → M10 → M01 → M02 → M03 → M04 → M05 → M06 → M07 →
M08 → M09 → M11 → M13a → M13b).

**W5 residual:** the AA-01 subject is not CURRENT; native acceptance belongs to a
`CQ-GATE-TARGET` successor (see `w5/cq-handoff.md`). Feature-wide stays
`D2_NATIVE_CQ_ONLY`.

## 5. Foreign state preserved / cleanliness

`stash@{0}: On main: SEP01-baseline-vscode` untouched. The four foreign prunable
worktrees (`acos-base-0f9`, `ci03-absence`, `ci03-red`, `wt-bjcc04c1`) untouched and
never pruned. The ACT-owned detached root `/private/tmp/c6-iso-JZDLaNLP` had only
its own 22 `node_modules` trees deleted and was removed with a non-force
`git worktree remove` (exit 0). Active checkout tracked/staged/untracked status is
clean.

## 6. Status claim

**SOURCE_QUALIFIED, NOT_LIVE_QUALIFIED** for the rows actually executed. C6 as a
whole is **D2** because the mandatory 15/15 isolated semantic campaign was not
executed. Executed passing rows are claimed only as passing rows.
