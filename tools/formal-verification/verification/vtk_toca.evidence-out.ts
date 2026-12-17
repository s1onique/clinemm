// ACT-CLINEMM-VTK-TOCA-01-C1 — INVOCATION-OWNED FRESH EVIDENCE DESTINATION (W2).
//
// Mirrors the incumbent VTK-RID convention: the evidence destination is an
// explicit invocation input with no silent fallback to a historical tree, and
// it must be FRESH (absent or empty). A non-empty directory may contain a
// previous PASS receipt, so it is refused fail-closed (stale evidence cannot be
// reused as a current PASS). Frozen predecessor trees are never writable.
import { existsSync, lstatSync, mkdirSync, readdirSync, realpathSync } from "node:fs"
import { dirname, isAbsolute, join, relative, resolve } from "node:path"

export const TOCA_FROZEN_PREDECESSOR_DIRS: readonly string[] = [
	".factory/evidence/ACT-CLINEMM-VTK-TOCA-01",
	// ACT-CLINEMM-VTK-TOCA-01-C2: the C1 predecessor evidence root is frozen
	// byte-for-byte too (its receipts/evidence are historical authority only).
	".factory/evidence/ACT-CLINEMM-VTK-TOCA-01-C1",
	// ACT-CLINEMM-VTK-TOCA-01-C3: the C2 predecessor evidence root is frozen
	// byte-for-byte too (C2 receipts are historical authority only; fresh C3
	// evidence is written under ACT-CLINEMM-VTK-TOCA-01-C3/).
	".factory/evidence/ACT-CLINEMM-VTK-TOCA-01-C2",
]

export class TocaDestinationError extends Error {
	readonly boundary = "TOCA_EVIDENCE_DESTINATION"
}

function inside(child: string, parent: string): boolean {
	const r = relative(parent, child)
	return r === "" || (!r.startsWith("..") && !isAbsolute(r))
}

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

export function resolveTocaEvidenceOut(repo: string): string {
	const raw = (process.env.TOCA_EVIDENCE_OUT ?? "").trim()
	if (raw.length === 0) {
		throw new TocaDestinationError(
			"TOCA_EVIDENCE_OUT is not set: the invocation owner must bind a fresh evidence destination explicitly",
		)
	}
	const absolute = isAbsolute(raw) ? resolve(raw) : resolve(repo, raw)
	const real = realpathThroughAncestors(absolute)
	for (const frozen of TOCA_FROZEN_PREDECESSOR_DIRS) {
		const frozenAbs = resolve(repo, frozen)
		const frozenReal = realpathThroughAncestors(frozenAbs)
		if (inside(absolute, frozenAbs) || inside(real, frozenReal)) {
			throw new TocaDestinationError(`TOCA_EVIDENCE_OUT targets a frozen predecessor evidence tree: ${frozen}`)
		}
	}
	if (existsSync(absolute)) {
		const st = lstatSync(absolute)
		if (st.isSymbolicLink()) {
			throw new TocaDestinationError("TOCA_EVIDENCE_OUT leaf must not be a symlink")
		}
		if (!st.isDirectory()) {
			throw new TocaDestinationError("TOCA_EVIDENCE_OUT leaf exists and is not a directory")
		}
		if (readdirSync(absolute).length > 0) {
			throw new TocaDestinationError(
				"TOCA_EVIDENCE_OUT is a non-empty directory (stale evidence/receipt): supply a fresh invocation-owned directory",
			)
		}
	} else {
		mkdirSync(absolute, { recursive: true })
	}
	return absolute
}
