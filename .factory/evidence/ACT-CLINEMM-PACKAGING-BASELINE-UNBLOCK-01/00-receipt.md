# ACT-CLINEMM-PACKAGING-BASELINE-UNBLOCK-01 — Receipt

## Source identity (exact head)

    SOURCE_HEAD      = 19bc12910673c8df38c319e8b1743c64289a23a8
    working tree     = clean
    extension        = claude-dev 4.1.26 (apps/vscode)

## Artifact identity (exact head)

    path             = dist/clinemm-4.1.26-19bc12910.vsix
    version          = 4.1.26   (extension.vsixmanifest Version="4.1.26")
    bytes            = 65,877,587
    sha256           = cbca5c40273abb2133b840e32d5b656b1d26c3f15b6f221e7f15d9f85893205c
    members          = 847 files

    bundled extension = extension/dist/extension.js
      bytes            = 27,086,729
      sha256           = 1a2eb1fb81daa7dc8d8ab9c2e299852af0f4849b777f830c66af663490a054cb
      (the member EXTRACTED FROM THE VSIX hashes identically, so the
       receipt binds the artifact, not the working tree)

## The five reported diagnostics and their owning boundary

All five were resolved at the boundary that OWNS them, not at the caller:

| Diagnostic | Owning boundary |
|---|---|
| `filesystem-permission-observation.correction02.test.ts` ×4 `evictedReceiptCountFor` | the compiled `@cline/core` declarations |
| `hep-compaction-shadow.ts` `transportFailureReason` | the compiled `@cline/policy-host` declarations |

`evictedReceiptCountFor` (and `hasTask`, `beginTask`,
`markReplayAccountingInexact`, `evictedIdentityCountFor`,
`FILESYSTEM_PERMISSION_MAX_RETAINED_IDENTITIES`) exist in
`sdk/packages/core/src/extensions/tools/executors/filesystem-permission-observation.ts`,
and `transportFailureReason` exists in `sdk/packages/policy-host/src/host.ts`
(`HostDecision`), but the checked-out `dist/*.d.ts` were STALE (13:38) relative
to the sources (16:24). The callers and the types are CORRECT; the compiled
output was behind them.

Fix: rebuild the owner — `bun run build:sdk` (the documented step). No `any`, no
cast, no test exclusion, no compiler suppression, no weakened scanning. The
repository's own extension-packaging workflows already order `bun run build:sdk`
before packaging (`ext-vscode-publish*.yml`, `ext-vscode-ab-package.yml`), which
is the same canonical order the dogfood VSIX builder uses (D06).

## Gates

| Gate | Result |
|---|---|
| Full extension typecheck (`bun run check-types`: protos + `tsc --noEmit` + vscode-compat + webview) | **exit 0** |
| `vsce package --no-dependencies` (runs `vscode:prepublish` = sync-parser-helper + check-types + build:webview + lint + esbuild --production) | **exit 0** |
| VSIX produced | `dist/clinemm-4.1.26-19bc12910.vsix`, 847 files |
| secretlint EISDIR | did not occur (this repo's lint is biome + proto lint; no scan disabled) |

The packaging gate was NOT skipped: `vscode:prepublish` ran in full, including
lint and the production esbuild.

## Environment notes (not code defects)

* `node` is not on the default PATH in this sandbox; packaging used the
  installed `/opt/homebrew/bin/node` via a shim directory, with `npm` shimmed to
  `bun` (the mandated task runner). Nothing in the repo was changed for this.
* The dogfood VSIX builder (`scripts/build-dogfood-vsix.py`) was attempted first
  and failed before packaging: its detached worktree runs
  `bun install --frozen-lockfile`, and `better-sqlite3`'s native rebuild fails in
  this sandbox (`gyp` cannot create a headers directory / configure). That is an
  environment boundary, not a packaging-gate defect: the same gate passes in the
  main worktree, where the native module is already built.
