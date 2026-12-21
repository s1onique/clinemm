#!/usr/bin/env bun
/**
 * ACT-CLINEMM-REPOSITORY-ROOT-FIXTURE-CLEANUP01 — repository root hygiene gate.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS EXISTS
 * ---------------------------------------------------------------------------
 *
 * The seatbelt realpath-authority suites create their outside-root victims in
 * a temp directory built with
 *
 *     mkdtempSync(join(workspaceRoot, "../../clinemm-outside-*"))
 *
 * where `workspaceRoot` is the `apps/vscode` package root. The `../../`
 * segment escapes the package root and lands in the REPOSITORY ROOT, so every
 * run of those suites used to leave a `clinemm-outside-*` directory behind at
 * the repository root. A plain `git add -A` then swept those disposable
 * fixtures into the index, and they were committed (30 of them, in merge
 * commit 167f5ca8d).
 *
 * This module is the regression gate: it asserts that no `clinemm-outside-*`
 * path is ever TRACKED by git. The fixture lifecycle is now fixed upstream
 * (the temp dirs are removed in `afterAll`) and `.gitignore` carries a
 * root-level ignore rule for the `clinemm-outside-` prefix, so a tracked
 * occurrence means the fix regressed
 * (or a new suite reintroduced the leak).
 *
 * ---------------------------------------------------------------------------
 * SCOPE
 * ---------------------------------------------------------------------------
 *
 * The check is intentionally narrow and data-driven:
 *
 *   - It only looks at the set of TRACKED paths reported by `git ls-files`.
 *   - It only reports paths that match one of the known ephemeral-fixture
 *     prefixes (currently `clinemm-outside-`).
 *
 * It does NOT inspect the working tree, does NOT judge whether a path is
 * "reasonable", and does NOT attempt to be a general-purpose lint for the
 * repository layout. A broader check would be a policy decision, not a
 * hygiene regression gate.
 */

/**
 * Repository-root-relative prefixes of ephemeral test fixtures that must
 * never be tracked by git.
 *
 * Each entry is a literal directory-name prefix (no glob metacharacters):
 * a tracked path is reported when it is a root-level entry whose first
 * path segment starts with one of these prefixes.
 */
export const EPHEMERAL_ROOT_FIXTURE_PREFIXES: readonly string[] = ["clinemm-outside-"];

/**
 * A tracked path that violates the repository-root hygiene rule.
 */
export interface RootFixtureViolation {
	/** Repository-root-relative path of the offending tracked file. */
	readonly path: string;
	/** The ephemeral-fixture prefix that matched. */
	readonly prefix: string;
}

/**
 * Returns the tracked paths that violate the repository-root hygiene rule.
 *
 * A path violates the rule when it has at least two path segments (i.e. it
 * lives inside a directory rather than being a root-level file) AND its first
 * segment starts with one of `EPHEMERAL_ROOT_FIXTURE_PREFIXES`.
 *
 * The function is pure: it takes the tracked-path list and returns the
 * violations. Keeping it free of git/process access makes it trivially
 * testable and lets the CLI wrapper stay a thin shell.
 */
export function findRootFixtureViolations(
	trackedPaths: readonly string[],
	prefixes: readonly string[] = EPHEMERAL_ROOT_FIXTURE_PREFIXES,
): RootFixtureViolation[] {
	const violations: RootFixtureViolation[] = [];

	for (const rawPath of trackedPaths) {
		// Normalize separators so a Windows-style checkout is handled too.
		const normalized = rawPath.replace(/\\/g, "/");
		const segments = normalized.split("/").filter((segment) => segment.length > 0);

		// A root-level FILE is not a fixture directory; only paths that live
		// INSIDE a root-level directory can be the leaked fixtures.
		if (segments.length < 2) {
			continue;
		}

		const rootSegment = segments[0]!;
		const prefix = prefixes.find((candidate) => rootSegment.startsWith(candidate));
		if (prefix === undefined) {
			continue;
		}

		violations.push({ path: normalized, prefix });
	}

	return violations;
}

/**
 * Formats the violations as a human-readable, actionable report.
 */
export function formatRootFixtureViolations(violations: readonly RootFixtureViolation[]): string {
	const lines = violations.map((violation) => `  ${violation.path}  (prefix: ${violation.prefix})`);
	return [
		`repository-root hygiene gate FAILED: ${violations.length} ephemeral fixture path(s) are tracked by git:`,
		...lines,
		"",
		"These are disposable test fixtures that leaked out of a temporary",
		"directory and must never be committed. Remove them from the index",
		"(git rm --cached / git rm) and fix the producing test so its temp dir",
		"is removed in a finally / afterAll block.",
	].join("\n");
}

/**
 * ---------------------------------------------------------------------------
 * PORTABLE TRACKED-PATH PREFLIGHT
 * ACT-CLINEMM-CI-04-WINDOWS-TRACKED-PATH-PORTABILITY-AND-EVIDENCE-CUSTODY-01.
 * ---------------------------------------------------------------------------
 *
 * A real Windows checkout of the tracked tree failed because a tracked path
 * contained characters Windows forbids in a filename (a literal `|` and `:`).
 * This is the bounded LEXICAL preflight that stops such a path from silently
 * reaching a Windows runner again.
 *
 * WHAT THIS IS — AND IS NOT
 * -------------------------
 * This is a documented, CONSERVATIVE repository portability POLICY expressed
 * over the tracked path inventory and grounded in the Microsoft Win32 naming
 * rules (https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file).
 * It is NOT an assertion of universal Win32/NTFS/Unicode equivalence and it is
 * NOT a Windows checkout witness.
 *
 * Casefold collision detection uses JavaScript simple lower-casing
 * (`String.prototype.toLowerCase`), a conservative approximation of NTFS
 * case-insensitivity but NOT a full Unicode case fold. Length ceilings are a
 * documented repository policy, not a Win32 law.
 *
 * DECLARED CONTRACT
 * -----------------
 * For every tracked path COMPONENT (including ancestor directory names):
 *   - reject ASCII control code points 1..31;
 *   - reject the reserved characters  <  >  :  "  \  |  ?  *  (forward slash
 *     is Git's path-component separator, not itself an error);
 *   - reject a component ending in a period or a space;
 *   - reject a Windows-reserved device stem, case-insensitively, with or
 *     without an extension: CON PRN AUX NUL COM1-9 LPT1-9 and the documented
 *     superscript 1-3 variants (COM¹ COM² COM³ LPT¹ LPT² LPT³);
 *   - reject a component longer than 255 bytes;
 *   - reject an unrepresentable name (replacement char or unpaired surrogate).
 * For the whole inventory:
 *   - reject a repository-relative path longer than 240 bytes (documented
 *     policy leaving headroom under the legacy MAX_PATH for a checkout root);
 *   - reject case-insensitive component/path collisions, including
 *     directory-vs-file collisions.
 * Preserved: dot-prefixed names, ordinary interior spaces, valid UTF-8
 * Unicode names, and the forward-slash directory separator.
 */

/** ASCII control code points 1..31 (NUL cannot appear in a Git path). */
export const PORTABILITY_CONTROL_CODEPOINTS: readonly number[] = Array.from(
	{ length: 31 },
	(_, index) => index + 1,
);

/** Reserved characters in a single path component (Win32 naming rules). */
export const PORTABILITY_RESERVED_CHARACTERS: readonly string[] = ["<", ">", ":", '"', "\\", "|", "?", "*"];

/** Reserved device stems, matched case-insensitively with or without extension. */
export const PORTABILITY_RESERVED_DEVICE_STEMS: readonly string[] = [
	"CON",
	"PRN",
	"AUX",
	"NUL",
	"COM1",
	"COM2",
	"COM3",
	"COM4",
	"COM5",
	"COM6",
	"COM7",
	"COM8",
	"COM9",
	"LPT1",
	"LPT2",
	"LPT3",
	"LPT4",
	"LPT5",
	"LPT6",
	"LPT7",
	"LPT8",
	"LPT9",
	"COM\u00b9",
	"COM\u00b2",
	"COM\u00b3",
	"LPT\u00b9",
	"LPT\u00b2",
	"LPT\u00b3",
];

/** Documented conservative length ceilings (repository policy, not Win32 law). */
export const PORTABILITY_MAX_COMPONENT_BYTES = 255;
export const PORTABILITY_MAX_PATH_BYTES = 240;

const PORTABILITY_RESERVED_DEVICE_SET: ReadonlySet<string> = new Set(PORTABILITY_RESERVED_DEVICE_STEMS);

/** A tracked path that violates the conservative portability policy. */
export interface NonPortablePathViolation {
	/** Repository-relative literal path, as Git reports it. */
	readonly path: string;
	/** Deterministic reason codes, sorted. */
	readonly reasons: readonly string[];
}

const UTF8_ENCODER = new TextEncoder();

function utf8ByteLength(value: string): number {
	return UTF8_ENCODER.encode(value).length;
}

/**
 * Reason codes for a single path component (Win32 lexical rules). Pure and
 * independent of the whole inventory.
 */
export function componentPortabilityReasons(component: string): string[] {
	const reasons: string[] = [];

	for (const character of component) {
		const codePoint = character.codePointAt(0) as number;
		if (PORTABILITY_CONTROL_CODEPOINTS.includes(codePoint)) {
			reasons.push(`control-character 0x${codePoint.toString(16).padStart(2, "0")}`);
			continue;
		}
		if (codePoint >= 0xd800 && codePoint <= 0xdfff) {
			reasons.push("unrepresentable-name-bytes");
			continue;
		}
		if (character === "\uFFFD") {
			reasons.push("unrepresentable-name-bytes");
			continue;
		}
		if (PORTABILITY_RESERVED_CHARACTERS.includes(character)) {
			reasons.push(`reserved-character 0x${codePoint.toString(16).padStart(2, "0")}`);
		}
	}

	if (component.endsWith(".") || component.endsWith(" ")) {
		reasons.push("trailing-period-or-space");
	}

	const trimmed = component.replace(/[. ]+$/u, "");
	const stem = (trimmed.split(".")[0] ?? "").toUpperCase();
	if (PORTABILITY_RESERVED_DEVICE_SET.has(stem)) {
		reasons.push(`reserved-device-name ${stem}`);
	}

	const componentBytes = utf8ByteLength(component);
	if (componentBytes > PORTABILITY_MAX_COMPONENT_BYTES) {
		reasons.push(`component-too-long ${componentBytes}>${PORTABILITY_MAX_COMPONENT_BYTES}`);
	}

	return reasons;
}

/**
 * Deterministic, literal-path report of every tracked path that violates the
 * conservative portability policy. Pure: takes the tracked-path list and
 * returns the violations, with no git/process access.
 */
export function findNonPortableTrackedPaths(trackedPaths: readonly string[]): NonPortablePathViolation[] {
	const reasonMap = new Map<string, Set<string>>();
	const addReason = (path: string, reason: string): void => {
		let bucket = reasonMap.get(path);
		if (bucket === undefined) {
			bucket = new Set<string>();
			reasonMap.set(path, bucket);
		}
		bucket.add(reason);
	};

	// Per-path lexical reasons (components include ancestor directory names).
	for (const rawPath of trackedPaths) {
		const components = rawPath.split("/").filter((component) => component.length > 0);
		for (const component of components) {
			for (const reason of componentPortabilityReasons(component)) {
				addReason(rawPath, reason);
			}
		}
		const pathBytes = utf8ByteLength(rawPath);
		if (pathBytes > PORTABILITY_MAX_PATH_BYTES) {
			addReason(rawPath, `path-too-long ${pathBytes}>${PORTABILITY_MAX_PATH_BYTES}`);
		}
	}

	// Case-insensitive component/path collisions (including directory-vs-file).
	const casefoldForms = new Map<string, Set<string>>();
	const casefoldOwners = new Map<string, Set<string>>();
	for (const rawPath of trackedPaths) {
		const components = rawPath.split("/").filter((component) => component.length > 0);
		let prefix = "";
		for (const component of components) {
			prefix = prefix.length === 0 ? component : `${prefix}/${component}`;
			const key = prefix.toLowerCase();
			let forms = casefoldForms.get(key);
			if (forms === undefined) {
				forms = new Set<string>();
				casefoldForms.set(key, forms);
			}
			forms.add(prefix);
			let owners = casefoldOwners.get(key);
			if (owners === undefined) {
				owners = new Set<string>();
				casefoldOwners.set(key, owners);
			}
			owners.add(rawPath);
		}
	}
	for (const [key, forms] of casefoldForms) {
		if (forms.size <= 1) {
			continue;
		}
		const owners = casefoldOwners.get(key) ?? new Set<string>();
		const label = [...forms].sort().join(" <> ");
		for (const owner of owners) {
			addReason(owner, `case-insensitive-collision ${label}`);
		}
	}

	const violations: NonPortablePathViolation[] = [];
	for (const [path, reasons] of reasonMap) {
		if (reasons.size > 0) {
			violations.push({ path, reasons: [...reasons].sort() });
		}
	}
	violations.sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0));
	return violations;
}

/**
 * Escapes control characters and unpaired surrogates for diagnostic rendering
 * while preserving the literal path identity (including `|` and `:`).
 */
export function escapeTrackedPathForDiagnostic(path: string): string {
	let escaped = "";
	for (const character of path) {
		const codePoint = character.codePointAt(0) as number;
		if (codePoint < 0x20 || codePoint === 0x7f) {
			escaped += `\\x${codePoint.toString(16).padStart(2, "0")}`;
		} else if (codePoint >= 0xd800 && codePoint <= 0xdfff) {
			escaped += `\\u${codePoint.toString(16).padStart(4, "0")}`;
		} else {
			escaped += character;
		}
	}
	return escaped;
}

/** Deterministic, actionable report of portability violations. */
export function formatNonPortableTrackedPathViolations(violations: readonly NonPortablePathViolation[]): string {
	const lines = violations.map(
		(violation) => `  ${escapeTrackedPathForDiagnostic(violation.path)}  [${violation.reasons.join(", ")}]`,
	);
	return [
		`repository portability gate FAILED: ${violations.length} tracked path(s) are not Windows-portable:`,
		...lines,
		"",
		"This is a conservative lexical portability policy (Win32 naming rules).",
		"A Windows checkout cannot materialise these tracked paths. Relocate the",
		"bytes to a portable path component and keep the bytes/identity unchanged.",
	].join("\n");
}
