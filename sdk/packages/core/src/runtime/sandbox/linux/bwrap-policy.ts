/**
 * Linux Bubblewrap trusted policy projection.
 *
 * ACT-CLINEMM-AA-04-03-LINUX-BUBBLEWRAP-CONTAINMENT-BACKEND-01.
 *
 * ONE trusted projection from the ALREADY-AUTHORIZED `CommandCapability`
 * to a Bubblewrap argv. It never reads command text, never reads
 * model-provided launcher options, and never widens the scope it was
 * given: every allow/deny decision in the argv is attributable to a field
 * of the capability that the caller already authorized.
 *
 * The projection is a PURE function of CANONICALIZED inputs, so it can be
 * qualified on any host without a Linux kernel. The backend is the only
 * caller; it canonicalizes every path (fail-closed) BEFORE calling in.
 *
 * UNSUPPORTED REQUIREMENTS FAIL CLOSED
 * ------------------------------------
 * Two capability dimensions have no faithful Bubblewrap projection in
 * this bounded surface and are therefore REFUSED, never approximated:
 *
 *   - `createOnlyRoots` ("may create new objects but may not mutate
 *     existing ones"). Bubblewrap bind mounts are read-write or
 *     read-only; neither expresses create-only. Emulating it with a
 *     writable root would grant MORE than the capability asked for.
 *   - `sshAuthenticationAuthority.mode === "agent"`. The Seatbelt profile
 *     carries a path-literal AF_UNIX connect rule; this bounded
 *     projection has no equivalent per-socket rule.
 *
 * Both refusals are enforced by the backend before projection; the
 * projection itself is total.
 *
 * COVERAGE LIMITS (explicit uncovered dimensions — NOT equivalence claims)
 * ------------------------------------------------------------------------
 *   - `network: "deny"`   → `--unshare-net` (no network namespace).
 *   - `network: "allow"`  → no network flag: the child shares the host
 *                            network namespace. This is the SAME meaning
 *                            the capability contract gives `"allow"`
 *                            (Seatbelt: no network rule imposed).
 *   - `environment.mode`  → `inherit` emits no `--clearenv`, preserving the
 *                            executor's overlay semantics; `sanitized` emits
 *                            `--clearenv` plus one `--setenv` per
 *                            materialized variable.
 *   - Reads are broadly allowed by `--ro-bind / /` and narrowed by the
 *     deny-read masks, mirroring the Seatbelt profile shape.
 */

import type { EnvironmentCapability, SandboxNetwork } from "../types";
import { SandboxError } from "../types";

/** Backend identity used in projection errors. */
const BWRAP_PROJECTION_BACKEND_ID = "bubblewrap-experimental";

/**
 * The canonicalized, already-authorized policy input.
 *
 * Every path here MUST be realpath-resolved by the caller; the projection
 * does not re-canonicalize (it does no I/O by design).
 */
export interface BubblewrapPolicyInput {
	/** Roots the command may READ and WRITE. */
	readonly writableRoots: readonly string[];
	/** Roots the command may READ only. */
	readonly readonlyRoots: readonly string[];
	/** Subpaths masked with an empty tmpfs (directory-shaped denials). */
	readonly denyReadDirectories: readonly string[];
	/** Subpaths masked with a read-only empty file (file-shaped denials). */
	readonly denyReadFiles: readonly string[];
	/**
	 * Host path of the empty mask file used for `denyReadFiles`. Required
	 * iff `denyReadFiles` is non-empty.
	 */
	readonly denyReadFileMaskSource?: string;
	/** The capability-private temp root (caller-supplied or synthesized). */
	readonly tempRoot?: string;
	/** Canonical working directory inside the sandbox. */
	readonly cwd: string;
	/** Network posture; `"deny"` unshares the network namespace. */
	readonly network: SandboxNetwork;
	/** Environment materialization mode. */
	readonly environmentMode: EnvironmentCapability["mode"];
	/** The materialized environment entries (sorted by the caller). */
	readonly environmentEntries: readonly (readonly [string, string])[];
}

/**
 * The projection result: the Bubblewrap option argv (WITHOUT the trailing
 * `-- <executable> <args...>`) plus the observable network decision.
 */
export interface BubblewrapPolicyProjection {
	readonly args: readonly string[];
	readonly unsharedNetwork: boolean;
}

/**
 * Project the authorized capability to Bubblewrap options.
 */
export function buildBubblewrapPolicyArgs(input: BubblewrapPolicyInput): BubblewrapPolicyProjection {
	const args: string[] = [];

	// 1) Broad read-only root bind. Mirrors the capability contract's
	//    "reads are broadly allowed, then narrowed" shape. Every later
	//    mount is applied after it, so later mounts win.
	args.push("--ro-bind", "/", "/");

	// 2) Namespace + lifetime containment for the child tree.
	args.push("--unshare-user", "--unshare-pid", "--unshare-ipc", "--unshare-uts");
	args.push("--die-with-parent");
	args.push("--new-session");
	args.push("--cap-drop", "ALL");

	const unsharedNetwork = input.network === "deny";
	if (unsharedNetwork) {
		args.push("--unshare-net");
	}

	// 3) Fresh /proc for the new PID namespace and a minimal /dev, so the
	//    child cannot observe host processes or host devices.
	args.push("--proc", "/proc");
	args.push("--dev", "/dev");

	// 4) Deny-read masks come AFTER the root bind (last mount wins).
	for (const dir of input.denyReadDirectories) {
		args.push("--tmpfs", dir);
	}
	if (input.denyReadFiles.length > 0) {
		if (!input.denyReadFileMaskSource) {
			throw new SandboxError(
				"Bubblewrap projection: denyReadFiles requires a denyReadFileMaskSource",
				{ backendId: BWRAP_PROJECTION_BACKEND_ID, reason: "profile-generation-failed" },
			);
		}
		for (const file of input.denyReadFiles) {
			args.push("--ro-bind", input.denyReadFileMaskSource, file);
		}
	}

	// 5) Explicit read/write distinctions from the capability.
	for (const root of input.readonlyRoots) {
		args.push("--ro-bind", root, root);
	}
	for (const root of input.writableRoots) {
		args.push("--bind", root, root);
	}
	if (input.tempRoot) {
		args.push("--bind", input.tempRoot, input.tempRoot);
	}

	// 6) Environment. Under sanitized mode the child env is COMPLETE, so
	//    the projection clears the inherited environment and re-adds
	//    exactly the materialized entries.
	if (input.environmentMode === "sanitized") {
		args.push("--clearenv");
		for (const [key, value] of input.environmentEntries) {
			args.push("--setenv", key, value);
		}
	}

	// 7) Working directory inside the sandbox.
	args.push("--chdir", input.cwd);

	return { args, unsharedNetwork };
}
