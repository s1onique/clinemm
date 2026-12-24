import { GitSnapshot } from "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review/tools/formal-verification/status/freshness-status.ts";
import { buildRegistrations } from "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review/tools/formal-verification/status/registrations.ts";
import { evaluateCohortCoverage, evaluateProofCoverage } from "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review/tools/formal-verification/status/proof-coverage.ts";
import { CI_MANDATORY_COHORT_POLICY } from "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review/tools/formal-verification/status/ci-qualification.ts";
const root = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review";
const snap = new GitSnapshot(root, process.argv[2] ?? "HEAD");
const regs = buildRegistrations();
const full = evaluateProofCoverage({ snapshot: snap, registrations: regs });
const cohort = evaluateCohortCoverage({ snapshot: snap, registrations: regs }, CI_MANDATORY_COHORT_POLICY.map((m) => ({ subjectId: m.subjectId, declaredScope: m.scope })));
const byRole: Record<string, number> = {};
for (const c of full.classifications) byRole[c.role] = (byRole[c.role] ?? 0) + 1;
const mandatory = new Set<string>();
for (const m of cohort.members) for (const p of m.requiredInputs) if (p.endsWith(".dfy")) mandatory.add(p);
const out = {
  evaluatedCommit: snap.commit, evaluatedTree: snap.tree,
  trackedDfy: full.population.trackedDfy,
  byRole: { ACTIVE_MODEL: byRole.ACTIVE_MODEL ?? 0, ACTIVE_SUPPORT: byRole.ACTIVE_SUPPORT ?? 0, NEGATIVE_CONTROL: byRole.NEGATIVE_CONTROL ?? 0, FROZEN_HISTORICAL: byRole.FROZEN_HISTORICAL ?? 0, UNCLASSIFIED: byRole.UNCLASSIFIED ?? 0 },
  unclassified: full.unclassified.length,
  unroutedActive: full.unroutedActive.length,
  unenrolledActive: full.unenrolledActive.length,
  pendingOutOfCohort: full.pendingOutOfCohort.length,
  gapCodes: [...new Set(full.gaps.map((g) => g.code))].sort(),
  supportedRoutes: full.routeAuthority.supported.length,
  refusedRoutes: full.routeAuthority.refused.length,
  consumingScopes: Object.fromEntries(Object.entries(full.consumingScopes).map(([k, v]) => [k, v.length])),
  cohortOk: cohort.ok,
  cohortGaps: cohort.gaps.map((g) => g.code),
  fullCensusOk: cohort.fullCensusOk,
  fullCensusGaps: cohort.fullCensusGaps,
  members: cohort.members.map((m) => ({ s: m.subjectId, req: m.requiredInputs.length, miss: m.missingInputs.length, supported: m.supported })),
  mandatoryUniqueRequiredInputs: new Set(cohort.members.flatMap((m) => m.requiredInputs)).size,
  mandatoryUniqueDfy: mandatory.size,
  mandatoryDfy: [...mandatory].sort(),
};
console.log(JSON.stringify(out, null, 1));
