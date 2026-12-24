/**
 * ACT-CLINEMM-CQ-06-C2 — measured full-population census from the CORRECTED
 * guard over the real tracked revision. Read-only diagnostic.
 */
import { GitSnapshot } from "../../../tools/formal-verification/status/freshness-status.ts";
import {
	evaluateCohortCoverage,
	evaluateProofCoverage,
} from "../../../tools/formal-verification/status/proof-coverage.ts";

const ROOT = new URL("../../..", import.meta.url).pathname.replace(/\/$/, "");
const snapshot = new GitSnapshot(ROOT, "HEAD");
const full = evaluateProofCoverage({ snapshot, referencingPaths: [] });
const cohort = evaluateCohortCoverage({ snapshot, referencingPaths: [] }, [
	{ subjectId: "vtk-kernel.renewal-budget", declaredScope: "RENEWAL_BUDGET_PROOF_RECEIPT" },
]);
const gapCounts: Record<string, number> = {};
for (const g of full.gaps) gapCounts[g.code] = (gapCounts[g.code] ?? 0) + 1;
console.log(
	JSON.stringify(
		{
			population: full.population,
			ok: full.ok,
			gapCounts,
			unclassified: full.unclassified.slice(0, 20),
			pendingOutOfCohortCount: full.pendingOutOfCohort.length,
			pendingSample: full.pendingOutOfCohort.slice(0, 10),
			supportedRoutes: full.routeAuthority.supported.map((r) => ({
				subjectId: r.subjectId,
				declaredScope: r.declaredScope,
				phases: r.requiredPhases.length,
				proofInputs: r.proofInputs.filter((i) => i.path.endsWith(".dfy")).map((i) => i.path),
			})),
			refusedRoutes: full.routeAuthority.refused.map((r) => `${r.subjectId}: ${r.reason}`),
			consumingScopes: full.consumingScopes,
			boundedCohort: cohort,
		},
		null,
		2,
	),
);
