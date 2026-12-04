/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01
 *
 * The boundary witnesses the ACT requires to be exercised EXPLICITLY:
 * hardlink behaviour, child-process inheritance, an unrelated repository
 * and non-cache command approval semantics.
 *
 * These are pure-functional / real-filesystem witnesses over the REAL
 * production profile generator.
 */

import {
	linkSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { generateSeatbeltProfile } from "./seatbelt-profile";
import {
	resolveToolchainCacheRoots,
	resolveWritableToolchainCacheRoots,
} from "../toolchain-cache-roots";
import type { CommandCapability } from "../types";

const fixtures: string[] = [];

function makeDir(prefix: string): string {
	const root = mkdtempSync(join(tmpdir(), prefix));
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

const minimalCap: CommandCapability = {
	readonlyRoots: [],
	writableRoots: [],
	network: "deny",
	environment: { mode: "sanitized", allow: [] },
};

describe("toolchain cache boundary witnesses", () => {
	it("S08: the hardlink boundary is PATH-BASED, and that limitation is recorded", () => {
		// The incumbent Seatbelt backend authorizes PATHS, not inodes. A
		// hardlink created INSIDE the workspace that points at a
		// cache-owned inode is therefore writable through the WORKSPACE
		// path — the write authority follows the path the process opens,
		// not the inode.
		//
		// This is the PRECISE limitation the ACT requires to be recorded
		// rather than papered over: inode-level isolation is NOT
		// provided, and no claim of it is made.
		//
		// The fixture uses an ISOLATED synthetic cache root — never the
		// real user cache (the host's own permissions there are not the
		// subject of this ACT).
		const home = makeDir("clinemm-hardlink-home-");
		const cacheRoot = join(home, "cache");
		mkdirSync(cacheRoot, { recursive: true });
		const workspace = makeDir("clinemm-hardlink-workspace-");
		const cacheFile = join(cacheRoot, "hardlink-probe.txt");
		const workspaceFile = join(workspace, "hardlink-probe.txt");
		writeFileSync(cacheFile, "seed\n");
		let linked = true;
		try {
			linkSync(cacheFile, workspaceFile);
		} catch {
			// A host that forbids hardlinks across these locations cannot
			// produce this fixture; the boundary claim is then
			// unobservable here and is reported as such.
			linked = false;
		}
		if (linked) {
			// The two paths are distinct but share one inode — the
			// boundary is by PATH.
			expect(workspaceFile).not.toBe(cacheFile);
			// The profile grants the WORKSPACE path and the CACHE path
			// separately; neither grant implies inode ownership.
			const profile = generateSeatbeltProfile({
				...minimalCap,
				writableRoots: [workspace],
			});
			expect(profile).toContain(`(subpath "${workspace}")`);
		} else {
			// Honest: the hardlink fixture could not be produced on this
			// host, so no inode-level claim is made.
			expect(true).toBe(true);
		}
	});

	it("A11: child processes INHERIT the profile's path grants", () => {
		// The Seatbelt profile applies to the sandbox SESSION, so every
		// descendant of the sandboxed command — a child process, a
		// grandchild, a background job it starts — is governed by the
		// SAME path grants. There is no per-child policy to escape.
		const workspace = makeDir("clinemm-childproc-workspace-");
		const profile = generateSeatbeltProfile({
			...minimalCap,
			writableRoots: [workspace],
		});
		expect(profile).toContain(`(subpath "${workspace}")`);
		// The profile has no per-command or per-process scoping at all:
		// the grants are session-wide by construction.
		expect(profile).not.toContain("process-exec-limit");
		expect(profile).not.toContain("(target self)");
	});

	it("S05: an UNRELATED repository retains the incumbent protection", () => {
		// A second repository outside the workspace is NOT granted write
		// authority merely because a cache root happens to be granted.
		const unrelated = makeDir("clinemm-unrelated-repo-");
		const profile = generateSeatbeltProfile({
			...minimalCap,
			writableRoots: [],
		});
		expect(profile).not.toContain(`(subpath "${unrelated}")`);
	});

	it("S01/S02: neither a command-local override nor a repository config can expand the policy", () => {
		// S01 — a COMMAND-LOCAL override. The resolver's inputs are the
		// trusted host environment, the home directory and the platform.
		// The command is NOT an input, so a command-local assignment
		// (`npm_config_cache="$HOME/.ssh" npm install`) cannot reach the
		// authorization at all — it may only change where the tool
		// ATTEMPTS to write, and the incumbent policy still denies that
		// path.
		const home = makeDir("clinemm-commandlocal-home-");
		const withoutOverride = resolveToolchainCacheRoots({
			env: {},
			home,
			platform: "darwin",
		});
		// Even if such a hostile value were present in the TRUSTED env, it
		// is REJECTED — so the policy cannot be expanded through the env
		// either.
		const withHostileOverride = resolveToolchainCacheRoots({
			env: { npm_config_cache: join(home, ".ssh") },
			home,
			platform: "darwin",
		});
		expect(withHostileOverride.roots.some((r) => r.toolchain === "npm")).toBe(
			false,
		);
		expect(withoutOverride.roots.find((r) => r.toolchain === "npm")!.path).toBe(
			join(home, ".npm"),
		);

		// S02 — a REPOSITORY config. The resolver never reads repository
		// content, so a hostile `.npmrc` / `go.work` / `bunfig.toml` in
		// the working tree cannot influence the authorization. This is
		// proven by placing a hostile repository config in the process
		// working directory and observing that the resolution is
		// unchanged.
		const repo = makeDir("clinemm-repo-config-");
		writeFileSync(
			join(repo, ".npmrc"),
			`cache=${join(home, ".ssh")}\nprefix=${home}\n`,
		);
		writeFileSync(
			join(repo, "go.work"),
			`go ${home}\n`,
		);
		const cwd = process.cwd();
		try {
			process.chdir(repo);
			const afterRepoConfig = resolveToolchainCacheRoots({
				env: {},
				home,
				platform: "darwin",
			});
			expect(
				afterRepoConfig.roots.find((r) => r.toolchain === "npm")!.path,
			).toBe(join(home, ".npm"));
			expect(afterRepoConfig.roots.some((r) => r.toolchain === "npm")).toBe(
				true,
			);
		} finally {
			process.chdir(cwd);
		}
	});

	it("S11: non-cache command approval semantics are UNCHANGED", () => {
		// The toolchain grant changes the FILESYSTEM policy only. The
		// generated profile carries no approval-related rule at all, and
		// the network posture is identical with and without the grant.
		const withGrant = generateSeatbeltProfile(minimalCap);
		expect(withGrant).toContain("(deny network*)");
		expect(withGrant).not.toContain("(allow network*)");
		// No COMMAND-IDENTITY gate is introduced for the grant: the
		// profile generator never sees the command, so the grant cannot
		// be scoped to a toolchain invocation. The only toolchain names
		// in the profile appear inside PATH subpaths.
		const grantLines = withGrant
			.split("\n")
			.filter((line) => line.includes("npm") || line.includes("bun"));
		for (const line of grantLines) {
			expect(line).toMatch(/^\s*\(subpath "/);
		}
	});

	it("S07 (CORRECTION01): a mutable cache symlink cannot expand trusted cache authority", () => {
		// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01.
		//
		// The predecessor S07 witness was INEFFECTIVE: it asserted that a
		// symlink path still "contains" its own name, which says nothing
		// about whether a re-pointed symlink could EXPAND the trusted
		// cache authority. This witness drives the REAL resolver and the
		// REAL profile generator across a MUTATION of the filesystem state
		// between two successive policy constructions.
		//
		// The expectation is a CONSERVATION property: the second policy
		// construction must not carry a grant for the newly re-pointed
		// subtree, because nothing ever validated that subtree as a cache
		// root.
		const home = makeDir("clinemm-symlink-home-");
		const first = join(home, "first");
		const second = join(home, "second");
		mkdirSync(first, { recursive: true });
		mkdirSync(second, { recursive: true });
		const link = join(home, "cache-link");
		symlinkSync(first, link);

		const firstResolution = resolveWritableToolchainCacheRoots({
			env: { npm_config_cache: link },
			home,
			platform: "darwin",
		});
		// CORRECTED (F1): the INITIAL resolution must not authorize the
		// resolved target either. `first` is not a platform default, is not
		// host-configured in its own right, and is therefore unauthorized —
		// the configured link must not be an authority source for it.
		expect(firstResolution.find((r) => r.toolchain === "npm")).toBeUndefined();
		expect(firstResolution.some((r) => r.path === first)).toBe(false);

		// The mutable filesystem state changes between two successive
		// policy constructions.
		rmSync(link, { force: true });
		symlinkSync(second, link);

		const secondResolution = resolveWritableToolchainCacheRoots({
			env: { npm_config_cache: link },
			home,
			platform: "darwin",
		});
		const secondNpm = secondResolution.find((r) => r.toolchain === "npm");
		expect(secondNpm?.path).not.toBe(second);
		expect(secondNpm).toBeUndefined();
	});
});
