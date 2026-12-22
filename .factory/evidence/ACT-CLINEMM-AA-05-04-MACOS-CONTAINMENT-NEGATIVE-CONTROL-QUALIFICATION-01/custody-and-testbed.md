# Entry custody, W0 readiness gate and production seam map

ACT-CLINEMM-AA-05-04-MACOS-CONTAINMENT-NEGATIVE-CONTROL-QUALIFICATION-01
Date: 2026-12-22

## 1. Entry subject (actual assigned checkout)

| Item | Value |
| --- | --- |
| Working directory | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| Branch | `main` |
| ENTRY_HEAD | `66647c87924258e9a9205a3c1111be095bcf32ac` |
| ENTRY_TREE | `da6ccd0351836eb4481262e55fb4a72efb6603bb` |
| Tracked/staged dirt | none (`git status --short` showed only this ACT's own untracked evidence root) |
| Active git operation | none |
| Protected stashes | `stash@{0}` `On main: daf01-wip`, `stash@{1}` `WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02: repair the cross-layer type dependency` — preserved, not touched |

The entry subject equals the AA-05-02-C2 final subject (`66647c87924258e9a9205a3c1111be095bcf32ac` /
`da6ccd0351836eb4481262e55fb4a72efb6603bb`), which matches the predecessor table in the ACT.
No branch merge, no cross-worktree change, no parent evidence byte altered.

## 2. Predecessor custody (verified byte-for-byte)

`shasum -a 256 -c SHA256SUMS` executed inside each present predecessor evidence root:

| Predecessor evidence root | Result |
| --- | --- |
| `ACT-CLINEMM-AA-05-01-MACOS-FACTORY-APPROVAL-FRICTION-QUALIFICATION-01` | tail OK (all listed files verify) |
| `ACT-CLINEMM-AA-05-02-C2-PROTECTION-AUTHORITY-AND-EXECUTABLE-CLOSURE-01` | tail OK (all listed files verify) |
| `ACT-CLINEMM-AA-04-01-CROSS-PLATFORM-EXECUTION-AUTHORITY-RECON-01` | tail OK (all listed files verify) |
| `ACT-CLINEMM-AA-04-03-LINUX-BUBBLEWRAP-CONTAINMENT-BACKEND-01` | tail OK (all listed files verify) |

AA-05-01 frozen roster re-hashed this session:

```
3a0129d5fe9c303259d821c440a1dffeca79ddeb329d1822710a83b0e35401b3
  .factory/evidence/ACT-CLINEMM-AA-05-01-MACOS-FACTORY-APPROVAL-FRICTION-QUALIFICATION-01/roster/aa05c1.command-roster.json
```


## 3. W0 readiness gate — host and testbed determination

Receipts: `receipts/w0-readiness-host-and-nested-sandbox.log`,
`receipts/w0-testbed-inventory.log`.

### 3.1 Host identity (this session's execution environment)

```
ProductName:    macOS
ProductVersion: 14.7.4
BuildVersion:   23H420
Darwin MacBook-Pro-3.local 23.6.0 Darwin Kernel Version 23.6.0: Thu Dec 19 20:47:16 PST 2024; root:xnu-10063.141.1.703.2~1/RELEASE_ARM64_T6031 arm64
hostname=MacBook-Pro-3.local
```

This is the operator's **developer workstation** (user `chistyakov`, home
`/Volumes/UserData/Users/chistyakov`, unrelated user applications running under
`/Applications`). It is **not** a disposable testbed: it holds the operator's
home data, the canonical checkout and unrelated live processes. The ACT's safety
boundary forbids using it as the OS witness environment.

### 3.2 Nested-sandbox refusal reconfirmed (environmental evidence, NOT a containment witness)

```
$ /usr/bin/sandbox-exec -p '(version 1)(allow default)' /usr/bin/true
sandbox-exec: sandbox_apply: Operation not permitted
EXIT=71
```

`/usr/bin/sandbox-exec` is present
(`-rwxr-xr-x 1 root wheel 118944 Feb  4  2025 /usr/bin/sandbox-exec`) but the kernel
refuses the nested `sandbox_apply`. This reconfirms the AA-04-01 observation on the
current entry subject: **no OS containment activation can occur from inside this
session**. Per the ACT this is preserved as environmental evidence, not as a positive
containment witness, and no attempt was made to overcome the refusal.

Because `probeSeatbeltAvailability()` (`sdk/packages/core/src/runtime/sandbox/macos/seatbelt-availability.ts:76`)
runs exactly this `/usr/bin/sandbox-exec -p <profile> /usr/bin/true` probe and returns
`false` on a non-zero exit, the production backend resolution path
(`getSandboxBackend` -> `seatbelt-experimental`) yields `undefined` on this host, and the
`mandatorySeatbeltExecution` gate in `CommandJobManager` fails closed. This is the
incumbent fail-closed design, already recorded in AA-04-01's
`receipts/w1-sandbox-backend-and-seatbelt-availability.log` (2 availability tests
failed on that sibling checkout for the same reason).

### 3.3 Tart inventory (no authorized running guest)

```
tart --version  -> 2.34.0
tart list:
local  clinemm-sonoma-export                                            50  30  stopped
OCI    ghcr.io/cirruslabs/macos-sonoma-base:latest                      50  30  stopped
OCI    ghcr.io/cirruslabs/macos-sonoma-base@sha256:e2ebdfc4...          50  30  stopped
tart get clinemm-sonoma-export  ->  utimes(2) failed: Operation not permitted  EXIT=1
running VM processes: none
```

- All VM images are **stopped**; no guest is running; no guest SSH endpoint is reachable.
- The Tart substrate itself is impaired in this session (`utimes(2) failed: Operation not permitted`),
  matching the residue recorded by the predecessor testbed ACTs
  (`ACT-CLINEMM-MACOS-TRUSTED-VSIX-TESTBED-PROBE01-CORRECTION03`: `HALT_BASE_IMAGE_NOT_READY`,
  substrate residue: APFS `protect` flag, ghcr.io auth, launchd Background-session `kill()` EPERM).
- **No separate operator authorization exists** in this ACT to provision, launch or
  install into a VM. The ACT states explicitly: *"No testbed provisioning, VM launch,
  software installation, VSIX packaging/install, or live workload activation without
  separate operator authorization."* None was supplied for this session.

### 3.4 W0 gate verdict

**W0 FAILS.** There is no already-available, separately operator-authorized disposable
macOS VM/test environment reachable from this session:

| W0 requirement | Observation |
| --- | --- |
| disposable OS build + architecture, isolation, custody | NOT AVAILABLE — only the operator workstation is reachable; all Tart images stopped |
| exact source subject + SDK artifact freshness | source subject resolved (`66647c87...`/`da6ccd03...`); no qualifying testbed to bind it to |
| selected containment configuration + real backend readiness | `seatbelt-experimental` selected by production resolver, but kernel refuses nested apply (EXIT=71) -> backend not ready on this host |
| controlled-environment suitability (not the nested-sandbox limitation) | NOT ESTABLISHED — the nested limitation IS the observed condition |
| fixture-only permissions, permitted effects, operator authorization | NOT PROVIDED |

Per the ACT: *"If unavailable, stop at D4 MACOS_OS_TESTBED_UNAVAILABLE, recording the
minimum requirements for operator-provided testbed and preserving all prior evidence.
Do not generate infrastructure, try to relax ambient restrictions, or spend further
model rounds on speculative implementation."*

No infrastructure was generated, no ambient restriction was relaxed, and no
speculative containment model was implemented (the ACT's W3 explicitly forbids a
speculative successor model when W0 fails).

Matches the ACT-declared SHA-256 exactly (`3a0129d5fe9c303259d821c440a1dffeca79ddeb329d1822710a83b0e35401b3`).

## 4. Actual production seam map (located, read-only; not modified)

| Seam | Location | Role |
| --- | --- | --- |
| Seatbelt profile generator | `sdk/packages/core/src/runtime/sandbox/macos/seatbelt-profile.ts:792` `generateSeatbeltProfile` | produces the SBPL profile (writable roots, `denyReadSubpaths`, network default deny) |
| Seatbelt backend identity | `sdk/packages/core/src/runtime/sandbox/macos/seatbelt-backend.ts:75` `SEATBELT_BACKEND_ID = "seatbelt-experimental"` | selected backend identity |
| Seatbelt backend | `sdk/packages/core/src/runtime/sandbox/macos/seatbelt-backend.ts:245` `SeatbeltSandboxBackendExperimental` | real activation via `/usr/bin/sandbox-exec -f <profile>` |
| Availability probe | `sdk/packages/core/src/runtime/sandbox/macos/seatbelt-availability.ts:35` `SANDBOX_EXEC_PATH`, `:76` `probeSeatbeltAvailability` | `/usr/bin/sandbox-exec -p <profile> /usr/bin/true`; returns false on EXIT 71 |
| Backend selection | `sdk/packages/core/src/runtime/sandbox/sandbox-backend.ts:31` `DEFAULT_SANDBOX_MODE = "disabled"`, `:74` `getSandboxBackend`, `:152` `readExperimentalSandboxOptIn` | resolves `seatbelt-experimental` on darwin when substrate probe passes; otherwise `undefined` (fail-closed) |
| Protected admission gate | `apps/vscode/src/sdk/command-job-manager.ts:2294-2307` `mandatorySeatbeltExecution` | if obligation is true and `resolveExperimentalSandboxMode() === undefined`, returns `buildSandboxUnavailableResult` — no spawn |
| Backend-unavailable path | `apps/vscode/src/sdk/command-job-manager.ts:2328-2343` `sandbox-unavailable: opt-in ... but no backend resolved` | fail-closed when backend resolver yields nothing |
| Fail-closed result builder | `apps/vscode/src/sdk/command-job-manager.ts:2863` `buildSandboxUnavailableResult` | emits `spawn_failed` terminal, never a clean success |
| Realpath workspace confinement | `apps/vscode/src/sdk/editor-path-authority.ts` (platform-neutral) | separate invariant, unchanged |
| Existing OS probe tests (live, darwin + substrate only) | `sdk/packages/core/src/runtime/sandbox/macos/seatbelt-posix-sem01.live.test.ts`, `sdk/packages/core/src/runtime/sandbox/macos/independent-worker-seatbelt01.live.test.ts` | skip when substrate unavailable; gated on `probeSeatbeltAvailability()` |
| Production kernel discriminator test | `apps/vscode/src/sdk/command-job-manager.sandbox-c3-real-kernel.test.ts` | CommandJobManager -> real backend -> `/usr/bin/sandbox-exec` -> kernel; runs only on darwin with substrate present |

These seams were identified from the predecessor recon paths only; no new
reconnaissance beyond the ACT's directed locations was performed.

## 5. What was NOT executed (W0 stop)

Because W0 failed, the following were deliberately NOT executed (per ACT):

- No OS containment campaign (W2) — no fixture created, no effect observed.
- No new Dafny lemma module (W3) — the ACT forbids a speculative successor model
  when the empirical campaign is unavailable. Predecessor formal evidence is
  preserved unchanged; its frozen proofs were not re-executed this ACT and are not
  claimed fresh here.
- No frozen 30-row corpus re-execution (W4) beyond what the entry subject already
  carried in AA-05-02-C2 (historical source observation, not re-measured here).
- No VSIX packaging/install.

The roster was read, not modified. No predecessor evidence was rewritten.
