/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01
 *
 * The trusted-resolution contract for the approved development toolchain
 * cache / module-store roots.
 *
 * These tests exercise the REAL resolver against REAL filesystem state
 * (a synthetic HOME fixture), not against constants declared by the
 * module under test.
 */

import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
	canonicalizeToolchainPath,
	resolveToolchainCacheRoots,
	resolveWritableToolchainCacheRoots,
} from "./toolchain-cache-roots";

const fixtures: string[] = [];

function makeHome(): string {
	const root = mkdtempSync(join(tmpdir(), "clinemm-toolchain-home-"));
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

describe("toolchain cache roots — trusted resolution", () => {
	it("A01/A03/A08: resolves the standard npm, bun and go cache locations", () => {
		const home = makeHome();
		const { roots } = resolveToolchainCacheRoots({
			env: {},
			home,
			platform: "darwin",
		});
		const byKey = new Map(
			roots.map((r) => [`${r.toolchain}:${r.purpose}`, r] as const),
		);
		expect(byKey.get("npm:cache")?.path).toBe(join(home, ".npm"));
		expect(byKey.get("bun:install-cache")?.path).toBe(
			join(home, ".bun", "install", "cache"),
		);
		expect(byKey.get("go:build-cache")?.path).toBe(
			join(home, "Library", "Caches", "go-build"),
		);
		expect(byKey.get("go:module-download-cache")?.path).toBe(
			join(home, "go", "pkg", "mod", "cache", "download"),
		);
	});

	it("A02: the npx cache lives under the resolved npm cache root", () => {
		const home = makeHome();
		const { roots } = resolveToolchainCacheRoots({
			env: {},
			home,
			platform: "darwin",
		});
		const npmCache = roots.find((r) => r.toolchain === "npm")!.path;
		// The npx cache is `<npm cache>/_npx`, a DESCENDANT of the granted
		// subpath — so the single npm grant covers it.
		expect(join(npmCache, "_npx").startsWith(`${npmCache}/`)).toBe(true);
	});

	it("A09: honours a TRUSTED host-configured cache location", () => {
		const home = makeHome();
		const custom = join(home, "custom-npm-cache");
		mkdirSync(custom, { recursive: true });
		const { roots } = resolveToolchainCacheRoots({
			env: { npm_config_cache: custom },
			home,
			platform: "darwin",
		});
		const npmCache = roots.find((r) => r.toolchain === "npm")!;
		expect(npmCache.path).toBe(custom);
		expect(npmCache.source).toBe("host_env");
	});

	it("A10: authorizes a cache root that does not exist yet", () => {
		const home = makeHome();
		const { roots, diagnostics } = resolveToolchainCacheRoots({
			env: {},
			home,
			platform: "darwin",
		});
		// `~/.npm` does not exist in the fixture home, yet it is still
		// authorized (the deepest EXISTING ancestor is canonicalized and
		// the remaining segments are appended).
		const npmCache = roots.find((r) => r.toolchain === "npm")!;
		expect(npmCache.path).toBe(join(home, ".npm"));
		expect(diagnostics.some((d) => d.toolchain === "npm")).toBe(false);
	});

	it("S03: rejects a host override that resolves to the home directory", () => {
		const home = makeHome();
		const { roots, diagnostics } = resolveToolchainCacheRoots({
			env: { npm_config_cache: home },
			home,
			platform: "darwin",
		});
		expect(roots.some((r) => r.toolchain === "npm")).toBe(false);
		expect(
			diagnostics.some((d) => d.reason === "rejected-home-or-home-ancestor"),
		).toBe(true);
	});

	it("S04: rejects a host override pointing at a credential directory", () => {
		const home = makeHome();
		const ssh = join(home, ".ssh");
		mkdirSync(ssh, { recursive: true });
		const { roots, diagnostics } = resolveToolchainCacheRoots({
			env: { npm_config_cache: ssh },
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

	it("S06: rejects a path-traversal override", () => {
		const home = makeHome();
		// NOTE: `join()` NORMALIZES `..` away, so the traversal is
		// expressed as a raw string — exactly how a hostile
		// configuration file would carry it.
		const traversal = `${home}/.npm/../../etc`;
		const { roots } = resolveToolchainCacheRoots({
			env: { npm_config_cache: traversal },
			home,
			platform: "darwin",
		});
		expect(roots.some((r) => r.toolchain === "npm")).toBe(false);
	});

	it("S06: a prefix-colliding sibling is NOT covered by the granted root", () => {
		const home = makeHome();
		const { roots } = resolveToolchainCacheRoots({
			env: {},
			home,
			platform: "darwin",
		});
		const npmCache = roots.find((r) => r.toolchain === "npm")!.path;
		// `~/.npm-evil` shares the textual prefix but is NOT a descendant.
		expect(join(home, ".npm-evil").startsWith(`${npmCache}/`)).toBe(false);
	});

	it("S07 (CORRECTED): a symlinked cache root does NOT authorize its canonical target", () => {
		const home = makeHome();
		const real = join(home, "real-cache");
		mkdirSync(real, { recursive: true });
		const link = join(home, "linked-cache");
		symlinkSync(real, link);
		const { roots, diagnostics } = resolveToolchainCacheRoots({
			env: { npm_config_cache: link },
			home,
			platform: "darwin",
		});
		// THE CORRECTED INVARIANT (F1): an initially resolved symlink MUST
		// NOT grant write access to an otherwise unauthorized canonical
		// destination merely because the link is a configured cache path.
		// `real-cache` is not a platform default, is not itself a trusted
		// host-configured root, and is therefore NOT authorized.
		expect(roots.some((r) => r.toolchain === "npm")).toBe(false);
		expect(roots.some((r) => r.path === real)).toBe(false);
		// The link path itself is never a trusted identity either.
		expect(roots.some((r) => r.path === link)).toBe(false);
		expect(
			diagnostics.some(
				(d) =>
					d.toolchain === "npm" &&
					d.reason === "rejected-cache-root-symlink-redirect",
			),
		).toBe(true);
	});

	it("S07b (CORRECTED): a symlinked cache root IS accepted when its destination is independently authorized", () => {
		const home = makeHome();
		// `shared-cache` is a host-configured root in its OWN right (yarn's
		// cache folder), so it is INDEPENDENTLY authorized.
		const shared = join(home, "shared-cache");
		mkdirSync(shared, { recursive: true });
		const link = join(home, "linked-cache");
		symlinkSync(shared, link);
		const { roots, diagnostics } = resolveToolchainCacheRoots({
			env: { npm_config_cache: link, YARN_CACHE_FOLDER: shared },
			home,
			platform: "darwin",
		});
		// The symlink adds no NEW canonical destination: it resolves into a
		// root the trusted host configuration already authorized.
		const npmCache = roots.find((r) => r.toolchain === "npm");
		expect(npmCache?.path).toBe(shared);
		expect(npmCache?.writable).toBe(true);
		expect(roots.find((r) => r.toolchain === "yarn")?.path).toBe(shared);
		expect(
			diagnostics.some(
				(d) =>
					d.toolchain === "npm" &&
					d.reason === "rejected-cache-root-symlink-redirect",
			),
		).toBe(false);
	});

	it("W1.2 (CORRECTION01): the FULL GOMODCACHE is write-authorized", () => {
		const home = makeHome();
		const { roots } = resolveToolchainCacheRoots({
			env: {},
			home,
			platform: "darwin",
		});
		const moduleCache = roots.find(
			(r) => r.toolchain === "go" && r.purpose === "module-cache",
		)!;
		// CORRECTION01 (C1): Go EXTRACTS a module into
		// `$GOMODCACHE/<module>@<version>` — a descendant of GOMODCACHE and
		// OUTSIDE the download-cache subtree. Authorizing only
		// `cache/download` denies that extraction, so the FULL validated
		// GOMODCACHE must be write-authorized.
		expect(moduleCache.writable).toBe(true);
		expect(moduleCache.path).toBe(join(home, "go", "pkg", "mod"));
		const writable = resolveWritableToolchainCacheRoots({
			env: {},
			home,
			platform: "darwin",
		});
		expect(writable.some((r) => r.purpose === "module-cache")).toBe(true);
		expect(writable.some((r) => r.purpose === "module-download-cache")).toBe(
			true,
		);
	});

	it("W1.2 (CORRECTION01): native Go read-only module semantics are preserved", () => {
		const home = makeHome();
		const { roots, diagnostics } = resolveToolchainCacheRoots({
			env: {},
			home,
			platform: "darwin",
		});
		// The sandbox grant authorizes the write the toolchain performs
		// while GOING READ-ONLY. It must never instruct Go to keep the
		// extracted module tree writable (`-modcacherw`).
		expect(JSON.stringify(roots)).not.toContain("modcacherw");
		expect(JSON.stringify(diagnostics)).not.toContain("modcacherw");
	});

	it("W1.3: an UNRESOLVED toolchain does not block the others", () => {
		const home = makeHome();
		const { roots, diagnostics } = resolveToolchainCacheRoots({
			env: {},
			home,
			platform: "darwin",
		});
		// Node's compile cache has no default location → a diagnostic, but
		// every other toolchain is still authorized.
		expect(
			diagnostics.some(
				(d) =>
					d.toolchain === "node" &&
					d.reason === "unresolved-not-configured",
			),
		).toBe(true);
		expect(roots.length).toBeGreaterThan(5);
	});

	it("W1.2: the Node compile cache is authorized when configured", () => {
		const home = makeHome();
		const compileCache = join(home, "node-compile-cache");
		mkdirSync(compileCache, { recursive: true });
		const { roots } = resolveToolchainCacheRoots({
			env: { NODE_COMPILE_CACHE: compileCache },
			home,
			platform: "darwin",
		});
		const node = roots.find((r) => r.toolchain === "node")!;
		expect(node.path).toBe(compileCache);
		expect(node.writable).toBe(true);
	});

	it("canonicalizeToolchainPath resolves symlinks in the EXISTING prefix", () => {
		const home = makeHome();
		const real = join(home, "real");
		mkdirSync(real, { recursive: true });
		const link = join(home, "link");
		symlinkSync(real, link);
		const resolved = canonicalizeToolchainPath(join(link, "cache", "v3"));
		expect(resolved).toBe(join(real, "cache", "v3"));
	});

	it("canonicalizeToolchainPath rejects relative paths and traversal", () => {
		expect(canonicalizeToolchainPath("relative/path")).toBeUndefined();
		expect(canonicalizeToolchainPath("/tmp/../etc")).toBeUndefined();
	});

	it("A05/A06: pnpm, yarn and corepack roots are resolved", () => {
		const home = makeHome();
		const { roots } = resolveToolchainCacheRoots({
			env: {},
			home,
			platform: "darwin",
		});
		const purposes = roots.map((r) => `${r.toolchain}:${r.purpose}`);
		expect(purposes).toContain("pnpm:store");
		expect(purposes).toContain("pnpm:metadata-cache");
		expect(purposes).toContain("yarn:cache");
		expect(purposes).toContain("corepack:cache");
	});

	it("A12: a cache root on an EXTERNAL volume is authorized by path", () => {
		const home = makeHome();
		const external = join(tmpdir(), "clinemm-external-cache-root");
		mkdirSync(external, { recursive: true });
		fixtures.push(external);
		const { roots } = resolveToolchainCacheRoots({
			env: { npm_config_cache: external },
			home,
			platform: "darwin",
		});
		expect(roots.find((r) => r.toolchain === "npm")!.path).toBe(external);
	});

	it("does not leak credential-shaped values into diagnostics", () => {
		const home = makeHome();
		const { diagnostics } = resolveToolchainCacheRoots({
			env: { NPM_TOKEN: "secret-value" },
			home,
			platform: "darwin",
		});
		const serialized = JSON.stringify(diagnostics);
		expect(serialized).not.toContain("secret-value");
	});
});
