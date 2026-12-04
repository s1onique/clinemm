/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (F1) — witnesses for
 * the AUTHORIZATION CONTRACT of the toolchain cache roots.
 *
 * THE DEFECT
 * ----------
 * The incumbent authorization decision asked a BOUNDED subtree scan whether a
 * candidate cache root "contains a protected credential location", and treated
 * the ABSENCE of a detected protected descendant as AUTHORIZATION. A bounded
 * scan can only establish a LOWER bound on what a subtree contains, so
 * authorization became a function of incidental filesystem state:
 *
 *   R1 DEPTH EXHAUSTION        — the scan stops at depth 3, so an identical
 *                                root is authorized or refused purely
 *                                according to how deep the incidental
 *                                directory sits.
 *   R2 ENTRY-BUDGET EXHAUSTION — past 2000 visited entries the scan abandons
 *                                the traversal and drops the pending stack,
 *                                so a large cache is authorized BECAUSE it is
 *                                large.
 *   R3 INACCESSIBLE DIRECTORY  — an unreadable directory is skipped with
 *                                `continue`, so the root is authorized
 *                                BECAUSE it could not be inspected.
 *   R4 STALE MEMOIZATION       — the first verdict is memoized per root for
 *                                the process lifetime, so authorization
 *                                depends on WHEN the path appeared.
 *
 * THE WITNESS FORM
 * ----------------
 * Each witness compares TWO roots that differ ONLY in incidental subtree
 * content. The authorization decision — and the write authority the kernel
 * would receive — must be IDENTICAL for both, because a cache root is
 * authorized POSITIVELY (dedicated standard root, or trusted host-configured
 * root) and never by the absence of a scan finding. On the incumbent code the
 * two variants disagree, which is the fail-open.
 *
 * WHY THE SCAN IS ALSO REDUNDANT (asserted in the conservation block)
 * ------------------------------------------------------------------
 * Every real credential store is a FIXED home-relative location
 * (`~/.ssh`, `~/.gnupg`, `~/.aws`, `~/.kube`, `~/.docker`,
 * `~/Library/Keychains`). A cache root can contain one of those only by being
 * the home directory or an ancestor of it — which is ALREADY rejected outright
 * as `rejected-home-or-home-ancestor`. The scan could therefore never protect a
 * real credential store, while it did authorize unrelated roots on the strength
 * of not finding canaries.
 *
 * These witnesses drive the REAL resolver (`resolveToolchainCacheRoots`) and
 * the REAL profile generator (`generateSeatbeltProfile`).
 *
 * ISOLATED CANARIES ONLY. Every fixture is a throwaway tree under
 * `mkdtempSync(os.tmpdir())`. "Protected" locations are canary directories
 * literally NAMED `.ssh` inside those trees; no real credential file is ever
 * read, resolved or written.
 */

import {
	chmodSync,
	mkdirSync,
	mkdtempSync,
	realpathSync,
	rmSync,
	symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { resolveToolchainCacheRoots } from "../toolchain-cache-roots";
import type { CommandCapability } from "../types";
import { generateSeatbeltProfile } from "./seatbelt-profile";

const minimalCap: CommandCapability = {
	readonlyRoots: [],
	writableRoots: [],
	network: "deny",
	environment: { mode: "sanitized", allow: [] },
};

const fixtures: string[] = [];

function makeCanary(label: string): string {
	const root = mkdtempSync(join(tmpdir(), `clinemm-f1-${label}-`));
	fixtures.push(root);
	return root;
}

afterEach(() => {
	while (fixtures.length > 0) {
		const path = fixtures.pop()!;
		// Restore traversal permission first so removal cannot fail.
		try {
			chmodSync(path, 0o755);
		} catch {
			// best effort
		}
		try {
			rmSync(path, { recursive: true, force: true });
		} catch {
			// best effort
		}
	}
});

/**
 * The AUTHORIZATION DECISION for one host-configured cache root: whether the
 * npm root survives, and with which diagnostic reasons. Nothing about the
 * subtree is legitimate input to this decision.
 */
function authorizationOf(
	home: string,
	cacheRoot: string,
): { authorized: boolean; reasons: string } {
	const { roots, diagnostics } = resolveToolchainCacheRoots({
		env: { npm_config_cache: cacheRoot },
		home,
		platform: "darwin",
	});
	return {
		authorized: roots.some((r) => r.toolchain === "npm"),
		reasons: diagnostics
			.filter((d) => d.toolchain === "npm")
			.map((d) => d.reason)
			.sort()
			.join(","),
	};
}

/**
 * Render the production profile for a host-configured cache root and report
 * whether the kernel would receive a WRITE grant for `target`, evaluated with
 * Seatbelt's last-match-wins semantics over the emitted `file-write*` rules.
 */
function renderedGrantExists(cacheRoot: string, target: string): boolean {
	const previous = process.env.npm_config_cache;
	process.env.npm_config_cache = cacheRoot;
	let profile: string;
	try {
		profile = generateSeatbeltProfile(minimalCap);
	} finally {
		if (previous === undefined) {
			delete process.env.npm_config_cache;
		} else {
			process.env.npm_config_cache = previous;
		}
	}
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

describe("R1: authorization must not depend on HOW DEEP an incidental directory sits", () => {
	it("a root with the canary at depth 1 and a root with it at depth 4 are authorized identically", () => {
		const home = makeCanary("r1-home");
		const shallow = join(home, "cache-shallow");
		const deep = join(home, "cache-deep");
		// Same incidental content, different depth.
		mkdirSync(join(shallow, ".ssh"), { recursive: true });
		mkdirSync(join(deep, "a", "b", "c", ".ssh"), { recursive: true });

		const shallowAuth = authorizationOf(home, shallow);
		const deepAuth = authorizationOf(home, deep);

		// Bounded scanning is UNSOUND: it can stop at depth 3 and then the
		// absence of a finding becomes the authorization. The decision must
		// therefore be identical for both roots.
		expect(deepAuth.authorized).toBe(shallowAuth.authorized);
		expect(deepAuth.reasons).toBe(shallowAuth.reasons);
	});

	it("the rendered write authority is identical for both roots", () => {
		const home = makeCanary("r1-profile-home");
		const shallow = join(home, "cache-shallow");
		const deep = join(home, "cache-deep");
		mkdirSync(join(shallow, ".ssh"), { recursive: true });
		mkdirSync(join(deep, "a", "b", "c", ".ssh"), { recursive: true });

		expect(renderedGrantExists(shallow, shallow)).toBe(
			renderedGrantExists(deep, deep),
		);
	});
});

describe("R2: authorization must not depend on HOW MANY entries a cache holds", () => {
	it("a large cache and a small cache with the same incidental canary are authorized identically", () => {
		const home = makeCanary("r2-home");
		const small = join(home, "cache-small");
		const large = join(home, "cache-large");
		// Same incidental canary in both — at depth 2, so neither witness
		// depends on the depth limit.
		mkdirSync(join(small, "bucket", ".ssh"), { recursive: true });
		mkdirSync(join(large, "bucket", ".ssh"), { recursive: true });
		// The entry budget is consumed at depth 0 before any descent, so on
		// the incumbent code the large cache is authorized BECAUSE it is
		// large.
		for (let i = 0; i < 2100; i++) {
			mkdirSync(join(large, `filler-${i}`));
		}

		const smallAuth = authorizationOf(home, small);
		const largeAuth = authorizationOf(home, large);

		expect(largeAuth.authorized).toBe(smallAuth.authorized);
		expect(largeAuth.reasons).toBe(smallAuth.reasons);
	});
});
describe("R3: authorization must not depend on WHETHER a directory could be read", () => {
	it("a cache whose canary sits behind an unreadable directory is authorized identically to a readable one", () => {
		const home = makeCanary("r3-home");
		const readable = join(home, "cache-readable");
		const unreadable = join(home, "cache-unreadable");
		mkdirSync(join(readable, "bucket", ".ssh"), { recursive: true });
		mkdirSync(join(unreadable, "bucket", ".ssh"), { recursive: true });
		// On the incumbent code the scan skips this directory and then
		// treats the skipped subtree as CLEAN — authorization by blindness.
		chmodSync(join(unreadable, "bucket"), 0o000);

		const readableAuth = authorizationOf(home, readable);
		const unreadableAuth = authorizationOf(home, unreadable);

		expect(unreadableAuth.authorized).toBe(readableAuth.authorized);
		expect(unreadableAuth.reasons).toBe(readableAuth.reasons);
	});
});

describe("R4: authorization must not depend on WHEN the path appeared", () => {
	it("a canary created after the first resolution cannot change the second decision", () => {
		const home = makeCanary("r4-home");
		// Two roots that end up with IDENTICAL content; one of them reaches
		// that content only after a first resolution has already happened.
		const late = join(home, "cache-late");
		const control = join(home, "cache-control");
		mkdirSync(join(late, "_cacache"), { recursive: true });
		mkdirSync(join(control, "_cacache"), { recursive: true });
		mkdirSync(join(control, ".ssh"), { recursive: true });

		// First resolution of `late` with NO canary present.
		const firstAuth = authorizationOf(home, late);
		// The canary appears afterwards; `late` and `control` now match.
		mkdirSync(join(late, ".ssh"), { recursive: true });

		const secondAuth = authorizationOf(home, late);
		const controlAuth = authorizationOf(home, control);

		// A memoized "clean" verdict must not survive the change...
		expect(secondAuth.authorized).toBe(controlAuth.authorized);
		expect(secondAuth.reasons).toBe(controlAuth.reasons);
		// ...and the decision must not depend on the first resolution either.
		expect(secondAuth.authorized).toBe(firstAuth.authorized);
	});
});

describe("conservation: the positive authorization contract", () => {
	it("a root that IS a protected credential location is still explicitly excluded", () => {
		const home = makeCanary("cons-protected-home");
		const cacheRoot = join(home, "vault", ".ssh");
		mkdirSync(cacheRoot, { recursive: true });

		const auth = authorizationOf(home, cacheRoot);
		expect(auth.authorized).toBe(false);
		expect(auth.reasons).toContain("rejected-protected-credential-location");
	});

	it("any root that could CONTAIN a real credential store is already excluded as home/ancestor", () => {
		// `~/.ssh` lives under the home directory, so a root that contains it
		// is necessarily the home directory or one of its ancestors. This is
		// what makes the deleted scan REDUNDANT for real credential stores.
		const home = makeCanary("cons-home-store");
		mkdirSync(join(home, ".ssh"), { recursive: true });

		const asHome = authorizationOf(home, home);
		expect(asHome.authorized).toBe(false);
		expect(asHome.reasons).toContain("rejected-home-or-home-ancestor");
	});

	it("the INITIAL resolution cannot be steered into a protected location by a symlink", () => {
		// Mutable filesystem state may not INDEPENDENTLY expand a trusted
		// canonical target — including on the very first resolution. A
		// configured root that is a symlink to a protected location is
		// refused, so the mutable target never becomes trusted authority.
		const home = makeCanary("cons-link-home");
		const protectedTarget = join(home, "vault", ".ssh");
		mkdirSync(protectedTarget, { recursive: true });
		const link = join(home, "cache-link");
		symlinkSync(protectedTarget, link);

		const auth = authorizationOf(home, link);
		expect(auth.authorized).toBe(false);
		expect(auth.reasons).toContain("rejected-protected-credential-location");
	});

	it("a legitimate dedicated cache root is still POSITIVELY authorized", () => {
		const home = makeCanary("cons-ok-home");
		const cacheRoot = join(home, "external-cache");
		mkdirSync(join(cacheRoot, "_cacache"), { recursive: true });

		const auth = authorizationOf(home, cacheRoot);
		expect(auth.authorized).toBe(true);
		expect(renderedGrantExists(cacheRoot, cacheRoot)).toBe(true);
	});

	it("the corrected FULL GOMODCACHE grant is preserved", () => {
		const home = makeCanary("cons-go-home");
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
		expect(moduleCache?.path).toBe(modCache);
		expect(moduleCache?.writable).toBe(true);
	});

	it("the network policy is unchanged", () => {
		const profile = generateSeatbeltProfile(minimalCap);
		expect(profile).toContain("(deny network*)");
		expect(profile).not.toContain("(allow network*)");
	});
});

/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (F1 continuation):
 * POSITIVE INITIAL CANONICAL-TARGET AUTHORIZATION.
 *
 * THE GAP THIS CLOSES
 * -------------------
 * The predecessor conservation block witnessed only the NEGATIVE direction of
 * the symlink contract: a configured cache root that is a symlink INTO a
 * protected credential location is refused. That witness says nothing about
 * whether a legitimate symlinked cache is authorized at all — a resolver that
 * refused EVERY symlink would pass it.
 *
 * The positive obligation is therefore asserted here, on the PRODUCTION
 * resolver AND the PRODUCTION profile generator: a host-configured cache root
 * that is a SYMLINK to an otherwise UNAUTHORIZED, UNRELATED directory (a tree
 * that is not a platform cache, is outside the home tree, and is not itself
 * trusted) must be authorized at its CANONICAL TARGET — because the operator's
 * host-level configuration is the positive authority, and the canonical target
 * is what the kernel resolves and what Seatbelt matches.
 *
 * "Otherwise unauthorized" is load-bearing: the target lies under a SEPARATE
 * throwaway canary, so nothing but the configured symlink can make it a cache
 * root. The grant must follow the CONFIGURATION, not the incidental location.
 *
 * WHY THIS DOES NOT WEAKEN THE C4 RETARGET BOUND
 * ----------------------------------------------
 * Initial authorization of a resolved target and STICKINESS of that identity
 * are different properties (see seatbelt-toolchain-cache-authority02.test.ts
 * C4): the FIRST validated canonical target is authorized, and a later
 * retarget is refused. This witness pins the first half; C4 pins the second.
 *
 * NO RECURSIVE SCANNING participates in either direction: authorization is a
 * POSITIVE classification of the canonical path, so an incidental `.ssh`
 * directory buried inside the target does not change the decision (witnessed
 * below).
 */
describe("F1: a configured cache symlink is authorized at its CANONICAL TARGET", () => {
	/**
	 * Build an unrelated, otherwise-unauthorized directory tree and a
	 * configured cache symlink pointing at it.
	 *
	 * The target lives under its OWN canary root, so it is unrelated to
	 * `home` in both identity and hierarchy — the only thing connecting the
	 * two is the operator's configured path.
	 */
	function makeSymlinkedCache(label: string): {
		readonly home: string;
		readonly link: string;
		readonly target: string;
		readonly canonicalTarget: string;
	} {
		const home = makeCanary(`${label}-home`);
		const unrelated = makeCanary(`${label}-unrelated`);
		const target = join(unrelated, "shared-cache");
		mkdirSync(join(target, "_cacache"), { recursive: true });
		const link = join(home, "cache-link");
		symlinkSync(target, link);
		return {
			home,
			link,
			target,
			// `os.tmpdir()` on darwin is `/var/folders/...` while the kernel's
			// resolved vnode is `/private/var/folders/...`; every comparison
			// below is on RESOLVED paths only.
			canonicalTarget: realpathSync(target),
		};
	}

	it("the canonical target — not the link path — becomes the trusted root", () => {
		const { home, link, target, canonicalTarget } =
			makeSymlinkedCache("f1-resolve");

		// Precondition: the target is genuinely OUTSIDE the home tree, so it
		// cannot be authorized through the home/ancestor path and is not a
		// platform default cache location.
		expect(canonicalTarget.startsWith(`${realpathSync(home)}${sep}`)).toBe(
			false,
		);

		const { roots, diagnostics } = resolveToolchainCacheRoots({
			env: { npm_config_cache: link },
			home,
			platform: "darwin",
		});

		const npmCache = roots.find((r) => r.toolchain === "npm");
		expect(npmCache, "npm cache root").toBeDefined();
		// POSITIVE authorization: the configured host override survives.
		expect(npmCache!.source).toBe("host_env");
		// ...and it carries the CANONICAL TARGET identity, which is what the
		// kernel resolves when the toolchain writes through the link.
		expect(npmCache!.path).toBe(canonicalTarget);
		// The LINK path itself is never the trusted identity: it is a mutable
		// filesystem object, so authority is carried by the resolved target.
		expect(npmCache!.path).not.toBe(link);
		expect(npmCache!.path).toBe(realpathSync(link));
		// No npm diagnostic: the root was ACCEPTED, not merely tolerated.
		expect(diagnostics.filter((d) => d.toolchain === "npm")).toEqual([]);
	});

	it("the rendered Seatbelt profile grants write authority at the canonical target", () => {
		const { link, canonicalTarget } = makeSymlinkedCache("f1-profile");

		const previous = process.env.npm_config_cache;
		process.env.npm_config_cache = link;
		let profile: string;
		try {
			profile = generateSeatbeltProfile(minimalCap);
		} finally {
			if (previous === undefined) {
				delete process.env.npm_config_cache;
			} else {
				process.env.npm_config_cache = previous;
			}
		}

		// The kernel matches RESOLVED vnode paths, so the grant must be
		// rendered with the canonical target. Rendering the link path would be
		// a silent no-op grant (the canonicalization defect class this ACT
		// exists to keep closed).
		expect(profile).toContain(`(subpath "${canonicalTarget}")`);
		expect(profile).not.toContain(`(subpath "${link}")`);
		// And it is a WRITE grant, evaluated with last-match-wins.
		expect(renderedGrantExists(link, join(canonicalTarget, "_cacache"))).toBe(
			true,
		);
	});

	it("an incidental protected-named descendant does not decide authorization (no scan)", () => {
		// Authorization is a POSITIVE classification of the canonical path. A
		// directory literally named `.ssh` buried inside an otherwise
		// unrelated target is not an authorization input in either direction.
		// A bounded recursive scan could never establish this (a scan yields
		// only a lower bound on subtree content), so this also witnesses that
		// no scan participates in the decision.
		const { home, link, target, canonicalTarget } =
			makeSymlinkedCache("f1-noscan");
		mkdirSync(join(target, "nested", "deeper", ".ssh"), { recursive: true });

		const { roots, diagnostics } = resolveToolchainCacheRoots({
			env: { npm_config_cache: link },
			home,
			platform: "darwin",
		});
		const npmCache = roots.find((r) => r.toolchain === "npm");
		expect(npmCache?.path).toBe(canonicalTarget);
		expect(diagnostics.filter((d) => d.toolchain === "npm")).toEqual([]);
	});

	it("preserves standard cache access and the FULL GOMODCACHE grant alongside the symlinked root", () => {
		// The positive symlink witness must not be bought by narrowing the
		// standard toolchain surface. Every standard root is still resolved
		// and still write-authorized, and Go's module cache is still
		// authorized in FULL — extraction happens OUTSIDE `cache/download`.
		const { home, link, canonicalTarget } = makeSymlinkedCache("f1-cons");
		const modCache = join(home, "go", "pkg", "mod");
		mkdirSync(join(modCache, "cache", "download"), { recursive: true });

		const { roots } = resolveToolchainCacheRoots({
			env: { npm_config_cache: link, GOMODCACHE: modCache },
			home,
			platform: "darwin",
		});
		const find = (toolchain: string, purpose: string) =>
			roots.find((r) => r.toolchain === toolchain && r.purpose === purpose);

		expect(find("npm", "cache")?.path).toBe(canonicalTarget);
		expect(find("npm", "cache")?.writable).toBe(true);

		const canonicalModCache = realpathSync(modCache);
		const moduleCache = find("go", "module-cache");
		expect(moduleCache, "go:module-cache").toBeDefined();
		expect(moduleCache!.path).toBe(canonicalModCache);
		expect(moduleCache!.writable).toBe(true);
		expect(find("go", "module-download-cache")?.path).toBe(
			join(canonicalModCache, "cache", "download"),
		);
		// The FULL module cache — not just the download subtree — carries the
		// write grant the extraction of a previously unextracted dependency
		// needs.
		expect(moduleCache!.path).not.toBe(
			find("go", "module-download-cache")?.path,
		);

		for (const [toolchain, purpose] of [
			["bun", "install-cache"],
			["bun", "runtime-transpiler-cache"],
			["pnpm", "store"],
			["pnpm", "metadata-cache"],
			["yarn", "cache"],
			["corepack", "cache"],
			["go", "build-cache"],
		] as const) {
			const root = find(toolchain, purpose);
			expect(root, `${toolchain}:${purpose}`).toBeDefined();
			expect(root!.writable, `${toolchain}:${purpose}`).toBe(true);
		}
	});
});
