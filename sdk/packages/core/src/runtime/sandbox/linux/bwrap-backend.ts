/**
 * BubblewrapSandboxBackendExperimental — the experimental Linux
 * Bubblewrap (`bwrap`) containment backend.
 *
 * ACT-CLINEMM-AA-04-03-LINUX-BUBBLEWRAP-CONTAINMENT-BACKEND-01.
 *
 * This is the Linux counterpart of `SeatbeltSandboxBackendExperimental`
 * and it lives behind the SAME `SandboxBackend` abstraction: callers keep
 * consuming only a `SandboxPreparedInvocation`. No Bubblewrap concept
 * leaks into the executor.
 *
 * Behavior summary:
 *
 *  - `id` is `"bubblewrap-experimental"`.
 *  - `isAvailable()` is `true` only when the host is linux AND the
 *    discriminated readiness probe reports `ready` (a real contained
 *    launch succeeded). Missing binary, incompatible binary and
 *    kernel-rejected launch are all `false` — and the executor treats
 *    that as fail-closed, never as a fallback to uncontained execution.
 *  - `prepare()`:
 *      1. Refuses a non-linux host and any not-established readiness.
 *      2. Refuses capability dimensions this bounded projection cannot
 *         express (`createOnlyRoots`, ssh-agent authority) rather than
 *         approximating them permissively.
 *      3. Canonicalizes every path-bearing field (fail-closed).
 *      4. Projects the authorized capability to Bubblewrap options via
 *         `buildBubblewrapPolicyArgs` (ONE trusted projection).
 *      5. Materializes the sanitized environment.
 *      6. Returns a `SandboxPreparedInvocation` whose `executable` is the
 *         trusted `bwrap` path and whose `args` are the projected options
 *         followed by `-- <original-executable> <original-args...>`.
 *      7. Returns a `cleanup` hook that best-effort removes anything this
 *         `prepare()` call allocated. Cleanup failures NEVER alter a
 *         command's exit classification.
 *
 * On any failure a `SandboxError` is thrown. The executor treats thrown
 * errors as fail-closed — a failed preparation is not an admitted
 * contained execution.
 *
 * HONEST LIMIT: this backend's readiness and policy projection can be
 * qualified on any host, but whether the KERNEL actually confines an
 * operation is a Linux OS-level fact that must be measured on an
 * authorized Linux test environment. Constructing an argv is not an
 * enforcement claim.
 */

import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { canonicalizeSandboxRoot } from "../canonical-paths";
import { getEnvironmentSemantics, materializeEnvironment } from "../environment";
import type {
	CommandCapability,
	CommandInvocation,
	SandboxBackend,
	SandboxPreparedInvocation,
} from "../types";
import { SandboxError } from "../types";
import { BWRAP_PATH, probeBubblewrapReadiness, type BubblewrapReadiness } from "./bwrap-availability";
import { buildBubblewrapPolicyArgs } from "./bwrap-policy";

/** Stable identifier surfaced in logs and in `prepared.backendId`. */
export const BUBBLEWRAP_BACKEND_ID = "bubblewrap-experimental" as const;

/**
 * Subdirectory prefix for the per-invocation private scratch dir that
 * holds the deny-read mask file. It is NOT granted to the child — only
 * the mask file is bind-mounted, and only onto denied paths.
 */
const MASK_TEMP_DIR_PREFIX = "clinemm-bwrap-mask-";

/**
 * Subdirectory prefix for the synthesized per-invocation writable temp
 * root (the capability's `tempRoot` when the caller omitted one).
 */
const SYNTHESIZED_TEMP_DIR_PREFIX = "clinemm-sandbox-temp-";

/**
 * Dependency-injection seam for tests. Production uses the exported
 * singleton below with the real platform, the trusted binary path and
 * the real readiness probe. No mutable module global is required to test
 * the platform gate or an unready substrate.
 */
export interface BubblewrapBackendDependencies {
	readonly platform: NodeJS.Platform;
	readonly binaryPath: string;
	readonly probeReadiness: (platform: NodeJS.Platform) => BubblewrapReadiness;
}

/** Best-effort recursive removal. Cleanup failures are swallowed. */
function bestEffortRm(path: string): void {
	try {
		rmSync(path, { recursive: true, force: true });
	} catch {
		// Swallow: cleanup MUST NOT alter the command's exit classification.
	}
}

/**
 * Canonicalize one capability path, converting any failure into a
 * fail-closed `SandboxError` that names the field. Mirrors the Seatbelt
 * backend's canonicalization discipline.
 */
function canonicalizeField(value: string, field: string): string {
	try {
		return canonicalizeSandboxRoot(value);
	} catch (cause) {
		throw new SandboxError(`Bubblewrap: failed to canonicalize ${field}=${JSON.stringify(value)}`, {
			backendId: BUBBLEWRAP_BACKEND_ID,
			reason: "canonicalization-failed",
			cause,
		});
	}
}

/**
 * Create a Bubblewrap backend bound to an explicit dependency set.
 *
 * The factory exists so tests can exercise the platform gate and the
 * unready / rejected substrate paths with an injected platform and
 * probe — without mutating any module global or `process.platform`.
 */
export function createBubblewrapSandboxBackend(
	deps: BubblewrapBackendDependencies,
): SandboxBackend {
	return Object.freeze({
		id: BUBBLEWRAP_BACKEND_ID,

		async isAvailable(): Promise<boolean> {
			if (deps.platform !== "linux") {
				return false;
			}
			return deps.probeReadiness(deps.platform).kind === "ready";
		},

		async prepare(input: {
			readonly capability: CommandCapability;
			readonly command: CommandInvocation;
		}): Promise<SandboxPreparedInvocation> {
			const cmd = input.command;
			const cap = input.capability;

			// 0) Platform + trusted-dependency readiness. Every unready
			//    outcome is a refusal — never a silent passthrough to an
			//    uncontained launch.
			if (deps.platform !== "linux") {
				throw new SandboxError(
					`Bubblewrap: unsupported platform '${deps.platform}'; the Linux containment backend is linux-only`,
					{ backendId: BUBBLEWRAP_BACKEND_ID, reason: "backend-unavailable" },
				);
			}
			const readiness = deps.probeReadiness(deps.platform);
			if (readiness.kind !== "ready") {
				throw new SandboxError(
					`Bubblewrap: containment substrate not established (${readiness.kind}): ${readiness.reason}`,
					{ backendId: BUBBLEWRAP_BACKEND_ID, reason: "backend-unavailable" },
				);
			}

			// 1) Capability dimensions with NO faithful Bubblewrap
			//    projection are refused, never approximated permissively.
			if ((cap.createOnlyRoots ?? []).length > 0) {
				throw new SandboxError(
					"Bubblewrap: capability requires createOnlyRoots, which this bounded projection cannot express (refusing rather than granting a writable root)",
					{ backendId: BUBBLEWRAP_BACKEND_ID, reason: "profile-generation-failed" },
				);
			}
			if (cap.sshAuthenticationAuthority?.mode === "agent") {
				throw new SandboxError(
					"Bubblewrap: capability requests sshAuthenticationAuthority='agent', which this bounded projection cannot express",
					{ backendId: BUBBLEWRAP_BACKEND_ID, reason: "profile-generation-failed" },
				);
			}

			// 2) Canonicalize every path-bearing field (fail-closed).
			const cwd = canonicalizeField(cap.cwd ?? cmd.cwd, "cwd");
			const readonlyRoots = cap.readonlyRoots.map((p) => canonicalizeField(p, "readonlyRoot"));
			const writableRoots = cap.writableRoots.map((p) => canonicalizeField(p, "writableRoot"));

			// Classify each deny-read subpath so the projection can mask it
			// with the faithful primitive (tmpfs for directories, an empty
			// read-only file for files).
			const denyReadDirectories: string[] = [];
			const denyReadFiles: string[] = [];
			for (const raw of cap.denyReadSubpaths ?? []) {
				const canonical = canonicalizeField(raw, "denyReadSubpath");
				let isDirectory: boolean;
				try {
					isDirectory = statSync(canonical).isDirectory();
				} catch (cause) {
					throw new SandboxError(
						`Bubblewrap: denyReadSubpath=${JSON.stringify(canonical)} could not be classified`,
						{
							backendId: BUBBLEWRAP_BACKEND_ID,
							reason: "canonicalization-failed",
							cause,
						},
					);
				}
				if (isDirectory) {
					denyReadDirectories.push(canonical);
				} else {
					denyReadFiles.push(canonical);
				}
			}

			// 3) Temp root: honor a caller-supplied canonical tempRoot, or
			//    synthesize a per-invocation private one (types.ts contract).
			let tempRoot: string | undefined;
			let synthesizedTempRoot: string | undefined;
			if (cap.tempRoot) {
				tempRoot = canonicalizeField(cap.tempRoot, "tempRoot");
			} else {
				try {
					synthesizedTempRoot = mkdtempSync(join(tmpdir(), SYNTHESIZED_TEMP_DIR_PREFIX));
				} catch (cause) {
					throw new SandboxError("Bubblewrap: failed to synthesize per-invocation temp root", {
						backendId: BUBBLEWRAP_BACKEND_ID,
						reason: "profile-write-failed",
						cause,
					});
				}
				try {
					tempRoot = canonicalizeSandboxRoot(synthesizedTempRoot);
				} catch (cause) {
					bestEffortRm(synthesizedTempRoot);
					throw new SandboxError("Bubblewrap: failed to canonicalize synthesized temp root", {
						backendId: BUBBLEWRAP_BACKEND_ID,
						reason: "canonicalization-failed",
						cause,
					});
				}
			}

			// 4) Deny-read mask source (only when a file-shaped denial exists).
			let maskDir: string | undefined;
			let denyReadFileMaskSource: string | undefined;
			if (denyReadFiles.length > 0) {
				try {
					maskDir = mkdtempSync(join(tmpdir(), MASK_TEMP_DIR_PREFIX));
					denyReadFileMaskSource = join(maskDir, `mask-${randomBytes(6).toString("hex")}`);
					writeFileSync(denyReadFileMaskSource, "", { mode: 0o600 });
				} catch (cause) {
					if (maskDir) bestEffortRm(maskDir);
					if (synthesizedTempRoot) bestEffortRm(synthesizedTempRoot);
					throw new SandboxError("Bubblewrap: failed to create deny-read mask file", {
						backendId: BUBBLEWRAP_BACKEND_ID,
						reason: "profile-write-failed",
						cause,
					});
				}
			}

			// 5) Project the authorized capability to Bubblewrap options and
			//    materialize the environment. Any failure cleans up what
			//    this prepare() allocated before propagating.
			let projection: ReturnType<typeof buildBubblewrapPolicyArgs>;
			let materialized: ReturnType<typeof materializeEnvironment>;
			try {
				materialized = materializeEnvironment(cap.environment, {
					parentEnv: process.env,
					syntheticTempDir: tempRoot,
				});
				const environmentEntries: Array<readonly [string, string]> = Object.entries(
					materialized,
				).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
				projection = buildBubblewrapPolicyArgs({
					writableRoots,
					readonlyRoots,
					denyReadDirectories,
					denyReadFiles,
					denyReadFileMaskSource,
					tempRoot,
					cwd,
					network: cap.network,
					environmentMode: cap.environment.mode,
					environmentEntries,
				});
			} catch (cause) {
				if (maskDir) bestEffortRm(maskDir);
				if (synthesizedTempRoot) bestEffortRm(synthesizedTempRoot);
				throw cause;
			}

			// 6) Build the prepared invocation: the trusted bwrap binary,
			//    the projected options, then the separator and the ORIGINAL
			//    executable/args (never re-parsed, never re-quoted).
			return {
				executable: deps.binaryPath,
				args: [...projection.args, "--", cmd.executable, ...cmd.args],
				cwd,
				env: materialized,
				input: cmd.input,
				backendId: BUBBLEWRAP_BACKEND_ID,
				envSemantics: getEnvironmentSemantics(cap.environment),
				cleanup: async () => {
					if (maskDir) bestEffortRm(maskDir);
					if (synthesizedTempRoot) bestEffortRm(synthesizedTempRoot);
				},
			};
		},
	});
}

/**
 * The production singleton. Uses the real platform, the trusted binary
 * path and the real readiness probe.
 */
export const BubblewrapSandboxBackendExperimental: SandboxBackend = createBubblewrapSandboxBackend({
	platform: process.platform,
	binaryPath: BWRAP_PATH,
	probeReadiness: (platform) => probeBubblewrapReadiness({ platform }),
});

// Re-export the probe surface so the ClineMM policy seam and tests can
// inspect readiness without reaching into a module path.
export { probeBubblewrapReadiness, BWRAP_PATH };
export type { BubblewrapReadiness };
