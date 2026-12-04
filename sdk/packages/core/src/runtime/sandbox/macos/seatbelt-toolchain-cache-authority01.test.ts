/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01
 *
 * The effective Seatbelt POLICY witnesses for the approved development
 * toolchain cache / module-store roots.
 *
 * These assert on the RENDERED SBPL — the authority surface the macOS
 * kernel consumes — not on the resolver's return value alone.
 */

import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { generateSeatbeltProfile } from "./seatbelt-profile";
import { resolveWritableToolchainCacheRoots } from "../toolchain-cache-roots";
import type { CommandCapability } from "../types";

const minimalCap: CommandCapability = {
	readonlyRoots: [],
	writableRoots: [],
	network: "deny",
	environment: { mode: "sanitized", allow: [] },
};

describe("ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01: toolchain cache authority", () => {
	it("A01: the npm cache root is granted WRITE authority in the rendered profile", () => {
		const profile = generateSeatbeltProfile(minimalCap);
		const npmCache = resolveWritableToolchainCacheRoots().find(
			(r) => r.toolchain === "npm" && r.purpose === "cache",
		);
		expect(npmCache).toBeDefined();
		expect(profile).toContain(`(subpath "${npmCache!.path}")`);
	});

	it("A03/A04: the Bun install and runtime transpiler caches are granted", () => {
		const profile = generateSeatbeltProfile(minimalCap);
		for (const purpose of ["install-cache", "runtime-transpiler-cache"]) {
			const root = resolveWritableToolchainCacheRoots().find(
				(r) => r.toolchain === "bun" && r.purpose === purpose,
			);
			expect(root).toBeDefined();
			expect(profile).toContain(`(subpath "${root!.path}")`);
		}
	});

	it("A05/A06: the pnpm, Yarn and Corepack cache roots are granted", () => {
		const profile = generateSeatbeltProfile(minimalCap);
		const roots = resolveWritableToolchainCacheRoots();
		for (const [toolchain, purpose] of [
			["pnpm", "store"],
			["pnpm", "metadata-cache"],
			["yarn", "cache"],
			["corepack", "cache"],
		] as const) {
			const root = roots.find(
				(r) => r.toolchain === toolchain && r.purpose === purpose,
			);
			expect(root, `${toolchain}:${purpose}`).toBeDefined();
			expect(profile).toContain(`(subpath "${root!.path}")`);
		}
	});

	it("A07 (CORRECTION01): the Go module cache is granted the FULL GOMODCACHE subtree", () => {
		const profile = generateSeatbeltProfile(minimalCap);
		const roots = resolveWritableToolchainCacheRoots();
		const download = roots.find(
			(r) => r.toolchain === "go" && r.purpose === "module-download-cache",
		);
		expect(download).toBeDefined();
		expect(profile).toContain(`(subpath "${download!.path}")`);
		// CORRECTION01 (C1): the EXTRACTED module tree lives at
		// `$GOMODCACHE/<module>@<version>` — OUTSIDE the download-cache
		// subtree — so the full GOMODCACHE must be granted, otherwise the
		// extraction of a previously unextracted dependency is denied.
		const moduleTree = roots.find(
			(r) => r.toolchain === "go" && r.purpose === "module-cache",
		);
		expect(moduleTree).toBeDefined();
		expect(profile).toContain(`(subpath "${moduleTree!.path}")`);
		// Native Go read-only module semantics are preserved by NOT
		// setting `-modcacherw`: the grant authorizes the write Go performs
		// while going read-only.
		expect(profile).not.toContain("modcacherw");
	});

	it("W1.2: the grant covers cache OPERATIONS (file-write*, not create-only)", () => {
		const profile = generateSeatbeltProfile(minimalCap);
		const npmCache = resolveWritableToolchainCacheRoots().find(
			(r) => r.toolchain === "npm",
		)!;
		// `file-write*` covers create, write, unlink and rename — the
		// operations a package manager actually performs on a cache.
		expect(profile).toContain("(allow file-write*");
		expect(profile).toContain(`(subpath "${npmCache.path}")`);
		// It is NOT the narrower create-only primitive.
		const createOnlyIndex = profile.indexOf("(allow file-write-create");
		const writeIndex = profile.indexOf(`(subpath "${npmCache.path}")`);
		expect(writeIndex).toBeGreaterThan(-1);
		if (createOnlyIndex !== -1) {
			expect(writeIndex).toBeLessThan(createOnlyIndex);
		}
	});

	it("W1.4: a readonlyRoot DESCENDANT of an approved cache stays DENIED", () => {
		const npmCache = resolveWritableToolchainCacheRoots().find(
			(r) => r.toolchain === "npm",
		)!;
		const readonlyDescendant = join(npmCache.path, "readonly-subtree");
		const profile = generateSeatbeltProfile({
			...minimalCap,
			readonlyRoots: [readonlyDescendant],
		});
		// The deny is emitted AFTER the toolchain allow, so
		// last-match-wins keeps the descendant denied.
		expect(profile).toContain(
			`(deny file-write* (subpath "${readonlyDescendant}"))`,
		);
		expect(profile.indexOf("(deny file-write*")).toBeGreaterThan(
			profile.indexOf(`(subpath "${npmCache.path}")`),
		);
	});

	it("S03: the home directory itself is NEVER granted write authority", () => {
		const profile = generateSeatbeltProfile(minimalCap);
		expect(profile).not.toContain(`(subpath "${homedir()}")`);
	});

	it("S04: credential directories are NEVER granted write authority", () => {
		const profile = generateSeatbeltProfile(minimalCap);
		expect(profile).not.toMatch(/\(subpath "[^"]*\.ssh"\)/);
		expect(profile).not.toMatch(/\(subpath "[^"]*\.gnupg/);
		expect(profile).not.toMatch(/\(subpath "[^"]*\.aws/);
	});

	it("S09: the network policy is UNCHANGED by the toolchain grant", () => {
		const denied = generateSeatbeltProfile(minimalCap);
		expect(denied).toContain("(deny network*)");
		expect(denied).not.toContain("(allow network*)");
	});

	it("S10: the HEP shadow policy evaluator is not referenced by the profile", () => {
		const profile = generateSeatbeltProfile(minimalCap);
		expect(profile).not.toMatch(/hep/i);
	});
});
