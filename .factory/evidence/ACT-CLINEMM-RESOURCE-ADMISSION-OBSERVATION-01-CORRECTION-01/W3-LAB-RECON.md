# RAO-01-C1 — W3 replacement: codium-lab lifecycle reconnaissance (READ ONLY)

**Authority.** Operator directive: reuse the EXISTING laboratory — `codium-factory`,
`codium-lab`, the MCP/native control seam and the per-user LaunchAgent
`io.clinemm.host-helper`. No new laboratory, no general-purpose launcher, no new
MCP server, no new control protocol.

**Boundary actually observed.** READ ONLY. Nothing was launched, installed,
packaged or restarted; no process was signalled. The incumbent dogfood instance
(`~/.vscodium-clinemm`) and the incumbent helper process were observed and left
untouched.

**Evidence class.** Structural inspection of committed sources plus read-only
filesystem/plist inspection of the live user session. No behavioural claim below
rests on an execution that was not performed.

---

## 1. LaunchAgent user-session context (verified)

`~/Library/LaunchAgents/io.clinemm.host-helper.plist` (0644):

| key | value |
| --- | --- |
| `Label` | `io.clinemm.host-helper` |
| `ProgramArguments` | `["<HOME>/.clinemm/bin/clinemm-host-helper"]` |
| `RunAtLoad` | `0` (demand-started) |
| `Sockets.Listener` | stream, `SockPathName = <HOME>/.clinemm/host-helper.sock`, `SockPathMode = 384` (0600) |
| `EnvironmentVariables` | `CLINEMM_HOST_HELPER_SOCKET`, `PATH` — nothing else |
| logs | `<HOME>/Library/Logs/clinemm-host-helper.log` |

The agent lives in the per-user GUI domain (`gui/$(id -u)`), i.e. the operator's
Aqua session — outside the Seatbelt sandbox the extension host runs in. That is
why it can signal process groups the sandboxed host cannot.

Live state at reconnaissance: the socket exists (`srw-------`) and exactly ONE
installed helper is running (`<HOME>/.clinemm/bin/clinemm-host-helper`, pid
80798; rollback binary `clinemm-host-helper.rollback-ccd52574` retained beside
it). Installer/status surface: `scripts/macos/clinemm-host-helper`
(`install` / `uninstall` / `status`; `status` probes the PROTOCOL, not
`launchctl` text).

## 2. Lifecycle capability (verified from committed source)

`tools/macos-host-helper/protocol.ts` `ALLOWED_METHODS` is the complete, closed
method set:

```
health
testbed.run-installed-vsix-smoke
client.open            client.close
process-group.register-owned
process-group.terminate-owned
process-group.release-owned
helper.restart
tart.preflight         tart.testbed.run        tart.guest.smoke
```

Anti-shell invariants (all enforced BEFORE dispatch, and again in the C helper):

- ten forbidden keys rejected at ANY nesting depth —
  `command, argv, shell, exec, script, spawn, cmd, cmdline, path, file`
  (the sole exception is `spec.commands[i].argv`, a GUEST argv, structurally
  scoped by parent chain);
- EXACT key set per method (`UNKNOWN_FIELD` otherwise);
- 32 KiB frame cap; opaque `client_token` / `job_token` capability tokens;
- NO caller-supplied executable path, cwd, environment, profile directory or
  workspace anywhere in the protocol.

`testbed.run-installed-vsix-smoke` accepts exactly
`{version, request_id, method, subject_head (40-hex), vsix_path (absolute,
`.vsix`, under the trusted artifact root, realpath + sha256 checked),
vsix_sha256 (64-hex)}`. The helper then `execve()`s ONE fixed runner
(`$HOME/.clinemm/libexec/clinemm-vsix-testbed-probe`, resolved at helper
compile time) with a FIXED `argv` `{runner, request_id, subject_head,
vsix_path, sha256}` and a FIXED `envp` `{CLINEMM_TESTBED_RUNNER=1, PATH, HOME}`
(`tools/macos-host-helper/native/helper.c`, runner spawn path). The runner is
bounded (46 min) and SIGKILL-escalated.

**No method starts, stops, configures or reports an EDITOR instance.**

## 3. codium-lab profile and storage isolation (verified on the filesystem)

`~/.vscodium-lab/` — the existing laboratory profile:

| path | role |
| --- | --- |
| `user-data/` | independent editor user-data directory (includes `User/globalStorage/s1onique.clinemm`) |
| `extensions/` | independent extension directory (`s1onique.clinemm-4.1.26-7162dfd82` installed) |
| `cline-data/` | the ClineMM storage root (`db/`, `diagnostics/`, `checkpoint-scratch/`, `control-seam/`) |
| `workspaces/` | disposable-workspace root (currently empty) |

`~/.vscodium-lab/cline-data/control-seam/` holds the incumbent per-profile
control seam: `control.sock` (`srw-------`), `owner.json`, `token`,
`write-token`, `enabled.json`, `mutation.json`.

The isolation is REAL but it is a DIRECTORY-layout fact of that profile: no
helper method binds, checks or reports any of those paths, so the helper cannot
be asked for "the codium-lab instance" as an object.

## 4. Determination

**The already authorized host helper does NOT support the independent lifecycle
of `codium-lab` with a controlled qualification configuration.**

**The exact gap (one, narrowly scoped).** There is no helper method that starts
an INDEPENDENT `codium-lab` editor instance against the profile above with a
HELPER-OWNED, CLOSED qualification configuration — logical entitlement = 4, RAO
admission receipts enabled, delegated automatic grants disabled, automatic
accounting-loss reauthorization disabled — and then reports its readiness and
termination. The only editor-adjacent method (`testbed.run-installed-vsix-smoke`)
fixes `argv` and `envp` at helper compile time and returns a smoke result, so the
required qualification configuration CANNOT be supplied through it, and its
lifetime is a bounded subprocess, not an editor session.

This is a CAPABILITY gap, not a protocol gap: adding an arbitrary `env`, `cwd`,
`profile_dir` or executable path to the existing methods would destroy the
anti-shell invariants, so the gap MUST NOT be closed that way. A closed-schema
qualification method (fixed configuration, no caller exec/env/profile/workspace
fields, opaque lifecycle token) is the only shape that would close it, and it
requires its own authorization. It is deliberately NOT implemented here.

## 5. Verified use of what DOES exist (no new machinery needed)

- **Readiness**: `scripts/macos/clinemm-host-helper status` — a protocol
  `health` probe (service identity, `pid`, `uid`, `build_id`,
  `active_client_count`, `active_job_count`), not a `launchctl` text inference.
- **Bounded lifecycle of an operator-launched lab editor**:
  `client.open` → `process-group.register-owned` (kernel-verified pgid claim) →
  `process-group.terminate-owned` (SIGTERM grace, then SIGKILL) →
  `client.close`.
- **Exact-artifact install + smoke**: `testbed.run-installed-vsix-smoke` with the
  qualified `subject_head` and `vsix_sha256`.
- **Control seam for execution and evidence collection**: the profile's own
  `~/.vscodium-lab/cline-data/control-seam/` (existing socket + owner/token
  files). Reuse it; do not add a second protocol.

## 6. Next operational action (EXACTLY ONE)

Obtain OPERATOR authorization to launch `codium-lab` ONCE from an ordinary
terminal — `--user-data-dir ~/.vscodium-lab/user-data`,
`--extensions-dir ~/.vscodium-lab/extensions`, a disposable workspace under
`~/.vscodium-lab/workspaces`, with `CLINE_RESOURCE_MAX_LOGICAL_REQUESTS=4`,
`CLINEMM_LOGICAL_ADMISSION_RECEIPT=1`,
`CLINEMM_AUTONOMOUS_EXECUTION_RESOURCE_GRANT` and
`CLINE_RESOURCE_AUTHORIZE_RESTART_ACCOUNTING_LOSS` explicitly unset — and then
register that editor's process group with the EXISTING helper
(`client.open` + `process-group.register-owned`) so the reduced two-task LCAQ-01
qualification runs under bounded termination with no new launcher and no helper
change.
