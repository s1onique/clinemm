# TERMINAL REPORT — ACT-CLINEMM-SEATBELT-YARN-HOME-CACHE-AUTHORITY-01

Epic: `EPIC-CLINEMM-SAFE-YOLO-SEATBELT`

## 1. Terminal disposition

**`SEATBELT_YARN_HOME_CACHE_SOURCE_QUALIFIED`** — targeted source RED/GREEN,
necessity ablation, conservation and applicable source-level gates PASS.

**NATIVE_SEATBELT_WITNESS = NOT_EXECUTED.** This host denies nested
`sandbox_apply` (`/usr/bin/sandbox-exec -p '(version 1)(allow default)'
/usr/bin/true` → exit 71, `sandbox-exec: sandbox_apply: Operation not
permitted`). No native kernel before/after witness is claimed; a rendered
profile string is NOT presented as a native security witness. Installed GUI
dogfood is a distinct operator-owned obligation (NOT_LIVE here).

## 2. Identity

| Field | Value |
|---|---|
| ENTRY_HEAD | `8cb4d7ddf6cdf7e020e0a77e7e9b077bccdfac85` |
| ENTRY_TREE | `2a7315fc193e79a352f59278b5dab57f92a3d0fe` |
| Remote | `origin git@github.com:s1onique/clinemm.git` |
| Branch | `main` |
| Protected stash | `stash@{0}: On main: SEP01-baseline-vscode` — preserved untouched |
| Active Git operation | none |
| Entry working tree | clean (no tracked/untracked dirt) |
| Observed recon snapshot `30d71d96…` | an ANCESTOR of ENTRY_HEAD; not used as an ancestry floor |
| SUBJECT_HEAD / FINAL_HEAD | the commit carrying the ACT-owned source + tests + this evidence bundle |

## 3. Host Yarn observation

- `yarn`, `corepack` and `node` are **not installed on this host's PATH**
  (`yarn not found`). The installed Yarn version and effective storage cannot
  be observed here; recorded as NOT_OBSERVABLE.
- `~/.yarn`, `~/.yarnrc`, `~/.yarnrc.yml`, `~/Library/Caches/Yarn` do **not**
  exist on this host. No home-directory contents or credentials were read.
- The repository is Bun-managed (`bun.lock`, `bun 1.4.4`); there is no `.yarn`
  or `.yarnrc.yml` in the checkout, so repository-controlled Yarn configuration
  is not an authority input.
- **Version distinction preserved**: modern Yarn (Berry) separates its GLOBAL
  STORAGE DIRECTORY (`<HOME>/.yarn`) from the Yarn Classic package cache
  (`<HOME>/Library/Caches/Yarn` on macOS). This ACT authorizes the former as a
  dedicated macOS toolchain-storage root; the latter already existed and is
  conserved.

## 4. Real production seam

`sdk/packages/core/src/runtime/sandbox/toolchain-cache-roots.ts`
(`resolveToolchainCacheRoots` → `accept()` → shared `inspectPending`/`admit`
validation) → `resolveWritableToolchainCacheRoots()` →
`sdk/packages/core/src/runtime/sandbox/macos/seatbelt-profile.ts`
`buildToolchainCacheAllowRule()` (single emitter, existing call site at
`seatbelt-backend.ts:682`).

The repair adds ONE additive macOS-only root through the existing `accept()`
path:

```
toolchain: yarn, purpose: home-storage, source: platform_default,
writable: true, path: join(canonicalHome, ".yarn")
```

No second profile emitter was introduced. The rendered rule is the existing
`(allow file-write* (subpath "<canonical…>"))` block emitted BEFORE the
`readonlyRoots` deny (last-match-wins).

## 5. Incumbent RED

Real resolver + real generator on the incumbent tree
(`evidence/w0-incumbent-red.json`):

- `admits_home_storage: false`
- `yarn_roots: [yarn:cache -> <HOME>/Library/Caches/Yarn]` only
- `contains_dot_yarn_subpath: false`
- `write_granted_dot_yarn_berry_cache: false`
- `write_granted_classic_yarn_cache: true`

## 6. GREEN / necessity ablation

Repaired (`evidence/w1-repaired-green.json`):

- `admits_home_storage: true`, `yarn:home-storage -> <HOME>/.yarn`
- `contains_dot_yarn_subpath: true`
- `write_granted_dot_yarn_berry_cache: true`

Ablation (test `seatbelt-toolchain-cache-authority01.test.ts :: Y03`): removing
ONLY the ACT-owned line `  (subpath "<canonical-home>/.yarn")` makes the
`<HOME>/.yarn` admission disappear while the Classic cache grant and all
unrelated policy lines remain — the ACT-owned line is emitted exactly once.

## 7. Authority scope and conservation

- Additive only; Classic cache (`Library/Caches/Yarn`) and `YARN_CACHE_FOLDER`
  override conserved (resolver tests `Y02`, `Y04`; policy tests `Y04`).
- No blanket home grant, no `.ssh`/credential grant (`Y09`, `Y05`).
- Parent home, prefix-colliding sibling `.yarn-evil`, unrelated home paths gain
  NO authority (`Y05`).
- Symlinked `.yarn` fails closed: `rejected-cache-root-symlink-redirect` /
  `rejected-home-or-home-ancestor` (`Y06`).
- Protected-path and traversal/canonicalization validation preserved (unchanged
  shared `inspectPending` path).
- Read-only-root precedence preserved; a readonly descendant of `.yarn` stays
  denied (`Y06` policy witness).
- No command/task/repository-controlled input can expand approved roots
  (`Y07`).
- No non-macOS default invented (`Y08`).
- No change to network, process/signal, socket, approval, shell parsing,
  Linux/Windows policy, global settings, or sandbox activation.
- Dogfood feature-conservation check: OK (no new runtime capability switch).

## 8. Qualification matrix

| ID | Witness | Result | Class |
|---|---|---|---|
| Q1 | Incumbent real resolver/profile, validated `.yarn` fixture | RED (`admits_home_storage=false`) | source |
| Q2 | Repaired real resolver/profile, identical input | GREEN (`admits_home_storage=true`, profile grants `.yarn`) | source |
| Q3 | Remove only ACT-owned root contribution | admission disappears; unrelated policy unchanged | source |
| Q4 | Classic macOS cache + `YARN_CACHE_FOLDER` override | conserved | source |
| Q5 | Parent home, `.yarn-evil`, unrelated home, protected fixture | no incremental authority | source |
| Q6 | Canonical validation + readonly overlap | invalid/symlink alias rejected; readonly deny authoritative | source |
| Q7 | Command/task/repo-controlled configuration | cannot expand approved roots | source |
| Q8 | Linux/Windows + npm/Bun/pnpm/Corepack/Go roots | no unintended delta | source |
| Q9 | macOS kernel testbed before/after | **NOT_EXECUTED** — nested `sandbox_apply` denied (exit 71) | native |
| Q10 | Producer correspondence + focused suites + typecheck/build | PASS | source |

Focused suites: 6 files / 125 tests PASS (`evidence/focused-suites.txt`).

## 9. Gates

| Gate | Command | Result |
|---|---|---|
| repository-hygiene | `bun run verify:repository-hygiene` | PASS (exit 0) |
| extension-typecheck | `cd apps/vscode && bunx --bun tsc --noEmit -p tsconfig.json` | EXIT 0, 0 log lines |
| dogfood feature conservation | `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts` | OK (exit 0) |
| core typecheck | `bun -F @cline/core typecheck` | 488 pre-existing errors, 0 in `runtime/sandbox` |

Baseline discriminator: the 4 failing sandbox suites (7 tests) fail identically
at ENTRY_HEAD with the ACT-owned production change reverted, so they are
pre-existing host-environment failures, not ACT regressions.

## 10. Residual limitations and reopen condition

- Native Seatbelt kernel witness is NOT_EXECUTED on this host. Reopen condition:
  run the same harmless isolated-fixture operation under a macOS host that
  permits `sandbox_apply`, on the committed subject, before/after the ACT-owned
  resolver root, with an unrelated negative control.
- Installed GUI dogfood (VSIX) was not built/installed: operator-owned.
  Reopen condition: operator builds an exact-head VSIX and validates a real
  offline Yarn operation under the installed extension.
- Host Yarn version/storage is NOT_OBSERVABLE (Yarn absent from the host).
  Reopen condition: on a host with Yarn installed, record the version and
  effective global-storage location read-only and re-confirm the required
  subtree matches `<HOME>/.yarn`.
