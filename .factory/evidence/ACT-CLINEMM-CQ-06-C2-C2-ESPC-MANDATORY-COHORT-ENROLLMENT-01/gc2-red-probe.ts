/**
 * ACT-CLINEMM-CQ-06-C2-C2 — G-C2-05..08 reproduction probe for the bounded
 * cohort guard (`evaluateCohortCoverage`) and the route-authority seam.
 * SYNTHETIC_REAL: the real guard seam over in-memory snapshots. No repository
 * mutation.
 */
import {
	CANONICAL_PROOF_ROOT,
	deriveRouteAuthority,
	evaluateCohortCoverage,
	type ProofCoverageSnapshot,
} from "../../../tools/formal-verification/status/proof-coverage.ts";
import { supportedRouteRoster } from "../../../tools/formal-verification/status/selective-requalify.ts";
import { buildRegistrations } from "../../../tools/formal-verification/status/registrations.ts";

class Mem implements ProofCoverageSnapshot {
	constructor(
		private readonly files: Record<string, string>,
		private readonly unreadable: ReadonlySet<string> = new Set(),
	) {}
	listBlobPaths(prefix: string): readonly string[] | null {
		const p = prefix.replace(/\/$/, "");
		if (p === "" || p === ".") return Object.keys(this.files);
		return Object.keys(this.files).filter((k) => k === p || k.startsWith(`${p}/`));
	}
	readText(path: string): string | null {
		if (this.unreadable.has(path)) return null;
		return this.files[path] ?? null;
	}
}

// The real renewal-budget route's proof inputs, used to build a bounded fixture.
const authority = deriveRouteAuthority();
const renewal = authority.supported.find((r) => r.subjectId === "vtk-kernel.renewal-budget");
if (renewal === undefined) throw new Error("renewal-budget route absent from derived authority");
const renewalDfy = renewal.proofInputs.map((i) => i.path).filter((p) => p.endsWith(".dfy"));

const COHORT = [
	{ subjectId: "vtk-kernel.renewal-budget", declaredScope: "RENEWAL_BUDGET_PROOF_RECEIPT" },
] as const;

const baseFiles: Record<string, string> = {};
for (const p of renewalDfy) baseFiles[p] = `// proof ${p}\n`;

const out: Record<string, unknown> = {};

// G-C2-05 — whole-tree observable, tracked unclassified proof OUTSIDE the cohort.
{
	const stray = "docs/stray-proof.dfy";
	const r = evaluateCohortCoverage(
		{ snapshot: new Mem({ ...baseFiles, [stray]: "model" }) },
		COHORT as never,
	);
	out["G-C2-05"] = {
		ok: r.ok,
		gaps: r.gaps,
		fullCensusOk: r.fullCensusOk,
		fullCensusGaps: r.fullCensusGaps,
	};
}

// G-C2-06 — a required listed proof input is present but its bytes are unreadable.
{
	const victim = renewalDfy[0] as string;
	const r = evaluateCohortCoverage(
		{ snapshot: new Mem(baseFiles, new Set([victim])) },
		COHORT as never,
	);
	const cls = r.members.flatMap((m) => m.requiredInputs);
	out["G-C2-06"] = { ok: r.ok, gaps: r.gaps, members: JSON.parse(JSON.stringify(r.members)) };
	void cls;
}

// G-C2-07 — duplicate mandatory cohort member.
{
	const r = evaluateCohortCoverage(
		{ snapshot: new Mem(baseFiles) },
		[
			{ subjectId: "vtk-kernel.renewal-budget", declaredScope: "RENEWAL_BUDGET_PROOF_RECEIPT" },
			{ subjectId: "vtk-kernel.renewal-budget", declaredScope: "RENEWAL_BUDGET_PROOF_RECEIPT" },
		] as never,
	);
	out["G-C2-07"] = { ok: r.ok, gaps: r.gaps };
}

// G-C2-08 — derived route authority vs actual selective executable roster.
{
	const derived = authority.supported.map((r) => r.subjectId).sort();
	const selective = supportedRouteRoster(buildRegistrations())
		.map((r) => r.subjectId)
		.sort();
	out["G-C2-08"] = {
		derivedSupportedCount: derived.length,
		selectiveRosterCount: selective.length,
		derivedOnly: derived.filter((s) => !selective.includes(s)),
		selectiveOnly: selective.filter((s) => !derived.includes(s)),
		mismatch: JSON.stringify(derived) !== JSON.stringify(selective),
	};
}

console.log(JSON.stringify(out, null, 2));
