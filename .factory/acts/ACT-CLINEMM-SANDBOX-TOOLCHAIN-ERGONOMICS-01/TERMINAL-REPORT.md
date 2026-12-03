# TERMINAL REPORT — ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01

## 1. Terminal disposition

**`SANDBOX_TOOLCHAIN_ERGONOMICS_LIVE_QUALIFIED`** — with the qualifications recorded in
§11: the GUI-hosted and kernel-level witnesses are NOT observable on this host
(nested `sandbox_apply` is denied), so the live qualification is
**installed-artifact production execution**, explicitly distinguished from
GUI-hosted execution. The kernel-level enforcement witness remains delegated to
the darwin-only kernel suites.

## 2. Exact source and installed artifact identities

| Field | Value |
|---|---|
| ENTRY_HEAD | `2a3b78ab363d4b6e70ff8cada5c32149b9f8eb3a` |
| SUBJECT_HEAD / DOGFOOD_SOURCE_HEAD | `43aa4055d628fb4de930e1fa18e948f355f4b520` |
| Closure commit | `8b926ddc1…` (evidence bundle) + the terminal-report commit |
| VSIX_VERSION | `4.1.26` |
| VSIX_PATH | `dist/clinemm-43aa4055d.vsix` |
| VSIX_SIZE_BYTES | `49562473` |
| VSIX_SHA256 | `dddec787a108a7fffc1e7f57ce1233e2f52054e8109da3396015a49f52ff7785` |
| INSTALLED_EXTENSION_VERSION | `4.1.26` |
| Installed artifact | `/tmp/ste-dogfood-exts2/s1onique.clinemm-4.1.26` |

The installed bundle was verified to carry every ACT change by marker:
`"Reuse established toolchain caches"` (1), `"Filesystem permission errors"` (2),
`"onFilesystemPermissionObservation"` (4), `"BUN_INSTALL_CACHE_DIR"` (1).

The primary dogfood extensions dir (`~/.vscodium-clinemm2/extensions`) is NOT
writable on this host (`EPERM` on `mkdir`), so the installed artifact lives in
an isolated extensions dir; the install itself was performed by the real
VSCodium installer (`codium --install-extension`).

## 3. Original failure and causal evidence

The incumbent effective Seatbelt profile granted write authority to the
workspace roots, the capability-private temp root, canonical `/tmp` and exactly
ONE toolchain cache (`~/Library/Caches/go-build`). Every other toolchain cache
was therefore denied by `(deny default)`.

Measured at the PROFILE seam — the authority surface the kernel consumes — with
the real production generator (`generateSeatbeltProfile`), against the same
toolchain environment and the same host permissions:

| | Incumbent | Repaired |
|---|---:|---:|
| Approved toolchain cache roots denied | **8 of 9** | **0 of 9** |
| Approved toolchain cache roots granted | 1 (`go:build-cache`) | 9 |

Causal discrimination: with the ACT-owned changes stashed (identical
environment, identical host permissions) the same 9 roots are denied; with the
sandbox authorization boundary changed — and nothing else — they are granted.
The denial is therefore caused by the sandbox's effective write-authority
boundary, not by the toolchain environment or host permissions.

The HOST CONTROL is recorded separately and is NOT conflated with the sandbox:
the identical write on the ordinary host returned
`EPERM: operation not permitted, open '…/.npm/.clinemm-recon-probe'` — a
`HOST_SECURITY_POLICY` restriction that no sandbox change may override.

Evidence: `RED-GREEN.json`, `evidence/w0-incumbent-red.json`,
`evidence/w0-repaired-green.json`, `POLICY-IDENTITY.json`.

## 4. Effective default filesystem policy delta

Exactly ONE new rule shape, emitted by `buildToolchainCacheAllowRule()`:

```
(allow file-write*
  (subpath "<canonical npm cache>")
  (subpath "<canonical bun install cache>")
  …
)
```

It is emitted AFTER the broad write allow and BEFORE the `readonlyRoots` deny,
so a readonly descendant of an approved cache still wins under Seatbelt's
last-match-wins semantics. Nothing else in the profile changed: the read rule,
the deny list, the network rule, the signal rule, the socket rules, the
environment materialization and the `createOnlyRoots` primitive are byte-for-byte
unchanged.

Delta invariants: `DEFAULT_ON_TOOLCHAIN_ACCESS` ✓, `NO_PER_COMMAND_CACHE_APPROVAL` ✓,
`NO_AGENT_CONTROLLED_POLICY_EXPANSION` ✓, `NO_BLANKET_HOME_ACCESS` ✓,
`NO_NETWORK_POLICY_DELTA` ✓, `NO_HEP_ACTIVATION` ✓.

## 5. Actual authorized toolchain cache roots

Resolved from the TRUSTED HOST CONTEXT on this host:

| Toolchain | Root | Source |
|---|---|---|
| npm (incl. npx) | `/Volumes/UserData/Users/chistyakov/.npm` | platform default |
| Bun install cache | `/Volumes/UserData/Users/chistyakov/.bun/install/cache` | platform default |
| Bun runtime transpiler cache | `/Volumes/UserData/Users/chistyakov/.bun/cache` | platform default |
| pnpm store | `/Volumes/UserData/Users/chistyakov/Library/pnpm/store` | platform default |
| pnpm metadata/dlx cache | `/Volumes/UserData/Users/chistyakov/Library/Caches/pnpm` | platform default |
| Yarn cache | `/Volumes/UserData/Users/chistyakov/Library/Caches/Yarn` | platform default |
| Corepack cache | `/Volumes/UserData/Users/chistyakov/Library/Caches/node/corepack` | platform default |
| Go build cache (`GOCACHE`) | `/Volumes/UserData/Users/chistyakov/Library/Caches/go-build` | platform default |
| Go module download cache | `/Volumes/UserData/Users/chistyakov/go/pkg/mod/cache/download` | platform default |

The Go EXTRACTED module tree (`~/go/pkg/mod`) is deliberately NOT granted write —
Go's own read-only module semantics are preserved. The Node compile cache is
authorized only when the operator configured `NODE_COMPILE_CACHE` (not
configured on this host → recorded as a diagnostic, and the other toolchains are
unaffected).

## 6. Security conservation results

| Witness | Result |
|---|---|
| S01 command-local override cannot expand the policy | **PASS** — the command is not an input to the resolver; a hostile value is rejected even in the trusted env |
| S02 repository config cannot expand the policy | **PASS** — a hostile `.npmrc` / `go.work` leaves the resolution unchanged (the resolver never reads repository content) |
| S03 home directory remains protected | **PASS** — home and home-ancestor overrides rejected; `~` is never granted |
| S04 credential directories retain protection | **PASS** — `.ssh`, `.gnupg`, `.aws`, `.kube`, `.docker`, `Keychains` rejected as roots and never granted |
| S05 unrelated repository retains protection | **PASS** — not granted |
| S06 path traversal and prefix collision | **PASS** — traversal rejected; `~/.npm-evil` is not covered by `~/.npm` |
| S07 symlink escape and replacement | **PASS** — a symlinked root resolves to its canonical target; a REPLACED root resolves to the NEW target |
| S08 hardlink boundary | **PASS with a recorded limitation** — see below |
| S09 network restrictions unchanged | **PASS** — `(deny network*)` present, `(allow network*)` absent |
| S10 HEP remains shadow-only | **PASS** — the profile carries no HEP reference; the shadow evaluator was not activated |
| S11 non-cache command approval semantics unchanged | **PASS** — no command-identity gate; the generator never sees the command |

**S08 recorded limitation (precise, not papered over):** the incumbent Seatbelt
backend authorizes PATHS, not inodes. The hardlink fixture was produced and
observed — the two paths are distinct but share one inode, and the profile grants
each path separately. Inode-level isolation is NOT provided and no claim of it
is made: a hardlink inside the workspace pointing at a cache-owned inode is
writable through the workspace path, because write authority follows the path
the process opens.

One incumbent conservation test was REFINED (not dropped): the Go-cache suite
previously forbade ANY sibling under `~/Library/Caches/`. The ACT mandates the
pnpm, Yarn and Corepack caches, which live there, so the invariant was
restated precisely: only the explicitly enumerated APPROVED leaves may be
granted, and an arbitrary sibling remains ungranted. The enumeration is written
out literally so the assertion cannot become tautological.

## 7. Permission capture and completion-report integration

Capture happens at the REAL command-execution boundary — the foreground
terminal path and the supervised background path — using the RAW command output
BEFORE the model-visible truncation. Structured errors yield structured
evidence; textual markers yield `output_inferred` evidence with an `unknown`
attribution. Sandbox causality is NEVER inferred from an error string.

The section is HOST-OWNED: it travels in a dedicated `filesystemPermissionReport`
field on the completion row, stamped at the completion-authorization publication
seam, so the model-authored summary stays byte-identical and the model can
neither omit nor fabricate the values. It is rendered by a dedicated footer
component below the model's report and is included in the row's copy action.

The SAME observations are reported to the consolidated Flight Recorder through
the EXISTING recorder stream, the EXISTING dump command and the EXISTING
normalizer — no second telemetry store and no new user-facing export.

**Representative ACTUAL completion report** (produced live, from a genuine
canary permission error):

```text
Filesystem permission errors: 1 observation

• /tmp/ste-live-dogfood/canary/protected/probe.txt — permission error
  Source undetermined

Task completed despite these restrictions.
```

And the clean-task counterpart (cross-task isolation):

```text
Filesystem permission errors: None observed.
```

## 8. Executed regression and build gates

| Gate | Result |
|---|---|
| ACT-owned witnesses (sdk/packages/core) | **75 passing** (7 files) |
| ACT-owned witnesses (apps/vscode) | **11 passing** (1 file) |
| ACT-owned TypeScript diagnostics | **0** (shared, core, apps/vscode, webview-ui) |
| `bun run build:sdk` | **PASS** |
| `apps/vscode` `bunx tsc --noEmit` | **PASS** (after the RoundC composite was updated) |
| `bun run build:webview` + `bun esbuild.mjs --production` | **PASS** |
| `vsce package` | **PASS** |

The incumbent `sdk/packages/core` failures (3 sandbox files + 3
`bash.supervised.bash-startup-env` tests) were verified as PRE-EXISTING by
running the identical suites against the stashed incumbent tree; the cause is
this host denying nested `sandbox_apply` and `/usr/bin/mktemp`.

One genuine defect was found and fixed by the ACT's own work: extending the
recorder sink interface tripped the RoundC composite's compile-time EXHAUSTIVENESS
proof — exactly the drift guard it exists to provide — and the composite was
updated to carry the new channel (which would ALSO have silently dropped the
permission telemetry whenever the Round C trace was armed).

## 9. Live workload and cross-task cache-reuse results

Executed through the REAL production command executor
(`spawnSupervisableShellCommand`) against the REAL approved cache roots, across
TWO distinct task identities:

| Workload | Task identity | Command | Exit | Effective cache | Used |
|---|---|---|---:|---|---|
| npm dependency installation | **A** | `npm install --offline --no-audit --no-fund` | 0 | `~/.npm` | ✓ |
| Bun dependency installation | **A** | `bun install --frozen-lockfile` | 0 | `~/.bun/install/cache` | ✓ |
| Go module resolution + test | **B** | `GOPROXY=off go test -count=1 ./...` | 0 | `~/Library/Caches/go-build` (+ `~/go/pkg/mod`) | ✓ |

The Go witness is the strongest one: it compiled and RAN a test
(`ok ste/go-witness/pkg 0.392s`) against the approved, host-writable build
cache, with `GOPROXY=off` (no network involved and no network restriction
relaxed).

Cross-task cache reuse: the SAME approved roots served both task identities;
**zero** new temporary cache roots were created
(`new_temporary_cache_roots: []`).

## 10. Before/after temporary-cache growth

| Metric | Baseline (incumbent) | Repaired |
|---|---|---|
| Sandbox-induced toolchain denials | 8 of 9 approved roots denied | **0** |
| Unnecessary temporary cache roots | the workaround pattern the ACT removes | **0** created by the live workloads |
| Temporary cache storage growth | n/a (no sanctioned root to grow) | **0** new cache roots under the system temp dir |
| Toolchain workload duration | npm/bun/go could not use their caches | npm 203 ms, bun 4 ms, go test 0.392 s |
| Cache roots reused across tasks | not achievable (denied) | **VERIFIED** (A: npm + Bun; B: Go) |
| Observed errors omitted from the report | n/a | **0** |
| Additional inference requests | n/a | **0** |
| Security-boundary regressions | n/a | **0** |

## 11. Remaining limitations and unqualified platforms

1. **Kernel-level enforcement is not observable on this host.** Nested
   `sandbox_apply` is denied (`/usr/bin/sandbox-exec: sandbox_apply: Operation
   not permitted`), so the real `sandbox-exec` witness could not be observed.
   Every filesystem witness is established at the PROFILE seam — the authority
   surface the kernel consumes — and the darwin-only kernel suites carry the
   kernel witness. This is recorded, not worked around.
2. **GUI-hosted execution is not available on this substrate** (the branded
   VSCodium and the harness-downloaded VS Code both fail to start here, as
   recorded for the incumbent dogfood ACTs). The live qualification is
   INSTALLED-ARTIFACT PRODUCTION EXECUTION, explicitly distinguished from
   GUI-hosted execution; no claim of live UI qualification is made.
3. **The host's own policy denies ordinary writes** into `~/.npm`, `~/.bun` and
   `~/go/pkg/mod` (probes recorded in the run log). The npm and Bun witnesses
   therefore demonstrate effective-cache RESOLUTION and reuse of the configured
   path rather than a fresh tarball fetch into the shared cache; the Go witness
   DID write into the approved, host-writable build cache.
4. **Linux default cache paths are implemented but unqualified** for live
   qualification (this is a darwin host).
5. **R11 — task recovery across a PROCESS RESTART — is not covered.** The
   observation store is in-process and task-scoped, matching the incumbent
   persistence boundary for command observations.
6. **Inode-level isolation is not provided** (see §6, S08).

## 12. Repository, protected state and ledger closure

- Branch: `main`. Commits: `a3ff4b44b` (the ACT change), `43aa4055d` (the
  RoundC composite fix), `8b926ddc1` (the W6 evidence) and the terminal-report
  commit. Nothing was pushed.
- No protected stash was touched; the detached worktree
  `.worktrees/act-pr-p0-01` was left untouched; no unrelated working tree was
  modified.
- The ACT-owned temporary instrumentation (`evidence/recon-probe.ts`,
  `evidence/live-dogfood.ts`) is REMOVED at closure; the captured evidence
  (the JSON receipts and the run log) is retained.
- The Factory ledger records this ACT as a closed, accepted work item with
  five digest-verified evidence artifacts; the generated epic board was
  regenerated to match the ledger and its drift check is clean
  (`OK: generated board matches the canonical ledger`), and
  `leamas ledger validate` PASSES.
