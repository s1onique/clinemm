/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C2 — SCOPED CANONICAL REPLAY.
 *
 * Replays the GENUINE c2run1 receipt/detail/raw-report/loader-trace bytes
 * through the actual lower-level validator `validateAa01GateReceipt` with an
 * explicitly scoped registered subset
 * {PM-M05,PM-M09,PM-M11,PM-M12,PM-M16}.
 *
 * Expected subject HEAD/TREE, the intended run id and the intended variant ids
 * are supplied by the INVOCATION (derived independently from the frozen clean
 * git subject) — they are NEVER read from the receipt being validated.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"

const GATE = process.env.AA01_GATE!
const KERNELS = process.env.AA01_KERNELS!
const ROSTER = process.env.AA01_ROSTER!
const EXPECTED_HEAD = process.env.AA01_EXPECTED_SUBJECT_HEAD!
const EXPECTED_TREE = process.env.AA01_EXPECTED_SUBJECT_TREE!
const EXPECTED_RUN_ID = process.env.AA01_EXPECTED_RUN_ID!
const EXPECTED_VARIANT_IDS = process.env.AA01_EXPECTED_VARIANT_IDS!.split(",")

const gateMod: any = await import(GATE)
const kernelsMod: any = await import(KERNELS)
const rosterMod: any = await import(ROSTER)
const target = kernelsMod.VTK_AA_01_TARGET
const productionGate = target.externalGates.find((g: any) => g.gateId === "production-mutation")
const rosterOrder: string[] = rosterMod.AA01C3C4_PRODUCTION_VARIANTS.map((v: any) => v.id)
// Canonicalise the invocation-supplied set to ROSTER ORDER (the producer emits
// `AA01C3C4_PRODUCTION_MUTANT_IDS` in roster order). The SET is still exactly
// the invocation-supplied set — order never widens or narrows it.
const subsetIds = [...EXPECTED_VARIANT_IDS].sort((a, b) => rosterOrder.indexOf(a) - rosterOrder.indexOf(b))
const specs = new Map<string, any>(rosterMod.AA01C3C4_PRODUCTION_VARIANTS.map((v: any) => [v.id, v]))
const subsetFamilies = [...new Set<string>(subsetIds.flatMap((id) => specs.get(id)!.families))]
const scopedTarget = { ...target, productionMutantIds: subsetIds }
const scopedGate = {
	...productionGate,
	markers: productionGate.markers.map((m: string) => {
		if (m.startsWith("AA01C3C4_PRODUCTION_MUTANT_IDS=")) return `AA01C3C4_PRODUCTION_MUTANT_IDS=${subsetIds.join(",")}`
		if (m.startsWith("AA01C3C4_PRODUCTION_MUTANTS_KILLED=")) return `AA01C3C4_PRODUCTION_MUTANTS_KILLED=${subsetIds.length}/${subsetIds.length}`
		if (m.startsWith("AA01C3C4_PRODUCTION_MUTANT_FAMILIES=")) return `AA01C3C4_PRODUCTION_MUTANT_FAMILIES=${subsetFamilies.join(",")}`
		return m
	}),
}
const evDir = process.argv[2]!
const receipt = readFileSync(join(evDir, "production-mutants-receipt.txt"), "utf8")
const detail = readFileSync(join(evDir, "production-mutants-detail.txt"), "utf8")

// Independent invocation-bound checks BEFORE the validator.
const detailRunId = (/^RUN=(.*)$/m.exec(detail) ?? [])[1]
const detailVariants = [...detail.matchAll(/^VARIANT ([A-Za-z0-9_-]+) FAMILIES=/gm)].map((m) => m[1])
console.log(`INVOCATION_EXPECTED_SUBJECT_HEAD=${EXPECTED_HEAD}`)
console.log(`INVOCATION_EXPECTED_SUBJECT_TREE=${EXPECTED_TREE}`)
console.log(`INVOCATION_EXPECTED_RUN_ID=${EXPECTED_RUN_ID}`)
console.log(`INVOCATION_EXPECTED_VARIANT_IDS=${subsetIds.join(",")}`)
console.log(`DETAIL_RUN_ID_MATCH=${detailRunId === EXPECTED_RUN_ID}`)
const detailSet = [...detailVariants].sort().join(",")
const expectedSet = [...subsetIds].sort().join(",")
console.log(`DETAIL_VARIANT_IDS_MATCH=${detailSet === expectedSet}`)
if (detailRunId !== EXPECTED_RUN_ID || detailSet !== expectedSet) {
	console.log("REPLAY_SCOPED_SUBSET_ACCEPTED=REFUSED_INVOCATION_BINDING_MISMATCH")
	process.exit(1)
}

try {
	const digest = gateMod.validateAa01GateReceipt(
		scopedGate,
		scopedTarget,
		receipt,
		{ head: EXPECTED_HEAD, tree: EXPECTED_TREE },
		evDir,
	)
	console.log(`REPLAY_SCOPED_SUBSET_ACCEPTED=${digest}`)
} catch (e: any) {
	console.log(`REPLAY_SCOPED_SUBSET_BOUNDARY=${e.boundary ?? "UNKNOWN"} DETAIL=${String(e.detail ?? e.message ?? e)}`)
	process.exitCode = 1
}
try {
	gateMod.checkAa01RequiredLayers(target)
	console.log("FULL_AA_REQUIRED_COVERAGE_GUARD=ACCEPTED(unexpected)")
} catch (e: any) {
	console.log(`FULL_AA_REQUIRED_COVERAGE_GUARD=${e.boundary ?? "UNKNOWN"}`)
}
