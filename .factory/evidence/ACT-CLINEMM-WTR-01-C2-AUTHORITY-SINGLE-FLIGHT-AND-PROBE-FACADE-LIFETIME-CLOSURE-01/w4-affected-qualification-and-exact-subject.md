# ACT-CLINEMM-WTR-01-C2 — W4 affected qualification and exact subject

ACT: `ACT-CLINEMM-WTR-01-C2-AUTHORITY-SINGLE-FLIGHT-AND-PROBE-FACADE-LIFETIME-CLOSURE-01`

Disposition: **D1 — `WTR01_C2_AUTHORITY_PROBE_AND_FACADE_LIFETIME_SOURCE_QUALIFIED`**

**SOURCE_QUALIFIED, NOT_LIVE_QUALIFIED.** No push, no VSIX, no installation, no GUI or
dogfood launch, no global PATH write, no shell-profile change, no TWL/model/prompt change.
Local commits only.

## 1. Custody at entry

| Fact | Value |
| --- | --- |
| Repository | `clinemm-review` (`/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`) |
| Branch | `main` |
| Worktrees | 1 |
| Stashes | 0 |
| ENTRY_HEAD | `a48d52c7658739b441f225148dc6564612a52279` |
| ENTRY_TREE | `779b4d4dfe83ef58fe036a26709247fb5d0de294` |
| Tracked status at entry | clean |

Source correspondence with C1 is **EXACT IDENTITY**, not mere equivalence: ENTRY_HEAD is
literally the C1 documentary seal HEAD, and its sole parent is the C1 qualifying subject
`e4274ed004f3dd5be4ebbbf51b27b74c4b09423f` with tree
`d95073ec4e8075ab339fe4128c0048d8b74982d7` — both match the historical references in the
ACT. `git diff --stat e4274ed..ENTRY_HEAD` adds exactly one documentary file
(`w5-exact-subject-seal.md`), so the four affected production seams are byte-identical to
C1's qualifying subject.

Toolchain continuity (C1's established identities, not rediscovered): repo-local runner
`node_modules/.bin/bun -> /Volumes/UserData/Users/chistyakov/.bun/bin/bun`; Dafny 4.11.0.
`node`/`bun` are absent from this shell's PATH; no installation, upgrade or PATH write was
performed. All witnesses were executed with `../../node_modules/.bin/bun x vitest run
--config vitest.config.ts <files>` from `apps/vscode`.

## 2. Per-finding closure

| Finding | Defect on the entry subject | Correction | Discriminators |
| --- | --- | --- | --- |
| **F01** P0 | `inFlightStore` keyed by canonical root alone; `singleFlight()` joined an in-flight promise without comparing authority/config/generation; receiver used `experimentalSandboxWorkspaceRoots[0] ?? options.cwd` | flight identity binds workspace + config digest + authority digest + execution digest + generation; occurrence-bound cleanup; receiving workspace selection returns the deepest granted root containing the launch | D1, D1b, D2a, D2c, D3 |
| **F02** P0 | `readDeclaration` caught every `fsp.readFile` failure and returned `{ missing: true }` | three-way `DeclarationRead` from structural evidence (`stat` root → `lstat` presence → regular file → read); only `ENOENT` inside a readable root is absence | D1, D1b, D2, D3 |
| **F03** P0 | `probeVersion` called `execFile` with NO `env` (child inherited the extension-host environment) and discarded `_error` | explicit environment = floor + the receiver's admitted effective environment; typed `ProbeOutcome` classified from real terminal status | D1, D2, D3, D4, D5 |
| **F04** P0 | `publish()` / `refreshWorkspaceToolchain()` disposed the previous facade immediately | reference-counted facade ownership; retire-not-remove; lease released exactly once at the job's existing terminal boundary | D1 |

## 3. RED / GREEN receipts

All RED runs used the **identical witness file** with only the two production files reverted
to the entry content (`git checkout --`); the patch was re-applied afterwards.

| Witness | Entry subject (RED) | Repaired subject (GREEN) |
| --- | --- | --- |
| `wtr01c2.f01-f02…witness.test.ts` | 7 failed / 2 passed | 9 / 9 |
| `wtr01c2.f03…witness.test.ts` | 3 failed / 2 passed | 5 / 5 |
| `wtr01c2.f04…witness.test.ts` | 1 failed / 1 | 1 / 1 |

The RED cases that passed by construction are conservation cases, not defect
discriminators: F01 D2a (same-context single-flight already correct), F02 D2 (true absence
keeps the legacy lane), F03 D2 (a denied context already performed zero invocations because
authority precedes the probe) and F03 D5 (per-waiter cancellation isolation already
correct).

Observed defect evidence in the RED runs:

- F01 D1/D1b — a denied context and a differently-pinned operator context each received
  `ready` (the approved in-flight READY result) instead of their own typed refusal.
- F01 D2c — an authorized refresh during in-flight work returned `unavailable`/`STALE`
  instead of delivering a new generation.
- F01 D3 — the real receiver launched the ambient substitute (`exited`) because it read the
  first granted root's (absent) declaration.
- F02 D1/D1b — a DIRECTORY at the declaration path and a dangling declaration symlink both
  produced `exited` with the ambient substitute; declarations were treated as absent.
- F02 D3 — returned `STALE` rather than the typed declaration refusal.
- F03 D1 — the probe child observed
  `role=--version path=<ambient bin>:/usr/bin:/bin:/usr/sbin:/sbin sentinel=SYNTHETIC-SENTINEL-NOT-A-REAL-SECRET`.
- F03 D3/D4 — a nonzero exit (code 3) and a max-buffer overflow, each printing the exact
  expected version, both produced `ready`.
- F04 D1 — `fs.existsSync(oldFacadeRoot)` was **false** immediately after the authorized
  generation refresh, i.e. the still-owned immutable PATH projection of a running admitted
  launch had been removed.

## 4. Affected executable gates (repaired subject)

| Gate | Command | Outcome |
| --- | --- | --- |
| Affected WTR + C1 + C2 suites | one vitest run over 9 files | **88 passed / 0 failed**, exit 0 |
| — C2 witnesses | F01/F02 (9), F03 (5), F04 (1) | 15 / 15 |
| — C1 witnesses | `wtr01c1.authority-identity-async` (7), `wtr01…families` (21), `wtr01…witness` (4) | 32 / 32 |
| — incumbent conservation | `tdi01.deterministic-toolchain-injection` (8), `toolchain-readiness-diagnostic` (13), `aa0524.context-bound-toolchain-readiness` (20) | 41 / 41 |
| Extension typecheck | `bun x tsc --noEmit -p tsconfig.json` | **exit 0, 0 diagnostics** |
| biome lint (5 changed files) | `bun x biome lint …` from `apps/vscode` | clean; 1 warning found and fixed (unused `BUN_IDENTITY` in the F04 witness); 1 pre-existing info (`noImplicitAnyLet` on `let childProcess` in `command-job-manager.ts`, present at entry line 2667 and only line-shifted) |
| biome format (5 changed files) | `bun x biome format --write …` | 2 files reformatted; re-check clean |
| esbuild bundle gate | `bun esbuild.mjs` | `[watch] build started` / `[watch] build finished`; `dist/extension.js` 58,828,671 bytes |

Because the affected suites run without the host containment backend, the known
`CONTAINMENT_UNAVAILABLE` limitation recorded by C1 for the two command-manager suites is
carried forward unchanged and is **not** re-run here: no C2 change touches that precondition,
and the requirement to run it "only if a changed integration boundary requires it" is not
triggered — the affected integration boundaries are covered by the real production seams
above (real resolver, real `CommandJobManager`, real child processes).

## 5. Performance / responsiveness witnesses

The affected C1 warm-launch and cardinality witness
(`wtr01c1.authority-identity-async.witness.test.ts`, "R5 cardinality: stable repeated
resolutions add zero discovery or version probes") and the delayed-probe responsiveness
witness ("R5 RED: a bounded delayed approved probe does not block the host event loop") both
still pass on the repaired subject — 7/7 within the 88-test run. F01 D2a independently
re-asserts a single probe set for equivalent concurrent first users, and F03 D5 re-asserts a
single probe with one waiter cancelled. The full C1 B/C benchmark campaign was **not**
repeated and no total productivity claim is made.

## 6. Evidence classification and remaining limits

- Evidence class: **REAL_PRODUCTION_SEAM** (real resolver module, real `CommandJobManager`,
  real child processes) + **SYNTHETIC** inert fixture identities. Not live installed-extension
  qualification.
- Real containment is unavailable in this execution context (`CONTAINMENT_UNAVAILABLE`, as
  recorded by C1). The sanitized-allowlist path is therefore proven through the production
  integration interface (the receiver supplies `executionEnvironment` = its effective
  `spawnEnv`) and NOT by a live sandboxed spawn. A sandbox-off run is not claimed to prove
  the sandboxed path.
- The F04 discriminator exercises ONE concurrent dependent launch. The two-concurrent-users
  refcount path, an explicit cancellation retirement and a spawn-failure retirement were not
  separately executed as RED/GREEN witnesses; `release()` is idempotent by construction and
  the cleanup branches are wired to the incumbent `finalize()` / spawn-failure seams, which is
  source correspondence rather than executed two-holder evidence.
- The F03 deadline/timeout termination was not separately exercised as a RED discriminator
  (on the entry subject a killed probe produced empty stdout and was already classified as
  failed); the classification branch is shared with the executed max-buffer case.
- No required predicate was left unmet; no D2 residual is asserted.

## 7. Historical evidence conservation

`git status --short` over
`.factory/evidence/ACT-CLINEMM-WTR-01-C1-AUTHORITY-IDENTITY-ASYNC-AND-LATENCY-CLOSURE-01`
and `.factory/evidence/ACT-CLINEMM-WTR-01-DETERMINISTIC-WORKSPACE-TOOLCHAIN-RESOLUTION-01`
reports **0 entries** — the C1 evidence corpus, its 46/46 qualification, its matched B/C raw
timings and the frozen WTR-01 evidence directory are byte-conserved. Protected stashes: 0
before, 0 after. No ledger file was hand-edited. No push, packaging, install or GUI launch
was performed.
