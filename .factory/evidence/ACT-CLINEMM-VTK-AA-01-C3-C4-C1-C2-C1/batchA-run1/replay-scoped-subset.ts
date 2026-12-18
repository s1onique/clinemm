import { readFileSync } from "node:fs"
import { join } from "node:path"
const GATE = process.env.AA01_GATE!
const KERNELS = process.env.AA01_KERNELS!
const ROSTER = process.env.AA01_ROSTER!
const gateMod: any = await import(GATE)
const kernelsMod: any = await import(KERNELS)
const rosterMod: any = await import(ROSTER)
const target = kernelsMod.VTK_AA_01_TARGET
const productionGate = target.externalGates.find((g: any) => g.gateId === "production-mutation")
const subsetIds = ["PM-M04", "PM-M04-NO", "PM-M05"]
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
const head = (/^AA01C3C4_PM_SUBJECT_HEAD=(.*)$/m.exec(receipt) ?? [])[1]
const tree = (/^AA01C3C4_PM_SUBJECT_TREE=(.*)$/m.exec(receipt) ?? [])[1]
try {
  const digest = gateMod.validateAa01GateReceipt(scopedGate, scopedTarget, receipt, { head, tree }, evDir)
  console.log("REPLAY_SCOPED_SUBSET_ACCEPTED=" + digest)
} catch (e: any) {
  console.log("REPLAY_SCOPED_SUBSET_BOUNDARY=" + (e.boundary ?? "UNKNOWN") + " DETAIL=" + String(e.detail ?? e.message ?? e))
  process.exitCode = 1
}
try {
  gateMod.checkAa01RequiredLayers(target)
  console.log("FULL_AA_REQUIRED_COVERAGE_GUARD=ACCEPTED(unexpected)")
} catch (e: any) {
  console.log("FULL_AA_REQUIRED_COVERAGE_GUARD=" + (e.boundary ?? "UNKNOWN"))
}
