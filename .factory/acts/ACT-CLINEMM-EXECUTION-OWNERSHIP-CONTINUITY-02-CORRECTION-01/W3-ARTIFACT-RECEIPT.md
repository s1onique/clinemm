# W3 — EXACT-HEAD ARTIFACT (CORRECTION-01)

ACT: `ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02-CORRECTION-01`

---

## A. Identity

| Property | Value |
|---|---|
| `ENTRY_HEAD` | `b0a59c771354b67d53a877803c1e2d9ccb8e1e79` |
| `SUBJECT_HEAD` | `06860d3c478fb3149d60b79d4f2fa91a7908e95a` |
| Source tree identity | `1f0abc6691a1a2265675b8caa33769d06b436d0d` (`git rev-parse HEAD^{tree}` at `SUBJECT_HEAD`) |
| Working tree at build | clean except one untracked documentation file (the W2 receipt); no source delta |
| Build command | `cd apps/vscode && ./node_modules/.bin/vsce package --allow-package-all-secrets --no-dependencies --out ../../dist/clinemm-4.1.26-eoc02c01.vsix` (`vsce` runs `vscode:prepublish` → `bun run package` → `check-types` + `build:webview` + `lint` + `esbuild --production`) |
| Build exit status | **`PKG_EXIT=0`** (genuine, captured to file) |
| Artifact version | `4.1.26` (`apps/vscode/package.json`) |
| Artifact path | `dist/clinemm-4.1.26-eoc02c01.vsix` |
| Byte length | `49655620` |
| SHA-256 | `61626fb9c24094ec6bf55fd63cc09136b8810ec8bd1a00bcf38cbe019af843b3` |
| Package contents | 389 files (vsce `DONE` line in `/tmp/w3-package.log`) |

This is an **installable VSIX**, not a bare `extension.js`. The predecessor's dirty-build
artifact (`apps/vscode/dist/extension.js`, SHA-256 `85180558…`, built from an uncommitted
working-tree delta, with a stale sourcemap) is **not** reused and is **not** this
artifact's subject.

## B. Provenance — established without timestamps and without bundle-size reasoning

Timestamps and byte deltas are explicitly NOT accepted as provenance here. The claims
below are content and identity bindings:

1. **Build source is the committed subject.** The build ran with the working tree clean at
   `SUBJECT_HEAD = 06860d3c4…` (only an untracked documentation file existed, which `vsce`
   does not package). No source file was modified, stashed or reverted between the
   post-commit GREEN re-run and this build.
2. **The inner bundle is byte-identical to the built bundle.** Extracting the artifact's
   own payload and hashing it independently:
   ```
   unzip -p dist/clinemm-4.1.26-eoc02c01.vsix extension/dist/extension.js | shasum -a 256
   → be80549f7732f38ea5732d870e3e5fd7c92caf36d7c7d6299321834add310fb3
   ```
   which equals the workspace bundle
   `apps/vscode/dist/extension.js` → `be80549f7732f38ea5732d870e3e5fd7c92caf36d7c7d6299321834add310fb3`.
   The packaged payload is therefore the exact bundle this ACT built, not a stale or
   substituted one.
3. **The repaired decision is present in the packaged bytes.** The Site A fail-closed
   log string introduced by this ACT is found in the packaged bundle:
   ```
   grep -c 'EOC02-C01 owner-scope fail-closed' apps/vscode/dist/extension.js  → 1
   ```
   This is a content marker unique to this ACT; it cannot exist in any predecessor bundle.
4. **Embedded source/build identity: not supported by the build tool.** `esbuild.mjs`
   contains no `git rev-parse` / commit / build-id stamping (verified by inspection), so
   there is no embedded SHA to read out. The bundle therefore carries NO self-describing
   source identity, and 2+3 above are the binding instead. The stale
   `dist/extension.js.map` (Dec 3, predates both repairs) is not used as provenance and
   is not referenced as evidence.
5. **Local identifier minimization caveat.** `unattributableRunningJob` is a local
   identifier and is renamed by the minifier (`grep -c` → 0). Its absence is expected and
   is NOT evidence of absence: 2+3 bind the whole bundle to the committed source tree, in
   which that term is present.

## C. Packaged source HEAD vs documentary HEAD

- **Packaged source HEAD (this artifact):** `06860d3c478fb3149d60b79d4f2fa91a7908e95a`.
- **Final documentary HEAD:** the commit created after this receipt (documentation only —
  no production source, no test, no build input changes). It is deliberately allowed to
  differ, and the difference is named rather than blurred: the artifact was built from
  `06860d3c4…`, and no artifact was built from the documentary commit.

No push was performed and no tag was created.

## D. Gate-summary receipt regeneration (supported schema/binding)

The canonical producer is `factory/scripts/gate-summary.ts`; its supported binding
mechanism is the atomic staging→rename publication plus the
`leamas factory digest` candidate validation described in that script's contract header.

| Attempt | Invocation | Observed |
|---|---|---|
| 1 | `bun factory/scripts/gate-summary.ts` | **`GATE_SUMMARY_EXIT=1`** — `error: GATE_SUMMARY_RANGE_BASE_REQUIRED` (`gate-summary.helpers.ts:1404`). The schema requires an explicit range base; no summary was published and `.factory/gate-summary.json` remained the previous (Nov 25) canonical document, unmodified. |
| 2 | `FACTORY_RANGE_BASE_OID=b0a59c771354b67d53a877803c1e2d9ccb8e1e79 bun factory/scripts/gate-summary.ts` (range base = `ENTRY_HEAD`, so the range is exactly this ACT's delta) | launched; see `TERMINAL-REPORT.md` §G for the recorded outcome. |

Side effect of attempt 1, retained deliberately: the script's own
`ensureGitignoreEntries` added the Factory staging/backup sibling patterns
(`.factory-staging-*`, `.factory-backup-*`, `.factory-leamas-staging-*`) to `.gitignore`.
That is the supported producer's own hygiene entry, not an ACT-authored edit.

**Independence is explicit:** the artifact identity in §A–C does not depend on the
gate-summary receipt. §A–C are the artifact identity truth; §D documents a separate
producer whose canonical output is `.factory/gate-summary.json`.

