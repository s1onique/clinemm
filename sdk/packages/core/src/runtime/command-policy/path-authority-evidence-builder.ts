/**
 * ACT-CLINEMM-COMMAND-RISK-R0-WORKSPACE-PATH-AUTHORITY01-CORRECTION01
 * REALPATH_WORKSPACE_CONFINEMENT
 *
 * Host-side helper for building `WorkspacePathAuthorityEvidence`.
 *
 * ARCHITECTURE INVARIANT:
 *   policy = pure (no filesystem I/O)
 *   filesystem = host authority
 *
 * This module is the ONLY sanctioned place in the policy stack
 * where `fs.realpathSync` is called. It lives here, in the SDK,
 * so CLI and VS Code both use the SAME realpath-resolution
 * policy. The host calls one of the `build*Evidence` helpers,
 * packages the result, and passes it through
 * `CommandHostAuthorization.pathAuthorityEvidence`.
 *
 * FAIL-CLOSED CONTRACT:
 *   - ENOENT (path does not exist)         → resolvedRealPath = null
 *   - EACCES (permission denied)           → resolvedRealPath = null
 *   - ELOOP  (symlink loop)                → resolvedRealPath = null
 *   - ENOTDIR (a path component is not a dir) → resolvedRealPath = null
 *   - Any other fs error                   → resolvedRealPath = null
 *   - resolvedRealPath === null            ⇒ ASK (never ALLOW)
 *
 * The function NEVER throws on a realpath failure; it always
 * packages the failure as `resolvedRealPath: null` so the policy
 * layer can fail closed uniformly.
 *
 * ACT-CLINEMM-COMMAND-APPROVAL-SPLIT-UNDEFINED-REGRESSION01
 * PRODUCTION-BOUNDARY NORMALIZATION:
 *
 * The `command` field is typed `unknown` (not `NormalizedCommand`).
 * Host adapters (VSCode `SdkController.buildPathAuthorityEvidence`,
 * CLI `cliEvaluateCommandToolApproval`) pass the RAW `toolInput`
 * straight through — they do NOT pre-normalize. Forgetting the
 * pre-normalize step was the source of the P0 regression where
 * `pwd` and other trivial commands threw
 * `TypeError: Cannot read properties of undefined (reading 'split')`
 * in `extractPathOperands` because the input shape was not a
 * `NormalizedCommand`.
 *
 * This function is the SDK boundary that normalizes the input via
 * the canonical `normalizeRunCommandsInput` (the SAME normalizer
 * the policy layer uses internally in `normalizeForPolicy`). On
 * normalization failure, we return `ok: false` with a new
 * `unparseable-command` reason — the host treats that the same
 * way it treats `no-workspace-roots` (path authority disabled,
 * fail-closed posture per CORRECTION02).
 */

import { realpathSync, statSync } from "node:fs";
import { isAbsolute, resolve as resolvePath } from "node:path";

import { normalizeRunCommandsInput } from "../../extensions/tools/helpers";
import { renderNormalizedCommand } from "./command-model-hints";
import {
	DEFAULT_COMMAND_HOST_ALLOW_RULES,
	findSafeRuleMatch,
} from "./command-safe-rules";
import type { NormalizedCommand } from "./command-policy-types";
import { extractR0PathOperands } from "./path-authority";
import {
	collectParserProvenCwdTransitionTargets,
	collectStructuredLiteralOperandInventory,
	joinRunCommandsForParse,
	sha256Hex,
	type ShellDialect,
	type StructuredProgram,
} from "./structured-command-risk";
import type {
	WorkspacePathAuthorityEvidence,
	WorkspacePathOperandEvidence,
} from "./path-authority-evidence";

// ACT-CLINEMM-COMMAND-RISK-R0-WORKSPACE-PATH-AUTHORITY01-CORRECTION01
// REALPATH_WORKSPACE_CONFINEMENT:
//
// Re-export the evidence types from this module so the
// top-level `@cline/core` index can re-export them in a single
// statement. The canonical definition lives in
// `path-authority-evidence.ts`.
export type { WorkspacePathAuthorityEvidence, WorkspacePathOperandEvidence };

/** Reason codes captured per operand for diagnostics. */
type OperandReason = WorkspacePathOperandEvidence["reason"];

/**
 * Safely resolve a single path operand to its canonical
 * pathname. Returns `null` on any error.
 *
 * For relative operands, `cwd` is required; without it, the
 * operand is unresolved.
 */
export function safeRealpathSync(
	operand: string,
	cwd: string | null,
	options?: {
		/**
		 * ACT-CLINEMM-COMMAND-RISK-V2-CD-CWD-PATH-AUTHORITY-COMPOSITION01:
		 * When true, the resolved canonical path MUST be a
		 * directory (`statSync().isDirectory()`). Non-directory
		 * resolutions return `resolvedRealPath: null` with
		 * reason `realpath-failed-not-a-directory`. Used for
		 * `cd` workspace-transition operands.
		 */
		expectDirectory?: boolean;
	},
):
	| {
			resolvedRealPath: string;
			reason: "resolved-and-contained" | "resolved-but-outside-roots";
	  }
	| { resolvedRealPath: null; reason: OperandReason } {
	const trimmed = operand.trim();
	if (trimmed.length === 0) {
		return { resolvedRealPath: null, reason: "realpath-failed-other" };
	}
	if (trimmed.startsWith("~")) {
		return { resolvedRealPath: null, reason: "realpath-failed-other" };
	}
	const isAbs = isAbsolute(trimmed);
	if (!isAbs && (cwd === null || cwd.length === 0)) {
		return { resolvedRealPath: null, reason: "realpath-failed-other" };
	}
	let resolved: string;
	try {
		resolved = isAbs ? resolvePath(trimmed) : resolvePath(cwd ?? "", trimmed);
	} catch {
		return { resolvedRealPath: null, reason: "realpath-failed-other" };
	}
	let canonical: string;
	try {
		canonical = realpathSync(resolved);
	} catch (err) {
		const code = (err as NodeJS.ErrnoException)?.code;
		switch (code) {
			case "ENOENT":
				return { resolvedRealPath: null, reason: "realpath-failed-enoent" };
			case "EACCES":
			case "EPERM":
				return { resolvedRealPath: null, reason: "realpath-failed-eacces" };
			case "ELOOP":
				return { resolvedRealPath: null, reason: "realpath-failed-eloop" };
			default:
				return { resolvedRealPath: null, reason: "realpath-failed-other" };
		}
	}
	// ACT-CLINEMM-COMMAND-RISK-V2-CD-CWD-PATH-AUTHORITY-COMPOSITION01:
	// Directory-type check for cd operands. After realpath
	// resolution, we stat the canonical path and confirm it is a
	// directory. A regular file (e.g. `cd /path/to/file.ts`)
	// returns fail-closed. We do NOT use a directory-check
	// `realpathSync` variant because the existing `realpathSync`
	// already resolves symlinks correctly; `statSync` after
	// realpath gives us the post-symlink file type.
	if (options?.expectDirectory === true) {
		let isDir: boolean;
		try {
			isDir = statSync(canonical).isDirectory();
		} catch {
			return { resolvedRealPath: null, reason: "realpath-failed-other" };
		}
		if (!isDir) {
			return {
				resolvedRealPath: null,
				reason: "realpath-failed-not-a-directory",
			};
		}
	}
	return { resolvedRealPath: canonical, reason: "resolved-and-contained" };
}

/**
 * Containment on canonical paths: identical to the policy
 * layer's rule (`root + path.sep` boundary, "/" catch-all).
 */
function isCanonicalContained(
	canonical: string,
	roots: ReadonlyArray<string>,
): boolean {
	for (const root of roots) {
		if (root.length === 0) {
			continue;
		}
		if (canonical === root) {
			return true;
		}
		if (root === "/") {
			return true;
		}
		if (canonical.startsWith(`${root}/`)) {
			return true;
		}
	}
	return false;
}

export interface BuildPathEvidenceOptions {
	workspaceRoots: ReadonlyArray<string>;
	cwd: string | null;
	/**
	 * The command to build evidence for.
	 *
	 * ACT-CLINEMM-COMMAND-APPROVAL-SPLIT-UNDEFINED-REGRESSION01:
	 * typed `unknown` because the host adapters (CLI / VSCode) pass
	 * the RAW `toolInput` (which is a JSON object the model emitted),
	 * NOT a pre-normalized `NormalizedCommand`. The canonical
	 * `normalizeRunCommandsInput` runs INSIDE this function so the
	 * host never has to remember to pre-normalize.
	 *
	 * Accepting a pre-normalized `NormalizedCommand` directly is
	 * also supported for unit-test fixtures that already have a
	 * normalized value.
	 */
	command: unknown;
	/**
	 * ACT-CLINEMM-TEMPORARY-EXTERNAL-PATH-AUTHORITY01:
	 *
	 * Already-filtered (now < expiresAt) AND already-canonicalized
	 * (`fs.realpathSync`) absolute paths from the persisted
	 * `clinemmTemporaryExternalPathAuthorities` Settings array.
	 *
	 * The host (VS Code / CLI) is responsible for:
	 *   1. Reading the persisted array from StateManager.
	 *   2. Filtering expired entries (now >= expiresAt → drop).
	 *   3. Canonicalizing each remaining path via `fs.realpathSync`.
	 *   4. Passing the surviving canonical paths in here.
	 *
	 * This builder treats the input as authoritative — it does NOT
	 * re-canonicalize, re-validate, or consult the filesystem for
	 * these entries. An empty array (the default) yields the
	 * pre-ACT contract (MIGRATION_OR_DEFAULT_AUTHORITY_DELTA = 0).
	 */
	temporaryExternalCanonicalRoots?: ReadonlyArray<string>;
}

export interface BuildPathEvidenceFailure {
	ok: false;
	reason:
		| "no-workspace-roots"
		| "realpath-threw-uncaught"
		| "unparseable-command";
	error?: unknown;
}

export interface BuildPathEvidenceSuccess {
	ok: true;
	evidence: WorkspacePathAuthorityEvidence;
}

export type BuildPathEvidenceResult =
	| BuildPathEvidenceSuccess
	| BuildPathEvidenceFailure;

/**
 * Run the canonical input normalizer and collapse the result
 * into a list of `NormalizedCommand` values. Returns `null`
 * when the input is unparseable.
 *
 * ACT-CLINEMM-COMMAND-APPROVAL-SPLIT-UNDEFINED-REGRESSION01:
 * Host adapters used to bypass this normalization at the
 * production boundary, which caused `extractPathOperands` to
 * throw `TypeError: Cannot read properties of undefined
 * (reading 'split')` for inputs like `{ commands: ["pwd"] }`,
 * `{ cmd: "x" }`, arrays, and other shapes the policy layer's
 * own normalizer accepts. We now normalize at the SDK boundary.
 */
function normalizeForEvidence(
	input: unknown,
): ReadonlyArray<NormalizedCommand> | null {
	if (input == null) {
		return null;
	}

	// Fast path: already a NormalizedCommand (string or
	// `{command, args?}`). This preserves the existing test
	// fixtures that hand-build `{ command: "..." }` shapes
	// without paying the schema-validation cost.
	if (typeof input === "string") {
		return input.length > 0 ? [input] : null;
	}
	if (typeof input === "object") {
		const obj = input as Record<string, unknown>;
		if (
			typeof obj.command === "string" &&
			obj.command.length > 0 &&
			(obj.args === undefined || Array.isArray(obj.args))
		) {
			return [obj as unknown as NormalizedCommand];
		}
	}

	let normalized: ReadonlyArray<unknown>;
	try {
		normalized = normalizeRunCommandsInput(input);
	} catch {
		return null;
	}
	if (normalized.length === 0) {
		return null;
	}

	// Each element must be a string or `{command, args?}` to be a
	// valid NormalizedCommand — anything else (e.g. arrays that
	// the schema accepted but `renderNormalizedCommand` cannot
	// reduce to a single string) is rejected here.
	const out: NormalizedCommand[] = [];
	for (const element of normalized) {
		if (typeof element === "string") {
			if (element.length === 0) {
				return null;
			}
			out.push(element);
			continue;
		}
		if (element && typeof element === "object") {
			const obj = element as Record<string, unknown>;
			if (
				typeof obj.command === "string" &&
				obj.command.length > 0 &&
				(obj.args === undefined || Array.isArray(obj.args))
			) {
				out.push(element as NormalizedCommand);
				continue;
			}
		}
		return null;
	}
	return out;
}

/**
 * Build the complete `WorkspacePathAuthorityEvidence` for a
 * single command. See module header for the fail-closed
 * contract.
 *
 * Returns `ok: false` (with reason `no-workspace-roots`) when
 * ANY configured workspace root fails to realpath-resolve. The
 * host MUST treat that as a configuration error and not pass
 * the (incomplete) evidence to the policy layer.
 *
 * Returns `ok: false` (with reason `unparseable-command`) when
 * the input cannot be normalized to a `NormalizedCommand`. The
 * host treats this identically to `no-workspace-roots`: path
 * authority is disabled; under CORRECTION02 the policy
 * downgrades the path-bearing R0 rule to ASK.
 *
 * The function NEVER throws on a realpath failure or a
 * normalization failure — both are packaged as `ok: false` so
 * the policy layer can fail closed uniformly.
 */
export function buildPathAuthorityEvidence(
	options: BuildPathEvidenceOptions,
): BuildPathEvidenceResult {
	const { workspaceRoots, cwd, temporaryExternalCanonicalRoots } = options;

	// ACT-CLINEMM-COMMAND-APPROVAL-SPLIT-UNDEFINED-REGRESSION01:
	// Normalize the raw host input through the canonical normalizer
	// BEFORE any path-authority work. Failure here is fail-closed.
	const normalizedCommands = normalizeForEvidence(options.command);
	if (normalizedCommands === null) {
		return { ok: false, reason: "unparseable-command" };
	}

	const canonicalRoots: string[] = [];
	for (const root of workspaceRoots) {
		try {
			canonicalRoots.push(realpathSync(root));
		} catch {
			return { ok: false, reason: "no-workspace-roots" };
		}
	}

	// ACT-CLINEMM-TEMPORARY-EXTERNAL-PATH-AUTHORITY01:
	// The host has already filtered expired entries and
	// canonicalized each surviving path. We accept the array
	// as-is and forward it on the evidence record. The V1
	// authority-context binding (`auth.workspaceRoots ===
	// evidence.roots`) is preserved byte-equal by NOT including
	// the temporary roots in `evidence.roots`. Containment is
	// tested against the UNION below.
	const canonicalTemporaryRoots: ReadonlyArray<string> =
		temporaryExternalCanonicalRoots ?? [];

	let canonicalCwd: string | null = cwd;
	if (cwd !== null) {
		try {
			canonicalCwd = realpathSync(cwd);
		} catch {
			canonicalCwd = cwd;
		}
	}

	// ACT-CLINEMM-COMMAND-APPROVAL-SPLIT-UNDEFINED-REGRESSION01:
	// Multi-command inputs (e.g. `{ commands: ["ls /etc", "ls /var"] }`)
	// are flattened into a single operands array. The CORRECTION02
	// operand identity binding is checked per-command later in the
	// policy layer (it sees a single `NormalizedCommand` per call),
	// so flattening at the evidence builder is the right seam.
	//
	// ACT-CLINEMM-COMMAND-RISK-R0-READER-PATH-AUTHORITY-INTEGRATION01:
	// For each command, dispatch the per-source operand
	// extractor (`extractR0PathOperands`) so the host evidence
	// mirrors the policy layer's expectation. For
	// `head -n 30 FILE`, the generic extractor returns
	// `[30, FILE]` (the count number as a path candidate);
	// the per-source extractor returns `[FILE]`. Without
	// dispatch, the evidence record would contain an
	// unresolvable `30` operand and force ASK.
	//
	// The matcher uses the DEFAULT_COMMAND_HOST_ALLOW_RULES
	// (the canonical policy ruleset). The host may pass a
	// narrower ruleset via `CommandHostAuthorization.explicitAllowRules`,
	// but the evidence builder must enumerate every operand
	// any ruleset would consult; using the canonical default
	// keeps the evidence contract stable.
	const operandEvidence: WorkspacePathOperandEvidence[] = [];
	for (const command of normalizedCommands) {
		const safeMatch = findSafeRuleMatch(
			command,
			DEFAULT_COMMAND_HOST_ALLOW_RULES,
		);
		const source = safeMatch?.source ?? "";
		const operands = extractR0PathOperands(command, source);
		// ACT-CLINEMM-COMMAND-RISK-V2-CD-CWD-PATH-AUTHORITY-COMPOSITION01:
		// cd workspace-transition operands MUST resolve to a
		// directory (not a regular file or other non-directory
		// filesystem object). The directory check fires when
		// (a) the V2 mirror dispatches to the cd case
		//     (`source === "host_safe_cd_workspace_transition"`),
		// OR
		// (b) the rendered command text starts with `cd ` and the
		//     operand sits at the cd-target position (index 1) and
		//     has the absolute path shape (the same shape
		//     contract enforced by V2's
		//     `isParserProvenAbsoluteStaticCd` validator).
		//
		// The (b) clause catches the COMPOUND case `cd <abs> &&
		// pwd` where V1's safe-rule matcher returns null (the
		// `&&` makes the whole string opaque). Without (b), the
		// cd target's evidence entry would be
		// `resolved-and-contained` for any path-shaped operand
		// (regular file or directory), letting V2's promotion
		// gate mis-promote `cd <regular-file> && pwd`.
		const rendered = renderNormalizedCommandForCdShape(command);
		const cdShapeTargets = collectCdShapeTargets(rendered);
		for (const op of operands) {
			const expectDirectory =
				source === "host_safe_cd_workspace_transition" ||
				cdShapeTargets.has(op);
			const resolved = safeRealpathSync(op, canonicalCwd, {
				expectDirectory,
			});
			if (resolved.resolvedRealPath === null) {
				operandEvidence.push({
					operand: op,
					resolvedRealPath: null,
					contained: false,
					reason: resolved.reason,
				});
				continue;
			}
			const contained = isCanonicalContained(
				resolved.resolvedRealPath,
				canonicalRoots.length === 0 && canonicalTemporaryRoots.length === 0
					? canonicalRoots
					: [...canonicalRoots, ...canonicalTemporaryRoots],
			);
			operandEvidence.push({
				operand: op,
				resolvedRealPath: resolved.resolvedRealPath,
				contained,
				reason: contained
					? "resolved-and-contained"
					: "resolved-but-outside-roots",
			});
		}
	}

	return {
		ok: true,
		evidence: {
			roots: canonicalRoots,
			cwd: canonicalCwd,
			operands: operandEvidence,
			temporaryExternalCanonicalRoots: canonicalTemporaryRoots,
		},
	};
}

/**
 * ACT-CLINEMM-AAR-01-C1-EXACT-PARSED-OPERAND-AUTHORITY-BINDING-AND-
 * REFORMULATION-FRICTION-REDUCTION-01.
 *
 * Supplemental EXACT LITERAL OPERAND evidence for the same-cwd literal
 * composition family.
 *
 * The problem this closes: for an opaque single-string composition such as
 * `ls apps/cli; ls apps/vscode`, the lexical `extractR0PathOperands`
 * extraction above splits on whitespace and attaches the syntax separator to
 * the first operand (`apps/cli;`) and treats the second command word as an
 * operand (`ls`). The V2 promotion consumer
 * (`pathBearingOperandsBound`) validates each structured leaf operand by
 * VERBATIM identity, so the trusted literal operand `apps/cli` has no
 * evidence entry and the eligible composition is refused with
 * `path-authority-unbound`.
 *
 * This builder adds evidence entries keyed by the EXACT literal operand
 * identities the trusted structured parse projects
 * (`collectStructuredLiteralOperandInventory` — the incumbent
 * `collectPathBearingOperands` projection, restricted to a complete, literal,
 * single-cwd inventory). Resolution and containment use the SAME canonical
 * resolver (`safeRealpathSync`) and the SAME host snapshot (the existing
 * evidence record's `roots`, `cwd` and `temporaryExternalCanonicalRoots`).
 *
 * CONSERVATIVE CONTRACT:
 *   - no supplemental entries are produced unless the parser result is the
 *     trusted helper's COMPLETE, SOURCE-BOUND result for the exact frozen
 *     tool input (canonical join digest equality — the same binding the
 *     classifier enforces), carries the current protocol version and a
 *     promotion-capable dialect, has no command substitution, and projects a
 *     COMPLETE literal inventory;
 *   - a literal that does not resolve (missing / symlink-escaping / outside
 *     roots) is recorded as unresolved/not-contained, exactly as the
 *     incumbent producer records it — the consumer's acceptance threshold is
 *     unchanged and still fails closed;
 *   - entries whose operand identity is already present in the evidence are
 *     NOT duplicated (the consumer looks up the FIRST entry per identity, so
 *     the incumbent lexical entry keeps precedence for identities it
 *     already supplied);
 *   - existing entries are never removed or reordered, so the V1 per-command
 *     slice offsets stay byte-identical.
 *
 * Returns `undefined` when no supplemental evidence may be derived (the
 * caller MUST then leave ordinary policy in force). Returns the input
 * evidence unchanged when no supplemental entry is needed.
 */
export interface BuildStructuredLiteralOperandEvidenceOptions {
	/** Existing host evidence snapshot for the SAME subject. */
	evidence: WorkspacePathAuthorityEvidence;
	/** The frozen tool input the parser result was bound to. */
	toolInput: unknown;
	/** The trusted parser helper result (never model-provided). */
	parserResult: unknown;
}

export function buildStructuredLiteralOperandEvidence(
	options: BuildStructuredLiteralOperandEvidenceOptions,
): WorkspacePathAuthorityEvidence | undefined {
	const { evidence, toolInput, parserResult } = options;
	if (parserResult === null || typeof parserResult !== "object") {
		return undefined;
	}
	const candidate = parserResult as Record<string, unknown>;
	if (candidate.parseStatus !== "complete") {
		return undefined;
	}
	if (candidate.hasCommandSubstitution !== false) {
		return undefined;
	}
	if (typeof candidate.sourceSha256 !== "string") {
		return undefined;
	}
	if (typeof candidate.protocolVersion !== "number") {
		return undefined;
	}
	if (typeof candidate.dialect !== "string") {
		return undefined;
	}
	if (
		candidate.program === null ||
		typeof candidate.program !== "object" ||
		!Array.isArray((candidate.program as { stmts?: unknown }).stmts)
	) {
		return undefined;
	}
	// Source binding: recompute the canonical join digest exactly as the
	// structured classifier does. Digest equality alone is not trust — the
	// parser result comes from the host helper invocation; this only binds
	// the inventory to the EXACT frozen request.
	const expectedDigest = sha256Hex(joinRunCommandsForParse(toolInput).joined);
	if (candidate.sourceSha256 !== expectedDigest) {
		return undefined;
	}
	// ACT-CLINEMM-ALM-02-C2 (W2): the HOST resolves every parser-proven
	// absolute static cd target against the evidence cwd snapshot. A
	// transition whose canonical resolution EQUALS that snapshot is a
	// NO-OP — the effective cwd is unchanged, so later relative operands
	// still resolve against `evidence.cwd`. Only those targets are
	// offered to the inventory; anything else keeps the incumbent
	// same-cwd-only refusal.
	const program = candidate.program as StructuredProgram;
	const noOpCwdTargets: string[] = [];
	for (const target of collectParserProvenCwdTransitionTargets(program)) {
		const resolved = safeRealpathSync(target, evidence.cwd, {
			expectDirectory: true,
		});
		if (
			resolved.resolvedRealPath !== null &&
			resolved.resolvedRealPath === evidence.cwd
		) {
			noOpCwdTargets.push(target);
		}
	}
	const inventory = collectStructuredLiteralOperandInventory({
		program,
		dialect: candidate.dialect as ShellDialect,
		protocolVersion: candidate.protocolVersion,
		noOpCwdTargets,
	});
	if (!inventory.complete) {
		return undefined;
	}
	const canonicalRoots = evidence.roots;
	const canonicalTemporaryRoots = evidence.temporaryExternalCanonicalRoots ?? [];
	const containmentRoots =
		canonicalRoots.length === 0 && canonicalTemporaryRoots.length === 0
			? canonicalRoots
			: [...canonicalRoots, ...canonicalTemporaryRoots];
	const seen = new Set<string>(evidence.operands.map((entry) => entry.operand));
	const supplemental: WorkspacePathOperandEvidence[] = [];
	for (const leaf of inventory.leaves) {
		for (const operand of leaf.operands) {
			if (seen.has(operand)) {
				continue;
			}
			seen.add(operand);
			const resolved = safeRealpathSync(operand, evidence.cwd);
			if (resolved.resolvedRealPath === null) {
				supplemental.push({
					operand,
					resolvedRealPath: null,
					contained: false,
					reason: resolved.reason,
				});
				continue;
			}
			const contained = isCanonicalContained(
				resolved.resolvedRealPath,
				containmentRoots,
			);
			supplemental.push({
				operand,
				resolvedRealPath: resolved.resolvedRealPath,
				contained,
				reason: contained
					? "resolved-and-contained"
					: "resolved-but-outside-roots",
			});
		}
	}
	if (supplemental.length === 0) {
		return evidence;
	}
	return {
		...evidence,
		operands: [...evidence.operands, ...supplemental],
	};
}

/**
 * ACT-CLINEMM-COMMAND-RISK-V2-CD-CWD-PATH-AUTHORITY-COMPOSITION01.
 *
 * Render the normalized command back to its string surface for
 * lexical cd-shape inspection. The structural `NormalizedCommand`
 * type is either a string or a `{command, args}` typed shape;
 * `renderNormalizedCommand` is the canonical renderer used by
 * the V1 safe-rule engine.
 */
function renderNormalizedCommandForCdShape(command: NormalizedCommand): string {
	try {
		return renderNormalizedCommand(command).trim();
	} catch {
		return "";
	}
}

/**
 * ACT-CLINEMM-COMMAND-RISK-V2-CD-CWD-PATH-AUTHORITY-COMPOSITION01.
 *
 * Lexical scan: identify operands in the rendered command that
 * LOOK like cd targets, so the evidence builder can apply the
 * directory-type check to those operands (and ONLY those).
 *
 * This is the lexical mirror of V2's
 * `isParserProvenAbsoluteStaticCd` validator. It does NOT
 * consult the parsed AST; it inspects the rendered command text
 * directly. Shape contract:
 *
 *   - the rendered text starts with `cd ` (after trim)
 *   - the operand sits at index 1 of the token stream
 *   - the operand begins with `/`
 *   - the operand does not begin with `-` (no flag-merge)
 *   - the operand is not `--`
 *
 * Returns a Set of strings -- the operands that satisfy the
 * shape contract. Empty set when the rendered command is not a
 * cd-shape.
 *
 * Note: this is INTENTIONALLY a different layer from V2's
 * parser-proven validator. The validator gates the positive
 * classification (cd is auto-approve-eligible iff parser-proven
 * static + absolute + exactly1 operand + no flags); the
 * lexical mirror here gates ONLY the directory-type check on
 * the host-side evidence record. The two layers combined
 * ensure:
 *
 *   - V2 positive cd leaves (parser-proven) -> directory check
 *   - V2 negative cd leaves (dynamic, multi-operand, etc.) ->
 *     no special directory enforcement, the standard path
 *     authority applies
 *
 * Fail-closed: when the rendered text is empty / non-cd-shaped,
 * the returned set is empty and the directory check does not
 * fire.
 */
function collectCdShapeTargets(rendered: string): Set<string> {
	const out = new Set<string>();
	if (rendered.length === 0) {
		return out;
	}
	const tokens = rendered.split(/\s+/u).filter((t) => t.length > 0);
	if (tokens.length < 2) {
		return out;
	}
	if (tokens[0] !== "cd") {
		return out;
	}
	const target = tokens[1]!;
	if (target === "--" || target.startsWith("-")) {
		return out;
	}
	if (!target.startsWith("/")) {
		return out;
	}
	out.add(target);
	return out;
}
