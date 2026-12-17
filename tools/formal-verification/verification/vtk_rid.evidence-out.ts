// ACT-CLINEMM-VTK-RID-C3 — INVOCATION-OWNED EVIDENCE DESTINATION CONTRACT.
//
// The ACT-CLINEMM-VTK-RID-C2 external gates wrote their receipts to a
// hard-coded historical directory (.factory/evidence/ACT-CLINEMM-VTK-RID-C2),
// so a canonical PASS could be produced from a receipt that was never generated
// by the current inputs. C3 requires every external gate to write to an
// EXPLICIT fresh destination owned by the current invocation and supplied by
// the canonical gate; there is NO silent fallback to the historical tree.
//
// The destination is validated fail-closed:
//   * an explicit env value is required (RID_EVIDENCE_OUT here, RID_RUN_OUT for
//     the canonical run directory);
//   * the path (realpath-resolved through any symlinked ancestor) must not lie
//     inside a FROZEN predecessor evidence tree;
//   * the leaf path must not be a symlink and must be an empty (or absent)
//     directory, so a prior run's artefacts can never be reused as a PASS.
//
// This module is verification-only tooling. It never writes outside the
// destination it validates, and it writes nothing to a predecessor tree.
import { existsSync, lstatSync, mkdirSync, readdirSync, realpathSync } from "node:fs"
import { dirname, isAbsolute, join, relative, resolve } from "node:path"

/** Frozen predecessor evidence trees (repo-relative) that must never be written. */
export const RID_FROZEN_PREDECESSOR_DIRS: readonly string[] = [
	".factory/evidence/ACT-CLINEMM-VTK-RID-C2",
	".factory/evidence/ACT-CLINEMM-VTK-RID-C1",
	".factory/evidence/ACT-CLINEMM-VTK-RID",
	".factory/evidence/ACT-CLINEMM-RID-02",
	".factory/evidence/ACT-CLINEMM-RID-02-C1",
	".factory/evidence/ACT-CLINEMM-VTK-07-C3-CANONICAL-EVIDENCE-INTEGRATION-01",
	".factory/evidence/ACT-CLINEMM-EAC-TERMINAL-OBSERVATION-AND-CONTINUATION-AUTHORITY-CONSERVATION-01",
]

export class RidDestinationError extends Error {
	readonly boundary = "RID_EVIDENCE_DESTINATION"
}

function inside(child: string, parent: string): boolean {
	const r = relative(parent, child)
	return r === "" || (!r.startsWith("..") && !isAbsolute(r))
}

/** realpath of the deepest existing ancestor, with the remaining suffix re-attached. */
export function realpathThroughAncestors(target: string): string {
	const suffix: string[] = []
	let cur = target
	for (;;) {
		if (existsSync(cur)) break
		const parent = dirname(cur)
		if (parent === cur) break
		suffix.unshift(cur.slice(parent.length + (parent.endsWith("/") ? 0 : 1)))
		cur = parent
	}
	let real = cur
	try {
		real = realpathSync(cur)
	} catch {
		real = cur
	}
	return suffix.length === 0 ? real : join(real, ...suffix)
}

/**
 * Validate and create/return a FRESH invocation-owned directory for `envName`.
 * Fail-closed: absent env, predecessor-tree target, symlinked leaf, non-directory
 * leaf, or an existing NON-EMPTY directory are all refused.
 */
export function resolveFreshRidDir(repoRoot: string, envName: string): string {
	const raw = (process.env[envName] ?? "").trim()
	if (raw === "") {
		throw new RidDestinationError(
			`${envName} is required: an explicit fresh invocation-owned destination must be supplied (no silent fallback to a predecessor tree)`,
		)
	}
	const absolute = isAbsolute(raw) ? resolve(raw) : resolve(repoRoot, raw)
	const real = realpathThroughAncestors(absolute)
	for (const frozen of RID_FROZEN_PREDECESSOR_DIRS) {
		const frozenAbs = resolve(repoRoot, frozen)
		const frozenReal = realpathThroughAncestors(frozenAbs)
		if (inside(absolute, frozenAbs) || inside(real, frozenReal)) {
			throw new RidDestinationError(`${envName} points inside a FROZEN predecessor evidence tree (${frozen}); refusing to write`)
		}
	}
	if (existsSync(absolute)) {
		const st = lstatSync(absolute)
		if (st.isSymbolicLink()) throw new RidDestinationError(`${envName} must not be a symlink: ${absolute}`)
		if (!st.isDirectory()) throw new RidDestinationError(`${envName} exists and is not a directory: ${absolute}`)
		const entries = readdirSync(absolute)
		if (entries.length > 0) {
			throw new RidDestinationError(
				`${envName} must be a FRESH invocation directory; it already contains ${entries.length} entr${entries.length === 1 ? "y" : "ies"}: ${absolute}`,
			)
		}
	} else {
		mkdirSync(absolute, { recursive: true })
	}
	return absolute
}

/** External gate receipt/log destination. */
export function resolveRidEvidenceOut(repoRoot: string): string {
	return resolveFreshRidDir(repoRoot, "RID_EVIDENCE_OUT")
}
