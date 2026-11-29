/**
 * factory/scripts/fwl02/output-destination.ts
 *
 * ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01 (W7B) — bounded generator output
 * authority.
 *
 * PROBLEM
 *   `factory/scripts/fwl02/generate.ts` accepts `--out-dir <path>` and then
 *   RECURSIVELY REMOVES that path before writing the package into it. The
 *   resolver accepted an arbitrary caller-selected path, so the recursive
 *   deletion was reachable against the repository root, an ancestor of the
 *   repository, the canonical ledger, the evidence directory, or any unrelated
 *   non-empty directory. The generator's own output was the only thing it was
 *   supposed to be able to remove.
 *
 * CONTRACT
 *   A REDIRECTED generation (`--out-dir`) may only target a SAFELY ESTABLISHED
 *   FRESH OR EMPTY output destination. The generator never recursively deletes
 *   a caller-selected directory. Unsafe destinations are REJECTED BEFORE ANY
 *   MUTATION — the resolver runs before a single byte is written or removed.
 *
 *   The DEFAULT destination (the committed historical package directory) keeps
 *   its own, separate, DELIBERATE contract: the generator owns that directory
 *   and regenerates it in place. That existing historical package regeneration
 *   contract is NOT broadened by this correction and is not reachable through
 *   `--out-dir`.
 */

import { lstatSync, readdirSync, type Stats } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";

/**
 * The committed historical package directory, relative to the repository root.
 *
 * This is the ONLY destination the generator may remove recursively, and it
 * may do so only when it was NOT selected through `--out-dir`.
 */
export const COMMITTED_PACKAGE_RELATIVE = ".factory/migration/FWL02";

/**
 * Repository-relative paths that must never be selected as a redirected
 * output destination, because they hold protected state.
 */
export const PROTECTED_RELATIVE_PATHS = [
	".leamas/ledger",
	".factory/evidence",
	".factory/epics",
	".factory/generated",
	".factory/intake",
	".factory/migration",
	".factory/tmp",
	".factory/acts",
] as const;

/** Files (not directories) that must never be selected as a destination. */
export const PROTECTED_RELATIVE_FILES = [
	".factory/epic-board.md",
	"AGENTS.md",
] as const;

/** The reason codes a rejection can carry. */
export type UnsafeDestinationReason =
	| "MISSING_ARGUMENT"
	| "INSIDE_REPOSITORY"
	| "REPOSITORY_ROOT"
	| "REPOSITORY_ANCESTOR"
	| "PROTECTED_PATH"
	| "NON_EMPTY_DIRECTORY"
	| "SYMLINK"
	| "NOT_A_DIRECTORY";

/** A rejected destination. */
export class UnsafeOutputDestinationError extends Error {
	readonly reason: UnsafeDestinationReason;
	readonly destination: string;

	constructor(
		reason: UnsafeDestinationReason,
		destination: string,
		detail: string,
	) {
		super(
			`refusing to use output destination '${destination}': ${detail} (${reason})`,
		);
		this.name = "UnsafeOutputDestinationError";
		this.reason = reason;
		this.destination = destination;
	}
}

/**
 * Normalize a path for comparison.
 *
 * `resolve` collapses `.`/`..` and makes the path absolute. A trailing
 * separator is removed so `/a/b/` and `/a/b` compare equal.
 */
export function normalize(path: string): string {
	const resolved = resolve(path);
	return resolved.length > 1 && resolved.endsWith(sep)
		? resolved.slice(0, -1)
		: resolved;
}

/**
 * Is `candidate` the same path as `reference`, or nested inside it?
 */
function isSameOrInside(candidate: string, reference: string): boolean {
	if (candidate === reference) {
		return true;
	}
	return candidate.startsWith(
		reference.endsWith(sep) ? reference : `${reference}${sep}`,
	);
}

/**
 * Describe what is known about an existing path.
 */
export function describeExistingPath(
	path: string,
): "missing" | "directory" | "file" | "symlink" {
	let stats: Stats;
	try {
		stats = lstatSync(path);
	} catch {
		return "missing";
	}
	if (stats.isSymbolicLink()) {
		return "symlink";
	}
	return stats.isDirectory() ? "directory" : "file";
}

/**
 * The resolved, validated output destination and how the generator may write
 * to it.
 */
export type OutputDestination = {
	/** The absolute, normalized destination path. */
	readonly path: string;
	/**
	 * `true` when the destination is the committed historical package
	 * directory selected WITHOUT `--out-dir`.
	 *
	 * Only then may the generator remove the destination recursively. A
	 * redirected destination is always written into, never removed.
	 */
	readonly ownsDestination: boolean;
	/**
	 * `true` when the destination already exists and is empty. A redirected
	 * destination may be either missing or empty; it may never be non-empty.
	 */
	readonly existed: boolean;
};

/**
 * Resolve and validate the generator's output destination.
 *
 * @param repoRoot The absolute repository root.
 * @param outDirArg The raw `--out-dir` value, or `null` when the flag was
 *   not supplied (the committed historical package is used).
 */
export function resolveOutputDestination(
	repoRoot: string,
	outDirArg: string | null,
): OutputDestination {
	const repoRootNormalized = normalize(repoRoot);
	const committed = normalize(
		join(repoRootNormalized, COMMITTED_PACKAGE_RELATIVE),
	);

	// --- The default (no --out-dir) destination --------------------------
	if (outDirArg === null) {
		return {
			path: committed,
			// The committed historical package is the generator's own output.
			// The DELIBERATE historical package regeneration contract (remove
			// and rewrite in place) applies here and ONLY here.
			ownsDestination: true,
			existed: describeExistingPath(committed) === "directory",
		};
	}

	// --- A redirected destination ----------------------------------------
	if (outDirArg.trim() === "") {
		throw new UnsafeOutputDestinationError(
			"MISSING_ARGUMENT",
			outDirArg,
			"--out-dir requires a directory path",
		);
	}

	const candidate = normalize(
		isAbsolute(outDirArg) ? outDirArg : join(repoRootNormalized, outDirArg),
	);

	// 1. The repository root itself is never a valid destination.
	if (candidate === repoRootNormalized) {
		throw new UnsafeOutputDestinationError(
			"REPOSITORY_ROOT",
			candidate,
			"the repository root is never a valid output destination",
		);
	}

	// 2. An ancestor of the repository root is never a valid destination:
	//    the generator would delete the whole checkout tree.
	if (isSameOrInside(repoRootNormalized, candidate)) {
		throw new UnsafeOutputDestinationError(
			"REPOSITORY_ANCESTOR",
			candidate,
			"an ancestor of the repository root is never a valid output destination",
		);
	}

	// 3. Protected repository paths can never be a destination. Checked
	//    against the resolved target so the rejection reason is precise.
	for (const relative of PROTECTED_RELATIVE_PATHS) {
		const protectedPath = normalize(join(repoRootNormalized, relative));
		if (isSameOrInside(candidate, protectedPath)) {
			throw new UnsafeOutputDestinationError(
				"PROTECTED_PATH",
				candidate,
				`'${relative}' holds protected state and can never be an output destination`,
			);
		}
	}
	for (const relative of PROTECTED_RELATIVE_FILES) {
		const protectedPath = normalize(join(repoRootNormalized, relative));
		if (candidate === protectedPath) {
			throw new UnsafeOutputDestinationError(
				"PROTECTED_PATH",
				candidate,
				`'${relative}' holds protected state and can never be an output destination`,
			);
		}
	}

	// 4. Any other path inside the repository is rejected outright: a
	//    redirected destination is for a DISPOSABLE, OUT-OF-TREE location.
	//    The committed package is reachable only through the default path.
	if (isSameOrInside(candidate, repoRootNormalized)) {
		throw new UnsafeOutputDestinationError(
			"INSIDE_REPOSITORY",
			candidate,
			"a redirected output destination must be outside the repository",
		);
	}

	// 5. A symlink destination is rejected: the generator would otherwise
	//    write through the link into an arbitrary, unverified location.
	const existing = describeExistingPath(candidate);
	if (existing === "symlink") {
		throw new UnsafeOutputDestinationError(
			"SYMLINK",
			candidate,
			"a symlink destination is not a safely established output destination",
		);
	}

	// 6. An existing file is not a destination.
	if (existing === "file") {
		throw new UnsafeOutputDestinationError(
			"NOT_A_DIRECTORY",
			candidate,
			"the destination exists and is not a directory",
		);
	}

	// 7. An existing directory must be EMPTY. A non-empty directory is not
	//    safely established: the generator would have to remove it, which is
	//    exactly the arbitrary recursive deletion this correction removes.
	if (existing === "directory") {
		const entries = readdirSync(candidate);
		if (entries.length > 0) {
			throw new UnsafeOutputDestinationError(
				"NON_EMPTY_DIRECTORY",
				candidate,
				"an existing output destination must be empty",
			);
		}
		return {
			path: candidate,
			ownsDestination: false,
			existed: true,
		};
	}

	// 8. A missing destination is a safely established FRESH destination.
	return {
		path: candidate,
		ownsDestination: false,
		existed: false,
	};
}

/** `isAbsolute` without importing the whole `path` surface twice. */
function isAbsolute(path: string): boolean {
	return path.startsWith(sep) || /^[A-Za-z]:[\\/]/.test(path);
}

/**
 * The parent directory of a destination, or `null` at the filesystem root.
 * Exported for the negative-control tests.
 */
export function parentOf(path: string): string | null {
	const parent = dirname(normalize(path));
	return parent === normalize(path) ? null : parent;
}
