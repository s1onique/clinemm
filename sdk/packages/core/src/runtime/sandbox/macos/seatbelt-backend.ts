/**
 * SeatbeltSandboxBackendExperimental — the experimental macOS Seatbelt
 * (`/usr/bin/sandbox-exec`) backend.
 *
 * ACT-CLINEMM-COMMAND-SANDBOX-BACKEND-ABSTRACTION01.
 *
 * Behavior summary:
 *
 *  - `id` is `"seatbelt-experimental"`.
 *  - `isAvailable()` runs the cached availability probe (darwin +
 *    binary present + minimal `(version 1) (allow default)` profile
 *    round-trips successfully).
 *  - `prepare()`:
 *      1. Canonicalizes every path in the capability.
 *      2. Generates an SBPL profile.
 *      3. Allocates a sandbox-private temp dir (separate from the
 *         capability's `tempRoot`) and writes the profile there.
 *      4. Materializes the environment record from the capability
 *         using {@link materializeEnvironment}.
 *      5. Returns a `SandboxPreparedInvocation` whose `executable`
 *         is `/usr/bin/sandbox-exec` and whose `args` is prefixed
 *         with `["-f", <profile-path>]`.
 *      6. Returns a `cleanup` hook that best-effort removes the
 *         profile temp dir. Cleanup failures NEVER affect the
 *         command's exit classification.
 *
 * On any failure (canonicalize, profile generation, profile write,
 * launch prepare) we throw a {@link SandboxError}. The executor
 * MUST treat thrown errors as fail-closed.
 *
 * This backend is EXPERIMENTAL_UNSUPPORTED_INTERFACE per Apple's
 * posture — see recon evidence `final-assessment.md`.
 */

import { createHash, randomBytes } from "node:crypto";
import { lstatSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
	HOST_HELPER_SOCKET_ENV_VAR,
	resolveHostHelperSocketPath,
} from "@cline/shared";

import { canonicalizeSandboxRoot } from "../canonical-paths";
import {
	getEnvironmentSemantics,
	materializeEnvironment,
} from "../environment";
import {
	probeSeatbeltAvailability,
	SANDBOX_EXEC_PATH,
} from "./seatbelt-availability";

// Re-export so tests outside the SDK package can construct
// fixtures (the apps/vscode vitest stub re-exports the Seatbelt
// module wholesale). The values are immutable platform constants;
// no additional SDK surface is added.
export { probeSeatbeltAvailability, SANDBOX_EXEC_PATH };

import type {
	CommandCapability,
	CommandInvocation,
	SandboxBackend,
	SandboxBackendDiagnosticObserver,
	SandboxPreparedInvocation,
} from "../types";
import { SandboxError } from "../types";
import { generateSeatbeltProfile } from "./seatbelt-profile";

/**
 * Stable identifier. Surfaced in logs and in the `backendId` field
 * of every prepared invocation.
 */
export const SEATBELT_BACKEND_ID = "seatbelt-experimental" as const;

/**
 * Subdirectory prefix under the system temp dir for profile temp
 * files. Distinct from the capability's `tempRoot` so that the
 * capability-private writable area cannot accidentally expose the
 * profile (and therefore the full capability shape, which may be
 * sensitive in dogfood) to the child.
 */
const PROFILE_TEMP_DIR_PREFIX = "clinemm-sandbox-profile-";

/**
 * ACT-CLINEMM-COMMAND-SANDBOX-TEMP-CAPABILITY01.
 *
 * Subdirectory prefix under the system temp dir for the SYNTHESIZED
 * per-invocation writable temp root. Distinct from
 * `PROFILE_TEMP_DIR_PREFIX` so profile cleanup and temp-root cleanup
 * cannot be confused. The synthesized root becomes the child command's
 * `TMPDIR` and is granted as a single `(subpath "...")` write rule.
 */
const SYNTHESIZED_TEMP_DIR_PREFIX = "clinemm-sandbox-temp-";

/**
 * Best-effort cleanup of a directory. Used for the profile temp dir.
 * Errors are swallowed because cleanup MUST NOT alter the command's
 * exit classification.
 */
function bestEffortRm(path: string): void {
	try {
		rmSync(path, { recursive: true, force: true });
	} catch {
		// Swallow: cleanup failures are non-fatal.
	}
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-SEATBELT-NETWORK-LIVE-DOWNSTREAM-RECON01:
// DEFAULT-OFF diagnostic observer for the REAL Seatbelt backend.
//
// The seatbelt backend is exposed as a singleton (Object.freeze({...}) at
// the bottom of this file). Many tests (~30 in seatbelt-backend.test.ts)
// import the singleton directly. Adding an instance-level injection
// point would force a refactor of the public export shape. The next-best
// option — and the one this ACT adopts — is a module-local observer slot
// that is set ONCE at extension activation when CLINEMM_CAPTURE_SANDBOX=1.
//
// Module globals have three risks the contract below mitigates:
//   1. Test pollution: a previous test could leave an observer set.
//      `setSeatbeltDiagnosticObserver(null)` resets; tests MUST use
//      `afterEach(() => setSeatbeltDiagnosticObserver(null))`.
//   2. Re-entrancy: an observer that itself triggers a prepare() could
//      loop. The contract forbids observer callbacks from calling
//      prepare(); the helper catches and ignores any exception regardless.
//   3. Production leak: `setSeatbeltDiagnosticObserver` is exported but
//      only the ClineMM-side policy seam calls it. It is gated on
//      CLINEMM_CAPTURE_SANDBOX=1 and never set in the default boot path.
// ---------------------------------------------------------------------------

let diagnosticObserver: SandboxBackendDiagnosticObserver | undefined;

/**
 * Set the diagnostic observer for the Seatbelt backend. Pass `null`
 * to clear. Idempotent. The observer receives READ-ONLY references
 * to backend state and MUST NOT mutate, wrap, or substitute the
 * backend. When the observer is absent (the DEFAULT), the backend's
 * code path is byte-for-byte unchanged.
 */
export function setSeatbeltDiagnosticObserver(
	observer: SandboxBackendDiagnosticObserver | null,
): void {
	diagnosticObserver = observer ?? undefined;
}

/**
 * Read-only accessor for the currently-installed observer. Used by
 * tests to assert presence/absence. Production code MUST NOT use
 * this; production code goes through `safeInvokeObserver` instead.
 */
export function getSeatbeltDiagnosticObserver():
	| SandboxBackendDiagnosticObserver
	| undefined {
	return diagnosticObserver;
}

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// ACT-CLINEMM-BACKGROUND-EXEC-SAME-SANDBOX-SIGNAL-REPAIR01:
//
// PERMANENT signal rule — the one-shot diagnostic authorization that used
// to live here has been REMOVED.
//
// The successor of
// `ACT-CLINEMM-BACKGROUND-EXEC-SAME-SANDBOX-PRODUCTION-DISCRIMINATOR01`
// closed the production discriminator with `SELECT_SEATBELT_SIGNAL_REPAIR`:
// the live production measurement at the real VSCodium extension-host seam
// showed that `(allow signal (target same-sandbox))` permits a Background
// Exec workload to terminate its own spawned child, while the original
// `(allow signal (target self))` denied it with EPERM.
//
// The repair is therefore PERMANENT and UNCONDITIONAL: every generated
// Seatbelt profile carries `(allow signal (target same-sandbox))`. There is
// no opt-in env var, no exact-command identity gate, no one-shot budget and
// no module-global authorization slot left in the backend.
//
// SECURITY CONSERVATION: the change is confined to the SINGLE signal rule
// in the generated profile. The prepared invocation is otherwise unchanged:
// it still runs through `/usr/bin/sandbox-exec -f <profile>`, and the
// filesystem / network / environment / socket / cwd rules are unchanged.
//
// SCOPE LIMIT: `same-sandbox` is a SANDBOX-SCOPED permission, not an
// ownership-token check. The existing host-helper ownership protections
// (`process-group.register-owned` / `process-group.terminate-owned`) are
// UNCHANGED and remain the authority for terminating owned processes
// outside this sandbox.
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------

/**
 * Compute SHA-256 of the profile bytes AND extract the network rule
 * line. This is forensically useful to discriminate "profile says
 * allow but kernel denies" from "profile says deny (matches kernel)".
 */
function computeProfileFingerprint(
	profilePath: string,
	profile: string,
): { sha256: string; networkRule: string | undefined } {
	const sha256 = createHash("sha256").update(profile, "utf8").digest("hex");
	const networkRuleMatch = profile.match(/^\((allow|deny) network\*\)$/m);
	const networkRule = networkRuleMatch ? networkRuleMatch[0] : undefined;
	// The SHA-256 is computed on the bytes we just wrote. The
	// profilePath is included in the observer payload so the
	// caller can re-read the file independently if it needs to.
	void profilePath;
	return { sha256, networkRule };
}

/**
 * Best-effort invoke a single observer callback. Any thrown exception
 * is swallowed (the error is intentionally silent — diagnostic hook
 * failures MUST NOT affect execution; this helper is on the hot
 * path of prepare() and a logger import would create a cycle).
 *
 * Tests can monkey-patch `setSeatbeltDiagnosticObserver` to assert
 * the fail-open contract; see
 * apps/vscode/src/sdk/__tests__/seatbelt-network-live-downstream-
 * recon01.c1-observer.test.ts test T6.
 */
function safeInvokeObserver<A>(
	callback: ((arg: A) => void) | undefined,
	arg: A,
): void {
	// Generic A preserves the typed payload's shape at the call
	// site (each observer callback has its own payload type).
	// Without the generic, the helper would force the typed
	// callbacks to be assignable to `(arg: unknown) => void`,
	// which the strict function-type variance rejects (TS2345).
	if (typeof callback !== "function") return;
	try {
		callback(arg);
	} catch {
		// Best-effort ignore. See contract above.
	}
}

/**
 * The single, lazily-constructed `SeatbeltSandboxBackendExperimental`
 * instance.
 *
 * Stateless and immutable: can be reused across calls.
 */
export const SeatbeltSandboxBackendExperimental: SandboxBackend = Object.freeze(
	{
		id: SEATBELT_BACKEND_ID,

		async isAvailable(): Promise<boolean> {
			return probeSeatbeltAvailability();
		},

		async prepare(input: {
			readonly capability: CommandCapability;
			readonly command: CommandInvocation;
		}): Promise<SandboxPreparedInvocation> {
			const cmd = input.command;
			const cap = input.capability;

			// 1) Canonicalize every path. Fail-closed: any canonicalize
			//    failure throws SandboxError and we do NOT proceed.
			let cwd: string;
			try {
				cwd = cap.cwd ? canonicalizeSandboxRoot(cap.cwd) : cmd.cwd;
			} catch (cause) {
				throw new SandboxError(
					`Seatbelt: failed to canonicalize capability.cwd=${cap.cwd}`,
					{
						backendId: SEATBELT_BACKEND_ID,
						reason: "canonicalization-failed",
						cause,
					},
				);
			}

			// CORRECTION01 (P0-1): readonlyRoots is now load-bearing.
			// We MUST canonicalize it exactly the same way as writableRoots
			// because the profile generator embeds these strings into SBPL
			// as positive `(subpath ...)` allow rules. The kernel matches
			// against the resolved vnode path, so an un-canonicalized
			// readonlyRoot would silently fail to match its real inode.
			const readonlyRoots: string[] = [];
			for (const p of cap.readonlyRoots) {
				try {
					readonlyRoots.push(canonicalizeSandboxRoot(p));
				} catch (cause) {
					throw new SandboxError(
						`Seatbelt: failed to canonicalize readonlyRoot=${p}`,
						{
							backendId: SEATBELT_BACKEND_ID,
							reason: "canonicalization-failed",
							cause,
						},
					);
				}
			}

			const writableRoots: string[] = [];
			for (const p of cap.writableRoots) {
				try {
					writableRoots.push(canonicalizeSandboxRoot(p));
				} catch (cause) {
					throw new SandboxError(
						`Seatbelt: failed to canonicalize writableRoot=${p}`,
						{
							backendId: SEATBELT_BACKEND_ID,
							reason: "canonicalization-failed",
							cause,
						},
					);
				}
			}

			// Wave-1 outside-read containment: the capability may carry
			// an explicit list of "outside" subpaths to deny. We pass
			// them through to the profile generator as-is (after
			// canonicalization, which is enforced by the type via the
			// `capability.denyReadSubpaths` field). This mirrors the
			// recon's production-shape-recommended.sb pattern:
			//
			//   (allow file-read*)
			//   (deny file-read* (subpath "<outside-1>"))
			//   (deny file-read* (subpath "<outside-2>"))
			//
			// We intentionally do NOT auto-derive the deny list from
			// cwd's parent: doing so would deny reads of cwd itself
			// (since cwd is a descendant of the parent), which breaks
			// benign workspace reads. The caller is responsible for
			// naming the specific sibling directories to deny.
			const denyReadSubpaths: string[] = [];
			for (const p of cap.denyReadSubpaths ?? []) {
				try {
					denyReadSubpaths.push(canonicalizeSandboxRoot(p));
				} catch (cause) {
					throw new SandboxError(
						`Seatbelt: failed to canonicalize denyReadSubpath=${p}`,
						{
							backendId: SEATBELT_BACKEND_ID,
							reason: "canonicalization-failed",
							cause,
						},
					);
				}
			}

			// ACT-CLINEMM-MACOS-SEATBELT-DARWIN-MKTEMP-CAPABILITY01-C2:
			// Canonicalize `createOnlyRoots` exactly like the other
			// path-bearing capability fields. Each root is passed
			// through the same `canonicalizeSandboxRoot` so an
			// attacker who supplies `/var/folders/...` and the kernel
			// canonicalizes to `/private/var/folders/...` cannot
			// escape via path mismatch (Seatbelt subpath matching is
			// vnode-level; un-canonicalized paths may not match).
			//
			// Fail-closed: any canonicalize failure (ENOENT / EACCES /
			// ELOOP / non-string / empty) is a SandboxError. The
			// caller (CommandJobManager) catches this and converts to
			// `spawn_failed` with reason=`canonicalization-failed`;
			// ZERO commands execute.
			const createOnlyRoots: string[] = [];
			for (const p of cap.createOnlyRoots ?? []) {
				try {
					createOnlyRoots.push(canonicalizeSandboxRoot(p));
				} catch (cause) {
					throw new SandboxError(
						`Seatbelt: failed to canonicalize createOnlyRoot=${p}`,
						{
							backendId: SEATBELT_BACKEND_ID,
							reason: "canonicalization-failed",
							cause,
						},
					);
				}
			}

			let tempRoot: string | undefined;
			let synthesizedTempRoot: string | undefined;
			if (cap.tempRoot) {
				try {
					tempRoot = canonicalizeSandboxRoot(cap.tempRoot);
				} catch (cause) {
					throw new SandboxError(
						`Seatbelt: failed to canonicalize tempRoot=${cap.tempRoot}`,
						{
							backendId: SEATBELT_BACKEND_ID,
							reason: "canonicalization-failed",
							cause,
						},
					);
				}
			} else {
				// ACT-CLINEMM-COMMAND-SANDBOX-TEMP-CAPABILITY01:
				// honor the contract in types.ts (line 113) — when the
				// caller omits `tempRoot`, the backend synthesizes one
				// under the system temp root (per-invocation, unique).
				// The profile emits `(allow file-write* (subpath "<canonical>"))`
				// for it (via `tempRoot`), and `materializeEnvironment`
				// sets TMPDIR to the canonical path so child tools like
				// `mktemp` resolve to the writable root. Cleanup removes
				// the synthesized root best-effort.
				try {
					synthesizedTempRoot = mkdtempSync(
						join(tmpdir(), SYNTHESIZED_TEMP_DIR_PREFIX),
					);
				} catch (cause) {
					throw new SandboxError(
						"SandboxError: failed to synthesize per-invocation temp root",
						{
							backendId: SEATBELT_BACKEND_ID,
							reason: "profile-write-failed",
							cause,
						},
					);
				}
				try {
					tempRoot = canonicalizeSandboxRoot(synthesizedTempRoot);
				} catch (cause) {
					bestEffortRm(synthesizedTempRoot);
					throw new SandboxError(
						"SandboxError: failed to canonicalize synthesized temp root",
						{
							backendId: SEATBELT_BACKEND_ID,
							reason: "canonicalization-failed",
							cause,
						},
					);
				}
			}

			// ACT-CLINEMM-COMMAND-SANDBOX-TEMP-CAPABILITY01-CORRECTION01:
			// Wrap the post-allocation preparation (steps 2-4) in a
			// single try/catch so that ANY failure between successful
			// temp-root synthesis and the successful return cleans up
			// BOTH the synthesized temp root AND the profile temp dir
			// before propagating the SandboxError. Without this wrap,
			// a failure in profile generation, profile-dir creation,
			// profile writing, or env materialization would leak the
			// synthesized temp root.
			//
			// Caller-supplied tempRoot is the caller's responsibility
			// and is NEVER touched here. The synthesizedTempRoot we
			// allocated in this prepare() call IS our responsibility
			// and IS cleaned here.
			let profileDir: string | undefined;
			let profilePath: string | undefined;
			let materialized: ReturnType<typeof materializeEnvironment> | undefined;

			// ACT-CLINEMM-SEATBELT-SSH-AGENT-AUTHORITY-IMPLEMENTATION01:
			// Resolve ssh-agent authority for the agent case.
			//
			// When `sshAuthenticationAuthority.mode === "agent"`:
			//   1. The socket path is ALWAYS derived from
			//      `process.env.SSH_AUTH_SOCK` (the OpenSSH-defined
			//      source of truth). One value, one owner — no
			//      capability field for it (the divergence risk
			//      between profile path-literal and child env value
			//      is structural otherwise).
			//   2. Canonicalize via `canonicalizeSandboxRoot`.
			//   3. Validate the canonical path IS an AF_UNIX socket
			//      via lstat S_IFSOCK check. A regular file, a
			//      directory, or anything else fails closed. OpenSSH
			//      defines SSH_AUTH_SOCK specifically as the pathname
			//      of a Unix-domain socket; a non-socket value here
			//      would not be a usable agent endpoint.
			//   4. Use that ONE canonical socket path for BOTH the
			//      SBPL AF_UNIX rule and the materialized child env
			//      SSH_AUTH_SOCK. Reintroduce via the existing
			//      allow-list path (step 3 of materializeEnvironment)
			//      so SECRET_BLOCKLIST stays globally unchanged.
			//
			// When the field is omitted or `mode: "deny"`, this block
			// is a no-op: no agent SBPL rule is emitted and
			// `SSH_AUTH_SOCK` is NOT reintroduced.
			let sshAgentCanonicalSocketPath: string | undefined;
			let effectiveEnvironmentCapability = cap.environment;
			const auth = cap.sshAuthenticationAuthority;
			if (auth?.mode === "agent") {
				const raw = process.env.SSH_AUTH_SOCK;
				if (typeof raw !== "string" || raw.length === 0) {
					throw new SandboxError(
						"Seatbelt: sshAuthenticationAuthority.mode='agent' requires SSH_AUTH_SOCK to be set in the parent env",
						{
							backendId: SEATBELT_BACKEND_ID,
							reason: "canonicalization-failed",
						},
					);
				}
				let canonical: string;
				try {
					canonical = canonicalizeSandboxRoot(raw);
				} catch (cause) {
					throw new SandboxError(
						`Seatbelt: failed to canonicalize SSH_AUTH_SOCK=${JSON.stringify(raw)}`,
						{
							backendId: SEATBELT_BACKEND_ID,
							reason: "canonicalization-failed",
							cause,
						},
					);
				}
				// Validate socket type: OpenSSH defines SSH_AUTH_SOCK as
				// the pathname of a Unix-domain socket. The kernel check
				// is the load-bearing assertion. lstat (not stat) so we
				// detect a symlink-to-socket correctly (a symlink itself
				// is fine; the lstat resolves to the socket inode).
				let st;
				try {
					st = lstatSync(canonical);
				} catch (cause) {
					throw new SandboxError(
						`Seatbelt: SSH_AUTH_SOCK=${JSON.stringify(canonical)} not accessible for type check`,
						{
							backendId: SEATBELT_BACKEND_ID,
							reason: "canonicalization-failed",
							cause,
						},
					);
				}
				// S_IFMT mask; S_IFSOCK = 0o140000 (octal) = 49152 decimal.
				// POSIX/macOS: S_IFMT & st_mode === S_IFSOCK iff socket.
				const isSocket = (st.mode & 0o170000) === 0o140000;
				if (!isSocket) {
					throw new SandboxError(
						`Seatbelt: SSH_AUTH_SOCK=${JSON.stringify(canonical)} is not an AF_UNIX socket (mode=${st.mode.toString(8)}); sshAuthenticationAuthority.mode='agent' requires a real Unix-domain socket`,
						{
							backendId: SEATBELT_BACKEND_ID,
							reason: "canonicalization-failed",
						},
					);
				}
				sshAgentCanonicalSocketPath = canonical;
				// Reintroduce SSH_AUTH_SOCK via the existing allow-list
				// path. Step 3 of materializeEnvironment wins over the
				// step-4 blocklist-empty fallback (SECRET_BLOCKLIST is
				// preserved unchanged).
				if (
					cap.environment.mode === "sanitized" &&
					!cap.environment.allow.includes("SSH_AUTH_SOCK")
				) {
					effectiveEnvironmentCapability = {
						mode: "sanitized",
						allow: [...cap.environment.allow, "SSH_AUTH_SOCK"],
					};
				}
			}

			// ACT-CLINEMM-MACOS-TRUSTED-HOST-HELPER01:
			// Resolve the trusted host-helper AF_UNIX endpoint.
			//
			// Mirror of the ssh-agent path: single source of truth is
			// the parent env `CLINEMM_HOST_HELPER_SOCKET` (set by the
			// per-user LaunchAgent `io.clinemm.host-helper`). When the
			// variable is set, canonicalize the path, validate the
			// inode is an AF_UNIX socket via lstat S_IFSOCK, and pass
			// the canonical vnode to `generateSeatbeltProfile` so it
			// can emit the same path-literal AF_UNIX rule pair used
			// for the ssh-agent.
			//
			// The capability does NOT carry the socket path field —
			// the env var is the single source of truth (same shape as
			// `SSH_AUTH_SOCK`). This eliminates divergence between the
			// profile path-literal and the runtime connect(2) target.
			let hostHelperCanonicalSocketPath: string | undefined;
			// ACT-CLINEMM-BACKGROUND-EXEC-EPERM-LIVE-QUALIFICATION01: use
			// the SHARED canonical resolver (env override, then the
			// installer's `$HOME/.clinemm/host-helper.sock` default) so
			// this seam and the VS Code adapter (`resolveLiveHelperOwnedPgidProvider`)
			// can never disagree about where the endpoint lives.
			//
			// Why this matters: the GUI launchd domain that starts VS Code /
			// VSCodium does NOT export `CLINEMM_HOST_HELPER_SOCKET`. With
			// an env-only read, the sandboxed child got no AF_UNIX rule
			// for the helper endpoint and no endpoint in its environment,
			// so the sandboxed child could not reach the helper either.
			//
			// ACT-CLINEMM-BACKGROUND-EXEC-EPERM-QUALIFICATION01-CORRECTION01
			// — NETWORK-DENY GATE (load-bearing):
			//
			// The `$HOME` fallback makes the endpoint resolve in EVERY
			// environment, not only where the env var was exported. That
			// turned the host-helper authority into an UNCONDITIONAL
			// grant, which contradicted the capability's own network
			// decision: a `network: "deny"` capability emitted
			// `(allow network-outbound (remote unix-socket ...))`,
			// granting exactly the outbound network the capability
			// denied. It also broke the pre-existing deny contract
			// asserted by `seatbelt-ssh-agent-authority.test.ts`
			// ("deny mode: profile contains NO AF_UNIX socket rules").
			//
			// The correct gate is the capability's network mode, mirroring
			// the ssh-agent's capability-driven gating
			// (`sshAuthenticationAuthority.mode === "agent"`). When the
			// capability denies network, the child cannot reach the
			// helper ANYWAY, so emitting the rule grants authority that
			// can never be exercised while weakening the profile's deny
			// semantics. The helper fallback in that mode is reached from
			// the EXTENSION HOST (not the sandboxed child), so the
			// EPERM repair is unaffected by this gate: the extension
			// host's `resolveLiveHelperOwnedPgidProvider()` resolves the
			// endpoint independently of this sandbox profile.
			if (cap.network !== "deny") {
				const hostHelperRaw = resolveHostHelperSocketPath();
				if (typeof hostHelperRaw === "string" && hostHelperRaw.length > 0) {
					let hhCanonical: string;
					try {
						hhCanonical = canonicalizeSandboxRoot(hostHelperRaw);
					} catch (cause) {
						throw new SandboxError(
							`Seatbelt: failed to canonicalize CLINEMM_HOST_HELPER_SOCKET=${JSON.stringify(hostHelperRaw)}`,
							{
								backendId: SEATBELT_BACKEND_ID,
								reason: "canonicalization-failed",
								cause,
							},
						);
					}
					let hhSt;
					try {
						hhSt = lstatSync(hhCanonical);
					} catch (cause) {
						throw new SandboxError(
							`Seatbelt: CLINEMM_HOST_HELPER_SOCKET=${JSON.stringify(hhCanonical)} not accessible for type check`,
							{
								backendId: SEATBELT_BACKEND_ID,
								reason: "canonicalization-failed",
								cause,
							},
						);
					}
					const hhIsSocket = (hhSt.mode & 0o170000) === 0o140000;
					if (!hhIsSocket) {
						throw new SandboxError(
							`Seatbelt: CLINEMM_HOST_HELPER_SOCKET=${JSON.stringify(hhCanonical)} is not an AF_UNIX socket (mode=${hhSt.mode.toString(8)}); host-helper authority requires a real Unix-domain socket`,
							{
								backendId: SEATBELT_BACKEND_ID,
								reason: "canonicalization-failed",
							},
						);
					}
					hostHelperCanonicalSocketPath = hhCanonical;
					// Reintroduce CLINEMM_HOST_HELPER_SOCKET via the existing
					// allow-list path so the child inherits the endpoint.
					if (
						cap.environment.mode === "sanitized" &&
						!cap.environment.allow.includes("CLINEMM_HOST_HELPER_SOCKET")
					) {
						effectiveEnvironmentCapability = {
							mode: "sanitized",
							allow: [...cap.environment.allow, "CLINEMM_HOST_HELPER_SOCKET"],
						};
					}
				}
			}

			// ACT-CLINEMM-SEATBELT-NETWORK-LIVE-DOWNSTREAM-RECON01:
			// Diagnostic observer seam 1/3 — onPrepareInput.
			// Fired AFTER all canonicalization is complete (so the
			// observer sees canonicalized paths) and BEFORE profile
			// generation. Best-effort; observer exceptions do not affect
			// command semantics.
			safeInvokeObserver(diagnosticObserver?.onPrepareInput, {
				capability: {
					...cap,
					readonlyRoots,
					writableRoots,
					tempRoot,
					createOnlyRoots,
					cwd,
					denyReadSubpaths,
					environment: effectiveEnvironmentCapability,
				},
				command: cmd,
			});

			// ACT-CLINEMM-TDI-01: the HOST-OWNED TOOLCHAIN DEPENDENCY BINDING.
			//
			// The host may deliver a resolved toolchain projection: the list of
			// canonical directories the child's bare-name and descendant lookups
			// must resolve through. It is a LOOKUP projection only — no
			// filesystem, network, socket or execution authority is granted by
			// it, and the profile generated below is unchanged.
			//
			// Fail-closed validation: every entry MUST be absolute, canonical
			// (realpath-resolved) and NOT world-writable, so an agent-writable
			// directory can never be presented as a trusted toolchain. A
			// malformed projection refuses the whole prepare; it never silently
			// degrades to the ambient parent PATH.
			let toolchainPathProjection: readonly string[] | undefined;
			if (cap.toolchainPathProjection !== undefined) {
				const validated: string[] = [];
				for (const entry of cap.toolchainPathProjection) {
					if (typeof entry !== "string" || !entry.startsWith("/")) {
						throw new SandboxError(
							`Seatbelt: toolchainPathProjection entry is not an absolute path`,
							{
								backendId: SEATBELT_BACKEND_ID,
								reason: "toolchain-projection-invalid",
							},
						);
					}
					let canonical: string;
					try {
						canonical = canonicalizeSandboxRoot(entry);
					} catch (cause) {
						throw new SandboxError(
							`Seatbelt: toolchainPathProjection entry failed to canonicalize`,
							{
								backendId: SEATBELT_BACKEND_ID,
								reason: "toolchain-projection-invalid",
								cause,
							},
						);
					}
					// The entry is used in its CANONICAL form: on darwin `/tmp` is a
					// symlink to `/private/tmp`, so requiring `entry === canonical`
					// would reject an otherwise-admitted host directory. The
					// canonical value is what the child's lookup path carries, and
					// the safety checks below apply to that canonical target.
					let stats: ReturnType<typeof statSync>;
					try {
						stats = statSync(canonical);
					} catch (cause) {
						throw new SandboxError(
							`Seatbelt: toolchainPathProjection entry is not readable`,
							{
								backendId: SEATBELT_BACKEND_ID,
								reason: "toolchain-projection-invalid",
								cause,
							},
						);
					}
					if (!stats.isDirectory()) {
						throw new SandboxError(
							`Seatbelt: toolchainPathProjection entry is not a directory`,
							{
								backendId: SEATBELT_BACKEND_ID,
								reason: "toolchain-projection-invalid",
							},
						);
					}
					// An agent-writable (world-writable) directory must never
					// host a "trusted" tool: a different user could shadow it.
					if ((stats.mode & 0o002) !== 0) {
						throw new SandboxError(
							`Seatbelt: toolchainPathProjection entry is world-writable`,
							{
								backendId: SEATBELT_BACKEND_ID,
								reason: "toolchain-projection-invalid",
							},
						);
					}
					validated.push(canonical);
				}
				toolchainPathProjection = Object.freeze(validated);
			}

			try {
				// 2) Generate the SBPL profile.
				//
				// ACT-CLINEMM-BACKGROUND-EXEC-SAME-SANDBOX-SIGNAL-REPAIR01:
				// the signal rule is now the PERMANENT production rule
				// `(allow signal (target same-sandbox))`; the former
				// DEFAULT_OFF one-shot authorization slot has been removed.
				const profile = generateSeatbeltProfile(
					{
						...cap,
						readonlyRoots,
						writableRoots,
						tempRoot,
						createOnlyRoots,
						cwd,
					},
					{
						denyReadSubpaths,
						sshAgentCanonicalSocketPath,
						hostHelperCanonicalSocketPath,
					},
				);

				// 3) Allocate a sandbox-private temp dir for the profile
				//    file. Distinct from `tempRoot`.
				try {
					profileDir = mkdtempSync(join(tmpdir(), PROFILE_TEMP_DIR_PREFIX));
				} catch (cause) {
					throw new SandboxError(
						"Seatbelt: failed to create profile temp dir",
						{
							backendId: SEATBELT_BACKEND_ID,
							reason: "profile-write-failed",
							cause,
						},
					);
				}
				profilePath = join(
					profileDir,
					`profile-${randomBytes(6).toString("hex")}.sb`,
				);

				try {
					writeFileSync(profilePath, profile, { mode: 0o600 });
				} catch (cause) {
					throw new SandboxError(
						`Seatbelt: failed to write profile to ${profilePath}`,
						{
							backendId: SEATBELT_BACKEND_ID,
							reason: "profile-write-failed",
							cause,
						},
					);
				}

				// ACT-CLINEMM-SEATBELT-NETWORK-LIVE-DOWNSTREAM-RECON01:
				// Diagnostic observer seam 2/3 — onProfileWritten.
				// Fired AFTER the profile is on disk; the SHA-256 is
				// computed on the bytes we just wrote. The observer
				// receives profilePath so it can re-read the file
				// independently if needed. Best-effort; failures here
				// do not affect the prepared invocation.
				safeInvokeObserver(diagnosticObserver?.onProfileWritten, {
					profilePath: profilePath!,
					...computeProfileFingerprint(profilePath!, profile),
				});

				// 4) Materialize the environment.
				//
				// ACT-CLINEMM-BACKGROUND-EXEC-EPERM-LIVE-QUALIFICATION01: the
				// allow-list grant in `materializeEnvironment` only carries a
				// variable that is ALSO present in `parentEnv`. The extension
				// host's own environment does not carry
				// `CLINEMM_HOST_HELPER_SOCKET` (the GUI launchd domain does
				// not export it), so the sandboxed child would receive the
				// allow-list NAME without the endpoint VALUE and could not
				// connect to the helper. Seed the resolved endpoint into the
				// parent-env view so the child inherits the VALUE.
				const parentEnvForChild: NodeJS.ProcessEnv =
					hostHelperCanonicalSocketPath === undefined
						? process.env
						: {
								...process.env,
								[HOST_HELPER_SOCKET_ENV_VAR]: hostHelperCanonicalSocketPath,
							};
				materialized = materializeEnvironment(effectiveEnvironmentCapability, {
					parentEnv: parentEnvForChild,
					// Synthetic TMPDIR is only set when the capability
					// provides a tempRoot. Synthetic HOME is intentionally
					// omitted in Wave-1 — see recon final-assessment.md
					// ("this changes behavior; dogfood separately").
					syntheticTempDir: tempRoot,
					// ACT-CLINEMM-TDI-01: the host-owned toolchain dependency
					// binding. When the host resolved a toolchain for this
					// effective context, the child's lookup path is THAT
					// projection and NOT this process's own parent-env PATH.
					...(toolchainPathProjection !== undefined ? { toolchainPathProjection } : {}),
				});
			} catch (cause) {
				// CORRECTION01: pre-existing profile-dir cleanup, plus
				// the new synthesized-temp-root cleanup. Both are
				// best-effort and MUST NOT alter the original cause
				// being propagated to the caller.
				if (profileDir) {
					bestEffortRm(profileDir);
				}
				if (synthesizedTempRoot) {
					bestEffortRm(synthesizedTempRoot);
				}
				throw cause;
			}

			// 5) Build the prepared invocation: sandbox-exec -f
			//    <profile> <original-executable> <original-args...>.
			const prepared: SandboxPreparedInvocation = {
				executable: SANDBOX_EXEC_PATH,
				args: ["-f", profilePath, cmd.executable, ...cmd.args],
				cwd,
				env: materialized,
				input: cmd.input,
				backendId: SEATBELT_BACKEND_ID,
				// CORRECTION01-P1: envSemantics is the typed metadata
				// the executor reads to decide whether to spread
				// process.env underneath env ("overlay") or to use env
				// AS-IS ("complete"). The capability's mode determines
				// the value; see environment.ts getEnvironmentSemantics
				// and types.ts EnvironmentSemantics.
				envSemantics: getEnvironmentSemantics(cap.environment),
				cleanup: async () => {
					bestEffortRm(profileDir);
					// ACT-CLINEMM-COMMAND-SANDBOX-TEMP-CAPABILITY01:
					// best-effort remove the per-invocation synthesized
					// temp root if we created one. A caller-supplied
					// tempRoot is the caller's responsibility and is
					// NOT touched here (we only canonicalized the
					// caller-supplied path; we never allocated it).
					if (synthesizedTempRoot) {
						bestEffortRm(synthesizedTempRoot);
					}
				},
			};

			// ACT-CLINEMM-SEATBELT-NETWORK-LIVE-DOWNSTREAM-RECON01:
			// Diagnostic observer seam 3/3 — onInvocationPrepared.
			// Fired BEFORE return. The prepared invocation includes
			// the exact profilePath the executor will pass to
			// sandbox-exec via args[1] (= "-f" + profilePath).
			safeInvokeObserver(diagnosticObserver?.onInvocationPrepared, {
				prepared,
			});

			return prepared;
		},
	},
);
