# TEL-04 — Identity and Gate Receipt

All values below were READ from the workspace; none were pre-baked.

## Source identity

| Field | Value |
|---|---|
| ENTRY_HEAD | `1f22306ea4be8e9a450254745c8e096cbb19beee` |
| SUBJECT_HEAD | `81d4bbbbcafc43a38ffee34b3164980958f4d435` |
| SUBJECT commit | `81d4bbbbc` — "TEL-04: incident capture integrity -- identity, evidence interpretation, MBT selection, actionable gaps" (19 files, +2578 / -26) |
| DOGFOOD_SOURCE_HEAD | **NOT ESTABLISHED** — no dogfood artifact was produced |
| Working tree at SUBJECT_HEAD | clean (`git status --porcelain=v1` → 0 entries) |
| Extension version | `4.1.26` |

## Artifact identity

| Field | Value |
|---|---|
| Bundled extension path | `apps/vscode/dist/extension.js` (production build) |
| Bundled extension bytes | `27,076,723` |
| Bundled extension SHA-256 | `767fac2514fd66b65c6673272614d380b776426e98d628c3e4ebe32b202a9f93` |
| Webview build `index.html` SHA-256 | `50e89eb172d20d1259086b5ba3a8210d9d6bf3e9cc9c741a28290ce69d79130b` |
| VSIX artifact path / bytes / SHA-256 | **NOT PRODUCED** (blocked — see below) |
| Installed extension | `.vscodium-roz-ext/s1onique.clinemm-4.1.26` — **PRE-TEL-04**, not installed from this work, **not exercised** |

The only `.vsix` in `dist/` is the stale `clinemm-tel02.vsix` (Dec 2). It is NOT a
TEL-04 artifact and is not claimed as one.

## Packaging blockers (pre-existing, unrelated to incident capture)

1. **Dogfood packager** — `python3 scripts/build-dogfood-vsix.py --force` → exit 2.
   Its fresh temp worktree ran `bun install --frozen-lockfile`, and node-gyp
   failed: `EPERM: operation not permitted, mkdir
   '<home>/Library/Caches/node-gyp/26.3.0'` while rebuilding `better-sqlite3`.
   Host sandbox permission limitation on the node-gyp cache.
2. **In-place vsce** — `vsce package --out ...` completed the whole
   `vscode:prepublish` (typecheck, lint, webview build, production bundle) and
   then failed in its own secret scanner: `Error occurred while scanning secrets
   (files): Error: EISDIR: illegal operation on a directory, read`
   (`@secretlint/source-creator`).
3. Environment note for the next actor: `node` is not on the default PATH in this
   shell (it is at `/opt/homebrew/bin/node`). The first vsce attempt failed on
   that alone.

## Gate results at SUBJECT_HEAD

| Gate | Result |
|---|---|
| `bun run test:vitest -- src/sdk/__tests__/flight-recorder-consolidation01` | **8 failed / 171 passed (179)** — the 8 are byte-identical to the ENTRY_HEAD baseline |
| TEL-04 witnesses (W1 13, W2 9, W3 7, W4 host 6, W4 DOM 5, W5 matrix 11) | **51 / 51 pass** |
| TEL-02 conservation (`w0-identity.correction01`) | 8 / 8 pass |
| Webview task-header suite | **249 / 249 pass** (18 files) |
| `bun run check-types` | **zero TEL-04 errors**; 6 pre-existing unrelated diagnostics remain |
| `bun run lint` | clean |
| `bun run build:sdk` | exit 0 |
| `bun esbuild.mjs` / `--production` | exit 0 / exit 0 |
| `bun run build:webview` | exit 0 |
| `leamas ledger validate` | **PASSED** |
| `git status --porcelain=v1` at SUBJECT_HEAD | clean |

### Pre-existing failures (NOT remediated, per ACT)

Flight-recorder suite, 8 failures, all present at ENTRY_HEAD:

- captures the committed expiry and the subsequent renewal into the exported pack
- carries both boundaries in their own namespaces
- carries the captured allocation evidence out of the durable store
- carries the tracked committed history into the pack
- exports the CAPTURED accounting, not the ledger's later state
- exports the ORIGINAL incident's accounting after the ledger has advanced
- reports a RESTORED legacy ledger as PARTIAL: the earlier history is unknown, not resurrected
- retains the committed accounting and the observed window across the disposal

Typecheck, 6 pre-existing unrelated diagnostics: `filesystem-permission-observation-runtime.ts`,
`filesystem-permission-observation.correction01.test.ts`, `hep-compaction-shadow.ts` (×3),
`vscode-session-host.ts`.

### ACT-owned failures

**ZERO.** Established by differential baselining, not by assertion: the same
suite reverted to ENTRY_HEAD production files yields 22 failures (the same 8
non-TEL-04 failures plus 14 TEL-04 RED witnesses).

## Live qualification

**PENDING — `SOURCE_QUALIFIED_LIVE_PENDING`.** The mandated L1–L4 operator
sequence requires a TEL-04 artifact on the ordinary installed-extension dogfood
path. No artifact could be assembled and no operator UI interaction was
available. The source-level witnesses were NOT substituted for live evidence.

Remaining live obligations, left explicit: a real clear/reopen yields a
historical resolution with an unchanged incident epoch; real model-behaviour
records are now selected; every reported gap is understandable; TEL-03 terminal
TWL allocation remains available after completion; and L4 export preserves the
retained incident's subject.

## Temporary diagnostics

**None introduced.** ACT §4 is NOT_APPLICABLE: no DEFAULT_OFF instrumentation, no
diagnostic state in React state updaters, and the capture → subject resolution →
acquisition → persistence → acknowledgement → export distinction is unchanged.
