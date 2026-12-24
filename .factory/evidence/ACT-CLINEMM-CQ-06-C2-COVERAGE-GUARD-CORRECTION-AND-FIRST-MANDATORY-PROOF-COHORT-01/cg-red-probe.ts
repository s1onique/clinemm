/**
 * ACT-CLINEMM-CQ-06-C2 — CG-RED-01..04 reproduction probe for the C1 coverage
 * guard. SYNTHETIC_REAL: the real guard seam (`evaluateProofCoverage`) over
 * in-memory snapshots. No repository mutation.
 */
import {
	CANONICAL_PROOF_ROOT,
	evaluateProofCoverage,
	type ProofCoverageSnapshot,
} from "../../../tools/formal-verification/status/proof-coverage.ts";
import type { Registration } from "../../../tools/formal-verification/status/registrations.ts";

class Mem implements ProofCoverageSnapshot {
	constructor(private readonly files: Record<string, string>) {}
	listBlobPaths(prefix: string): readonly string[] | null {
		const p = prefix.replace(/\/$/, "");
		if (p === "" || p === ".") return Object.keys(this.files);
		return Object.keys(this.files).filter((k) => k === p || k.startsWith(`${p}/`));
	}
	readText(path: string): string | null {
		return this.files[path] ?? null;
	}
}

/** Known-root-only snapshot: whole-tree listing is unavailable. */
class KnownRootOnly implements ProofCoverageSnapshot {
	constructor(private readonly files: Record<string, string>) {}
	listBlobPaths(prefix: string): readonly string[] | null {
		if (prefix === "." || prefix === "") return null;
		const p = prefix.replace(/\/$/, "");
		return Object.keys(this.files).filter((k) => k === p || k.startsWith(`${p}/`));
	}
	readText(path: string): string | null {
		return this.files[path] ?? null;
	}
}

const MODEL = `${CANONICAL_PROOF_ROOT}/zz99.fake.dfy`;
const DOC = "docs/notes.md";

function fabricatedEdge(path: string): Registration[] {
	return [
		{
			subjectId: "vtk-kernel.synthetic",
			family: "SYNTH",
			kind: "GATE_KERNEL",
			declaredScope: "SYNTH_SCOPE",
			historical: { disposition: "UNKNOWN", earnedLevel: null, scope: "SYNTH_SCOPE", evidenceRoot: null },
			binding: {
				kind: "gate-canonical-receipt-json",
				receiptPath: "synth-receipt.json",
				primaryScope: "SYNTH_SCOPE",
				requiredScopes: ["SYNTH_SCOPE"],
				receiptSubjectMarker: "SYNTH",
				overlayId: "synth",
				kernelSymbol: "synth",
				requiredInputs: [{ path, role: "PROOF_MODEL" }],
			},
			dependencies: [],
			requalificationEntry: "synth",
			requiredDafnyVersion: "4.11.0",
			requireSolverIdentity: true,
			selectedEnvironment: null,
			readinessPrerequisites: [],
		},
	] as unknown as Registration[];
}

const out: Record<string, unknown> = {};

// CG-RED-01 — a documentation mention plus fabricated binding metadata passes.
{
	const r = evaluateProofCoverage({
		snapshot: new Mem({ [MODEL]: "model", [DOC]: `this doc mentions ${MODEL}` }),
		referencingPaths: [DOC],
		registrations: fabricatedEdge(MODEL),
	});
	out["CG-RED-01"] = { ok: r.ok, gaps: r.gaps, unrouted: r.unroutedActive, unenrolled: r.unenrolledActive };
}

// CG-RED-02 — whole-tree census unavailable, stray tracked proof outside the known roots hidden.
{
	const r = evaluateProofCoverage({
		snapshot: new KnownRootOnly({
			[MODEL]: "model",
			[`${CANONICAL_PROOF_ROOT}/route.ts`]: "verify zz99.fake.dfy",
			"docs/stray.dfy": "model",
		}),
		referencingPaths: [`${CANONICAL_PROOF_ROOT}/route.ts`],
		registrations: fabricatedEdge(MODEL),
	});
	out["CG-RED-02"] = {
		ok: r.ok,
		population: r.population,
		unclassified: r.unclassified,
		gaps: r.gaps,
	};
}

// CG-RED-03 — an actively consumed archived input is blanket-classified frozen.
{
	const archived = ".factory/evidence/ACT-X/raw/vtk_toca.baseline.dfy";
	const r = evaluateProofCoverage({
		snapshot: new Mem({
			[MODEL]: "model",
			[`${CANONICAL_PROOF_ROOT}/route.ts`]: "verify zz99.fake.dfy",
			[archived]: "archived baseline consumed by a real registered campaign",
		}),
		referencingPaths: [`${CANONICAL_PROOF_ROOT}/route.ts`],
		registrations: fabricatedEdge(MODEL),
	});
	const cls = r.classifications.find((c) => c.path === archived);
	out["CG-RED-03"] = {
		ok: r.ok,
		role: cls?.role ?? null,
		reason: cls?.reason ?? null,
		inConsumingScope: (r.gaps ?? []).some((g) => g.detail === archived),
	};
}

// CG-RED-04 — basename token is taken as family identity; alias scope ambiguity unrefused.
{
	const a = `${CANONICAL_PROOF_ROOT}/shared.model.dfy`;
	const b = `${CANONICAL_PROOF_ROOT}/shared.support.dfy`;
	const regs = fabricatedEdge(a).concat(
		fabricatedEdge(b).map((r) => ({ ...r, subjectId: "vtk-kernel.synthetic2", declaredScope: "OTHER_SCOPE" })),
	);
	const r = evaluateProofCoverage({
		snapshot: new Mem({
			[a]: "a",
			[b]: "b",
			[`${CANONICAL_PROOF_ROOT}/route.ts`]: "verify shared.model.dfy shared.support.dfy",
		}),
		referencingPaths: [`${CANONICAL_PROOF_ROOT}/route.ts`],
		registrations: regs,
	});
	out["CG-RED-04"] = {
		ok: r.ok,
		duplicateFamilyIds: r.duplicateFamilyIds,
		families: r.classifications.map((c) => ({ path: c.path, familyId: c.familyId, role: c.role })),
		gaps: r.gaps,
	};
}

console.log(JSON.stringify(out, null, 2));
