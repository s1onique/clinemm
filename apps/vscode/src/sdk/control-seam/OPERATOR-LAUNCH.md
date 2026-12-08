# Operator launch: an independent ClineMM worker over the existing MCP control seam

**ACT-CLINEMM-MCP-INDEPENDENT-WORKER-01**

This document is the operator-facing procedure for launching a ClineMM worker
that is INDEPENDENT of the controller's command sandbox, reusing the EXISTING
MCP proxy and the EXISTING AF_UNIX control seam.

**No new transport is introduced.** The path below is exactly the incumbent
one that ships in the repository:

```
MCP client (any stdio MCP host)
  -> local stdio MCP proxy      apps/vscode/src/sdk/control-seam/control-seam-proxy-main.ts
    -> AF_UNIX socket            <clineDir>/data/control-seam/control.sock
      -> extension-host listener ControlSeamServer (inside the VS Code extension host)
        -> production controller  SdkController.initTask() / cancelTask()
```

The proxy binds nothing and listens on nothing. It is a local child process
that performs a round trip over the AF_UNIX socket.

---

## 1. The two independent grants

The seam has TWO SEPARATE, independent grants. They are deliberately distinct
so that a client that can *read* run state cannot *start* a task.

| Grant | File | Grants |
| --- | --- | --- |
| Read | `<clineDir>/data/control-seam/enabled.json` | the two read operations |
| Mutation | `<clineDir>/data/control-seam/mutation.json` | the write operations |

Both are **DEFAULT OFF**. Both are read by the extension host at startup.

### Read opt-in — `enabled.json`

```json
{ "enabled": true }
```

`enabled` MUST be the boolean `true`. A string `"true"`, a number `1`, a
missing field, an empty file, or non-JSON content are all REJECTED and the
seam stays OFF (see `parseControlSeamOptInRecord`).

### Mutation opt-in — `mutation.json`

```json
{ "v": 1, "enabled": true, "allowContentRead": false }
```

- `v` MUST be the number `1`.
- `enabled` MUST be the boolean `true`.
- `allowContentRead` is OPTIONAL and defaults to `false`. Leave it `false`
  unless you explicitly want task message *text*; `clinemm_read_events`
  returns event metadata either way.

### Path resolution

`control-seam-paths.ts` resolves the directory as:

1. `CLINE_DATA_DIR` if set and non-empty, else
2. `<clineDir>/data`, where `clineDir` is `CLINE_DIR` if set, else `~/.cline`.

So the default location is:

```
~/.cline/data/control-seam/
  control.sock     AF_UNIX listener   (0600)
  token            read bearer token  (0600)
  write-token      write credential   (0600, created by the host at start)
  enabled.json     read opt-in record (0600)
  mutation.json    mutation opt-in    (0600)
  owner.json       instance ownership record
  owner.json.reclaim  transient reclaim token (present only while the
                      stale-reclaim critical section is held)
```

The directory is mode `0700` and the files are `0600`, so only the owning
user can reach the listener. There is **no TCP exposure** — the seam never
binds an INET socket.


---

## 2. Launch the worker (operator actions)

### Step 1 — write the two opt-in records

```bash
CLINE_DIR="${CLINE_DIR:-$HOME/.cline}"
SEAM_DIR="$CLINE_DIR/data/control-seam"

mkdir -p "$SEAM_DIR"
chmod 700 "$SEAM_DIR"

printf '%s\n' '{ "enabled": true }' \
  > "$SEAM_DIR/enabled.json"
printf '%s\n' '{ "v": 1, "enabled": true, "allowContentRead": false }' \
  > "$SEAM_DIR/mutation.json"

chmod 600 "$SEAM_DIR/enabled.json" "$SEAM_DIR/mutation.json"
```

### Step 2 — start (or reload) the extension host with the workspace open

The seam binds to the workspace the extension host has open, and the mutation
grant is bound to that workspace. Open the intended workspace:

```bash
code --extensionDevelopmentPath=/path/to/clinemm-fourth/apps/vscode /path/to/workspace
```

Reload the window (`Developer: Reload Window`) if the host is already running,
so the opt-in records are re-read at startup.

The extension host then:

- resolves the enablement bit from `enabled.json` (or the `CLINEMM_CONTROL_SEAM`
  env override — see §5),
- acquires ownership of `owner.json`,
- creates `control.sock` and `token` (mode `0600`),
- mints a **distinct** random write credential into `write-token` (mode `0600`),
  because `mutation.json` is present. The write credential is never the read
  token and is never derived from it.

### Step 3 — verify the seam is live

```bash
SEAM_DIR="$HOME/.cline/data/control-seam"
ls -l "$SEAM_DIR"          # control.sock, token, write-token, owner.json
```

If `control.sock` and `token` are absent, the seam did NOT start: check that
`enabled.json` parses (it must be `{"enabled": true}`) and that the extension
host logged `[ControlSeam] disabled (source=...)`.

The **authoritative** signal is the host's startup log line:

```
[ControlSeam] listening on <socketPath> (source=<source>, instance=<id>, mutation=on|off)
```

`source` is one of `env-on` | `env-off` | `opt-in-file` | `default-off`, and
`mutation=on` means the write credential was minted. If the log says
`mutation=off` while `mutation.json` is present, the mutation record did not
parse — check that `v` is the number `1` and `enabled` is the boolean `true`.

A stale `write-token` left behind by a crashed host is inert (the in-memory
grant died with the host), but remove it before restarting so the proxy does
not read a dead credential:

```bash
rm -f "$SEAM_DIR/write-token"
```

If the host refuses to start the seam because `owner.json` is **stale or
unreadable** (a previous host crashed without releasing it), the host fails
closed and logs that it is refusing to take the endpoint. Break the stale
record explicitly:

```bash
CLINEMM_CONTROL_SEAM_FORCE=1 code --extensionDevelopmentPath=/path/to/clinemm-fourth/apps/vscode /path/to/workspace
```

`CLINEMM_CONTROL_SEAM_FORCE=1` displaces a live owner too, so use it only when
you are certain the previous host is gone.

### Step 4 — point your MCP client at the EXISTING proxy

```json
{
  "mcpServers": {
    "clinemm": {
      "command": "bun",
      "args": ["/path/to/clinemm-fourth/apps/vscode/src/sdk/control-seam/control-seam-proxy-main.ts"]
    }
  }
}
```

The proxy resolves the socket, the read token and the write token from the
SAME environment-driven paths as the extension host, so it needs no extra
configuration. It registers the read tools unconditionally; it registers the
WRITE tools (`clinemm_start_act`, `clinemm_read_events`,
`clinemm_send_feedback`, `clinemm_cancel_run`) only when `write-token` exists.

`stdout` carries the MCP protocol exclusively — never write to it.

---

## 3. The worker's tool surface

| Tool | Needs | Purpose |
| --- | --- | --- |
| `clinemm_capabilities` | read token | operation list; **and** the `modelProfiles` list (ids, names, model ids) for a mutation-authorized caller |
| `clinemm_get_run` | read token | active run identity, status, and the effective/requested model identity |
| `clinemm_start_act` | write token | start ONE task through the production `initTask()` lifecycle |
| `clinemm_read_events` | write token | bounded slice of the owned task's real events |
| `clinemm_send_feedback` | write token | one ordinary text message to the owned task |
| `clinemm_cancel_run` | write token | cancel the owned task |

### Starting a worker with an explicit model profile

```json
{
  "requestId": "worker-0001",
  "prompt": "List the files in the workspace root.",
  "expectedWorkspace": "/absolute/path/to/workspace",
  "modelProfileId": "profile-alpha"
}
```

- `requestId` is the client-supplied idempotency key. Reuse it to retry: an
  identical replay returns the SAME recorded outcome and never starts a
  second task. A *different* payload under the same `requestId` is rejected
  with `request-id-conflict`.
- `expectedWorkspace` must match the extension host's installed workspace
  EXACTLY. The client can only ASSERT a workspace; it can never select one.
- `modelProfileId` is OPTIONAL and RUN-SCOPED. It applies to this run only and
  never changes the global default profile, the persisted task binding, or any
  other run's profile. Discover the selectable ids with
  `clinemm_capabilities` (`modelProfiles`). An unknown profile — or a profile
  whose provider instance is missing — is REJECTED explicitly; the run never
  silently falls back to a different model. Omit the field to keep the
  incumbent default-model behaviour.

Discover the configurable profiles:

```
clinemm_capabilities
```

```json
{
  "protocolVersion": 1,
  "readOnly": false,
  "operations": [ ... ],
  "host": { "extensionVersion": "...", "platform": "..." },
  "modelProfiles": [
    { "profileId": "profile-alpha", "name": "Alpha", "modelId": "model-alpha" }
  ]
}
```

A read-only caller sees **no** `modelProfiles` field at all.

Observe what the run actually resolved to:

```
clinemm_get_run
```

```json
{
  "sessionId": "...",
  "taskId": "...",
  "running": true,
  "queuedPromptCount": 0,
  "model": {
    "requestedProfileId": "profile-alpha",
    "effectiveModelId": "model-alpha",
    "effectiveProviderId": "anthropic"
  }
}
```

`requestedProfileId` is reported ONLY for the session this client started.

---

## 4. Cancel and containment

```
clinemm_cancel_run
{ "requestId": "worker-0001-cancel", "sessionId": "<sessionId>", "expectedEpoch": 0 }
```

`expectedEpoch` is the conversation epoch from `clinemm_get_run`
(`taskState.epoch`) or from the `epoch` field of the owned session's events.
It is NOT a UI sequence number and NOT a publication `stateVersion`.

The worker's cancellation routes through the production `cancelTask()`
lifecycle. The operator's own Cancel control in the UI is unaffected. Native
tool approvals still apply — `clinemm_send_feedback` can never answer a
pending tool approval.

---

## 5. Environment overrides

| Variable | Effect |
| --- | --- |
| `CLINEMM_CONTROL_SEAM` | `1`/`true`/`yes`/`on` force the READ seam ON; `0`/`off`/`false`/`no` force it OFF. Unset/garbage falls through to the opt-in file. |
| `CLINEMM_CONTROL_SEAM_FORCE` | `1` breaks a STALE or UNREADABLE `owner.json` so the host can take the endpoint. It also displaces a LIVE owner — use only when the previous host is gone. |
| `CLINE_DIR` | overrides `~/.cline` |
| `CLINE_DATA_DIR` | overrides `<clineDir>/data` |

The env override only affects the extension host's READ seam decision. It
never turns MUTATION on — `mutation.json` is required for that.

**The two grants are independent AND the mutation grant is conditional.**
`mutation.json` enables MUTATION only on an ALREADY-ENABLED seam: its mere
presence does not enable the read seam. Writing `mutation.json` alone leaves
the seam completely OFF and no socket appears. To get a mutating worker you
need BOTH records.

`CLINEMM_CONTROL_SEAM_FORCE=1` is read only by the extension host, and only
for the ownership decision. It does not enable the seam and it does not grant
mutation.

---

## 6. Troubleshooting

| Symptom | Cause |
| --- | --- |
| `control_seam_no_instance` from every tool | the extension host is not running, the seam did not start, or `token` is absent |
| proxy exposes only two tools | `write-token` is absent — mutation is off, or the host has not restarted since `mutation.json` was written |
| `control_seam_mutation_not_authorized` | the write credential is stale (host restarted) or `expectedWorkspace` does not match the installed workspace |
| `control_seam_rejected` / `active-task-owner-exists` | a task already owns the extension; cancel it first |
| socket path too long | the AF_UNIX path exceeds the platform limit; use a shorter `CLINE_DIR` |
| host logs that it is refusing to take the endpoint | `owner.json` is stale or unreadable — a previous host crashed. Re-launch with `CLINEMM_CONTROL_SEAM_FORCE=1` |
| host logs `mutation=off` but `mutation.json` exists | the mutation record did not parse — `v` must be the number `1` and `enabled` the boolean `true` |
| no socket at all after writing `mutation.json` | the READ seam was never enabled — `enabled.json` is required too; `mutation.json` alone leaves the seam OFF |
