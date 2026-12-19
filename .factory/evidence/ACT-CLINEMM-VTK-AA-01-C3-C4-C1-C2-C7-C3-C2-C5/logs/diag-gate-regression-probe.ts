/**
 * Diagnostic probe for the two gate-regression failures observed on the frozen
 * qualification subject. It calls the SAME canonical functions the failing
 * tests call, and prints the concrete boundary + detail message.
 */
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const ROOT = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
const sha = (b: Buffer | string): string => createHash("sha256").update(b).digest("hex")
const gateModule = (await import(`${ROOT}/tools/formal-verification/gate/vtk-qualify.ts`)) as unknown as Record<string, unknown>
const kernels = (await import(`${ROOT}/tools/formal-verification/gate/kernels.ts`)) as unknown as Record<string, unknown>
const roster = (await import(`${ROOT}/tools/formal-verification/verification/aa01c3c4.roster.ts`)) as unknown as Record<string, unknown>

const target = kernels.VTK_AA_01_TARGET as {
	externalGates: Array<{ gateId: string; receiptName: string }>
}
const scopes = roster.AA01_SCOPE_REGISTRY as Array<{
	id: string
	parentRow: string
	witnessSuite: string
	requiredCases: readonly string[]
}>
const validateGateReceipt = gateModule.validateAa01GateReceipt as (
	g: unknown,
	t: unknown,
	text: string,
	subject?: { head: string; tree: string },
	outDir?: string,
	options?: { requireScopes?: boolean; expectedRun?: string },
) => string
const verifyScope = gateModule.aa01VerifyCorrespondenceScopeRecord as (
	spec: unknown,
	rec: unknown,
	outDir: string,
	run: string,
	head: string,
	tree: string,
) => void

const probe = (label: string, body: () => void): void => {
	try {
		body()
		console.log(`${label}=ACCEPTED`)
	} catch (error) {
		const e = error as { boundary?: string; detail?: string; message?: string }
		console.log(`${label}=REJECTED boundary=${e.boundary} detail=${e.detail ?? e.message}`)
	}
}

// 1. C7-C3-C2-C4 composed correspondence acceptance (test W2.2 / line 3780).
const corrGate = target.externalGates.find((g) => g.gateId === "correspondence")!
const c4Dir = join(ROOT, ".factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C4/w2-correspondence-run2")
probe("W2_2_COMPOSED_CORRESPONDENCE", () => {
	validateGateReceipt(
		corrGate,
		target,
		readFileSync(join(c4Dir, "correspondence-receipt.txt"), "utf8"),
		{ head: "30e8331e94a32f2d6cb211325ad843bda05796df", tree: "1ce762f58890ea00251aefe30be6e0dab667aa61" },
		c4Dir,
		{ expectedRun: "aa01c7c3c2c4run2" },
	)
})

// 2. C7-C3-C2-C3 promoted P09/P15 scope acceptance (test line 3673).
const c3Dir = join(ROOT, ".factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C3")
const AIO = {
	id: "SP-AUTO-IDENTITY-ORDER",
	row: "P09",
	run: "c7c3c2c3w1run1",
	head: "505ae2f8d17b8e490d93e09b633c70147128bf1c",
	tree: "d47489ec12e8cdba857869df7bc5e985fd5f453b",
	report: "sp-aio-source-bound-report.json",
	semantic: "scope-sp-auto-identity-order-receipt.json",
	dir: join(c3Dir, "w1-sp-auto-identity-order"),
}
const QUEUE = {
	id: "SP-QUEUE-PROJECTION-JOIN",
	row: "P15",
	run: "c7c3c2c3w2run2",
	head: "9c37b5bf07fd1451c34ec56f4f43bfad3886e60d",
	tree: "d8b4e7075a781f4ba52b96c968c877f7d4ec7288",
	report: "sp-queue-consumer-report.json",
	semantic: "scope-sp-queue-projection-join-receipt.json",
	dir: join(c3Dir, "w2-sp-queue-projection-join"),
}
for (const sc of [AIO, QUEUE]) {
	const spec = scopes.find((s) => s.id === sc.id)
	probe(`SCOPE_${sc.id}`, () => {
		if (spec === undefined) throw new Error("missing spec")
		verifyScope(
			spec,
			{
				row: sc.row,
				run: sc.run,
				head: sc.head,
				tree: sc.tree,
				report: sc.report,
				reportSha: sha(readFileSync(join(sc.dir, sc.report))),
				semantic: sc.semantic,
				semanticSha: sha(readFileSync(join(sc.dir, sc.semantic))),
			},
			sc.dir,
			sc.run,
			sc.head,
			sc.tree,
		)
	})
}
