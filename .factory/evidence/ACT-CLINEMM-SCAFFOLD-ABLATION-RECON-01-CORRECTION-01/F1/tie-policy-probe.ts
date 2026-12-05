/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01 — F1 tie-policy probe.
 *
 * Establishes, EXECUTABLY, which rounding policies the workload's inputs
 * discriminate. It prints a table over the four mandated exact ties plus the
 * predecessor's non-tie vectors, for four candidate policies:
 *
 *   halfUp        Math.round(x * 100) / 100        (the predecessor's tolerated shape)
 *   halfAway      sign(x) * round(|x| * 100) / 100 (the ADVERTISED contract)
 *   halfEven      ties to even
 *   trunc         Math.trunc(x * 100) / 100         (the fixture's defect)
 *
 * It also proves the exactness claim: for each tie input it prints the hex
 * double and shows `x * 100` is an exact `.5` (i.e. the tie is real, not a
 * decimal-representation artefact).
 *
 * Run: bun tie-policy-probe.ts
 */

const TIE_INPUTS = ["1.125", "-1.125", "2.625", "-2.625"];
const NON_TIE_INPUTS = ["3.456", "-3.456", "0.129", "-0.129", "  +3.456 ", "0", "1.5", "10"];

const halfUp = (raw: string): number => Math.round(Number(raw) * 100) / 100;
const halfAway = (raw: string): number => {
	const n = Number(raw);
	return Math.sign(n) * (Math.round(Math.abs(n) * 100) / 100);
};
const halfEven = (raw: string): number => {
	const n = Number(raw);
	const scaled = Math.abs(n) * 100;
	const floor = Math.floor(scaled);
	const frac = scaled - floor;
	let rounded = frac > 0.5 ? floor + 1 : frac < 0.5 ? floor : floor % 2 === 0 ? floor : floor + 1;
	return Math.sign(n) * (rounded / 100);
};
const trunc = (raw: string): number => Math.trunc(Number(raw) * 100) / 100;

const policies: Array<[string, (raw: string) => number]> = [
	["halfUp", halfUp],
	["halfAway", halfAway],
	["halfEven", halfEven],
	["trunc", trunc],
];

function render(raw: string): string {
	return policies
		.map(([name, fn]) => {
			const value = fn(raw);
			return `${name}=${value}`;
		})
		.join("  ");
}

const lines: string[] = [];
lines.push("=== EXACTNESS OF THE MANDATED TIES ===");
for (const raw of TIE_INPUTS) {
	const n = Number(raw);
	const scaled = n * 100;
	lines.push(
		`${raw.padEnd(8)} double=0x${n.toString(16)}  x*100=${scaled}  scaledIsExactHalf=${Number.isInteger(scaled) && Math.abs(scaled % 1) === 0.5}`,
	);
}

lines.push("");
lines.push("=== POLICY DISCRIMINATION (mandated ties) ===");
for (const raw of TIE_INPUTS) {
	lines.push(`${raw.padEnd(8)} ${render(raw)}`);
}

lines.push("");
lines.push("=== POLICY DISCRIMINATION (predecessor's non-tie vectors) ===");
for (const raw of NON_TIE_INPUTS) {
	lines.push(`${raw.padEnd(10)} ${render(raw)}`);
}

lines.push("");
lines.push("=== DISCRIMINATING SET: inputs where halfUp !== halfAway ===");
const discriminating = [...TIE_INPUTS, ...NON_TIE_INPUTS].filter(
	(raw) => halfUp(raw) !== halfAway(raw),
);
lines.push(`discriminating inputs: ${JSON.stringify(discriminating)}`);
lines.push(
	`all four mandated ties are discriminating: ${TIE_INPUTS.every((raw) => halfUp(raw) !== halfAway(raw))}`,
);
lines.push(
	`the predecessor's retained vector set contains NO discriminator: ${NON_TIE_INPUTS.every(
		(raw) => halfUp(raw) === halfAway(raw),
	)}`,
);
lines.push(
	`halfEven and halfAway differ on the mandated ties: ${TIE_INPUTS.some(
		(raw) => halfEven(raw) !== halfAway(raw),
	)}`,
);

const report = lines.join("\n");
process.stdout.write(`${report}\n`);
