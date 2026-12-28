// ACT-CLINEMM-MPS-04-C7 (W1.3) — POST-FIX RED->GREEN PROBE on the CORRECTED predicate.
//
// Reconstructs a GateReceipt from the real gate receipt (raw incl. oracle rows)
// and exercises the CORRECTED exported admit() with the two original
// counterexamples plus the positive baseline. A controlled predicate test.
import { admit } from "../../../tools/formal-verification/verification/mps04c6.admission-gate.ts";
import { REGISTERED_CASES } from "../../../tools/formal-verification/verification/mps04c3.correspondence.ts";
import { readFileSync } from "node:fs";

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

console.log("POS", JSON.stringify(admit(base, expected)));
console.log(
	"RED-01(repaired)",
	JSON.stringify(
		admit(
			{
				...base,
				boundary: {
					...base.boundary,
					receiver: {
						...base.boundary.receiver,
						metricCoverage: "x".repeat(base.boundary.receiver.metricCoverage.length),
					},
				},
			},
			expected,
		),
	),
);
console.log(
	"RED-02(repaired)",
	JSON.stringify(admit({ ...base, producer: { exit: 0, rows: "" } }, expected)),
);
