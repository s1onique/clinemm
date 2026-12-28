// ACT-CLINEMM-MPS-04-C7 — diagnose why production P01/R01 rows diverge on this checkout.
import { skillExposureWindowFacts, releaseSkillExposureCoverage } from "../../../apps/vscode/src/sdk/skill-exposure-coverage.ts";
import {
	beginSessionSkillExposureObservation,
	cutHostSkillExposureReportForSession,
	recordSkillExposureSubmission,
	releaseSkillExposureScope,
} from "../../../apps/vscode/src/sdk/skill-exposure-report.ts";

const V1 = { id: "11", source: "1", digest: "111" };
const CALL = "call_conservation";
const DIG = "digest-material-11";

const scope = "P:P01";
releaseSkillExposureCoverage(scope);
releaseSkillExposureScope(scope);
const observer = beginSessionSkillExposureObservation(scope);
console.log("observer defined:", observer !== undefined);
observer?.observedAttempt?.({
	attemptId: `${scope}\u0000${CALL}`,
	origin: "model",
	route: "direct",
	outcome: "selected",
	version: V1,
});
observer?.observedLoad?.({
	loadId: `${scope}\u0000${CALL}`,
	version: V1,
	materialDigest: DIG,
});
recordSkillExposureSubmission(scope, "attempt-1", [{ toolUseId: CALL, contentDigest: DIG }]);

const facts = skillExposureWindowFacts(scope);
console.log("facts:", JSON.stringify({
	windowComplete: facts.windowComplete,
	observedWindowExact: facts.observedWindowExact,
	observedSubsetAvailable: facts.observedSubsetAvailable,
	applicableRoutes: facts.applicableRoutes,
	attachedRoutes: facts.attachedRoutes,
	metricCoverageLen: facts.metricCoverage.length,
}));
const receipt = cutHostSkillExposureReportForSession(scope);
console.log("receipt.coverage:", receipt.coverage);
console.log("receipt.totals:", JSON.stringify(receipt.totals));
console.log("receipt.metricCoverageLen:", receipt.metricCoverage.length);
