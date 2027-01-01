# W0 — admission, integrated identity and predecessor reconciliation
(ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C5-FROZEN-WORKTREE-AND-ISOLATED-SEMANTIC-CLOSURE-01)

QUALIFICATION_ONLY. PRODUCTION_DELTA=NONE. FORMAL_MODEL_DELTA=NONE.
TWL_DELTA=NONE. CQ_POLICY_DELTA=NONE. PUSH=NONE. NO_DEDICATED_TESTBED.

## 1. Repository and custody

Observed read-only on the **host-authorized** checkout at admission (2027-01-01):

| Fact | Value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| Origin | `git@github.com:s1onique/clinemm.git` |
| Branch | `main` |
| `C5_ENTRY_HEAD` | `5dc3a6637dfe76c72bc3e04593a7f87c77b355c5` |
| `C5_ENTRY_TREE` | `21151964f6d5fafcc46d4f6bafc9be1915b8e254` |
| Tracked / staged | clean (`git status --porcelain --untracked-files=normal` empty) |
| Protected stashes | `stash@{0}: On main: SEP01-baseline-vscode` — **preserved, untouched** |
| Foreign worktrees | 4 pre-existing detached worktrees under `/private/tmp` (`acos-base-0f9`, `ci03-absence`, `ci03-red`, `wt-bjcc04c1`), all reported `prunable` — **left untouched** |
| Active Git operations | none observed |

No `pull` / `rebase` / `reset` / `clean` / `stash pop` / `push` was performed,
and none is performed by this ACT.

### 1.1 Recorded divergence from the ACT text (honest)

1. **Checkout path.** The ACT names the authorized checkout as
   `…/SPbNIX/clinemm-review`. The host authority in this session is bound to
   `…/SPbNIX/clinemm-fourth`: every command targeting the sibling
   `clinemm-review` clone is refused with `authority_not_established`, while
   `clinemm-fourth` is fully executable and carries the same repository, origin
   and branch. `clinemm-fourth` is therefore used as the subject; every identity
   below is recorded for **that** checkout.
2. **Test path.** The ACT names `apps/vscode/src/sdk/tests/…`. The real
   incumbent path is `apps/vscode/src/sdk/__tests__/…` — both named files exist
   there. Recorded as a path-anchor drift; the files are the canonical ones.
3. **Integrated baseline advanced past the C4 anchors.** The ACT's "read-only
   observed integrated baseline" (`HEAD e1808b160…`, tree `f9bda2da…`) is an
   **ancestor** of the current HEAD. Nine further commits landed after it
   (OPD-02-C3, OPD-03, CTX-01-C4). `e1808b160` exists and is reachable; the
   historical anchors `8a179316c` and `fdc152620` do **not** exist in this
   object database and are recorded as unavailable historical anchors, not as
   dirt.

### 1.2 Predecessor evidence preserved

The C4 evidence root
`.factory/evidence/ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C4-HOST-VERDICT-AND-ISOLATED-MUTATION-CLOSURE-01/`
(`w0`…`w5`) is present and tracked. Its raw receipts are preserved unchanged.
