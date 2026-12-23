/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01
 *
 * The effective Seatbelt POLICY witnesses for the approved development
 * toolchain cache / module-store roots.
 *
 * These assert on the RENDERED SBPL — the authority surface the macOS
 * kernel consumes — not on the resolver's return value alone.
 */

import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { generateSeatbeltProfile } from "./seatbelt-profile";
import { resolveWritableToolchainCacheRoots } from "../toolchain-cache-roots";
import type { CommandCapability } from "../types";

/**
 * ACT-CLINEMM-SEATBELT-YARN-HOME-CACHE-AUTHORITY-01
 *
 * Evaluate whether the RENDERED SBPL grants write authority for `target`,
 * honouring Seatbelt's last-match-wins semantics over the emitted
 * `file-write*` rules. This is a SOURCE-level policy witness, not a native
 * kernel observation.
 */
function writeGrantedFor(profile: string, target: string): boolean {
	const under = (path: string) =>
		target === path || target.startsWith(`${path}/`);
	let granted = false;
	let inAllowBlock = false;
	for (const rawLine of profile.split("\n")) {
		const line = rawLine.trim();
		if (line.length === 0) {
			inAllowBlock = false;
			continue;
		}
		if (line === "(allow file-write*") {
			inAllowBlock = true;
			continue;
		}
		const deny = /^\(deny file-write\* \(subpath "(.*)"\)\)$/.exec(line);
		if (deny) {
			if (under(deny[1]!)) granted = false;
			inAllowBlock = false;
			continue;
		}
		const entry = /^\((subpath|literal) "(.*)"\)$/.exec(line);
		if (entry && inAllowBlock) {
			const path = entry[2]!;
			const hit = entry[1] === "literal" ? target === path : under(path);
			if (hit) granted = true;
			continue;
		}
		inAllowBlock = false;
	}
	return granted;
}

/** The canonical `<HOME>/.yarn` path the production resolver renders. */
function canonicalDotYarn(): string {
	return join(realpathSync(homedir()), ".yarn");
}

/** The exact ACT-owned SBPL line, as emitted by buildToolchainCacheAllowRule. */
function ownedDotYarnLine(): string {
	return `  (subpath "${canonicalDotYarn()}")`;
}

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

/**
 * ACT-CLINEMM-SEATBELT-YARN-HOME-CACHE-AUTHORITY-01 — rendered-policy witnesses
 * for the additive macOS `<HOME>/.yarn` user-home storage grant.
 *
 * SOURCE-level policy qualification only: these assert on the rendered SBPL and
 * its last-match-wins evaluation. They are NOT a native kernel observation.
 */
describe("ACT-CLINEMM-SEATBELT-YARN-HOME-CACHE-AUTHORITY-01: macOS Yarn home storage policy", () => {
	it("Y02: the exact validated <HOME>/.yarn subtree is granted WRITE authority", () => {
		const profile = generateSeatbeltProfile(minimalCap);
		const dotYarn = canonicalDotYarn();
		const storage = resolveWritableToolchainCacheRoots().find(
			(r) => r.toolchain === "yarn" && r.purpose === "home-storage",
		);
		expect(storage, "yarn:home-storage").toBeDefined();
		expect(profile).toContain(`(subpath "${dotYarn}")`);
		// A descendant (modern Yarn global storage lives under `.yarn/berry`).
		expect(writeGrantedFor(profile, join(dotYarn, "berry", "cache"))).toBe(
			true,
		);
		// The grant is not the PARENT home directory.
		expect(writeGrantedFor(profile, join(dotYarn, ".."))).toBe(false);
	});

	it("Y03: removing ONLY the ACT-owned root contribution removes the admission and leaves unrelated policy unchanged", () => {
		const profile = generateSeatbeltProfile(minimalCap);
		const dotYarn = canonicalDotYarn();
		const lines = profile.split("\n");
		const owned = ownedDotYarnLine();
		const ownedIndices = lines
			.map((line, index) => (line === owned ? index : -1))
			.filter((index) => index >= 0);
		// Exactly one ACT-owned contribution is emitted.
		expect(ownedIndices).toHaveLength(1);
		const ablated = lines
			.filter((_, index) => index !== ownedIndices[0])
			.join("\n");
		// The required admission disappears.
		expect(writeGrantedFor(ablated, join(dotYarn, "berry", "cache"))).toBe(
			false,
		);
		expect(writeGrantedFor(profile, join(dotYarn, "berry", "cache"))).toBe(
			true,
		);
		// Unrelated policy is byte-identical: only the one owned line differs.
		expect(ablated.split("\n").length).toBe(lines.length - 1);
		// Unrelated grants survive the ablation.
		expect(
			writeGrantedFor(
				ablated,
				join(realpathSync(homedir()), "Library", "Caches", "Yarn"),
			),
		).toBe(true);
	});

	it("Y04: the Classic macOS Yarn cache grant is conserved", () => {
		const profile = generateSeatbeltProfile(minimalCap);
		const classic = join(realpathSync(homedir()), "Library", "Caches", "Yarn");
		expect(profile).toContain(`(subpath "${classic}")`);
		expect(writeGrantedFor(profile, classic)).toBe(true);
	});

	it("Y05: a prefix-colliding sibling of .yarn gains NO write authority", () => {
		const profile = generateSeatbeltProfile(minimalCap);
		const home = realpathSync(homedir());
		expect(writeGrantedFor(profile, join(home, ".yarn-evil"))).toBe(false);
		expect(writeGrantedFor(profile, join(home, "unrelated-home-dir"))).toBe(
			false,
		);
	});

	it("Y06: a readonlyRoot overlapping the .yarn grant stays DENIED (last-match-wins)", () => {
		const dotYarn = canonicalDotYarn();
		const readonlyDescendant = join(dotYarn, "berry", "readonly-subtree");
		const profile = generateSeatbeltProfile({
			...minimalCap,
			readonlyRoots: [readonlyDescendant],
		});
		expect(profile).toContain(
			`(deny file-write* (subpath "${readonlyDescendant}"))`,
		);
		expect(profile.indexOf("(deny file-write*")).toBeGreaterThan(
			profile.indexOf(`(subpath "${dotYarn}")`),
		);
		expect(writeGrantedFor(profile, readonlyDescendant)).toBe(false);
	});

	it("Y09: no home-directory or credential write authority is introduced", () => {
		const profile = generateSeatbeltProfile(minimalCap);
		expect(profile).not.toContain(`(subpath "${realpathSync(homedir())}")`);
		expect(profile).not.toMatch(/\(subpath "[^"]*\.ssh"\)/);
	});
});
