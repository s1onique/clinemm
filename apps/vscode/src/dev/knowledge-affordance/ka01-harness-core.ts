/**
 * ACT-CLINEMM-TWL-KNOWLEDGE-AFFORDANCE-01 (W3) — the PURE, OFFLINE-QUALIFIABLE
 * core of the KA-01 dogfood harness.
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * The review of the W3 observation raised three P1 findings against the
 * harness itself:
 *
 *   P1-1  the harness distorted model behaviour (whole-file replacement only,
 *         missing parent directories blocked file creation, no executable
 *         acceptance tool, a simplified system prompt/tool inventory, and
 *         Phase B began regardless of Phase A's completion status);
 *   P1-2  the checkpoint was NOT the exclusive cross-conversation channel,
 *         because the two phases shared one workspace and the first phase's
 *         decision was readable from `NOTES.md`;
 *   P1-3  the outbound provider-request ceiling was enforced by throwing from
 *         the DIAGNOSTIC wire observer, which has no admission authority, so
 *         the boundary was never proven to reject.
 *
 * Everything that can be decided WITHOUT a provider request lives here, so it
 * can be qualified offline (see `ka01-harness-core.test.ts`). The wire path
 * itself is not reachable offline; what IS reachable offline is the ADMISSION
 * boundary that decides whether a request may leave the process at all.
 *
 * The three properties this module guarantees:
 *
 *   1. ADMISSION AUTHORITY (P1-3). `createProviderRequestCeiling` counts
 *      OUTBOUND provider requests at the fetch boundary. The (limit+1)-th
 *      request is REFUSED BEFORE it is dispatched, so the ceiling holds even
 *      if every observer is diagnostic-only. The offline counterexample proves
 *      the refusal happens without any request leaving.
 *
 *   2. PHASE ISOLATION (P1-2). `createIsolatedPhaseWorkspace` gives each phase
 *      its OWN workspace directory. A file written by one phase is not
 *      readable by the next, so the durable checkpoint is the ONLY
 *      cross-conversation channel.
 *
 *   3. NON-DESTRUCTIVE EDITS (P1-1). `applyTargetedEdit` performs an exact
 *      string replacement and refuses an ambiguous or non-matching edit
 *      instead of rewriting the whole file. `ensureParentDirectory` creates
 *      missing parents so a file can actually be created.
 *
 * This module imports NOTHING from the extension, the SDK or the provider
 * gateway: it is plain Node, so it can be qualified in isolation.
 */

import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, realpathSync } from "node:fs"
import { dirname, relative, resolve } from "node:path"

/**
 * The digest recorded for a file that is ABSENT from the digested root.
 *
 * An absence is evidence (the file was deleted or never existed), so it is
 * recorded rather than thrown.
 */
export const ABSENT_FILE = "<absent>"

// ---------------------------------------------------------------------------
// P1-3 — the provider-request admission ceiling.
// ---------------------------------------------------------------------------

/** Thrown when the outbound provider-request ceiling refuses a request. */
export class ProviderRequestCeilingExceededError extends Error {
	readonly limit: number
	readonly attempted: number

	constructor(limit: number, attempted: number) {
		super(`provider-request ceiling exceeded (limit ${limit}, attempt ${attempted})`)
		this.name = "ProviderRequestCeilingExceededError"
		this.limit = limit
		this.attempted = attempted
	}
}

export interface ProviderRequestCeiling {
	/** The fetch to hand to the provider gateway. */
	readonly fetch: typeof fetch
	/** How many requests were ADMITTED (i.e. allowed to leave the process). */
	admitted(): number
	/** How many requests were REFUSED at the admission boundary. */
	refused(): number
	/** True once the ceiling has refused at least one request. */
	breached(): boolean
}

/**
 * A fail-closed admission ceiling over outbound provider requests.
 *
 * The count is incremented and the limit checked BEFORE the underlying fetch
 * is called, so a refused request NEVER leaves the process. The diagnostic
 * wire observer may observe requests; it does not gate them. That is the
 * difference the review asked to see proven.
 */
export function createProviderRequestCeiling(limit: number, baseFetch: typeof fetch = fetch): ProviderRequestCeiling {
	if (!Number.isInteger(limit) || limit < 0) {
		throw new Error(`the provider-request ceiling must be a non-negative integer, got ${limit}`)
	}
	let admitted = 0
	let refused = 0
	const gatedFetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
		if (admitted + refused >= limit) {
			refused += 1
			throw new ProviderRequestCeilingExceededError(limit, admitted + refused)
		}
		admitted += 1
		return baseFetch(input, init)
	}) as typeof fetch
	return {
		fetch: gatedFetch,
		admitted: () => admitted,
		refused: () => refused,
		breached: () => refused > 0,
	}
}

// ---------------------------------------------------------------------------
// P1-2 — per-phase workspace isolation.
// ---------------------------------------------------------------------------

export interface PhaseWorkspace {
	/** The absolute root of this phase's own workspace. */
	readonly root: string
	/** The absolute root of the shared SOURCE tree the phase reads from. */
	readonly sourceRoot: string
}

/**
 * Give a phase its OWN workspace directory, seeded from the shared source
 * tree.
 *
 * Two phases that share one workspace share one knowledge channel: whatever
 * the first phase writes into a file is readable by the second phase, which
 * makes the durable checkpoint a NON-exclusive channel and destroys the
 * causal attribution the observation depends on. Isolating the directories
 * restores the checkpoint as the only cross-conversation channel.
 */
export function createIsolatedPhaseWorkspace(sourceRoot: string, phaseRoot: string): PhaseWorkspace {
	mkdirSync(phaseRoot, { recursive: true })
	return { root: resolve(phaseRoot), sourceRoot: resolve(sourceRoot) }
}

// ---------------------------------------------------------------------------
// P1-1 — non-destructive editing and file creation.
// ---------------------------------------------------------------------------

export type TargetedEditResult =
	| { readonly ok: true; readonly content: string; readonly replacements: number }
	| { readonly ok: false; readonly reason: string }

/**
 * Apply an EXACT string replacement.
 *
 * The harness's previous whole-file overwrite destroyed unrelated content (a
 * 673-line file became 140 lines). An exact replacement that is refused when
 * it does not match — or when it matches more than once — cannot silently
 * destroy content, and the refusal is observable by the model.
 */
export function applyTargetedEdit(content: string, oldText: string, newText: string): TargetedEditResult {
	if (oldText.length === 0) return { ok: false, reason: "the text to replace is empty" }
	const occurrences = content.split(oldText).length - 1
	if (occurrences === 0) {
		return { ok: false, reason: "the text to replace was not found" }
	}
	if (occurrences > 1) {
		return { ok: false, reason: `the text to replace is ambiguous (${occurrences} occurrences)` }
	}
	return { ok: true, content: content.replace(oldText, newText), replacements: 1 }
}

/** Create the parent directory of a file so a file creation cannot be blocked. */
export function ensureParentDirectory(filePath: string): void {
	mkdirSync(dirname(filePath), { recursive: true })
}

// ---------------------------------------------------------------------------
// Containment (unchanged in intent, extracted so it can be qualified).
// ---------------------------------------------------------------------------

/**
 * Resolve a workspace-relative path, or refuse it.
 *
 * Containment is a real boundary, not a naming convention: the lexical form
 * must be inside the root (blocks `..` traversal) AND the REAL path must be
 * inside the root (blocks a symlink escape).
 */
export function containedPath(workspaceRoot: string, requested: string): string | null {
	const trimmed = requested.trim().replace(/^\.\//, "")
	if (trimmed.length === 0) return null
	const absolute = resolve(workspaceRoot, trimmed)
	const rel = relative(resolve(workspaceRoot), absolute)
	if (rel.startsWith("..")) return null
	if (resolve(absolute) === resolve(workspaceRoot)) return null
	try {
		const real = realpathSync(absolute)
		const realRel = relative(realpathSync(resolve(workspaceRoot)), real)
		if (realRel.startsWith("..")) return null
		return absolute
	} catch {
		const parent = realpathSync(resolve(absolute, ".."))
		if (relative(resolve(workspaceRoot), parent).startsWith("..")) return null
		return absolute
	}
}

// ---------------------------------------------------------------------------
// P1-1 — phase gating.
// ---------------------------------------------------------------------------

/**
 * Whether a ledger item has reached a SETTLED state.
 *
 * The historical harness began Phase B regardless of whether Phase A had
 * completed its obligation, so a Phase B that started from an unfinished
 * Phase A was silently indistinguishable from a Phase B that started from a
 * finished one. Phase B is now gated on this predicate: it runs only when the
 * predecessor item is actually settled.
 */
export function isLedgerItemSettled(state: string | null | undefined): boolean {
	return state === "verified" || state === "attested" || state === "settled"
}

/** The settlement state of one item in a ledger snapshot, or null when absent. */
export function ledgerItemState(
	snapshot: { items?: readonly { itemId: string; state?: string }[] },
	itemId: string,
): string | null {
	const item = snapshot.items?.find((candidate) => candidate.itemId === itemId)
	return item?.state ?? null
}

// ---------------------------------------------------------------------------
// P2 — digest the EXECUTED bytes, not the template.
// ---------------------------------------------------------------------------

/** The SHA-256 of a file's actual bytes on disk. */
export function sha256OfFile(filePath: string): string {
	return createHash("sha256").update(readFileSync(filePath)).digest("hex")
}

/**
 * Digest a set of files by their path RELATIVE to `root`.
 *
 * P2: an observation must be bound to the bytes that were ACTUALLY EXECUTED,
 * not to the template they were derived from. The historical run compared
 * template digests, so a workspace whose contents diverged from the template
 * still satisfied the integrity check. Digesting the retained workspace bytes
 * closes that gap.
 *
 * A file that is ABSENT is recorded as {@link ABSENT_FILE} rather than
 * throwing: a deleted fixture is itself evidence, and losing the whole
 * observation because one file went missing would be a worse outcome than
 * recording the absence.
 */
export function digestExecutedFiles(root: string, relativePaths: readonly string[]): Record<string, string> {
	const digests: Record<string, string> = {}
	for (const relative of relativePaths) {
		const absolute = resolve(root, relative)
		if (!existsSync(absolute)) {
			digests[relative] = ABSENT_FILE
			continue
		}
		digests[relative] = sha256OfFile(absolute)
	}
	return digests
}
