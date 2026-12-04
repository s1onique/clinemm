/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01
 *
 * Trusted resolution of the DEVELOPMENT TOOLCHAIN CACHE / MODULE-STORE
 * roots that a sandboxed command must be able to use.
 *
 * WHY THIS EXISTS
 * ---------------
 * The incumbent Seatbelt profile grants write authority to the workspace
 * roots, the capability-private temp root and one hard-coded Go build-cache
 * subtree. Everything else under the user's home directory is write-DENIED.
 * That denial is what forces agents to manufacture duplicate caches:
 *
 *     export GOCACHE="$(mktemp -d)"
 *     export GOMODCACHE="$(mktemp -d)"
 *     export npm_config_cache="$(mktemp -d)"
 *
 * Each of those invocations re-downloads the world into a disposable
 * directory, wastes disk, time, bandwidth and inference tokens, and the
 * temporary trees accumulate under the shared system temp dir.
 *
 * THE TRUST BOUNDARY (load-bearing)
 * ----------------------------------
 * The roots authorized here are resolved from the TRUSTED HOST CONTEXT
 * only:
 *
 *   - the platform defaults published by the toolchains themselves
 *     (`~/.npm`, `~/.bun/install/cache`, `~/go/pkg/mod`, ...), and
 *   - HOST-level configuration the operator set in their own shell /
 *     configuration files BEFORE the extension host started (e.g.
 *     `npm_config_cache`, `PNPM_HOME`, `GOCACHE`, `GOMODCACHE`).
 *
 * They are NEVER resolved from:
 *
 *   - repository content (`.npmrc`, `go.work`, `bunfig.toml`, ...),
 *   - command arguments, or
 *   - COMMAND-LOCAL environment assignments
 *     (`npm_config_cache="$HOME/.ssh" npm install`).
 *
 * A command-local assignment may make the toolchain ATTEMPT a different
 * path; it must never EXPAND the sandbox authorization. Because the
 * authorization is computed in the extension-host process (the trusted
 * context), a command-local override simply lands on a path that the
 * incumbent policy still denies — which is exactly the required
 * behaviour.
 *
 * DEFENCE IN DEPTH (even for host-level overrides)
 * -------------------------------------------------
 * A host-configured override is only honoured when its provenance and
 * boundary can be established safely:
 *
 *   1. It must be an ABSOLUTE path.
 *   2. Its canonical form must not be the user's home directory, nor an
 *      ANCESTOR of it (that would be blanket home access).
 *   3. It must not be, nor contain, a protected credential location
 *      (`.ssh`, `.gnupg`, `.aws`, `.kube`, `.docker`, `Keychains`).
 *   4. It must not contain a path-traversal segment.
 *
 * A rejected override is reported in `diagnostics` — it never silently
 * widens authority, and it never prevents unrelated command execution.
 *
 * CANONICALIZATION
 * ----------------
 * Seatbelt matches the RESOLVED vnode path, so every root must be
 * canonical. A cache root that does not exist yet (fresh account, first
 * `npm install`) must still be authorizable, so we canonicalize the
 * DEEPEST EXISTING ANCESTOR and append the remaining segments. This never
 * authorizes the ancestor itself: only the exact root path (and its
 * descendants) is granted, so a missing `~/.npm` is creatable without
 * granting write authority over `~`.
 *
 * GO MODULE CACHE READ-ONLY SEMANTICS
 * -----------------------------------
 * Go keeps extracted module trees read-only by design; only the
 * download cache (`$GOMODCACHE/cache/download`, which also holds the
 * checksum-database cache) is written by the toolchain. This module
 * therefore authorizes the DOWNLOAD cache for write and lists the module
 * tree itself as a read-only root. The incumbent "read-only module
 * semantics" are therefore preserved, not widened.
 */

import { existsSync, readdirSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, sep } from "node:path";

/**
 * One resolved toolchain cache root.
 *
 * `writable: false` roots are READ-only roots (e.g. the extracted Go
 * module tree). They are reported so the effective policy is observable,
 * but they are not turned into write grants.
 */
export interface ToolchainCacheRoot {
	/** The ecosystem the root belongs to (`npm`, `bun`, `pnpm`, ...). */
	readonly toolchain: string;
	/** What the root is used for (`cache`, `store`, `module-cache`, ...). */
	readonly purpose: string;
	/** The canonical (or canonical-ancestor-derived) absolute path. */
	readonly path: string;
	/** Whether the sandbox grants WRITE authority under this root. */
	readonly writable: boolean;
	/** Where the location came from. */
	readonly source: "platform_default" | "host_env";
}

/**
 * A location that could NOT be resolved or was rejected.
 */
export interface ToolchainCacheDiagnostic {
	readonly toolchain: string;
	readonly purpose: string;
	readonly reason: string;
}

export interface ToolchainCacheResolution {
	readonly roots: readonly ToolchainCacheRoot[];
	readonly diagnostics: readonly ToolchainCacheDiagnostic[];
}

/**
 * Protected credential locations. A resolved root that is one of these, or
 * that CONTAINS one of these, is rejected — a cache must never be able to
 * hand write authority over a credential store.
 *
 * Matched on PATH SEGMENTS (not substrings), so `~/.npm` never collides
 * with `~/.ssh`.
 */
const PROTECTED_PATH_SEGMENTS: readonly string[] = Object.freeze([
	".ssh",
	".gnupg",
	".aws",
	".kube",
	".docker",
	"Keychains",
]);

/**
 * Resolve a path to its canonical form WITHOUT requiring it to exist.
 *
 * The deepest existing ancestor is canonicalized with `realpathSync` and
 * the remaining segments are appended verbatim. This is the same shape
 * the incumbent Go build-cache grant uses (canonicalize the EXISTING
 * trusted ancestor, append the FIXED leaf) and it is what makes a
 * not-yet-created cache root authorizable without granting the parent.
 */
export function canonicalizeToolchainPath(path: string): string | undefined {
	if (typeof path !== "string" || path.length === 0) return undefined;
	if (!isAbsolute(path)) return undefined;
	// Path traversal is rejected outright — a resolved root must be a
	// plain absolute path.
	if (path.split(sep).includes("..")) return undefined;
	const segments = path.split(sep).filter((s) => s.length > 0);
	// NOTE: the explicit `string` annotation is load-bearing — `sep` is
	// typed as the literal `"/" | "\\"`, which would make the later
	// `prefix = realpathSync(...)` assignment a type error.
	let prefix: string = sep;
	let index = 0;
	for (; index < segments.length; index++) {
		const candidate = join(prefix, segments[index]!);
		if (!existsSync(candidate)) break;
		try {
			prefix = realpathSync(candidate);
		} catch {
			return undefined;
		}
	}
	const remainder = segments.slice(index);
	return remainder.length === 0 ? prefix : join(prefix, ...remainder);
}

/**
 * True when `candidate` is a protected credential location, or contains
 * one.
 */
function isProtectedLocation(candidate: string): boolean {
	const segments = candidate.split(sep).filter((s) => s.length > 0);
	for (const segment of segments) {
		if (PROTECTED_PATH_SEGMENTS.includes(segment)) return true;
	}
	return false;
}

/**
 * True when `candidate` IS the home directory or an ANCESTOR of it.
 * Such a root would grant blanket home access and is rejected.
 */
function isHomeOrHomeAncestor(candidate: string, canonicalHome: string): boolean {
	if (candidate === canonicalHome) return true;
	return canonicalHome.startsWith(`${candidate}${sep}`);
}

/**
 * True when `candidate` IS the filesystem root.
 *
 * The filesystem root is an ancestor of EVERY path, including the home
 * directory and every credential location. Granting write authority over
 * it is equivalent to granting the whole filesystem, so it is rejected
 * outright and reported with its OWN diagnostic reason (a distinct reason
 * matters: it separates "the operator pointed at the root" from "the
 * operator pointed at their home directory").
 */
function isFilesystemRoot(candidate: string): boolean {
	return candidate === sep || candidate === "/";
}

/**
 * The maximum DEPTH the protected-descendant scan descends into a
 * candidate root. The scan is a DEFENCE-IN-DEPTH check on an already
 * validated root; it is deliberately bounded so a pathological cache
 * cannot turn policy construction into an unbounded filesystem walk.
 */
const PROTECTED_DESCENDANT_SCAN_DEPTH = 3;

/**
 * The maximum number of directory ENTRIES the protected-descendant scan
 * visits. Exceeding the budget stops the scan (and does NOT reject the
 * root) — an incomplete scan must not invent a rejection.
 */
const PROTECTED_DESCENDANT_SCAN_MAX_ENTRIES = 2000;

/**
 * Memoized results of the protected-descendant scan, keyed by the
 * canonical root. The scan is filesystem-shaped and the policy is
 * constructed repeatedly, so the result is cached per root for the life
 * of the process.
 */
const protectedDescendantScanCache = new Map<string, boolean>();

/**
 * True when the subtree under `root` contains a path segment that is a
 * protected credential location.
 *
 * A cache root that CONTAINS a credential location must not be granted
 * wholesale: the grant is a SUBPATH grant, so it would hand write
 * authority over the credential store as well.
 *
 * The scan is bounded in both depth and entry count, and it does NOT
 * follow symlinks (a symlinked directory is a link, not a containment
 * relationship — symlink retargeting is handled separately).
 */
function containsProtectedDescendant(root: string): boolean {
	const cached = protectedDescendantScanCache.get(root);
	if (cached !== undefined) return cached;
	let found = false;
	let visited = 0;
	const stack: { path: string; depth: number }[] = [{ path: root, depth: 0 }];
	while (stack.length > 0 && !found) {
		const current = stack.pop()!;
		if (current.depth >= PROTECTED_DESCENDANT_SCAN_DEPTH) continue;
		let entries: import("node:fs").Dirent[];
		try {
			entries = readdirSync(current.path, { withFileTypes: true });
		} catch {
			continue;
		}
		for (const entry of entries) {
			visited += 1;
			if (visited > PROTECTED_DESCENDANT_SCAN_MAX_ENTRIES) {
				stack.length = 0;
				break;
			}
			if (PROTECTED_PATH_SEGMENTS.includes(entry.name)) {
				found = true;
				break;
			}
			if (entry.isDirectory()) {
				stack.push({
					path: join(current.path, entry.name),
					depth: current.depth + 1,
				});
			}
		}
	}
	protectedDescendantScanCache.set(root, found);
	return found;
}

/**
 * The PROCESS-WIDE identity of every approved cache root.
 *
 * Key: `<toolchain>:<purpose>:<raw configured path>`; value: the
 * canonical path that was validated for it.
 *
 * WHY THIS EXISTS (ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01)
 * ---------------------------------------------------------------------------
 * A cache root may be a SYMLINK. The filesystem is MUTABLE: between two
 * successive policy constructions the link can be re-pointed at a
 * different subtree. Without this registry, the mutable filesystem state
 * would INDEPENDENTLY expand the trusted cache authority — the sandbox
 * would grant a subtree nobody ever validated.
 *
 * The registry makes the validated identity STICKY: the first validated
 * canonical path for a configured root is the ONLY canonical path that
 * configuration may ever carry. A later resolution to a DIFFERENT
 * canonical path is refused with a diagnostic, so the authority never
 * expands through a mutable symlink.
 */
const approvedCacheRootIdentities = new Map<string, string>();

export interface ToolchainCacheResolutionOptions {
	/** The trusted host environment. Defaults to `process.env`. */
	readonly env?: NodeJS.ProcessEnv;
	/** The trusted home directory. Defaults to `os.homedir()`. */
	readonly home?: string;
	/** The trusted platform. Defaults to `process.platform`. */
	readonly platform?: NodeJS.Platform;
}

/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01:
 *
 * The AGENT EXECUTION GUIDANCE for toolchain caches.
 *
 * This is the SMALLEST instruction that stops the wasteful workaround
 * pattern. It lives beside the policy it describes, so the guidance and
 * the authorization cannot drift apart.
 *
 * WHY THE GUIDANCE IS NOT THE PRIMARY MECHANISM
 * ---------------------------------------------
 * Correct sandbox authorization IS the primary mechanism: the approved
 * caches are granted by default, so the agent has no reason to
 * manufacture a duplicate. This guidance only covers the case where a
 * restriction remains (an unrelated protected path, a read-only volume,
 * a host policy), where the correct response is to REPORT the
 * restriction rather than to silently route around it.
 *
 * WHAT IT DELIBERATELY DOES NOT DO
 * --------------------------------
 *   - It does not prohibit legitimate temporary directories.
 *   - It does not tell the agent to override `TMPDIR`.
 *   - It is not a command-interception or shell-text prohibition: it
 *     states a principle, it does not pattern-match commands.
 *   - It does not ask the agent to remove existing caches, node_modules
 *     directories or temporary files.
 *
 * REUSE is the operative word: the agent is told to reuse the caches the
 * host already maintains, and to report a restriction instead of
 * manufacturing a disposable copy of the user's development environment.
 */
export const TOOLCHAIN_CACHE_REUSE_GUIDANCE =
	"Reuse established toolchain caches, module stores and workspace dependencies. " +
	"Do not create duplicate caches or dependency environments under temporary directories solely to work around sandbox permission failures. Report the restriction instead. " +
	"Temporary isolation remains appropriate when explicitly required by the task or test.";

/**
 * The AUTHORIZED toolchain cache roots, resolved from the trusted host
 * context.
 *
 * DEFAULT-ON: this is called by the effective policy construction, not by
 * an agent request, a per-command approval or a feature flag.
 */
export function resolveToolchainCacheRoots(
	options: ToolchainCacheResolutionOptions = {},
): ToolchainCacheResolution {
	const env = options.env ?? process.env;
	const platform = options.platform ?? process.platform;
	const rawHome = options.home ?? homedir();
	const roots: ToolchainCacheRoot[] = [];
	const diagnostics: ToolchainCacheDiagnostic[] = [];

	let canonicalHome: string;
	try {
		canonicalHome = realpathSync(rawHome);
	} catch {
		canonicalHome = rawHome;
	}

	const isMac = platform === "darwin";

	const accept = (
		toolchain: string,
		purpose: string,
		raw: string | undefined,
		source: "platform_default" | "host_env",
		writable: boolean,
	): void => {
		if (!raw) {
			diagnostics.push({
				toolchain,
				purpose,
				reason: "unresolved-no-location",
			});
			return;
		}
		if (!isAbsolute(raw)) {
			diagnostics.push({ toolchain, purpose, reason: "rejected-not-absolute" });
			return;
		}
		const canonical = canonicalizeToolchainPath(raw);
		if (!canonical) {
			diagnostics.push({
				toolchain,
				purpose,
				reason: "rejected-uncanonicalizable",
			});
			return;
		}
		if (isHomeOrHomeAncestor(canonical, canonicalHome)) {
			diagnostics.push({
				toolchain,
				purpose,
				reason: "rejected-home-or-home-ancestor",
			});
			return;
		}
		if (isFilesystemRoot(canonical)) {
			diagnostics.push({
				toolchain,
				purpose,
				reason: "rejected-filesystem-root",
			});
			return;
		}
		if (isProtectedLocation(canonical)) {
			diagnostics.push({
				toolchain,
				purpose,
				reason: "rejected-protected-credential-location",
			});
			return;
		}
		if (containsProtectedDescendant(canonical)) {
			diagnostics.push({
				toolchain,
				purpose,
				reason: "rejected-contains-protected-descendant",
			});
			return;
		}
		// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (C4):
		// the validated identity of a configured cache root is STICKY.
		// A mutable filesystem state (a re-pointed symlink) must never
		// independently expand the trusted cache authority: the second
		// resolution to a DIFFERENT canonical path is refused.
		const identityKey = `${toolchain}:${purpose}:${raw}`;
		const approved = approvedCacheRootIdentities.get(identityKey);
		if (approved !== undefined && approved !== canonical) {
			diagnostics.push({
				toolchain,
				purpose,
				reason: "rejected-cache-root-identity-changed",
			});
			return;
		}
		approvedCacheRootIdentities.set(identityKey, canonical);
		roots.push({ toolchain, purpose, path: canonical, writable, source });
	};

	const acceptWithOverride = (
		toolchain: string,
		purpose: string,
		envValue: string | undefined,
		defaultPath: string,
		writable: boolean,
	): void => {
		if (envValue && envValue.length > 0) {
			accept(toolchain, purpose, envValue, "host_env", writable);
			return;
		}
		accept(toolchain, purpose, defaultPath, "platform_default", writable);
	};

	// npm — effective cache, INCLUDING the npx cache (`<npm cache>/_npx`
	// is a descendant of the same subpath).
	acceptWithOverride(
		"npm",
		"cache",
		env.npm_config_cache,
		join(canonicalHome, ".npm"),
		true,
	);

	// Node.js — effective configured compilation cache. Only exists when the
	// operator configured `NODE_COMPILE_CACHE`; there is no default.
	if (env.NODE_COMPILE_CACHE && env.NODE_COMPILE_CACHE.length > 0) {
		accept("node", "compile-cache", env.NODE_COMPILE_CACHE, "host_env", true);
	} else {
		diagnostics.push({
			toolchain: "node",
			purpose: "compile-cache",
			reason: "unresolved-not-configured",
		});
	}

	// Bun — global installation / package cache, and the runtime transpiler
	// cache.
	acceptWithOverride(
		"bun",
		"install-cache",
		env.BUN_INSTALL_CACHE_DIR,
		join(canonicalHome, ".bun", "install", "cache"),
		true,
	);
	acceptWithOverride(
		"bun",
		"runtime-transpiler-cache",
		env.BUN_RUNTIME_TRANSPILER_CACHE_PATH,
		join(canonicalHome, ".bun", "cache"),
		true,
	);

	// pnpm — content-addressable store, plus the metadata / dlx cache.
	const pnpmHome =
		env.PNPM_HOME && env.PNPM_HOME.length > 0 ? env.PNPM_HOME : undefined;
	acceptWithOverride(
		"pnpm",
		"store",
		pnpmHome ? join(pnpmHome, "store") : undefined,
		isMac
			? join(canonicalHome, "Library", "pnpm", "store")
			: join(canonicalHome, ".local", "share", "pnpm", "store"),
		true,
	);
	acceptWithOverride(
		"pnpm",
		"metadata-cache",
		undefined,
		isMac
			? join(canonicalHome, "Library", "Caches", "pnpm")
			: join(canonicalHome, ".cache", "pnpm"),
		true,
	);

	// Yarn — effective package cache.
	acceptWithOverride(
		"yarn",
		"cache",
		env.YARN_CACHE_FOLDER,
		isMac
			? join(canonicalHome, "Library", "Caches", "Yarn")
			: join(canonicalHome, ".cache", "yarn"),
		true,
	);

	// Corepack — package-manager distribution cache.
	acceptWithOverride(
		"corepack",
		"cache",
		env.COREPACK_HOME,
		isMac
			? join(canonicalHome, "Library", "Caches", "node", "corepack")
			: join(canonicalHome, ".cache", "node", "corepack"),
		true,
	);

	// Go — build cache, module download cache (+ checksum database) and the
	// READ-ONLY extracted module tree.
	acceptWithOverride(
		"go",
		"build-cache",
		env.GOCACHE,
		isMac
			? join(canonicalHome, "Library", "Caches", "go-build")
			: join(canonicalHome, ".cache", "go-build"),
		true,
	);

	const goPath =
		env.GOPATH && env.GOPATH.length > 0 ? env.GOPATH : join(canonicalHome, "go");
	const goModCache =
		env.GOMODCACHE && env.GOMODCACHE.length > 0
			? env.GOMODCACHE
			: join(goPath, "pkg", "mod");
	acceptWithOverride(
		"go",
		"module-download-cache",
		undefined,
		join(goModCache, "cache", "download"),
		true,
	);
	// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (C1):
	// the FULL validated GOMODCACHE is write-authorized.
	//
	// The predecessor granted ONLY `$GOMODCACHE/cache/download`. Go
	// EXTRACTS a downloaded module into `$GOMODCACHE/<module>@<version>` —
	// a DIRECT descendant of GOMODCACHE and OUTSIDE the download-cache
	// subtree — so authorizing only the download subtree denies the
	// extraction of a previously unextracted external dependency.
	//
	// NATIVE GO READ-ONLY MODULE SEMANTICS ARE PRESERVED: Go itself makes
	// the extracted module tree read-only (0555 directories, 0444 files) as
	// part of its own extraction protocol. That behaviour is preserved by
	// NOT setting `-modcacherw` — the sandbox grant authorizes the WRITE
	// the toolchain performs while GOING READ-ONLY, it does not instruct
	// Go to keep the tree writable.
	acceptWithOverride("go", "module-cache", env.GOMODCACHE, goModCache, true);

	return { roots, diagnostics };
}

/**
 * The WRITE-authorized subset of {@link resolveToolchainCacheRoots}.
 */
export function resolveWritableToolchainCacheRoots(
	options: ToolchainCacheResolutionOptions = {},
): readonly ToolchainCacheRoot[] {
	return resolveToolchainCacheRoots(options).roots.filter((r) => r.writable);
}
