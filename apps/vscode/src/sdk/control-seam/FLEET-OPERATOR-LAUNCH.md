# Fleet discovery and inspection — operator launch

ACT-CLINEMM-LRI-01-MULTI-INSTANCE-DISCOVERY-AND-INSPECTION-01

ONE MCP registration serves every local ClineMM instance. Each enrolled host
publishes its own per-incarnation, READ-ONLY endpoint under one private
user-local discovery root, so no per-window MCP edit, no per-instance
`CLINE_DATA_DIR` split and no manually assigned name is required.

## Discovery root

```
/tmp/clinemm-fleet-<uid>/              0700  owned by this uid (verified)
  enrollment.json                      0600  one-time operator enrollment
  x-<24 hex>/                          0700  ONE incarnation
    descriptor.json                    0600  versioned publication record
    s.sock                             0600  AF_UNIX listener (read-only)
    token                              0600  this incarnation's read bearer
    owner.json                         0600  incumbent ownership record
```

`x-<24 hex>` is the first 24 hex characters of `sha256(instanceId)`: every
endpoint path is DERIVED from a validated instance identity, so a caller
never supplies a path and discovery cannot traverse outside the root.

The root is `/tmp/clinemm-fleet-<uid>` because an AF_UNIX path is limited to
104 usable bytes and a long `HOME`/`TMPDIR` leaves no budget for a
per-incarnation name. `/tmp` is world-writable, so the root is verified (real
directory, not a symlink, owner = this uid, mode 0700) and refused otherwise.
Override for non-default installs: `CLINEMM_CONTROL_SEAM_FLEET_ROOT`.

## Transport bind namespace (independent of the discovery tree)

An AF_UNIX listener remembers the pathname it was BOUND to and unlinks THAT
pathname when the runtime closes the handle. The fleet therefore binds the
runtime's listener in a SEPARATE private transport namespace and publishes the
discovery leaf above as a validated ALIAS to it:

```
/tmp/clinemm-fleet-transport-<uid>/    0700  owned by this uid (verified)
  x-<24 hex>/                          0700  ONE incarnation (exclusive create)
    b.sock                             0600  the PHYSICAL AF_UNIX listener
```

`<discoveryRoot>/x-<24 hex>/s.sock` is now a symbolic link naming exactly the
physical `b.sock` of the same incarnation, created only AFTER `listen()`
succeeded and removed only when it provably names that bind pathname. Clients
resolve the same public path as before (the same derived route, the same
identity handshake, the same read bearer); the alias is validated against the
expected transport location before any bearer is used, and an incompatible
alias is refused rather than followed.

Consequences an operator can observe:

- a substituted discovery root or incarnation directory can no longer redirect
  the runtime's own cleanup: the supported close only addresses the private
  bind pathname. Unverifiable discovery leftovers stay inert on disk;
- a leftover transport incarnation directory (or its socket, after a crash) is
  inert and is never reclaimed, evicted or chmod-ed by another incarnation;
- the layout is refused when the discovery and transport roots resolve to the
  same directory or are canonically nested (including platform `/tmp` aliases);
- override for non-default installs: `CLINEMM_CONTROL_SEAM_FLEET_TRANSPORT_ROOT`.

Premise (stated honestly): the transport namespace is a process-owned private
namespace that stays stable for the lifetime of the incarnation. Deterministic
substitution of the DISCOVERY tree is in scope; this is NOT immunity against a
same-UID adversary renaming or replacing the transport root or its ancestors
after creation.

## Once-per-fleet enrollment (the ONLY manual authorization step)

```sh
mkdir -m 700 -p /tmp/clinemm-fleet-$(id -u)
printf '{"v":1,"enrolled":true}\n' > /tmp/clinemm-fleet-$(id -u)/enrollment.json
chmod 600 /tmp/clinemm-fleet-$(id -u)/enrollment.json
```

Two independent decisions gate a host endpoint:

| Decision | Source | Default |
| --- | --- | --- |
| REACHABILITY | dogfood feature registry, `control-seam-fleet-discovery` | dogfood ON, public OFF |
| PERMISSION | `enrollment.json` in the fleet root | absent → fail closed |

An explicit operator override always wins, in either direction:
`CLINEMM_CONTROL_SEAM_FLEET=0` disables the fleet endpoint AND the fleet
client. Revocation = delete `enrollment.json`.

The incumbent single-instance seam (`CLINEMM_CONTROL_SEAM` / `enabled.json`
in `<CLINE_DATA_DIR>/control-seam/`) is untouched and keeps its own opt-in and
its exclusive-owner guarantee.

## One MCP registration

```json
{
  "mcpServers": {
    "clinemm-fleet": {
      "command": "bun",
      "args": ["<repo>/apps/vscode/src/sdk/control-seam/control-seam-fleet-proxy-main.ts"],
      "env": { "CLINEMM_RUNTIME_PROFILE": "dogfood" }
    }
  }
}
```

The tool set is STABLE regardless of fleet membership, so an already-open MCP
client sees newly launched or newly disposed instances without
reconfiguration and without re-listing tools.

| Tool | Input | Returns |
| --- | --- | --- |
| `clinemm_list_instances` | optional `limit` (1..50, default 10) | versioned descriptors, exact ids, per-entry status |
| `clinemm_fleet_status` | optional `instanceIds`, `limit` | one independent run observation (or explicit failure) per target |
| `clinemm_inspect` | **required** `instanceId`, `domain: "run"`, optional `sessionId` | the authoritative run readback of that instance |
| `clinemm_capabilities` | **required** `instanceId` | that instance's read-only contract (no mutation/model inventory) |

Every targeted call requires the EXACT full instance id. There is no
first/nearest/latest/same-workspace fallback and no global selection.

## Legacy coexistence

`control-seam-proxy-main.ts` (fixed endpoint) and the independent-worker flow
are unchanged: an explicitly configured worker keeps pinning its own endpoint,
with its mutation/content grants, approval fence and idempotency intact. The
fleet surface never routes to the fixed endpoint implicitly and never exposes
`clinemm_read_events`.

## Bounds (implemented values)

| Bound | Value |
| --- | --- |
| Result count | default 10, maximum 50 |
| Concurrent target probes | 4 |
| Per-target deadline | 1500 ms |
| Overall call deadline | 6000 ms |
| Descriptor bytes | 4096 |
| Enrollment record bytes | 512 |
| Discovered entries inspected | 64 |

## Cleanup refuses an unsafe boundary (inert leftovers are expected)

A derived incarnation path is NOT by itself a directory boundary: the derived
entry is reached by TRAVERSING the fleet root. Publication, withdrawal and
pruning therefore revalidate BOTH containing levels at the point of use — the
root must still be this account's private 0700 directory, and the derived
`x-<24 hex>` entry must still be a real owned 0700 directory directly inside it.
The bounded private-file read additionally validates its containing directory,
so a no-follow leaf check is no longer the only boundary.

Consequences an operator can observe:

- a symlinked root or a symlinked incarnation entry is **refused**. Nothing is
  deleted, written or chmod-ed outside our own root, and a foreign record is
  never treated as ours even when it carries the selected identity;
- **genuine absence** (the directory or record is gone) is an idempotent
  settlement; an **unreadable or unverifiable** record is NOT reported as a
  successful withdrawal — the leftover stays INERT on disk and is simply
  reported as not removed;
- an inert leftover directory (or an unremovable record) is harmless: it is
  never evicted, never chmod-ed and never recursively deleted. Manual cleanup is
  the operator's own action inside `/tmp/clinemm-fleet-<uid>`.

Premise (unchanged): same-account trust. These are checks at the boundary of
use on a POSIX filesystem; they are not a claim of immunity against a process
that already holds this account's privileges and races the check-to-use window.

## Diagnostic statuses

`advertised | stale | malformed | unsupported-version` for discovery, and
`unknown-instance | malformed-registration | unsupported-version | unavailable |
timeout | identity-mismatch | unauthorized | protocol-unsupported | refused |
error` for a target. A `stale` entry means the recorded pid is gone — a hint,
not proof. A timeout is reported as a timeout, never as a dead process and
never as a cached last-known value. Nothing is evicted, signalled or deleted
by discovery; only an incarnation withdraws its OWN registration, proven by
identity.

## Privacy

Descriptors carry identity, pid, start time, build/protocol, domains and an
optional sanitized workspace LABEL — never a bearer, write credential,
transcript, environment dump or provider endpoint. Fleet tools have no
mutation route and no content-read route; the target's write credential is
never loaded by the fleet client.

## What the boundary refuses (delivered behaviour)

- **One enrollment, one registration.** Enroll ONCE for the machine
  (`enrollment.json`, 0600 inside the 0700 fleet root) and register the single
  fleet MCP entry point ONCE. Every enrolled host then publishes its own
  incarnation endpoint; no per-instance tool, no reconfiguration.
- **Mode and path refusals.** The fleet root must be a real directory (not a
  symlink) owned by this uid with mode 0700; every incarnation directory must
  be mode 0700; every private record (`descriptor.json`, `token`,
  `owner.json`) must be a regular file, mode 0600, owned by this uid and
  within its byte bound. Anything else is refused, not repaired.
- **Special leaves fail fast.** A FIFO, device, directory or symlink leaf at a
  private-record path is refused immediately — it never blocks a discovery,
  a probe or a cleanup path and is never followed.
- **Unavailable is not empty.** An absent, symlinked, foreign-owned or
  wrong-mode root reports `fleet_unavailable`; it is never an empty fleet and
  is never created or chmod-ed by a read.
- **Truthful coverage.** `coverage: "partial"` and `truncated: true` mean the
  bounded scan or the result page could not establish full coverage. No
  global count is invented, and an entry's advertised metadata is NOT an
  authenticated confirmation.
- **One row per incarnation.** A descriptor that does not belong to the
  directory it sits in is `malformed` and carries NO selectable instance id:
  an untrusted claim is never a routing key, and a repeated id in an explicit
  request produces one row, never a second accepted observation.
- **Audience.** An exact full instance id is required for every targeted call.
  The workspace LABEL is navigation metadata only — never authority, never a
  routing key. There is no implicit/nearest/latest selection.
- **Authentic negative ≠ unavailable.** `no_active_run` is an authenticated
  absence; `timeout`, `disconnected`, `unavailable`, `unauthorized` and
  `refused` are distinct failures. A timeout is reported as a timeout — never
  as a dead process and never with a cached payload.
- **Stop and withdrawal.** A host withdraws ONLY its own registration (proven
  by identity) and removes only its own derived directory when empty; a
  foreign or unverifiable record is left in place. Discovery itself never
  evicts, signals or deletes anything.
- **Revocation limits — do not overclaim.** Stopping an incarnation removes
  its endpoint and its registration, so later fleet reads are refused. A read
  bearer that was ALREADY obtained directly is NOT claimed to be invalidated
  by the withdrawal; treat the token file as the authority that ends when the
  listener and its credential file are gone.
- **Not covered.** Installed VS Code host / live GUI qualification is
  operator-owned and is not performed by the test suite.
