// ACT-CLINEMM-VTK-TOCA-01 — INVOCATION-OWNED evidence destination.
//
// Mirrors the incumbent VTK-RID convention (vtk_rid.evidence-out.ts): the
// qualification evidence directory is an explicit invocation input, never a
// silent fallback to a historical tree. `TOCA_EVIDENCE_OUT` is REQUIRED and is
// bound to this ACT's evidence root by the caller.
import { existsSync, mkdirSync } from "node:fs"
import { resolve } from "node:path"

export function resolveTocaEvidenceOut(repo: string): string {
	const raw = process.env.TOCA_EVIDENCE_OUT
	if (raw === undefined || raw.trim().length === 0) {
		throw new Error("TOCA_EVIDENCE_OUT is not set: the invocation owner must bind the evidence destination explicitly")
	}
	const dir = resolve(repo, raw)
	if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
	return dir
}
