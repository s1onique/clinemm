# TERMINAL REPORT — ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01

## 1. Terminal disposition

**`SOURCE_READY_LIVE_PENDING`** — the corrected source and every executable gate pass,
but the two live witnesses this ACT requires (kernel-enforced Seatbelt denial/success
and the GUI-hosted completion footer) are NOT observable on this substrate. The
operator dogfood obligation therefore REMAINS PENDING and is NOT discharged.

The predecessor's unqualified `SANDBOX_TOOLCHAIN_ERGONOMICS_LIVE_QUALIFIED` claim is
WITHDRAWN (see §6).

## 2. Exact source identity

| Field | Value |
|---|---|
| ENTRY_HEAD | `0783b20574703d6270137657135b8cb0413fe841` |
| SUBJECT_HEAD | `2e6a62320da9f5721c1448e07c4b7dd0c3c46f8a` |
| SUBJECT_TREE | `28ca3105fda19ad99a39ec6b9b9f2337f3fbd46b` |
| Commit subject | `fix(sandbox): repair toolchain cache authorization and permission observation (CORRECTION01)` |
| Branch | `main` (nothing pushed) |

The VSIX below was packaged from this exact HEAD; no source file changed between the
commit and the packaging run.

## 3. W0 — Preserved predecessor state, reclassified evidence

- The predecessor's evidence bundle, terminal report and ledger record are PRESERVED
  byte-for-byte; nothing was deleted or rewritten.
- The predecessor's profile-level RED/GREEN is reclassified as
  **REAL_PRODUCTION_SEAM / STRUCTURAL** (the resolver and the rendered SBPL are the
  authority surface the kernel consumes — they are NOT kernel-enforced live
  evidence).
- The predecessor's unqualified `LIVE_QUALIFIED` claim is WITHDRAWN: the incumbent
  ACT record's `terminal_disposition` and the item's `acceptance_basis` are corrected
  through the canonical ledger correction commands, and the correction is recorded as
  the successor ACT's disposition.
- The predecessor's installed-artifact execution evidence is PRESERVED with its ACTUAL
  substrate limits recorded (installed-artifact production execution, explicitly NOT
  kernel-enforced and NOT GUI-hosted).

## 4. W1 — Cache-authorization repair (resolver + policy generator only)

Four adversarial RED witnesses, obtained at the REAL production seam, all failing
before the repair and passing after:

| # | Defect | Repair |
|---|---|---|
| C1 | Go module EXTRACTION happens outside the download-cache subtree (`$GOMODCACHE/<module>@<version>`) | the FULL validated GOMODCACHE is write-authorized; native Go read-only module semantics are preserved because `-modcacherw` is never set |
| C2 | the FILESYSTEM ROOT was authorizable | rejected with its own reason `rejected-filesystem-root` |
| C3 | a cache root that CONTAINS a protected descendant was granted wholesale | rejected with `rejected-contains-protected-descendant` (bounded scan: depth 3, 2000 entries, no symlink following) |
| C4 | a mutable cache symlink could EXPAND trusted cache authority between two policy constructions | the validated canonical identity of a configured root is sticky per process; a re-pointed link is refused with `rejected-cache-root-identity-changed` |

The ineffective predecessor S07 witness was REPLACED by an actual resolver AND
profile-generation adversarial witness (`seatbelt-toolchain-cache-boundary.test.ts`),
and a new adversarial witness file was added
(`seatbelt-toolchain-cache-authority02.test.ts`).

Conservation, all passing: the existing approved roots (npm, Bun install + runtime
transpiler, pnpm store + metadata, Yarn, Corepack, Go build cache, Go module cache,
Go module download cache) are still granted; a host-configured EXTERNAL cache root is
still authorized; credential directories remain ungranted; the network rule is
unchanged; the profile carries no HEP reference. All canary fixtures live under
isolated temp trees — no real credential file was read or written.


## 5. W2 — Permission-observation repair (incumbent store + execution integration)

Six RED witnesses, all failing before the repair and passing after:

| # | Defect | Repair |
|---|---|---|
| D1 | one command could contribute only ONE observation | the store keys receipts by (task, command) AND by observation identity |
| D2 | a replayed receipt was re-forwarded | only the NEWLY retained observations are forwarded to the Flight Recorder |
| D3 | dropped output was presented as `available` | the detector reports whether the whole output was seen; coverage becomes `partial` |
| D4 | ownership was resolved at DELIVERY time | observations bind to the task that owned the command at ADMISSION |
| D5 | a missing capture authority left the footer ABSENT | an EXPLICIT `unavailable` state is always rendered |
| D6 | receipt retention was unbounded | receipts are bounded (`FILESYSTEM_PERMISSION_MAX_RECEIPTS = 512`) |

Additionally: the delayed supervised background completion is captured from the
terminal snapshot (`composeDelayedBackgroundOutput`), REAL structured execution errors
are captured with the attribution DERIVED from the error's own errno (never asserted
by a caller), and task-scoped state is reclaimed through the EXISTING lifecycle
(`SdkController.clearTask`).

**R11 (recovery across a PROCESS RESTART) remains an EXPLICIT LIMITATION**: the
observation store is in-process and task-scoped, matching the incumbent persistence
boundary. No new durable telemetry store was introduced.

## 6. W3 — Executable qualification (executed)

| Gate | Result |
|---|---|
| `bun run build:sdk` | **PASS** |
| `apps/vscode` `bun run build:webview` | **PASS** |
| `apps/vscode` `bun esbuild.mjs --production` | **PASS** |
| `apps/vscode` `tsc --noEmit` | **0 diagnostics** for every ACT-owned file |
| `sdk/packages/core` sandbox + executors suites | **412 passed**, 143 skipped, only the 5 pre-existing host failures |
| toolchain-cache suites | **40/40** |
| boundary + new adversarial suites | **18/18** |
| W2 correction01 + report suites | **21/21**; with `SdkController.test.ts` **65/65** |

Real cache reuse, through the REAL resolver and the REAL production command executor

## 7. W4 — Exact-head dogfood

| Field | Value |
|---|---|
| VSIX | `dist/clinemm-correction01.vsix` |
| VSIX_SIZE_BYTES | `50175381` |
| VSIX_SHA256 | `781713487ab7e386cf439d845f7d408c435f57e5a16f978425e7c336ea1c1729` |
| Bound to source head | `2e6a62320da9f5721c1448e07c4b7dd0c3c46f8a` |

The installed artifact carries every correction marker (`rejected-filesystem-root`,
`rejected-contains-protected-descendant`, `rejected-cache-root-identity-changed`,
the explicit unavailable-state string, `captureStructuredExecutionError`).

### Substrate limits — RECORDED, NOT WORKED AROUND

- **Kernel Seatbelt enforcement is UNAVAILABLE**: `/usr/bin/sandbox-exec` fails with
  `sandbox-exec: sandbox_apply: Operation not permitted` (exit 71). The W4 sequence
  (ordinary-host control, incumbent denial, repaired success, adversarial denial) is
  therefore NOT EXECUTED and NOT manufactured.
- **The GUI host does not START** on this substrate (`VSCodium --status` produced no
  output, exit 139). The GUI-hosted completion-footer witness is NOT observable.

Consequently the live obligations stay PENDING for the operator on a substrate that
supports both. The real shared cache reuse WAS executed and proven (§6), and the
host-generated completion footer and Flight Recorder consistency ARE covered at the
production seam by the executable W2 witnesses.

## 8. W5 — Closure

- `leamas ledger validate` → **PASSED**.
- The generated board drift gate → **OK: generated board matches the canonical ledger**.
- The predecessor's evidence associations that claimed a kernel-enforced live
  qualification are withdrawn through the canonical `evidence withdraw` correction
  command, and the reclassification is recorded as a durable decision.
- The correction ACT is closed with the terminal disposition
  `SOURCE_READY_LIVE_PENDING`; the operator dogfood obligation is conserved as a
  retained obligation, not as a closed one.
- Executable witnesses are RETAINED; temporary probes are removed.
- No HEP activation, no cache cleanup, no unrelated refactoring, no push.

(`spawnSupervisableShellCommand`), with TWO fresh workspaces, TWO distinct task
identities (`task-w3-A` / `task-w3-B`, filed under their OWN task through the incumbent
observation store) and ONE approved shared cache:

| Toolchain | Evidence |
|---|---|
| npm | workspace A populated the shared `_cacache` (0 → 16 entries); workspace B installed with `--offline` (network impossible) from the shared cache (16 → 16, exit 0) |
| Bun | workspace A populated the shared install cache (12 entries); workspace B installed with EVERY network route unreachable and SUCCEEDED (exit 0, cache unchanged), while the CONTROL (same unreachable network, EMPTY cache) FAILED with `ConnectionRefused downloading tarball` (exit 1) |
| Go | the module ZIP was downloaded into `$GOMODCACHE/cache/download` ONLY, the extracted tree was removed, and workspace B resolved and BUILT with `GOPROXY=off`, EXTRACTING the module into `$GOMODCACHE/golang.org/x/text@v0.3.8` — a direct descendant of GOMODCACHE and OUTSIDE the download-cache subtree (0 → 626 extracted entries, exit 0) |

Receipt: `evidence/w3-cache-reuse-receipt.json`; the driver is retained as an
executable witness at `evidence/w3-cache-reuse-qualification.ts`.

---

# BOUNDED CONTINUATION (F1 + F2) — appended report

## C1. Terminal disposition (UNCHANGED)

**`SOURCE_READY_LIVE_PENDING`.** The source, its witnesses and the packaged artifact are
corrected and verified, but kernel-enforced Seatbelt denial/success and the GUI-hosted
operator dogfood remain unobservable on this substrate
(`/usr/bin/sandbox-exec: sandbox_apply: Operation not permitted`; the GUI host does not
start). The live obligation is CONSERVED, not discharged. Everything in §1-§8 above is
preserved unchanged.

## C2. Continuation source and artifact identity

| Field | Value |
|---|---|
| HEAD | `a3021f5434d0947c1e6d23d5931de6e9fd378249` |
| TREE | `bf3eb43280773108bd14bb9b0d0dcde3e03e8c78` |
| Subject | `fix(sandbox): positive cache authorization and observation conservation (CORRECTION01 continuation)` |
| Worktree at packaging | clean (no source change between commit and packaging) |
| VSIX | `dist/clinemm-corr01-cont2.vsix` |
| VSIX_SIZE_BYTES | `50314064` |
| VSIX_SHA256 | `684a0a6f65e2dcc014f500eef10dc14067e4253ecabebb7205908400d5317539` |
| Receipt | `evidence/w4-continuation-vsix-receipt.json` |

Marker counts inside the shipped bundle: `rejected-contains-protected-descendant` = **0**
(the scan-derived authorization input is GONE), `rejected-protected-credential-location` = 1,
`rejected-cache-root-identity-changed` = 1, `evictedReceiptCount` = 1, `beginTask` = 1.
The predecessor receipt's count of 1 for `rejected-contains-protected-descendant` describes
the SUPERSEDED artifact and is not a property of this one.

## C3. F0 — Reconciliation before mutation

The only unreconciled tracked modification at entry was an INCOHERENT PARTIAL EDIT of
`sdk/packages/core/src/runtime/sandbox/toolchain-cache-roots.ts` (worktree sha256
`ee1d15a9…`): the scan body had been deleted, its doc comment truncated mid-sentence
(`That scan/**`), and the call site left in place, so the file could not compile. Its
88-line diff was captured and the file RESTORED to HEAD (sha256 `08db8263…`), because a
half-edit is not the intended repair. The TWO documented test-generated tracked
modifications are the adversarial witness files named in §4 —
`seatbelt-toolchain-cache-boundary.test.ts` (S07 replaced) and
`seatbelt-toolchain-cache-authority02.test.ts` (added) — and they were already reconciled
by commit `5a172525a`, matching HEAD byte-for-byte. Executable confirmation that no
further reconciliation was owed: the five targeted suites ran 53/53 and produced no
tracked modification. Record: `evidence/f0-reconciliation.json`.

## C4. F1 (P0) — positive cache authorization

The bounded protected-descendant scan was found to FAIL OPEN in four independent ways
(depth exhaustion, entry-budget exhaustion, unreadable directories, stale memoization):
authorization was a function of incidental subtree content. RED witnesses were obtained
against the REAL resolver and the REAL profile generator (5 failed | 5 passed, exit=1;
`evidence/f1-red-witness-output.txt`), then the scan was REMOVED FROM THE AUTHORIZATION
DECISION — not replaced by an unbounded walk; the module now performs no directory
enumeration at all.

Authorization is POSITIVE: a root is authorized because it is a dedicated standard root
(constructed from the trusted home by this module) or a trusted host-configured root
declared in the trusted host environment. Absence of a scan finding is never
authorization. Explicit protected-path exclusions are PRESERVED and static (not absolute,
path traversal, home-or-home-ancestor, filesystem root, root IS/traverses a protected
credential location).

The deleted scan was also REDUNDANT for real credential stores: every real credential
location is a FIXED home-relative path, so any root that could CONTAIN one is necessarily
the home directory or an ancestor of it and is already refused as
`rejected-home-or-home-ancestor` — asserted by a dedicated witness.

Preserved: the sticky canonical-identity registry (`rejected-cache-root-identity-changed`,
symlink-retarget refusal), the corrected FULL GOMODCACHE grant, the Go download-cache
grant, every standard root, and the profile generator itself (untouched — network rules,
readonlyRoots denies, createOnlyRoots and read rules are byte-identical).

The consumed witness `C3: a cache root containing protected descendants is rejected` was
REFINED (not dropped) to the corrected contract, with its rationale at the witness.
GREEN: 65/65 (`evidence/f1-green-witness-output.txt`).

## C5. F2 (P1) — observation conservation

Five defects, each witnessed RED then GREEN at the production seams (11 failed | 5 passed
→ 38/38; `evidence/f2-red-witness-output.txt`, `evidence/f2-green-witness-output.txt`):

| # | Defect | Repair |
|---|---|---|
| O1 | the structured capture path's retained set was DISCARDED at the call site, so a structured denial reached the completion report but never the Flight Recorder | one private `retain()` boundary in the host runtime; both paths forward exactly the newly retained observations through one `permissionObservationForwarder(metadata)` |
| O2 | `EACCES`/`EPERM` named the HOST as the responsible authority from the errno alone (Seatbelt surfaces a sandbox denial as `EPERM`) | the authority is the honest `unknown`; `EROFS` stays `read_only_filesystem`; an authority is claimed only from caller-supplied structured evidence |
| O3 | receipt eviction incremented the OMISSION counter and destroyed de-duplication memory, so a replayed receipt could duplicate an observation | per-task `retainedIdentities` is the deduplication authority, independent of the bounded receipt map; `evictedReceiptCount` is its own fact; `coverageFor` reports `partial` for it separately |
| O4 | a late delivery RESURRECTED a cleared task's state | `clearTask` RETIRES the task; every capture path refuses a retired task before touching any counter; only the authorized lifecycle `beginTask()` re-opens it |
| O5 | coverage could over-claim | `unavailable` / `partial` / `available` stay EXPLICIT, including for dropped output, omitted observations and evicted receipts |

The consumed witness `W2 D8` was REFINED to the corrected errno contract plus a positive
`EROFS` witness. No new telemetry subsystem: the store is the same in-process, task-scoped
structure, and cross-process-restart recovery remains an EXPLICIT LIMITATION (R11).

## C6. Gates (executed)

| Gate | Result |
|---|---|
| F1 witnesses (6 files) | **65/65**, exit=0 |
| F2 witnesses (3 files) | **38/38**, exit=0 |
| core `tsc -p tsconfig.dev.json --noEmit` | ZERO diagnostics in `runtime/sandbox` and in every ACT-owned file |
| apps/vscode `tsc -p tsconfig.json --noEmit` | ZERO diagnostics for every ACT-owned file (this gate first CAUGHT stale SDK dist types — hence the SDK rebuild) |
| `bun run build:sdk` | **exit=0** |
| `bun run build:webview` | **exit=0** (13.68 s) |
| `bun esbuild.mjs --production` | **exit=0**, 0 ERROR lines, `dist/extension.js` 27,069,129 bytes |
| `vitest run src/runtime/sandbox` | 214 passed, 34 skipped, **7 failed — ALL pre-existing** |

The 7 failures are substrate/availability/ssh-agent/host-helper/temp-cleanup tests, none in
toolchain-cache. PROVEN not caused by this ACT: stashing ONLY
`toolchain-cache-roots.ts` and re-running the same four files gave 6 failed | 27 passed;
restoring the stash and re-running the SAME four files gave the identical 6 failed | 27
passed. The change contributes ZERO failures.

Three build blockers were PRE-EXISTING incomplete-install damage, repaired with NO
manifest/lockfile/source change: the locked-and-declared `@marcbachmann/cel-js@8.0.0`
restored from the local bun cache (`bun.lock` byte-unchanged), the missing
`apps/vscode/node_modules/@cline/policy-host` workspace symlink recreated, and a
bun-backed `npm` shim used only because `vsce` shells out to `npm run vscode:prepublish`
while this host has no npm (`bun install` itself is refused by a host EPERM).

## C7. Scope discipline

No npm/Bun/Go cache-reuse experiment was repeated (the §6 receipt stands). No new telemetry
subsystem. No HEP activation (the HEP shadow asset was only BUILT, which the production
bundle already requires; the rendered profile still carries no HEP reference). No sandbox
redesign. No cache cleanup. No unrelated refactoring. **No push.**

## C8. Conserved obligation

Kernel-enforced Seatbelt denial/success and the GUI-hosted completion footer remain PENDING
for an operator on a substrate that supports both. This continuation does NOT discharge
them and makes no claim of live qualification.
