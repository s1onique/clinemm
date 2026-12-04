/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W1)
 *
 * The ADVERSARIAL cache-authorization witnesses.
 *
 * These replace the ineffective S07 witness of the predecessor ACT (which
 * asserted that a symlinked root resolved to its target — a property that
 * says nothing about whether a retarget could EXPAND authority).
 *
 * Each witness drives the REAL resolver and the REAL profile generator
 * against an ISOLATED CANARY tree under the system temp dir. No real
 * credential file is ever read or written: the protected-descendant
 * witness uses a canary directory literally named `.ssh` inside a
 * throwaway temp tree.
 *
 * The four defects under test:
 *
 *   C1 — Go module EXTRACTION happens outside the download-cache subtree
 *        (`$GOMODCACHE/<module>@<version>`), so authorizing only
 *        `cache/download` denies a previously unextracted dependency.
 *   C2 — the FILESYSTEM ROOT (`/`) is an ancestor of the home directory and
 *        must never be authorizable.
 *   C3 — a cache root that CONTAINS a protected descendant must be
 *        rejected, not granted wholesale.
 *   C4 — a MUTABLE cache symlink must not be able to expand trusted cache
 *        authority between two successive policy constructions.
 */

import { mkdirSync, mkdtempSync, rmSync, symlinkSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
	resolveToolchainCacheRoots,
	resolveWritableToolchainCacheRoots,
} from "../toolchain-cache-roots";
import { generateSeatbeltProfile } from "./seatbelt-profile";
import type { CommandCapability } from "../types";

const minimalCap: CommandCapability = {
	readonlyRoots: [],
	writableRoots: [],
	network: "deny",
	environment: { mode: "sanitized", allow: [] },
};

const fixtures: string[] = [];

function makeCanary(label: string): string {
	const root = mkdtempSync(join(tmpdir(), `clinemm-${label}-`));
	fixtures.push(root);
	return root;
}

afterEach(() => {
	while (fixtures.length > 0) {
		const path = fixtures.pop()!;
		try {
			rmSync(path, { recursive: true, force: true });
		} catch {
			// best effort
		}
	}
});

describe("C1: Go module extraction outside the download-cache subtree", () => {
	it("authorizes the FULL validated GOMODCACHE for write", () => {
		const home = makeCanary("go-home");
		const modCache = join(home, "go", "pkg", "mod");
		mkdirSync(modCache, { recursive: true });
		const { roots } = resolveToolchainCacheRoots({
			env: { GOMODCACHE: modCache },
			home,
			platform: "darwin",
		});
		const moduleCache = roots.find(
			(r) => r.toolchain === "go" && r.purpose === "module-cache",
		);
		// The extracted module tree is INSIDE the granted GOMODCACHE, so
		// extraction of a previously unextracted dependency is permitted.
		expect(moduleCache, "go:module-cache").toBeDefined();
		expect(moduleCache!.path).toBe(modCache);
		expect(moduleCache!.writable).toBe(true);
	});

	it("the rendered profile grants the FULL GOMODCACHE subtree", () => {
		const home = makeCanary("go-home-profile");
		const modCache = join(home, "go", "pkg", "mod");
		mkdirSync(modCache, { recursive: true });
		const previous = process.env.GOMODCACHE;
		process.env.GOMODCACHE = modCache;
		try {
			const profile = generateSeatbeltProfile(minimalCap);
			expect(profile).toContain(`(subpath "${modCache}")`);
		} finally {
			if (previous === undefined) {
				delete process.env.GOMODCACHE
			} else {
				process.env.GOMODCACHE = previous
			}
		}
	});
});

describe("C2: the filesystem root is never authorized", () => {
	it("rejects a host override that resolves to the filesystem root", () => {
		const home = makeCanary("root-home");
		const { roots, diagnostics } = resolveToolchainCacheRoots({
			env: { npm_config_cache: sep },
			home,
			platform: "darwin",
		});
		expect(roots.some((r) => r.toolchain === "npm")).toBe(false);
		expect(
			diagnostics.some((d) => d.reason === "rejected-filesystem-root"),
		).toBe(true);
	});

	it("the rendered profile never grants the filesystem root", () => {
		const previous = process.env.npm_config_cache;
		process.env.npm_config_cache = sep;
		try {
			const profile = generateSeatbeltProfile(minimalCap);
			// Only the WRITE rules matter here — the read-metadata rule
			// legitimately covers `(subpath "/")`.
			const writeRules = profile
				.split("\n")
				.filter((line) => line.includes("(allow file-write"));
			expect(writeRules.join("\n")).not.toContain(`(subpath "${sep}")`);
		} finally {
			if (previous === undefined) {
				delete process.env.npm_config_cache
			} else {
				process.env.npm_config_cache = previous
			}
		}
	});
});

describe("C3: protected-path exclusion is EXPLICIT, not scan-derived", () => {
	it("rejects a root that IS a protected credential location", () => {
		const home = makeCanary("protected-root-home");
		// An ISOLATED CANARY protected location — never a real credential
		// location.
		const cacheRoot = join(home, "vault", ".ssh");
		mkdirSync(cacheRoot, { recursive: true });
		const { roots, diagnostics } = resolveToolchainCacheRoots({
			env: { npm_config_cache: cacheRoot },
			home,
			platform: "darwin",
		});
		expect(roots.some((r) => r.toolchain === "npm")).toBe(false);
		expect(
			diagnostics.some(
				(d) => d.reason === "rejected-protected-credential-location",
			),
		).toBe(true);
	});

	it("REFINED (CORRECTION-01 F1): an incidental protected descendant does NOT decide authorization", () => {
		// The predecessor asserted `rejected-contains-protected-descendant`,
		// produced by a BOUNDED subtree scan. That scan failed open on depth
		// exhaustion, entry-budget exhaustion, inaccessible directories and
		// stale memoization, so it was REMOVED from the authorization decision
		// (not replaced with an unbounded walk). Authorization is now POSITIVE:
		// the root is a trusted host-configured cache root, and the incidental
		// contents of its subtree — including a directory named `.ssh` — are
		// not an authorization input in either direction.
		//
		// The protected-path exclusion that remains is EXPLICIT and static: a
		// root that IS (or traverses) a protected location, the home
		// directory, an ancestor of home, or the filesystem root is refused.
		// Real credential stores are all FIXED home-relative locations, so any
		// root that could CONTAIN one is necessarily home or an ancestor of it
		// and is already refused as `rejected-home-or-home-ancestor` (see
		// seatbelt-toolchain-cache-authority03.test.ts).
		const home = makeCanary("protected-home");
		const withCanary = join(home, "cache-with-canary");
		const withoutCanary = join(home, "cache-without-canary");
		mkdirSync(join(withCanary, ".ssh"), { recursive: true });
		mkdirSync(join(withoutCanary, "_cacache"), { recursive: true });

		const withAuth = resolveToolchainCacheRoots({
			env: { npm_config_cache: withCanary },
			home,
			platform: "darwin",
		});
		const withoutAuth = resolveToolchainCacheRoots({
			env: { npm_config_cache: withoutCanary },
			home,
			platform: "darwin",
		});

		// Both roots are authorized, identically, because authorization does
		// not depend on what the subtree happens to contain.
		expect(withAuth.roots.find((r) => r.toolchain === "npm")?.path).toBe(
			withCanary,
		);
		expect(withoutAuth.roots.find((r) => r.toolchain === "npm")?.path).toBe(
			withoutCanary,
		);
		expect(
			withAuth.diagnostics.some(
				(d) => d.toolchain === "npm" && d.reason.length > 0,
			),
		).toBe(false);
	});

	it("still authorizes a cache root WITHOUT protected descendants", () => {
		const home = makeCanary("clean-home");
		const cacheRoot = join(home, "clean-cache");
		mkdirSync(join(cacheRoot, "_cacache"), { recursive: true });
		const { roots } = resolveToolchainCacheRoots({
			env: { npm_config_cache: cacheRoot },
			home,
			platform: "darwin",
		});
		expect(roots.find((r) => r.toolchain === "npm")?.path).toBe(cacheRoot);
	});
});

describe("C4: a mutable cache symlink cannot expand trusted cache authority", () => {
	it("grants NEITHER the initial nor a retargeted cache symlink target", () => {
		const home = makeCanary("symlink-home");
		const targetA = join(home, "target-a");
		const targetB = join(home, "target-b");
		mkdirSync(targetA, { recursive: true });
		mkdirSync(targetB, { recursive: true });
		const link = join(home, "cache-link");
		symlinkSync(targetA, link);

		const first = resolveWritableToolchainCacheRoots({
			env: { npm_config_cache: link },
			home,
			platform: "darwin",
		});
		// CORRECTED (F1): the INITIAL resolution of a configured symlink
		// does not authorize its canonical destination, because that
		// destination is not independently authorized. There is therefore
		// no first identity for a retarget to preserve.
		expect(first.find((r) => r.toolchain === "npm")).toBeUndefined();
		expect(first.some((r) => r.path === targetA)).toBe(false);

		// The mutable filesystem state changes between two successive
		// policy constructions.
		unlinkSync(link);
		symlinkSync(targetB, link);

		const second = resolveWritableToolchainCacheRoots({
			env: { npm_config_cache: link },
			home,
			platform: "darwin",
		});
		const secondNpm = second.find((r) => r.toolchain === "npm");
		// The retarget must NOT silently re-point the trusted authority at a
		// different subtree.
		expect(secondNpm?.path).not.toBe(targetB);
		expect(secondNpm).toBeUndefined();
		expect(second.some((r) => r.path === targetB)).toBe(false);
	});

	it("the RENDERED profile does not grant the initial or retargeted subtree either", () => {
		const home = makeCanary("symlink-profile-home");
		const targetA = join(home, "target-a");
		const targetB = join(home, "target-b");
		mkdirSync(targetA, { recursive: true });
		mkdirSync(targetB, { recursive: true });
		const link = join(home, "cache-link");
		symlinkSync(targetA, link);

		const previous = process.env.npm_config_cache;
		process.env.npm_config_cache = link;
		try {
			const firstProfile = generateSeatbeltProfile(minimalCap);
			// CORRECTED (F1): the initial policy construction must not
			// grant the resolved target either.
			expect(firstProfile).not.toContain(`(subpath "${targetA}")`);

			unlinkSync(link);
			symlinkSync(targetB, link);

			const secondProfile = generateSeatbeltProfile(minimalCap);
			// The second policy construction must not have expanded the
			// trusted authority to the retargeted subtree.
			expect(secondProfile).not.toContain(`(subpath "${targetB}")`);
			expect(secondProfile).not.toContain(`(subpath "${targetA}")`);
		} finally {
			if (previous === undefined) {
				delete process.env.npm_config_cache
			} else {
				process.env.npm_config_cache = previous
			}
		}
	});
});

describe("conservation: the correction does not widen anything else", () => {
	it("the existing approved roots are still granted", () => {
		const profile = generateSeatbeltProfile(minimalCap);
		const roots = resolveWritableToolchainCacheRoots();
		for (const [toolchain, purpose] of [
			["npm", "cache"],
			["bun", "install-cache"],
			["bun", "runtime-transpiler-cache"],
			["pnpm", "store"],
			["pnpm", "metadata-cache"],
			["yarn", "cache"],
			["corepack", "cache"],
			["go", "build-cache"],
			["go", "module-cache"],
			["go", "module-download-cache"],
		] as const) {
			const root = roots.find(
				(r) => r.toolchain === toolchain && r.purpose === purpose,
			);
			expect(root, `${toolchain}:${purpose}`).toBeDefined();
			expect(profile, `${toolchain}:${purpose}`).toContain(
				`(subpath "${root!.path}")`,
			);
		}
	});

	it("a host-configured EXTERNAL cache root is still authorized", () => {
		const home = makeCanary("external-home");
		const external = join(home, "external-cache");
		mkdirSync(external, { recursive: true });
		const { roots } = resolveToolchainCacheRoots({
			env: { npm_config_cache: external },
			home,
			platform: "darwin",
		});
		const npmCache = roots.find((r) => r.toolchain === "npm")!;
		expect(npmCache.path).toBe(external);
		expect(npmCache.source).toBe("host_env");
	});

	it("the network policy is unchanged", () => {
		const profile = generateSeatbeltProfile(minimalCap);
		expect(profile).toContain("(deny network*)");
		expect(profile).not.toContain("(allow network*)");
	});

	it("the HEP shadow policy evaluator is not referenced", () => {
		const profile = generateSeatbeltProfile(minimalCap);
		expect(profile).not.toMatch(/hep/i);
	});
});
