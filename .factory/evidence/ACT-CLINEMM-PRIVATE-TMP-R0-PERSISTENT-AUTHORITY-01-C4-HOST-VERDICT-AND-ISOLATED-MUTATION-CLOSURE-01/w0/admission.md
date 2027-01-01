# W0 — custody, freeze and admission (ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C4)

QUALIFICATION_ONLY. PRODUCTION_DELTA=NONE. FORMAL_MODEL_DELTA=NONE.
CQ_POLICY_DELTA=NONE. TWL_DELTA=NONE. PUSH=NONE. NO_DEDICATED_TESTBED.

## 1. Authorized repository and custody

Observed read-only on the active checkout at ACT admission (2027-01-01):

| Fact | Value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Origin | `git@github.com:s1onique/clinemm.git` |
| Branch | `main` |
| `C4_ENTRY_HEAD` | `180241af36e431aadb6684d7e914c2539c6777e8` |
| `C4_ENTRY_TREE` | `ae3100cf70878efdf1f7e935bd900b9de41eb27d` |
| `git status --porcelain=v1` | empty — clean tracked, staged and untracked (`c4-entry-status.txt`) |
| Protected stashes | 0 (`git stash list` empty) |
| Worktrees | 1 — the primary `main` worktree only; no foreign worktree |
| Active Git operations | none. `.git/AUTO_MERGE` is present and contains `ae3100cf...` (a stale merge-ort artifact equal to the current HEAD tree); `MERGE_HEAD`, `REBASE_HEAD`, `CHERRY_PICK_HEAD`, `.git/rebase-merge`, `.git/rebase-apply` are ABSENT. Not normalized (a stale marker is not removed). |

No `pull` / `rebase` / `reset` / `clean` / `stash pop` / `push` was performed, and
none is performed by this ACT.

## 2. Disposition of the historical identities

- Historical repaired subject: `2ced8f1b4f1e7da5a3cfb1337b92ff37e34e0d69` /
  tree `341c3e07877449c4dd1825056121b7f566140c0b`.
- C1 entry: `2318e71b5058419106780523ce4150e63a47e9d6`.
- C3 reported committed subject: `b6b959a83742f647446ce9831fc6beaaba135588` /
  tree `061205bcfbac26deb71581002748923aa3eaa8cb`. That object EXISTS in the
  object database (type `commit`, tree matches the reported tree), but it is
  **NOT an ancestor** of the integrated `C4_ENTRY_HEAD`
  (`git merge-base --is-ancestor` answered ANCESTOR_FALSE).

The integrated C3 commit is therefore a DIFFERENT commit identity than the
reviewed `b6b959a8`. The integrated C3 commit at HEAD is
`180241af3 ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C3: executable
source qualification evidence (...)`, whose own delta is exactly the 19 C3
test/evidence paths.

## 3. Exact affected-path reconciliation `b6b959a8..C4_ENTRY_HEAD`

`git diff --name-only b6b959a8 180241af3` = **169 changed paths**
(43561 insertions, 95 deletions). The load-bearing composition/formal/policy/runner
surface:

- `apps/vscode/src/sdk/SdkController.ts` — **+23 inserted lines only**: a TDI
  trusted-toolchain composition wiring (`import { resolveTrustedToolchainSelectionForHost }`
  plus `trustedToolchainSelection: resolveTrustedToolchainSelectionForHost()` at the
  `SdkSessionLifecycle` composition). No RP-18 / temporary-external-path logic is
  touched.
- No path matching `rp18`, `temporary`, `Temporary`, `private-tmp`,
  `temporaryExternalPath`, or `settings` differs between `b6b959a8` and
  `C4_ENTRY_HEAD` (`git diff --name-only ... -- '*rp18*' '*temporary*' ...`
  returned EMPTY).
- Foreign work integrated between the two identities is CTX (context-accounting)
  and TDI (trusted-toolchain injection): `apps/vscode/src/sdk/context-accounting-report.ts`,
  `apps/vscode/src/sdk/execution-context-binding.ts`,
  `apps/vscode/src/sdk/toolchain-dependency-binding.ts`,
  `apps/vscode/src/sdk/trusted-toolchain-configuration.ts`,
  `apps/vscode/src/sdk/vscode-session-host.ts`, `apps/vscode/src/shared/ExtensionMessage.ts`,
  `apps/vscode/tsconfig.json`, `sdk/packages/{agents,core,shared}/...`, plus
  CTX/TDI formal files, registration (`tools/formal-verification/status/registrations.ts`),
  the accepted-receipt index and runners under `tools/formal-verification/`.

### Invalidation decision

The RP-18 persistent-R0 production seam, its formal model, its mutation roster
and its host/CLI/UI test inputs are byte-identical between `b6b959a8` and
`C4_ENTRY_HEAD`. What changed is the **composition root** (`SdkController.ts`,
+23 TDI lines) and the **native CQ registration / accepted-receipt index /
runner** surface, which is shared by the AA-01 gate target.

Consequences carried into W1–W5:

1. The C3 historical targeted-corpus count (110/110) qualifies the historical
   inputs, **not** the changed composition root. W4 re-runs the corpus at the
   frozen qualifying input.
2. C3's native CQ observation (`w5/requal-aa01.json`) is invalidated as a
   current observation because the registration / accepted-receipt index / runner
   inputs changed after it was taken. W5 re-observes once.
3. C3's mutation custody is invalid independently of the identity question (the
   committed drivers wrote into this active checkout). W3 inherits NO
   custody-qualified kill.
4. C3's E07/E08/E10/E12/E14 correspondence overclaims are superseded in W4; the
   previous raw files are preserved untouched.

## 4. Admitted toolchain (reconciled against repo pins)

| Tool | Observed | Repo pin / note |
| --- | --- | --- |
| bun | `~/.bun/bin/bun` — **1.4.4** | `package.json#packageManager` = `bun@1.4.2`, `engines.bun` = `1.4.2`. The ACT-mandated `~/.bun/bin/bun` is 1.4.4, i.e. a host-side patch drift against the repo pin. NOT repinned by this ACT (no lockfile/pin change). Recorded as an observed toolchain premise, not normalized away. |
| node | `/opt/homebrew/bin/node` — **v26.0.0** | `.nvmrc` = `22`; `engines.node` = `>=22`. A pinned `nodejs-22.22.3` also exists in the nix store (`/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node`) as used by the C2/C3 formal shell. |
| dafny | `/run/current-system/sw/bin/dafny` — **4.11.0** (→ `/nix/store/hjbzcay8rlj69la10j51x1yz37cipgnv-Dafny-4.11.0/bin/Dafny`) | `tools/formal-verification/flake.nix` pins `pkgs.dafny` on nixpkgs `8c91a71d13451abc40eb9dae8910f972f979852f`. Version matches C2/C3 (4.11.0); the nix store path hash differs from the C2/C3 observation (`n51w75qr...`), so the verifier **build identity** is a fresh premise recorded in W2. |
| z3 | `/nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3` — 4.16.0 (not on `PATH`; the flake exports `VTK_Z3_PATH`) | matches C2/C3 (Z3 4.16.0, same store path). |

## 5. Frozen byte baseline

`w0/frozen-baseline.sha256` records the sha256 of the load-bearing inputs frozen
for the whole ACT (production seam, formal model, mutation roster/driver mapping,
correspondence, gate kernels/qualifier, selective-requalify policy):
StateManager.ts, ClineFileStorage.ts, temporaryExternalPathAuthorities.ts,
updateSettings.ts, updateSettingsCli.ts, SdkController.ts, vscode-session-host.ts,
rp18.persistent-private-tmp-projection.dfy, aa01c3c4.production-mutants.roster.ts,
aa01c3c4.production-mutants.ts, aa01c3c4.correspondence.ts, gate/kernels.ts,
gate/vtk-qualify.ts, status/selective-requalify.ts.

Any deviation from that manifest at delivery is an unauthorised delta and must be
reported as such.

Permitted durable delta for this ACT (and nothing else): ACT-owned test-only
fixtures/witnesses, a qualification-only isolation driver/harness, correspondence
and C4 evidence.
