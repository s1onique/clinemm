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
