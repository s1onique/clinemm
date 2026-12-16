// VTK-02 W2 — NUMERIC SEMANTIC CORRESPONDENCE.
//
// (a) Reproduces the required counterexamples against the ACTUAL production
//     `renewalBudget` (direct import; no handwriting, no overlay).
// (b) Implements the EXECUTABLE semantic-domain gate used by qualify.sh.
//
// The gate is a DEVELOPMENT-TIME guard. It is NOT added to production runtime
// and it does NOT establish that production callers satisfy it.
//
// Bound arithmetic is done in BigInt so the gate never uses the very rounding
// it is supposed to detect.
import { renewalBudget } from "../../../apps/vscode/src/sdk/task-work-ledger/renewal-policy"

export type DomainVerdict =
	| { readonly inDomain: true; readonly exact: bigint }
	| { readonly inDomain: false; readonly rejection: string }

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER)

/** `1 + C` and `R * (1 + C)` and `G + R * (1 + C)` must all be exactly representable. */
function positive(x: bigint): bigint {
	return x > 0n ? x : 0n
}

export function assertInDomain(grace: number, recovery: number, credits: number): DomainVerdict {
	// 1. non-finite values
	for (const [name, v] of [
		["grace", grace],
		["recovery", recovery],
		["credits", credits],
	] as const) {
		if (!Number.isFinite(v)) return { inDomain: false, rejection: `non_finite:${name}=${v}` }
	}
	// 2. fractional values under the integer correspondence profile
	for (const [name, v] of [
		["grace", grace],
		["recovery", recovery],
		["credits", credits],
	] as const) {
		if (!Number.isInteger(v)) return { inDomain: false, rejection: `fractional:${name}=${v}` }
	}
	// 3. unsafe numeric inputs
	for (const [name, v] of [
		["grace", grace],
		["recovery", recovery],
		["credits", credits],
	] as const) {
		if (!Number.isSafeInteger(v)) return { inDomain: false, rejection: `unsafe_input:${name}=${v}` }
	}
	const g = BigInt(grace)
	const r = BigInt(recovery)
	const c = BigInt(credits)
	// Clamps are applied BEFORE the bound check, exactly as the model does.
	const G = positive(g)
	const R = positive(r)
	const C = positive(c)
	// 4. unsafe intermediate: 1 + C
	const onePlusC = 1n + C
	if (onePlusC > MAX_SAFE || onePlusC < -MAX_SAFE) {
		return { inDomain: false, rejection: `unsafe_intermediate:1+credits=${onePlusC}` }
	}
	// 5. unsafe intermediate: R * (1 + C)
	const scaled = R * onePlusC
	if (scaled > MAX_SAFE || scaled < -MAX_SAFE) {
		return { inDomain: false, rejection: `unsafe_intermediate:recovery*(1+credits)=${scaled}` }
	}
	// 6. unsafe final mathematical result: G + R * (1 + C)
	const exact = G + scaled
	if (exact > MAX_SAFE || exact < -MAX_SAFE) {
		return { inDomain: false, rejection: `unsafe_result:budget=${exact}` }
	}
	return { inDomain: true, exact }
}

interface Counterexample {
	readonly id: string
	readonly description: string
	readonly grace: number
	readonly recovery: number
	readonly credits: number
	readonly expected: string
}

const COUNTEREXAMPLES: Counterexample[] = [
	{
		id: "N01_fractional_credits",
		description: "fractional receipt credits: production floors 1.5 to 1 and returns 3; the integer model cannot represent 1.5 at all",
		grace: 1,
		recovery: 1,
		credits: 1.5,
		expected: "3",
	},
	{
		id: "N02_safe_inputs_unsafe_intermediate",
		description: "safe inputs but an unsafe intermediate: exact 9007199254740993 is not representable and JavaScript returns 9007199254740992",
		grace: 1,
		recovery: 1,
		credits: Number.MAX_SAFE_INTEGER,
		expected: "9007199254740992",
	},
	{
		id: "N03_non_finite_input",
		description: "Infinity credits: Math.floor(Infinity) = Infinity, Math.max(0, Infinity) = Infinity, result is NaN",
		grace: 1,
		recovery: 0,
		credits: Infinity,
		expected: "NaN",
	},
	{
		id: "N04_nan_policy_field",
		description: "NaN grace parameter propagates through Math.max/Math.floor into the result",
		grace: Number.NaN,
		recovery: 1,
		credits: 0,
		expected: "NaN",
	},
	{
		id: "N05_negative_infinity_credits",
		description: "negative infinity credits are clamped to 0 by Math.max, so the result is the base budget",
		grace: 1,
		recovery: 1,
		credits: Number.NEGATIVE_INFINITY,
		expected: "2",
	},
	{
		id: "N06_fractional_policy_parameter",
		description: "fractional grace parameter is floored to 1 by production",
		grace: 1.9,
		recovery: 1,
		credits: 0,
		expected: "2",
	},
]

function main(): void {
	let failures = 0
	console.log("== counterexamples (actual production implementation) ==")
	for (const c of COUNTEREXAMPLES) {
		const policy = {
			enabled: true,
			graceRenewalsWithoutProgress: c.grace,
			strategyRecoveryAttempts: c.recovery,
		}
		const observed = String(renewalBudget(policy, c.credits))
		const agrees = observed === c.expected
		if (!agrees) failures += 1
		const gate = assertInDomain(c.grace, c.recovery, c.credits)
		console.log(
			`${c.id}: observed=${observed} expected=${c.expected} agrees=${agrees} domain=${gate.inDomain ? "IN" : `OUT(${gate.rejection})`}`,
		)
	}
	console.log("\n== executable semantic-domain gate ==")
	const inDomainCases: Array<[number, number, number]> = [
		[1, 1, 0],
		[1, 1, 3],
		[-2, -1, 0],
		[3, 3, 4],
		[0, 0, 0],
	]
	const outOfDomainCases: Array<[number, number, number]> = [
		[1, 1, 1.5],
		[1, 1, Number.MAX_SAFE_INTEGER],
		[1, 0, Infinity],
		[Number.NaN, 1, 0],
		[1, 1, -Infinity],
		[1.9, 1, 0],
		[Number.MAX_SAFE_INTEGER, 2, 1],
	]
	let gateOk = true
	for (const [g, r, c] of inDomainCases) {
		const v = assertInDomain(g, r, c)
		if (!v.inDomain) {
			gateOk = false
			console.log(`FAIL: in-domain case (${g},${r},${c}) was REJECTED: ${v.rejection}`)
		}
	}
	for (const [g, r, c] of outOfDomainCases) {
		const v = assertInDomain(g, r, c)
		if (v.inDomain) {
			gateOk = false
			console.log(`FAIL: out-of-domain case (${g},${r},${c}) was ADMITTED`)
		} else {
			console.log(`REJECTED (${g},${r},${c}): ${v.rejection}`)
		}
	}
	console.log(`\ngate_ok=${gateOk} counterexamples_ok=${failures === 0}`)
	if (!gateOk || failures > 0) process.exit(1)
}

main()
