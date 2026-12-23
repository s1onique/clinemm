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
 * AUTHORIZATION IS POSITIVE (ACT-...-CORRECTION-01 F1)
 * ----------------------------------------------------
 * A root is authorized because it is POSITIVELY classified as one of:
 *
 *   - a DEDICATED STANDARD toolchain cache root (a fixed literal location
 *     published by the toolchain itself, constructed from the trusted home
 *     directory by this module), or
 *   - a TRUSTED HOST-CONFIGURED root declared in the trusted host
 *     environment before the extension host started.
 *
 * Authorization is NEVER inferred from the ABSENCE of a finding produced by
 * inspecting the subtree. The predecessor performed a BOUNDED scan for
 * "protected descendants" and treated not-finding-one as authorization; a
 * bounded scan can only establish a lower bound on what a subtree contains, so
 * that contract failed open on depth exhaustion, entry-budget exhaustion,
 * inaccessible directories and stale memoized results. The scan has been
 * REMOVED from the authorization decision — not replaced with an unbounded
 * recursive walk.
 *
 * PRESERVED EXPLICIT PROTECTED-PATH EXCLUSIONS
 * --------------------------------------------
 * A root is still refused outright when:
 *
 *   1. it is not an ABSOLUTE path;
 *   2. it contains a path-traversal segment;
 *   3. its canonical form is the user's home directory or an ANCESTOR of it
 *      (blanket home access) — this is also what makes the deleted scan
 *      REDUNDANT for real credential stores: every real credential location is
 *      a FIXED home-relative path, so any root that could CONTAIN one is
 *      necessarily the home directory or an ancestor of it;
 *   4. it is the FILESYSTEM ROOT;
 *   5. it IS, or its own path traverses, a protected credential location
 *      (`.ssh`, `.gnupg`, `.aws`, `.kube`, `.docker`, `Keychains`).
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
 * CONFIGURED-PATH SYMLINKS ARE NOT AN AUTHORITY SOURCE (F1 — CORRECTED)
 * ---------------------------------------------------------------------
 * An initially resolved symlink MUST NOT grant write access to an otherwise
 * unauthorized canonical destination merely because the link is a configured
 * cache path. `canonicalizeToolchainPath` still resolves the configured path
 * (Seatbelt matches the resolved vnode), but the resolved destination is NOT
 * thereby authorized: a link is a MUTABLE filesystem object, and creating or
 * re-pointing it must never decide which subtree the sandbox grants.
 *
 * A configured root reached THROUGH a symlink is therefore refused
 * (`rejected-cache-root-symlink-redirect`) unless its canonical destination is
 * INDEPENDENTLY authorized — that is, unless it is (or lies inside) a root
 * this trusted resolution authorized in its own right. Ordinary, NON-SYMLINKED
 * standard locations and trusted host-configured caches are unaffected, as is
 * the full GOMODCACHE grant.
 *
 * GENERAL-PURPOSE SECURE SYMLINK SUPPORT IS EXPLICITLY OUT OF SCOPE. Refusing
 * is the safe direction: a refusal yields an observable diagnostic and a denied
 * write, never a widened sandbox.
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

import { existsSync, lstatSync, realpathSync } from "node:fs";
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
 * True when `candidate` IS `base` or is an ANCESTOR of it.
 */
function isAtOrAbove(candidate: string, base: string): boolean {
	return candidate === base || base.startsWith(`${candidate}${sep}`);
}

/**
 * The configured-path components of `raw` that are SYMLINKS and are NOT part of
 * the trusted platform ANCHOR.
 *
 * WHY THIS EXISTS (ACT-...-CORRECTION-01 F1, CORRECTED)
 * ----------------------------------------------------
 * `canonicalizeToolchainPath` resolves the configured path to what the kernel
 * would match. On its own that turns MUTABLE FILESYSTEM STATE into an AUTHORITY
 * SOURCE: whoever can place (or re-point) a link at a configured cache path
 * would silently decide which subtree the sandbox grants write access to. A
 * link is not an authorization fixture; the CONFIGURATION names a path, not the
 * link's current target.
 *
 * This helper reports the links in the configured path so the resolver can
 * REFUSE a redirected root unless its canonical destination is independently
 * authorized. It deliberately does NOT attempt general-purpose secure symlink
 * support: refusing is the safe direction, and every refusal is reported as a
 * diagnostic.
 *
 * THE ANCHOR IS NOT A REDIRECTION
 * -------------------------------
 * Platform-level aliases above (or at) the trusted home — a mounted-volume
 * alias, `/var` → `/private/var` on darwin, a symlinked home directory — lead to
 * the SAME trusted tree and are infrastructure, not cache redirection.
 */
function cacheSymlinkComponents(
	raw: string,
	rawHome: string,
	canonicalHome: string,
): readonly string[] {
	const segments = raw.split(sep).filter((s) => s.length > 0);
	const found: string[] = [];
	let prefix: string = sep;
	for (const segment of segments) {
		const candidate = join(prefix, segment);
		if (!existsSync(candidate)) break;
		let resolved: string;
		try {
			resolved = realpathSync(candidate);
		} catch {
			break;
		}
		const isTrustedAnchor =
			isAtOrAbove(candidate, rawHome) ||
			isAtOrAbove(candidate, canonicalHome) ||
			isAtOrAbove(resolved, canonicalHome);
		if (!isTrustedAnchor) {
			try {
				if (lstatSync(candidate).isSymbolicLink()) found.push(candidate);
			} catch {
				break;
			}
		}
		prefix = resolved;
	}
	return found;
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
 * The PROCESS-WIDE identity of every ADMITTED cache root.
 *
 * Key: `<toolchain>:<purpose>:<raw configured path>`; value: the
 * canonical path that was validated for it.
 *
 * WHY THIS EXISTS (ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01)
 * ---------------------------------------------------------------------------
 * The filesystem is MUTABLE: between two successive policy constructions a
 * configured path can resolve differently. Without this registry, the mutable
 * filesystem state would INDEPENDENTLY expand the trusted cache authority —
 * the sandbox would grant a subtree nobody ever validated.
 *
 * The registry makes the validated identity STICKY: the first validated
 * canonical path for an admitted configured root is the ONLY canonical path
 * that configuration may ever carry. A later resolution to a DIFFERENT
 * canonical path is refused with a diagnostic.
 *
 * Only roots that reached admission are recorded. A root that was refused
 * because it depends on a symlink (`rejected-cache-root-symlink-redirect`) is
 * never recorded, because it was never authorized (F1, corrected).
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

	/**
	 * One configured cache root, BEFORE authorization.
	 *
	 * Collection is DEFERRED so authorization can be decided in two phases:
	 * the ordinary (non-symlink-redirected) roots first, then the
	 * symlink-redirected ones evaluated against that independently authorized
	 * set. This is a deferral, not a scan: nothing about a subtree is
	 * inspected.
	 */
	interface PendingCacheRoot {
		readonly toolchain: string;
		readonly purpose: string;
		readonly raw: string | undefined;
		readonly source: "platform_default" | "host_env";
		readonly writable: boolean;
	}
	const pending: PendingCacheRoot[] = [];

	const accept = (
		toolchain: string,
		purpose: string,
		raw: string | undefined,
		source: "platform_default" | "host_env",
		writable: boolean,
	): void => {
		pending.push({ toolchain, purpose, raw, source, writable });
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

	// Yarn — effective package cache (Yarn Classic on macOS:
	// `<HOME>/Library/Caches/Yarn`).
	acceptWithOverride(
		"yarn",
		"cache",
		env.YARN_CACHE_FOLDER,
		isMac
			? join(canonicalHome, "Library", "Caches", "Yarn")
			: join(canonicalHome, ".cache", "yarn"),
		true,
	);

	// ACT-CLINEMM-SEATBELT-YARN-HOME-CACHE-AUTHORITY-01:
	// Yarn's USER-HOME STORAGE DIRECTORY (`<HOME>/.yarn`) on macOS.
	//
	// Modern Yarn (Berry) keeps its GLOBAL STORAGE DIRECTORY — and its
	// per-user configuration/state — at `<HOME>/.yarn`, a location DISTINCT
	// from the Yarn Classic package cache above. Ordinary Yarn operations on
	// macOS therefore attempt file operations under `<HOME>/.yarn` that the
	// incumbent profile DENIES, because the incumbent resolver never declared
	// that subtree. This root is ADDITIVE: the Classic cache above and every
	// trusted host override (`YARN_CACHE_FOLDER`) are preserved unchanged.
	//
	// TRUST: this is a DEDICATED STANDARD toolchain-storage location built
	// from the trusted host home directory by this module — the same positive
	// authorization class as every other platform default, and NOT a general
	// home-directory grant. Only this exact validated directory (and its
	// descendants) is admitted: the ordinary validation below still applies
	// (canonicalization, home-or-ancestor rejection, filesystem-root
	// rejection, protected-path exclusion and symlink-redirect refusal), so a
	// `.yarn` that resolves outside the approved user-home boundary or cannot
	// be safely admitted FAILS CLOSED with a diagnostic.
	//
	// macOS ONLY: no equivalent default is introduced for other platforms.
	if (isMac) {
		accept(
			"yarn",
			"home-storage",
			join(canonicalHome, ".yarn"),
			"platform_default",
			true,
		);
	}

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

	// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (F1, CORRECTED):
	// AUTHORIZATION IS POSITIVE AND THE CONFIGURED PATH IS NOT AN AUTHORITY
	// SOURCE FOR WHATEVER A SYMLINK RESOLVES TO.
	//
	// An initially resolved symlink MUST NOT grant write access to an otherwise
	// unauthorized canonical destination merely because the link is a configured
	// cache path. Trust follows the AUTHORIZING FIXTURE: a dedicated standard
	// location, or a host-level configuration value. A link at that path is a
	// MUTABLE filesystem object — creating or re-pointing it must never decide
	// which subtree the sandbox grants.
	//
	// PHASE 1 admits the ordinary, non-redirected roots. They are the
	// INDEPENDENTLY AUTHORIZED canonical set.
	// PHASE 2 admits a symlink-redirected root ONLY when its canonical
	// destination is independently authorized (it IS, or lies inside, a root
	// admitted in phase 1) — such a link adds no authority. Every other
	// redirected root is REFUSED, with an observable diagnostic.
	//
	// General-purpose secure symlink support is deliberately NOT implemented;
	// refusing is the safe direction and remains the whole contract for now.
	const inspectPending = (
		candidate: PendingCacheRoot,
	): { readonly canonical: string; readonly redirected: boolean } | undefined => {
		const { toolchain, purpose, raw } = candidate;
		if (!raw) {
			diagnostics.push({
				toolchain,
				purpose,
				reason: "unresolved-no-location",
			});
			return undefined;
		}
		if (!isAbsolute(raw)) {
			diagnostics.push({ toolchain, purpose, reason: "rejected-not-absolute" });
			return undefined;
		}
		const canonical = canonicalizeToolchainPath(raw);
		if (!canonical) {
			diagnostics.push({
				toolchain,
				purpose,
				reason: "rejected-uncanonicalizable",
			});
			return undefined;
		}
		if (isHomeOrHomeAncestor(canonical, canonicalHome)) {
			diagnostics.push({
				toolchain,
				purpose,
				reason: "rejected-home-or-home-ancestor",
			});
			return undefined;
		}
		if (isFilesystemRoot(canonical)) {
			diagnostics.push({
				toolchain,
				purpose,
				reason: "rejected-filesystem-root",
			});
			return undefined;
		}
		if (isProtectedLocation(canonical)) {
			diagnostics.push({
				toolchain,
				purpose,
				reason: "rejected-protected-credential-location",
			});
			return undefined;
		}
		return {
			canonical,
			redirected: cacheSymlinkComponents(raw, rawHome, canonicalHome).length > 0,
		};
	};

	const admit = (
		candidate: PendingCacheRoot,
		canonical: string,
	): boolean => {
		const { toolchain, purpose, raw, source, writable } = candidate;
		// ACT-...-CORRECTION-01 (C4): the validated identity of an admitted
		// cache root is STICKY. A mutable filesystem state must never
		// independently expand the trusted cache authority, so a later
		// resolution to a DIFFERENT canonical path is refused.
		const identityKey = `${toolchain}:${purpose}:${raw}`;
		const approved = approvedCacheRootIdentities.get(identityKey);
		if (approved !== undefined && approved !== canonical) {
			diagnostics.push({
				toolchain,
				purpose,
				reason: "rejected-cache-root-identity-changed",
			});
			return false;
		}
		approvedCacheRootIdentities.set(identityKey, canonical);
		roots.push({ toolchain, purpose, path: canonical, writable, source });
		return true;
	};

	// PHASE 1 — the ordinary case, which defines the independently authorized
	// canonical set.
	const independentlyAuthorized: string[] = [];
	const redirected: {
		readonly candidate: PendingCacheRoot;
		readonly canonical: string;
	}[] = [];
	for (const candidate of pending) {
		const inspected = inspectPending(candidate);
		if (!inspected) continue;
		if (inspected.redirected) {
			redirected.push({ candidate, canonical: inspected.canonical });
			continue;
		}
		if (admit(candidate, inspected.canonical)) {
			independentlyAuthorized.push(inspected.canonical);
		}
	}

	// PHASE 2 — the bounded symlink exception.
	for (const entry of redirected) {
		const { toolchain, purpose } = entry.candidate;
		const authorized = independentlyAuthorized.some(
			(root) =>
				entry.canonical === root || entry.canonical.startsWith(`${root}${sep}`),
		);
		if (!authorized) {
			diagnostics.push({
				toolchain,
				purpose,
				reason: "rejected-cache-root-symlink-redirect",
			});
			continue;
		}
		admit(entry.candidate, entry.canonical);
	}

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
