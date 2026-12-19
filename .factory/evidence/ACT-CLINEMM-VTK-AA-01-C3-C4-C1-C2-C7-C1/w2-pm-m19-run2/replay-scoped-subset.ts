/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C1 — SCOPED CANONICAL REPLAY (RP-13/PM-M19).
 *
 * Replays the GENUINE run-2 receipt/detail/raw-artifact bytes through the actual
 * lower-level canonical validator `validateAa01GateReceipt` with an explicitly
 * scoped registered subset {PM-M19}. Invocation supplies subject HEAD/TREE, the
 * intended run id and the intended variant set (never read from the receipt).
 *
 * Negatives (rehashed wrapper hashes, semantically invalid):
 *  A. designated QP-3 rewritten to PASS in the raw mutant report;
 *  B. one host response byte altered in the host artifact.
 */
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { tmpdir } from "node:os"
import { join } from "node:path"

const repo = process.env.AA01_REPO!
const evDir = process.argv[2]!
const EXPECTED_HEAD = process.env.AA01_EXPECTED_SUBJECT_HEAD!
const EXPECTED_TREE = process.env.AA01_EXPECTED_SUBJECT_TREE!
const EXPECTED_RUN_ID = process.env.AA01_EXPECTED_RUN_ID!
const EXPECTED_VARIANT_IDS = process.env.AA01_EXPECTED_VARIANT_IDS!.split(",")

const gateMod: any = await import(`${repo}/tools/formal-verification/gate/vtk-qualify.ts`)
const kernelsMod: any = await import(`${repo}/tools/formal-verification/gate/kernels.ts`)
const rosterMod: any = await import(`${repo}/tools/formal-verification/verification/aa01c3c4.production-mutants.roster.ts`)
const target = kernelsMod.VTK_AA_01_TARGET
const productionGate = target.externalGates.find((g: any) => g.gateId === "production-mutation")
const rosterOrder: string[] = rosterMod.AA01C3C4_PRODUCTION_VARIANTS.map((v: any) => v.id)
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
const sha256 = (v: string | Buffer): string => createHash("sha256").update(v).digest("hex")
const receipt = readFileSync(join(evDir, "production-mutants-receipt.txt"), "utf8")
const detail = readFileSync(join(evDir, "production-mutants-detail.txt"), "utf8")

const detailRunId = (/^RUN=(.*)$/m.exec(detail) ?? [])[1]
const detailVariants = [...detail.matchAll(/^VARIANT ([A-Za-z0-9_-]+) FAMILIES=/gm)].map((m) => m[1])
console.log(`INVOCATION_HEAD=${EXPECTED_HEAD}`)
console.log(`INVOCATION_TREE=${EXPECTED_TREE}`)
console.log(`INVOCATION_RUN_ID=${EXPECTED_RUN_ID}`)
console.log(`INVOCATION_VARIANT_IDS=${subsetIds.join(",")}`)
console.log(`DETAIL_RUN_ID_MATCH=${detailRunId === EXPECTED_RUN_ID}`)
console.log(`DETAIL_VARIANT_IDS_MATCH=${[...detailVariants].sort().join(",") === [...subsetIds].sort().join(",")}`)
if (detailRunId !== EXPECTED_RUN_ID || [...detailVariants].sort().join(",") !== [...subsetIds].sort().join(",")) {
	console.log("REPLAY_SCOPED_SUBSET_ACCEPTED=REFUSED_INVOCATION_BINDING_MISMATCH")
	process.exit(1)
}

try {
	const digest = gateMod.validateAa01GateReceipt(scopedGate, scopedTarget, receipt, { head: EXPECTED_HEAD, tree: EXPECTED_TREE }, evDir)
	console.log(`REPLAY_SCOPED_SUBSET_ACCEPTED=${digest}`)
} catch (e: any) {
	console.log(`REPLAY_SCOPED_SUBSET_BOUNDARY=${e.boundary ?? "UNKNOWN"} DETAIL=${String(e.detail ?? e.message ?? e)}`)
	process.exitCode = 1
}

function copyOut(): string {
	const d = mkdtempSync(join(tmpdir(), "aa01-m19-neg-"))
	cpSync(evDir, d, { recursive: true })
	return d
}
function rewriteWrapper(dir: string, mutate: (files: Map<string, Buffer>) => void): string {
	const lines = detail.split("\n")
	const arts = new Map<string, Buffer>()
	for (const line of lines) {
		const m = /^ARTIFACT (\S+) file=(\S+) sha256=([0-9a-f]{64})$/.exec(line)
		if (m !== null) arts.set(m[1]!, readFileSync(join(dir, m[2]!)))
	}
	mutate(arts)
	const out: string[] = []
	for (const line of lines) {
		const m = /^ARTIFACT (\S+) file=(\S+) sha256=([0-9a-f]{64})$/.exec(line)
		if (m !== null && arts.has(m[1]!)) {
			const bytes = arts.get(m[1]!)!
			writeFileSync(join(dir, m[2]!), bytes)
			out.push(`ARTIFACT ${m[1]} file=${m[2]} sha256=${sha256(bytes)}`)
		} else out.push(line)
	}
	const detailBytes = Buffer.from(out.join("\n"), "utf8")
	writeFileSync(join(dir, "production-mutants-detail.txt"), detailBytes)
	return receipt.replace(/^AA01C3C4_PRODUCTION_DETAIL_SHA256=.*$/m, `AA01C3C4_PRODUCTION_DETAIL_SHA256=${sha256(detailBytes)}`)
}
function negative(name: string, mutate: (files: Map<string, Buffer>) => void): void {
	const dir = copyOut()
	const text = rewriteWrapper(dir, mutate)
	try {
		gateMod.validateAa01GateReceipt(scopedGate, scopedTarget, text, { head: EXPECTED_HEAD, tree: EXPECTED_TREE }, dir)
		console.log(`REPLAY_NEGATIVE[${name}]=ACCEPTED_UNEXPECTED`)
	} catch (e: any) {
		console.log(`REPLAY_NEGATIVE[${name}]=REJECTED boundary=${e.boundary ?? "UNKNOWN"} detail=${String(e.detail ?? e.message ?? e).slice(0, 160)}`)
	}
}
negative("designated-pass-rehashed", (files) => {
	for (const [alias, bytes] of files) {
		if (alias !== "REPORT:variant-PM-M19-mutant") continue
		const r = JSON.parse(bytes.toString("utf8"))
		for (const tr of r.testResults) {
			for (const a of tr.assertionResults) {
				if (String(a.title).startsWith("QP-3")) {
					a.status = "passed"
					a.failureMessages = []
				}
			}
		}
		const failed = r.testResults.flatMap((tr: any) => tr.assertionResults).filter((a: any) => a.status === "failed").length
		r.numFailedTests = failed
		r.numPassedTests = r.numTotalTests - failed
		r.success = failed === 0
		files.set(alias, Buffer.from(`${JSON.stringify(r)}\n`, "utf8"))
	}
})
negative("host-bytes-rehashed", (files) => {
	const art = files.get("RP13_HOST_ARTIFACT")!
	const obj = JSON.parse(art.toString("utf8"))
	const tampered = Buffer.from("tampered-host-response", "utf8")
	obj.cases[0].responses[0].bytesBase64 = tampered.toString("base64")
	obj.cases[0].responses[0].sha256 = sha256(tampered)
	files.set("RP13_HOST_ARTIFACT", Buffer.from(`${JSON.stringify(obj, null, "\t")}\n`, "utf8"))
})

try {
	gateMod.checkAa01RequiredLayers(target)
	console.log("FULL_AA_REQUIRED_COVERAGE_GUARD=ACCEPTED(unexpected)")
} catch (e: any) {
	console.log(`FULL_AA_REQUIRED_COVERAGE_GUARD=${e.boundary ?? "UNKNOWN"}`)
}
