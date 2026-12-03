/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01 — W0 reproduction probe.
 *
 * Reproduces the incumbent cache-denial at the PRODUCTION profile seam
 * (the real `generateSeatbeltProfile` used by the real Seatbelt backend),
 * with a host control that the SAME operation is permitted by ordinary
 * host filesystem permissions.
 *
 * Run with: bun .factory/acts/ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01/evidence/recon-probe.ts
 *
 * This probe is ACT-owned temporary instrumentation and is removed at
 * terminal closure (W7).
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import { generateSeatbeltProfile } from "../../../../sdk/packages/core/src/runtime/sandbox/macos/seatbelt-profile";
import { resolveToolchainCacheRoots } from "../../../../sdk/packages/core/src/runtime/sandbox/toolchain-cache-roots";

const minimalCap = {
	readonlyRoots: [] as string[],
	writableRoots: [] as string[],
	network: "deny" as const,
	environment: { mode: "sanitized" as const, allow: [] as string[] },
};

const profile = generateSeatbeltProfile(minimalCap);

const caches = resolveToolchainCacheRoots();
const writable = caches.roots.filter((r) => r.writable);

const results: Record<string, unknown>[] = [];

for (const root of writable) {
	const allowed = profile.includes(`(subpath "${root.path}")`);
	results.push({
		toolchain: root.toolchain,
		purpose: root.purpose,
		path: root.path,
		source: root.source,
		profileGrantsWrite: allowed,
	});
}

// Host control: the SAME operation is permitted by ordinary host
// permissions (outside any sandbox).
const npmCache = join(homedir(), ".npm");
mkdirSync(npmCache, { recursive: true });
const controlTarget = join(npmCache, ".clinemm-recon-probe");
let control: Record<string, unknown>;
try {
	writeFileSync(controlTarget, "probe");
	control = {
		operation: `write ${controlTarget}`,
		hostPermitted: true,
		error: null,
	};
} catch (err) {
	control = {
		operation: `write ${controlTarget}`,
		hostPermitted: false,
		error: (err as Error).message,
	};
} finally {
	try {
		rmSync(controlTarget, { force: true });
	} catch {
		// best effort
	}
}

const sandboxExecUsable = (() => {
	try {
		execFileSync("/usr/bin/sandbox-exec", ["-p", "(version 1)(allow default)", "/bin/echo", "ok"], {
			stdio: "pipe",
		});
		return true;
	} catch {
		return false;
	}
})();

console.log(
	JSON.stringify(
		{
			profileGrants: results,
			hostControl: control,
			nestedSandboxExecUsable: sandboxExecUsable,
			diagnostics: caches.diagnostics,
		},
		null,
		2,
	),
);
