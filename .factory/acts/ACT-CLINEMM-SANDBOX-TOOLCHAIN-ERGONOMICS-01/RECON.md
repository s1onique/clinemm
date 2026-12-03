# RECON — ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01

ENTRY_HEAD: `2a3b78ab363d4b6e70ff8cada5c32149b9f8eb3a` (branch `main`).

## 1. Production seams (actual source references)

| Concern | Seam |
|---|---|
| Command execution entry (foreground) | `sdk/packages/core/src/extensions/tools/executors/bash.ts` |
| Supervised / background execution | `apps/vscode/src/sdk/command-job-manager.ts` |
| Effective sandbox policy construction (host) | `apps/vscode/src/sdk/sandbox-policy.ts` → `buildExperimentalReconCapability` |
| Backend dispatch (default-on darwin) | `apps/vscode/src/sdk/sandbox-policy.ts` → `defaultSandboxBackendResolver` → `getSandboxBackend` |
| Platform backend | `sdk/packages/core/src/runtime/sandbox/macos/seatbelt-backend.ts` (`SeatbeltSandboxBackendExperimental`) |
| SBPL profile generation | `sdk/packages/core/src/runtime/sandbox/macos/seatbelt-profile.ts` → `generateSeatbeltProfile` |
| Path canonicalization | `sdk/packages/core/src/runtime/sandbox/canonical-paths.ts` |
| Environment materialization | `sdk/packages/core/src/runtime/sandbox/environment.ts` |
| Command output capture / truncation | `sdk/packages/core/src/extensions/tools/executors/output-limits.ts` |
| Flight-recorder bridge | `sdk/packages/core/src/extensions/tools/executors/command-process-observation.ts` |
| Consolidated recorder | `sdk/packages/shared/src/runtime/model-behavior-trace.ts` |
| Completion surface (webview) | `apps/vscode/webview-ui/src/components/chat/ChatRow.tsx` |

### Effective filesystem policy today

`generateSeatbeltProfile` emits, in order:

1. `(allow file-read*)` + `(deny file-read* (subpath X))` per `denyReadSubpaths`;
2. `(allow file-write* …)` for `writableRoots` (workspace), `tempRoot`, `/dev/null`, `/dev/tty`, canonical `/tmp`;
3. `(allow file-write* (subpath "<HOME>/Library/Caches/go-build"))` — the single Go-specific grant;
4. `(allow file-write-create (subpath X))` per `createOnlyRoots`;
5. `(deny file-write* (subpath X))` per `readonlyRoots` (LAST — last-match-wins).

**Enforcement authority:** the macOS kernel via `/usr/bin/sandbox-exec -f <profile>`; the profile bytes are the only authority surface. The VS Code host is NOT the enforcement point — the kernel is.

## 2. Effective toolchain cache locations (observed, trusted host context)

Observed on this host via the toolchains themselves (`npm config get cache`, `bun pm cache`, `go env -json …`):

| Toolchain | Effective location |
|---|---|
| npm | `/Volumes/UserData/Users/chistyakov/.npm` (npx cache: `<npm>/_npx`) |
| Bun install cache | `/Volumes/UserData/Users/chistyakov/.bun/install/cache` |
| Bun runtime transpiler cache | `/Volumes/UserData/Users/chistyakov/.bun/cache` |
| pnpm store | `/Volumes/UserData/Users/chistyakov/Library/pnpm/store` |
| pnpm metadata cache | `/Volumes/UserData/Users/chistyakov/Library/Caches/pnpm` |
| Yarn cache | `/Volumes/UserData/Users/chistyakov/Library/Caches/Yarn` |
| Corepack cache | `/Volumes/UserData/Users/chistyakov/Library/Caches/node/corepack` |
| Go build cache (`GOCACHE`) | `/Volumes/UserData/Users/chistyakov/Library/Caches/go-build` |
| Go module cache (`GOMODCACHE`) | `/Volumes/UserData/Users/chistyakov/go/pkg/mod` (download cache `…/cache/download`) |
| Node compile cache | not configured on this host (`NODE_COMPILE_CACHE` unset) |

## 3. Original failure — reproduction and attribution

Reproduction method: the REAL production profile generator (`generateSeatbeltProfile`, the exact function the real Seatbelt backend calls) was asked whether the effective cache roots are granted write authority, and the SAME operation was executed against the ordinary host filesystem as a control.

Evidence: `.factory/acts/ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01/evidence/recon-probe.ts`, run against the incumbent tree.

- **Incumbent policy**: the npm / Bun / pnpm / Yarn / Corepack / Go-module-download cache roots appear in NO `(allow file-write* …)` rule. Only the Go *build* cache was granted. Under `(deny default)` this means every write into those roots is denied — the denial that forces `npm_config_cache=$(mktemp -d)` / `GOMODCACHE=$(mktemp -d)` workarounds.
- **Host control**: the identical write to the same npm cache path was executed on the ordinary host. Result recorded verbatim by the probe: `EPERM: operation not permitted, open '…/.npm/.clinemm-recon-probe'`.

Attribution classification:

| Observation | Classification |
|---|---|
| Incumbent profile omits every non-Go toolchain cache root from its write allow-list (deny-default ⇒ denied) | `CLINEMM_SANDBOX` |
| Ordinary host write to the same path returns `EPERM` | `HOST_SECURITY_POLICY` (the host's own volume/security posture) — NOT sandbox-induced |

The two are DISTINGUISHED rather than conflated: the sandbox denial is a *policy* denial proven by the profile bytes; the host control's `EPERM` is an independent host restriction that no sandbox change may override ("normal host filesystem permissions remain authoritative").

**Substrate limitation (honest):** this host DENIES nested `sandbox_apply` (`/usr/bin/sandbox-exec: sandbox_apply: Operation not permitted` — reproduced directly). Therefore the kernel-level A/B witness is NOT observable here, exactly as recorded in the incumbent evidence at `tools/hep-qualification/src/boundary/run-boundary-witnesses.ts` ("This host DENIES nested sandbox_apply"). The causal boundary is therefore established at the PROFILE seam (the enforcement authority surface), with the kernel witness delegated to the darwin-only kernel suites.

## 4. Bounded implementation contract

1. **New module** `sdk/packages/core/src/runtime/sandbox/toolchain-cache-roots.ts` — resolves the approved cache roots from the TRUSTED HOST CONTEXT only (platform defaults + host-level configuration). Rejects non-absolute paths, home/home-ancestor, protected credential locations and path traversal. Reports unresolved locations as diagnostics; never invents a replacement cache; never blocks unrelated execution.
2. **Profile integration** — a single `(allow file-write* (subpath …))` block emitted BEFORE the `readonlyRoots` deny (so a readonly descendant of an approved cache still wins under last-match-wins). No network, signal, socket, environment or approval change.
3. **Go module cache** — the extracted module tree stays READ-ONLY (Go's own semantics); only the download cache (which also holds the checksum-database cache) is granted write.
4. **Permission observation** — captured at the existing command-execution observation seam; no second command lifecycle, no new telemetry store.
5. **Completion report** — a host-generated section, independent of the model, with zero additional inference calls.

Conservation: the sandbox is not disabled, no blanket home access is granted, the network policy is untouched, HEP stays shadow-only, and no agent-controlled input can expand the policy.
