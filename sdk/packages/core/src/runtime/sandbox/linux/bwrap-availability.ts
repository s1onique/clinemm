/**
 * Linux Bubblewrap (`bwrap`) launch-readiness probe.
 *
 * ACT-CLINEMM-AA-04-03-LINUX-BUBBLEWRAP-CONTAINMENT-BACKEND-01.
 *
 * Bubblewrap's own upstream security policy states that it provides
 * isolation-BUILDING PRIMITIVES and is not a complete security policy
 * (https://github.com/containers/bubblewrap/security/policy). The
 * presence of the executable, or its version string, therefore does NOT
 * establish effective enforcement — and this module never claims it does.
 *
 * What this probe DOES establish is a DISCRIMINATED launch-readiness
 * verdict. A boolean would collapse four materially different situations
 * that the caller must report truthfully:
 *
 *   - `unavailable`  — wrong platform, or the trusted binary is absent.
 *   - `incompatible` — the binary exists but cannot report its version
 *                      (wrong architecture, broken package, wrapper).
 *   - `rejected`     — the binary is present and answers, but the KERNEL
 *                      refused to create the sandbox (e.g. unprivileged
 *                      user namespaces disabled, LSM/seccomp refusal).
 *   - `ready`        — the binary answered `--version` AND a minimal
 *                      PRODUCTION-SHAPED contained launch exited 0.
 *
 * `ready` means "a contained launch is possible on this host right now".
 * It is NOT a claim that any particular policy is enforced: the policy is
 * the trusted projection in `bwrap-policy.ts`, and whether an actual
 * operation is confined is an OS-level fact that must be MEASURED on an
 * authorized Linux test environment.
 */

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

/**
 * Trusted absolute path to the Bubblewrap binary.
 *
 * Hardcoded on purpose (mirroring `SANDBOX_EXEC_PATH` for Seatbelt): a
 * stable probe target that does not depend on the caller's PATH, and a
 * path the command text cannot influence.
 */
export const BWRAP_PATH = "/usr/bin/bwrap";

/**
 * Wall-clock budget for one probe. Generous enough for slow CI runners,
 * tight enough that a wedged kernel cannot stall admission.
 */
const PROBE_TIMEOUT_MS = 5_000;

/**
 * Minimal production-shaped probe argv.
 *
 * This is deliberately the SAME SHAPE the backend emits — a read-only
 * root bind plus the namespace, lifetime and capability flags — so a
 * successful probe proves the kernel accepts the containment primitives
 * the backend actually uses, rather than an unrelated `--version`
 * round-trip.
 */
const MINIMAL_PROBE_ARGS: readonly string[] = Object.freeze([
	"--ro-bind",
	"/",
	"/",
	"--unshare-user",
	"--unshare-pid",
	"--unshare-ipc",
	"--unshare-uts",
	"--unshare-net",
	"--die-with-parent",
	"--cap-drop",
	"ALL",
	"--",
	"/bin/true",
]);

/**
 * The three unready outcomes, kept distinct so diagnostics stay truthful.
 */
export type BubblewrapUnreadyKind = "unavailable" | "incompatible" | "rejected";

/**
 * The discriminated readiness verdict.
 */
export type BubblewrapReadiness =
	| {
			readonly kind: "ready";
			readonly binaryPath: string;
			readonly version: string;
	  }
	| {
			readonly kind: BubblewrapUnreadyKind;
			readonly reason: string;
	  };

/**
 * Cached verdict so the probe runs at most once per process. The host's
 * kernel capability does not change at runtime.
 */
let cachedReadiness: BubblewrapReadiness | undefined;

/**
 * Reset the cached readiness verdict. Test-only.
 */
export function _resetBubblewrapReadinessCache(): void {
	cachedReadiness = undefined;
}

/**
 * Probe Bubblewrap launch readiness on this host.
 *
 * `options.platform` exists so tests can exercise the platform gate
 * without mutating the process-wide `process.platform` descriptor (a
 * mutable global). Production callers omit it.
 */
export function probeBubblewrapReadiness(options?: {
	readonly platform?: NodeJS.Platform;
}): BubblewrapReadiness {
	if (cachedReadiness !== undefined) {
		return cachedReadiness;
	}

	const platform = options?.platform ?? process.platform;
	if (platform !== "linux") {
		cachedReadiness = {
			kind: "unavailable",
			reason: `platform '${platform}' is not linux; the Bubblewrap backend is linux-only`,
		};
		return cachedReadiness;
	}

	if (!existsSync(BWRAP_PATH)) {
		cachedReadiness = {
			kind: "unavailable",
			reason: `trusted Bubblewrap binary not present at ${BWRAP_PATH}`,
		};
		return cachedReadiness;
	}

	// Step 1 — the binary must answer at all. A present-but-broken binary
	// is `incompatible`, not `unavailable`.
	let version: string;
	try {
		const versionRun = spawnSync(BWRAP_PATH, ["--version"], {
			encoding: "utf8",
			timeout: PROBE_TIMEOUT_MS,
			// A probe child gets no inherited environment; it needs nothing
			// but to print its version.
			env: { PATH: "/usr/bin:/bin" },
		});
		if (versionRun.error || versionRun.status !== 0) {
			const detail = versionRun.error
				? String(versionRun.error.message ?? versionRun.error)
				: `exit=${versionRun.status} stderr=${(versionRun.stderr ?? "").trim().slice(0, 200)}`;
			cachedReadiness = {
				kind: "incompatible",
				reason: `${BWRAP_PATH} --version failed (${detail})`,
			};
			return cachedReadiness;
		}
		version = (versionRun.stdout ?? "").trim();
	} catch (cause) {
		cachedReadiness = {
			kind: "incompatible",
			reason: `${BWRAP_PATH} --version threw: ${cause instanceof Error ? cause.message : String(cause)}`,
		};
		return cachedReadiness;
	}

	// Step 2 — an ACTUAL contained launch must succeed. This is the
	// load-bearing readiness signal: it proves the kernel permits the
	// namespace + mount construction the backend depends on.
	try {
		const probeRun = spawnSync(BWRAP_PATH, [...MINIMAL_PROBE_ARGS], {
			encoding: "utf8",
			timeout: PROBE_TIMEOUT_MS,
			env: { PATH: "/usr/bin:/bin" },
		});
		if (probeRun.error) {
			cachedReadiness = {
				kind: "rejected",
				reason: `minimal contained launch could not run: ${String(probeRun.error.message ?? probeRun.error)}`,
			};
			return cachedReadiness;
		}
		if (probeRun.status !== 0 || probeRun.signal !== null) {
			const stderr = (probeRun.stderr ?? "").trim().slice(0, 300);
			cachedReadiness = {
				kind: "rejected",
				reason: `kernel refused the minimal contained launch (exit=${probeRun.status} signal=${probeRun.signal ?? "none"} stderr=${stderr})`,
			};
			return cachedReadiness;
		}
	} catch (cause) {
		cachedReadiness = {
			kind: "rejected",
			reason: `minimal contained launch threw: ${cause instanceof Error ? cause.message : String(cause)}`,
		};
		return cachedReadiness;
	}

	cachedReadiness = {
		kind: "ready",
		binaryPath: BWRAP_PATH,
		version: version.length > 0 ? version : "unknown",
	};
	return cachedReadiness;
}
