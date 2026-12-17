// ACT-CLINEMM-EAC-TOCA-C5-C3-C5 — CANONICAL WITNESS-CASE INDEX.
//
// Pure, side-effect-free derivation of the executed composed-witness case
// identity index from a FRESH Vitest JSON report. It is a separate module so
// the correspondence producer's acceptance boundary can be controlled directly
// (wrong-file same-title case, duplicate identity, skipped/missing case) without
// executing the producer itself.
import { resolve } from "node:path"

export interface VitestAssertion {
	readonly title?: string
	readonly fullName?: string
	readonly status?: string
}

export interface CaseIndex {
	/** Exact test identities that PASSED in the CANONICAL bridge in this run. */
	readonly passed: ReadonlySet<string>
	/** Reported files that are NOT the canonical bridge. */
	readonly nonCanonicalFiles: readonly string[]
	/** Test identities reported MORE THAN ONCE in the canonical bridge. */
	readonly duplicates: readonly string[]
	/** Identity → observed status for every assertion in the canonical bridge. */
	readonly observed: ReadonlyMap<string, string>
}

export interface ReportedFile {
	readonly name: string
	readonly assertions: readonly VitestAssertion[]
}

export function buildCaseIndex(files: readonly ReportedFile[], canonicalBridgeAbs: string): CaseIndex {
	const passed = new Set<string>()
	const observed = new Map<string, string>()
	const duplicates: string[] = []
	const nonCanonicalFiles: string[] = []
	for (const file of files) {
		// A same-titled case reported from a DIFFERENT file is never evidence.
		if (resolve(file.name) !== canonicalBridgeAbs) {
			nonCanonicalFiles.push(file.name)
			continue
		}
		for (const a of file.assertions) {
			const title = a.title ?? ""
			if (title.length === 0) continue
			const fullName = a.fullName ?? ""
			if (observed.has(title)) duplicates.push(title)
			observed.set(title, a.status ?? "unknown")
			// The EXACT title must be the test identity inside the reported full
			// name, and the assertion must have PASSED (skipped/todo/failed do not).
			if (a.status === "passed" && fullName.endsWith(title)) passed.add(title)
		}
	}
	return { passed, nonCanonicalFiles, duplicates, observed }
}
