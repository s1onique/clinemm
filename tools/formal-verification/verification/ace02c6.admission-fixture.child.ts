/**
 * ACT-CLINEMM-ACE-02-C6 W1b — ADMISSION-LAYER CONTROL FIXTURE child.
 *
 * This child exists ONLY to exercise the C6 receipt-admission layer
 * (`ace02c6.qualifying-admission.ts`). It is NOT qualifying production or
 * oracle evidence: no row here is a production observation, and the C6
 * expectation that binds it declares it a control fixture.
 *
 * The C5 total comparator (`ace02c5.strict-comparator.ts`) must accept this
 * fixture's output; the C6 admission layer must accept it ONLY when the
 * receipts match the frozen expectation byte-exactly (exact child executable,
 * exact ordered argv, exact kind, nonempty exact source roster, exact
 * occurrence keys) and must reject every C5-false-accept mutation.
 *
 * Usage: bun ace02c6.admission-fixture.child.ts <runtime-core|runtime-receiving|oracle>
 */
type Value = string | boolean | number | string[] | string[][];

function computed(key: string, field: string): Value {
	switch (`${key}.${field}`) {
		case "AC_alpha.kind":
			return "ask";
		case "AC_alpha.flag":
			return true;
		case "AC_alpha.count":
			return 2;
		case "AC_alpha.vec":
			return ["a", "b"];
		case "AC_alpha.nested":
			return [["a"], ["b", "c"]];
		case "AC_beta.num":
			return 0;
		default:
			throw new Error(`undeclared fixture entry ${key}.${field}`);
	}
}

const FIELDS: Record<string, string[]> = {
	AC_alpha: ["kind", "flag", "count", "vec", "nested"],
	AC_beta: ["num"],
};

const role = process.argv[2];

if (role === "runtime-core") {
	const fields: Record<string, Value> = {};
	for (const f of FIELDS.AC_alpha as string[])
		fields[f] = computed("AC_alpha", f);
	process.stdout.write(
		`${JSON.stringify({ key: "AC_alpha", family: "AC", fields })}\n`,
	);
} else if (role === "runtime-receiving") {
	const fields: Record<string, Value> = {};
	for (const f of FIELDS.AC_beta as string[])
		fields[f] = computed("AC_beta", f);
	process.stdout.write(
		`${JSON.stringify({ key: "AC_beta", family: "AC", fields })}\n`,
	);
} else if (role === "oracle") {
	for (const key of ["AC_alpha", "AC_beta"]) {
		for (const f of FIELDS[key] as string[]) {
			process.stdout.write(
				`${JSON.stringify({ key, field: f, value: computed(key, f) })}\n`,
			);
		}
	}
} else {
	process.stderr.write(`unknown role ${String(role)}\n`);
	process.exitCode = 2;
}
