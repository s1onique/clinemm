/**
 * ACT-CLINEMM-ACE-02-C5 W1c — SELFQUALIFICATION-ONLY fixture child.
 *
 * This child exists ONLY to exercise the mechanics of the total C5 checker
 * (admission, set totality, typed comparison, receipt binding). It is NOT
 * qualifying production or oracle evidence and is marked
 * `qualification: "selfqualification"` in every receipt.
 *
 * Usage: bun ace02c5.selfqual.child.ts <runtime-core|runtime-receiving|oracle>
 */
type Value = string | boolean | number | string[] | string[][];

function computed(key: string, field: string): Value {
	switch (`${key}.${field}`) {
		case "SQ_alpha.kind":
			return "ask";
		case "SQ_alpha.flag":
			return true;
		case "SQ_alpha.count":
			return 2;
		case "SQ_alpha.vec":
			return ["a", "b"];
		case "SQ_alpha.nested":
			return [["a"], ["b", "c"]];
		case "SQ_beta.num":
			return 0;
		default:
			throw new Error(`undeclared fixture entry ${key}.${field}`);
	}
}

const FIELDS: Record<string, string[]> = {
	SQ_alpha: ["kind", "flag", "count", "vec", "nested"],
	SQ_beta: ["num"],
};

const role = process.argv[2];

if (role === "runtime-core") {
	const fields: Record<string, Value> = {};
	for (const f of FIELDS.SQ_alpha as string[]) fields[f] = computed("SQ_alpha", f);
	process.stdout.write(`${JSON.stringify({ key: "SQ_alpha", family: "SQ", fields })}\n`);
} else if (role === "runtime-receiving") {
	const fields: Record<string, Value> = {};
	for (const f of FIELDS.SQ_beta as string[]) fields[f] = computed("SQ_beta", f);
	process.stdout.write(`${JSON.stringify({ key: "SQ_beta", family: "SQ", fields })}\n`);
} else if (role === "oracle") {
	for (const key of ["SQ_alpha", "SQ_beta"]) {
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
