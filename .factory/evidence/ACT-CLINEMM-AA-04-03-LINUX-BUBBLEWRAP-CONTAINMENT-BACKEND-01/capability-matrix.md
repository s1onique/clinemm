# AA-04-03 — Linux Bubblewrap capability / policy-projection matrix

Backend id: `bubblewrap-experimental`. Selection: EXPLICIT operator token only
(`CLINEMM_EXPERIMENTAL_SANDBOX=bubblewrap` on linux). No linux default-on.

| Capability dimension | Projection | Status |
|---|---|---|
| Broad reads | `--ro-bind / /` first (later mounts win) | projected |
| `readonlyRoots` | `--ro-bind <root> <root>` | projected |
| `writableRoots` | `--bind <root> <root>` (read+write) | projected |
| `tempRoot` / synthesized | `--bind <tempRoot> <tempRoot>`, TMPDIR/TMP/TEMP | projected |
| `denyReadSubpaths` (dir) | `--tmpfs <path>` after the root bind | projected |
| `denyReadSubpaths` (file) | `--ro-bind <empty mask file> <path>` | projected |
| `network: "deny"` | `--unshare-net` | projected |
| `network: "allow"` | no network flag (host netns) | projected, wider than deny |
| `environment: sanitized` | `--clearenv` + `--setenv` per var, envSemantics `complete` | projected |
| `environment: inherit` | no `--clearenv`, envSemantics `overlay` | projected |
| child-process containment | `--unshare-pid/ipc/uts/user`, `--die-with-parent`, `--new-session`, `--cap-drop ALL`, `--proc`, `--dev` | projected |
| `createOnlyRoots` | — | **REFUSED** (no faithful primitive; not approximated as writable) |
| `sshAuthenticationAuthority: agent` | — | **REFUSED** (no per-socket AF_UNIX rule in this bounded surface) |

Uncovered vs macOS Seatbelt (explicit, not equivalence claims): create-only
filesystem authority, ssh-agent / trusted-helper AF_UNIX path rule, per-path
read narrowing beyond tmpfs/mask, network allowlists, Seatbelt-specific
signal/same-sandbox and Mach rules. macOS Seatbelt semantics are unchanged.

Evidence boundary (I4): an abstract projection and a `ready` probe do NOT
establish kernel enforcement. Actual Linux OS enforcement is an independent
witness that requires an authorized disposable Linux testbed.
