// ACT-CLINEMM-MPS-04-C7 (W1.3) — NECESSITY ABLATIONS in disposable copies.
//
// Two INDEPENDENT disposable copies of the corrected admission gate each have
// EXACTLY ONE predicate disabled:
//   A: the raw producer-row consumption/comparison
//   B: the boundary identity/value conservation
// For each copy we assert that the corresponding counterexample is once again
// ADMITTED (the intended rejection witness fails) while the positive baseline
// still admits. This proves each predicate is load-bearing. Nothing in the
// repository is modified: the copies are written to /tmp with absolute imports.
import { admit as realAdmit } from "../../../tools/formal-verification/verification/mps04c6.admission-gate.ts";
import { REGISTERED_CASES } from "../../../tools/formal-verification/verification/mps04c3.correspondence.ts";
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const GATE = resolve(import.meta.dir, "../../../tools/formal-verification/verification/mps04c6.admission-gate.ts");
const VERIF = resolve(import.meta.dir, "../../../tools/formal-verification/verification");
const APPS = resolve(import.meta.dir, "../../../apps/vscode/src/sdk");

const src = readFileSync(GATE, "utf8");

function rewriteImports(code: string): string {
	return code
		.replaceAll('"./mps04c3.correspondence.ts"', JSON.stringify(`${VERIF}/mps04c3.correspondence.ts`))
		.replaceAll('"../../../apps/vscode/src/sdk/skill-exposure-report.ts"', JSON.stringify(`${APPS}/skill-exposure-report.ts`))
		.replaceAll('"../../../apps/vscode/src/sdk/skill-exposure-coverage.ts"', JSON.stringify(`${APPS}/skill-exposure-coverage.ts`));
}

const PRODUCER_BLOCK = `\tconst parsedProducer = parseOracleRows(receipt.producer.rows, expected.roster);
\tif (!parsedProducer.ok) c.push("producer-rows-invalid");
\tif (parsed.ok && parsedProducer.ok) {
\t\tconst producerMismatches = compareProducerToOracle(parsed.rows, parsedProducer.rows);
\t\tif (producerMismatches.length > 0) c.push("producer-oracle-mismatch");
\t}`;

const BOUNDARY_BLOCK = `\t\tif (bp.scopeId !== bh.scopeId || bh.scopeId !== br.scopeId) c.push("boundary-identity-mismatch");
\t\tif (bp.versionDigest !== bh.versionDigest || bh.versionDigest !== br.versionDigest)
\t\t\tc.push("boundary-identity-mismatch");
\t\tif (bp.metricCoverage !== bh.metricCoverage || bh.metricCoverage !== br.metricCoverage)
\t\t\tc.push("boundary-value-mismatch");`;

if (!src.includes(PRODUCER_BLOCK)) throw new Error("producer ablation anchor not found");
if (!src.includes(BOUNDARY_BLOCK)) throw new Error("boundary ablation anchor not found");

const ablA = rewriteImports(src.replace(PRODUCER_BLOCK, "\t// ABLATION A: producer-row consumption disabled"));
const ablB = rewriteImports(src.replace(BOUNDARY_BLOCK, "\t\t// ABLATION B: boundary identity/value conservation disabled"));

const A = "/tmp/mps04c7-ablate-producer.ts";
const B = "/tmp/mps04c7-ablate-boundary.ts";
writeFileSync(A, ablA, "utf8");
writeFileSync(B, ablB, "utf8");

const s = JSON.parse(readFileSync("/tmp/mps04c7-gate-receipt.json", "utf8"));
const r = s.raw;
const base = {
	subject: s.subject,
	verify: r.verify,
	audit: r.audit,
	translate: r.translate,
	oracle: { exit: r.oracle.exit, rows: r.oracle.rows },
	producer: r.producer,
	comparator: r.comparator,
	boundary: r.boundary,
	nonInterference: r.nonInterference,
};
const expected = { subject: s.subject, roster: REGISTERED_CASES };

const red02 = { ...base, producer: { exit: 0, rows: "" } };
const red01 = {
	...base,
	boundary: {
		...base.boundary,
		receiver: {
			...base.boundary.receiver,
			metricCoverage: "x".repeat(base.boundary.receiver.metricCoverage.length),
		},
	},
};

const modA = await import(A);
const modB = await import(B);

console.log("REAL POS   ", JSON.stringify(realAdmit(base, expected)));
console.log("ABL-A POS  ", JSON.stringify(modA.admit(base, expected)));
console.log("ABL-A RED02", JSON.stringify(modA.admit(red02, expected)), "(expected: admitted — witness fails)");
console.log("ABL-B POS  ", JSON.stringify(modB.admit(base, expected)));
console.log("ABL-B RED01", JSON.stringify(modB.admit(red01, expected)), "(expected: admitted — witness fails)");
console.log("REAL RED02 ", JSON.stringify(realAdmit(red02, expected)));
console.log("REAL RED01 ", JSON.stringify(realAdmit(red01, expected)));

rmSync(A, { force: true });
rmSync(B, { force: true });
