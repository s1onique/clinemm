// ACT-CLINEMM-MPS-04-C7 (W1.1) — CONTROLLED-ENVELOPE ADMISSION PROBE.
//
// This is a CONTROLLED predicate test over the committed C6 receipt envelope.
// It is NOT a verification run and NOT a compiled-oracle run: the historical
// receipt stores the oracle ROW COUNT, not oracle row TEXT, so the oracle row
// stream is reconstructed from the committed producer rows (the C6 comparator
// reported compared=34 mismatches=0, so producer rows == oracle rows). The
// expected identity is the historical receipt identity. This proves ONLY
// whether the exported `admit()` predicate consumes the actual producer rows /
// actual boundary values.
import { admit } from "../../../tools/formal-verification/verification/mps04c6.admission-gate.ts";
import { REGISTERED_CASES } from "../../../tools/formal-verification/verification/mps04c3.correspondence.ts";
import { readFileSync } from "node:fs";

const s = JSON.parse(
	readFileSync(".factory/evidence/mps04-c6/admission-gate-receipt.json", "utf8"),
);
const b = {
	subject: s.subject,
	...s.raw,
	oracle: { exit: s.raw.oracle.exit, rows: s.raw.producer.rows },
};
const expected = { subject: s.subject, roster: REGISTERED_CASES };

console.log("POS", JSON.stringify(admit(b, expected)));
console.log(
	"RED-01",
	JSON.stringify(
		admit(
			{
				...b,
				boundary: {
					...b.boundary,
					receiver: "x".repeat(b.boundary.receiver.length),
				},
			},
			expected,
		),
	),
);
console.log(
	"RED-02",
	JSON.stringify(admit({ ...b, producer: { exit: 0, rows: "" } }, expected)),
);
