/**
 * ACT-CLINEMM-SEATBELT-YARN-HOME-CACHE-AUTHORITY-01
 *
 * Source-level RED/GREEN probe over the REAL production resolver
 * (`resolveToolchainCacheRoots` / `resolveWritableToolchainCacheRoots`) and the
 * REAL profile generator (`generateSeatbeltProfile`).
 *
 * SOURCE-level only: it evaluates the RENDERED SBPL with Seatbelt's
 * last-match-wins semantics. It is NOT a native kernel observation.
 *
 * Run: bun <this file>
 */

import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const rootsMod = await import(
	"/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/sdk/packages/core/src/runtime/sandbox/toolchain-cache-roots.ts"
);
const profileMod = await import(
	"/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/sdk/packages/core/src/runtime/sandbox/macos/seatbelt-profile.ts"
);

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

// Isolated benign fixture home with a validated <HOME>/.yarn storage subtree.
const home = mkdtempSync(join(tmpdir(), "clinemm-yarn-home-probe-"));
mkdirSync(join(home, ".yarn"), { recursive: true });
const canonicalFixtureDotYarn = join(realpathSync(home), ".yarn");

const resolution = rootsMod.resolveToolchainCacheRoots({
	env: {},
	home,
	platform: "darwin",
});
const yarnRoots = resolution.roots.filter(
	(r: { toolchain: string }) => r.toolchain === "yarn",
);
const homeStorage = yarnRoots.find(
	(r: { purpose: string }) => r.purpose === "home-storage",
);

const canonicalRealHome = realpathSync(homedir());
const canonicalDotYarn = join(canonicalRealHome, ".yarn");

const profile = profileMod.generateSeatbeltProfile({
	readonlyRoots: [],
	writableRoots: [],
	network: "deny",
	environment: { mode: "sanitized", allow: [] },
});

const report = {
	act: "ACT-CLINEMM-SEATBELT-YARN-HOME-CACHE-AUTHORITY-01",
	witness: "effective Seatbelt write authority over <HOME>/.yarn, measured at the PROFILE seam via the REAL production resolver + generator",
	source_level_only: true,
	fixture: {
		platform: "darwin",
		canonical_fixture_dot_yarn: canonicalFixtureDotYarn,
	},
	resolver: {
		yarn_roots: yarnRoots,
		admits_home_storage: homeStorage !== undefined,
		yarn_diagnostics: resolution.diagnostics.filter(
			(d: { toolchain: string }) => d.toolchain === "yarn",
		),
	},
	rendered_profile: {
		canonical_real_home: canonicalRealHome,
		contains_dot_yarn_subpath: profile.includes(
			`(subpath "${canonicalDotYarn}")`,
		),
		contains_classic_yarn_cache_subpath: profile.includes(
			`(subpath "${join(canonicalRealHome, "Library", "Caches", "Yarn")}")`,
		),
		write_granted_dot_yarn_berry_cache: writeGrantedFor(
			profile,
			join(canonicalDotYarn, "berry", "cache"),
		),
		write_granted_classic_yarn_cache: writeGrantedFor(
			profile,
			join(canonicalRealHome, "Library", "Caches", "Yarn"),
		),
	},
};

rmSync(home, { recursive: true, force: true });
console.log(JSON.stringify(report, null, 2));
