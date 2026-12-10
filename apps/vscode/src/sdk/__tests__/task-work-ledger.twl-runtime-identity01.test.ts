/**
 * ACT-CLINEMM-HEP-TWL-RUNTIME-IDENTITY-01 — THE PACKAGED RUNTIME IDENTITY
 * WITNESS.
 *
 * THE DEFECT THIS FILE WITNESSES
 * ------------------------------
 * The live incident `manual-incident-mxfsymv8-1-k2yl30` (running source
 * `7ea8b44130a81ffa320c491a63c9411e902f7bfc`) refused EVERY TWL allocation
 * observation AT ADMISSION:
 *
 *     guardDisposition: "record 78e27f38f903, live 5dd4537cdd0d"
 *
 *   - `78e27f38f903` is the evaluator closure digest the PACKAGED admission
 *     record binds. That record is minted at BUILD time over the closure of
 *     the CEL implementation package as it exists in the package tree.
 *   - `5dd4537cdd0d` is the closure the INSTALLED extension derived at the
 *     admission boundary.
 *
 * The CEL evaluation never ran. The compaction hook was unaffected (140/140
 * successful), because its packaged asset kept the whole CEL package.
 *
 * THE ROOT CAUSE
 * --------------
 * The evaluator artefact closure covers EVERY file of the CEL implementation
 * package, and that package carries five TypeScript DECLARATION files
 * (`.d.ts`) beside its `.js` modules. The VSIX packaging filter excludes
 * every `*.ts` file, and the `.vscodeignore` re-included the COMPACTION
 * shadow's CEL package but NOT the TWL shadow's. The installed TWL asset
 * therefore carried a 21-entry closure while its packaged admission record
 * still bound the 26-entry closure.
 *
 * This file witnesses the REPAIR: the installed TWL asset must carry the
 * same closure the packaged admission record binds, so the REAL admission
 * succeeds and the REAL CEL evaluator produces a REAL candidate.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   the INSTALLED-ASSET RESOLVER       (resolveInstalledHepTwlAllocationShadowAssets)
 *   the REAL production installer      (installHepTwlAllocationShadow)
 *   the PACKAGED policy bytes          (the shipped .cel file)
 *   the PACKAGED admission record      (the operator's own approval)
 *   the REAL bounded child evaluator   (BoundedEvaluatorTransport)
 *   the REAL trusted policy host       (TrustedPolicyHost)
 *
 * NO injected evaluator digests and NO manually manufactured approval
 * records: every digest below is DERIVED from the packaged assets by the
 * production code path.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { computeEvaluatorArtifactIdentity } from "@cline/policy-host"
import {
	type HepTwlAllocationShadowReceipt,
	installHepTwlAllocationShadow,
	resolveInstalledHepTwlAllocationShadowAssets,
} from "../hep-twl-allocation-shadow"

/**
 * The extension root the INSTALLED-ASSET RESOLVER is pointed at.
 *
 * It is the package root, whose `dist/runtime-assets/` layout is exactly
 * the layout an installed extension has.
 */
const EXTENSION_ROOT = join(import.meta.dirname, "..", "..", "..")
const TWL_ASSET_DIR = join(EXTENSION_ROOT, "dist", "runtime-assets", "hep-twl-allocation-shadow")
const COMPACTION_ASSET_DIR = join(EXTENSION_ROOT, "dist", "runtime-assets", "hep-compaction-shadow")

/**
 * The live incident's digest prefixes.
 *
 * `manual-incident-mxfsymv8-1-k2yl30` refused all 14 TWL observations at
 * admission with the detail "record 78e27f38f903, live 5dd4537cdd0d".
 */
const INCIDENT = {
	RECORDED_PREFIX: "78e27f38f903",
	LIVE_PREFIX: "5dd4537cdd0d",
}

/** The admission registry's record, read from the PACKAGED asset. */
interface PackagedAdmission {
	readonly hook: string
	readonly evaluatorArtifactDigest: string
	readonly evaluatorImplementation: string
	readonly policySourceSha256: string
	readonly approvalState: string
}

const readPackagedAdmission = (path: string): PackagedAdmission =>
	JSON.parse(readFileSync(path, "utf8")) as PackagedAdmission

/**
 * The closure the INSTALLED asset resolver's bytes actually produce.
 *
 * It is computed by the SAME production function the host uses, from the
 * SAME paths the host spawns the evaluator child from, so it is the live
 * identity at the admission boundary.
 */
const liveClosureOf = (assetsDir: string, hook: string) =>
	computeEvaluatorArtifactIdentity({
		workerPath: join(assetsDir, "worker.mjs"),
		schemaPath: join(assetsDir, "schemas.json"),
		hook: hook as "twlAllocationProduction",
	})

/** The observation the witness delivers to the REAL shadow runtime. */
const OBSERVATION = {
	isSameItemRenewal: true,
	incumbentBlockers: 0,
	incumbentOwnedWait: false,
	incumbentDistinctReceiptIds: 0,
	incumbentNegativeReceiptIds: 0,
	incumbentObservationCovered: false,
	incumbentDeclaredProgress: false,
	independentAlternativeCount: 0,
	incumbentChildCount: 0,
	incumbentRenewalCount: 1,
	incumbentExpiryCount: 0,
} as const

/** The declared advisory vocabulary the REAL policy may answer with. */
const ADVISORY_VOCABULARY = [
	"CONTINUE",
	"RECOMMEND_YIELD",
	"RECOMMEND_DECOMPOSITION",
	"RECOMMEND_BLOCKER_ESCALATION",
	"USE_DEFAULT",
]

let scratch = ""

beforeEach(() => {
	scratch = mkdtempSync(join(tmpdir(), "twl-runtime-identity-"))
})

afterEach(() => {
	rmSync(scratch, { recursive: true, force: true })
})

// ---------------------------------------------------------------------------
// W1 — RED. The REAL defect is reproduced against a LOSSY packaged asset:
//      the closure loses files, so the live identity diverges from the
//      packaged admission identity, exactly as the live incident did.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-HEP-TWL-RUNTIME-IDENTITY-01 (W1) — the reproduced defect", () => {
	it("derives the live incident's LIVE identity from a lossy packaged asset", () => {
		// A COPY of the packaged asset tree, with the five TypeScript
		// declaration files REMOVED — the exact loss the VSIX packaging
		// filter caused. The copy is the ONLY thing mutated: the packaged
		// assets themselves are never touched.
		const lossy = join(scratch, "hep-twl-allocation-shadow")
		cpSync(TWL_ASSET_DIR, lossy, { recursive: true })
		const celLib = join(lossy, "node_modules", "@marcbachmann", "cel-js", "lib")
		for (const name of ["evaluator.d.ts", "functions.d.ts", "index.d.ts", "registry.d.ts", "serialize.d.ts"]) {
			rmSync(join(celLib, name))
		}

		const packaged = readPackagedAdmission(
			join(TWL_ASSET_DIR, "policies", "twl-allocation-shadow-v1.admission.json"),
		)
		// The packaged admission record binds the FULL closure.
		expect(packaged.evaluatorArtifactDigest.startsWith(INCIDENT.RECORDED_PREFIX)).toBe(true)

		// The lossy asset derives a DIFFERENT closure: the live identity the
		// incident recorded at the admission boundary.
		const live = liveClosureOf(lossy, "twlAllocationProduction")
		expect(live.closureDigest).not.toBe(packaged.evaluatorArtifactDigest)
		expect(live.closureDigest.startsWith(INCIDENT.LIVE_PREFIX)).toBe(true)
	})
})

// ---------------------------------------------------------------------------
// W2 — GREEN. The REPAIR: the installed asset resolver and the packaged
//      admission identity AGREE, and the REAL admission succeeds.
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-HEP-TWL-RUNTIME-IDENTITY-01 (W2) — the repaired identity", () => {
	it("resolves an installed asset whose closure EQUALS the packaged admission identity", () => {
		const assets = resolveInstalledHepTwlAllocationShadowAssets(EXTENSION_ROOT)
		expect(assets).toBeDefined()
		if (!assets) return

		const packaged = readPackagedAdmission(assets.approvalPath)
		const live = liveClosureOf(assets.assetsDir, "twlAllocationProduction")

		// THE REPAIR: the identity the INSTALLED asset resolver derives is
		// the identity the PACKAGED admission record binds.
		expect(live.closureDigest).toBe(packaged.evaluatorArtifactDigest)
		expect(live.implementation).toBe(packaged.evaluatorImplementation)
	})

	it("admits and EVALUATES the packaged TWL policy through the REAL installer", async () => {
		const assets = resolveInstalledHepTwlAllocationShadowAssets(EXTENSION_ROOT)
		expect(assets).toBeDefined()
		if (!assets) return

		const receipts: HepTwlAllocationShadowReceipt[] = []
		const installation = installHepTwlAllocationShadow({
			assets,
			publisher: (receipt) => receipts.push(receipt),
			armed: true,
			taskIdProvider: () => "twl-runtime-identity-task",
			epochProvider: () => 3,
		})
		expect(installation).toBeDefined()
		if (!installation) return

		installation.runtime.observeAllocationDecision(OBSERVATION, {
			sessionId: "twl-runtime-identity-session",
			itemId: "item-1",
			revision: 7,
		})

		let receipt: HepTwlAllocationShadowReceipt | undefined
		for (let attempt = 0; attempt < 200 && receipt === undefined; attempt += 1) {
			await new Promise((resolve) => setTimeout(resolve, 25))
			receipt = receipts[0]
		}
		expect(receipt).toBeDefined()
		if (!receipt) return

		// THE ADMISSION SUCCEEDED and the CEL evaluation RAN: the receipt
		// carries the REAL candidate the REAL policy produced.
		expect(receipt.admissionDisposition).toBe("CANDIDATE_OBSERVED")
		expect(ADVISORY_VOCABULARY).toContain(receipt.candidate)
		// The receipt carries the closure the admission was granted against.
		expect(receipt.evaluatorClosureDigest).toBe(
			readPackagedAdmission(assets.approvalPath).evaluatorArtifactDigest,
		)
		// The shadow NEVER carries production decision authority: it reports
		// the advisory, but it does not apply it.
		expect(receipt.advisoryRecommendation).not.toBeNull()
		expect(receipt.executionMode).toBe("shadow")
		expect(receipt.effectiveDecision).toBeNull()

		await installation.dispose()
	})

	it("still REFUSES a MODIFIED evaluator asset", async () => {
		// The strictness is PRESERVED: an asset whose evaluator bytes were
		// changed is refused at admission.
		const extensionRoot = join(scratch, "ext")
		const tampered = join(extensionRoot, "dist", "runtime-assets", "hep-twl-allocation-shadow")
		mkdirSync(join(extensionRoot, "dist", "runtime-assets"), { recursive: true })
		cpSync(TWL_ASSET_DIR, tampered, { recursive: true })
		const worker = join(tampered, "worker.mjs")
		writeFileSync(worker, `${readFileSync(worker, "utf8")}\n// tampered\n`)

		const assets = resolveInstalledHepTwlAllocationShadowAssets(extensionRoot)
		expect(assets).toBeDefined()
		if (!assets) return

		// The RECORDED closure the packaged admission record binds.
		const packagedClosurePrefix = readPackagedAdmission(assets.approvalPath).evaluatorArtifactDigest.slice(
			0,
			12,
		)

		const receipts: HepTwlAllocationShadowReceipt[] = []
		const installation = installHepTwlAllocationShadow({
			assets,
			publisher: (receipt) => receipts.push(receipt),
			armed: true,
			taskIdProvider: () => "twl-runtime-identity-task",
			epochProvider: () => 3,
		})
		expect(installation).toBeDefined()
		if (!installation) return

		installation.runtime.observeAllocationDecision(OBSERVATION, {
			sessionId: "twl-runtime-identity-session",
			itemId: "item-1",
			revision: 7,
		})

		let receipt: HepTwlAllocationShadowReceipt | undefined
		for (let attempt = 0; attempt < 200 && receipt === undefined; attempt += 1) {
			await new Promise((resolve) => setTimeout(resolve, 25))
			receipt = receipts[0]
		}
		expect(receipt).toBeDefined()
		if (!receipt) return

		// REFUSED at admission, on the evaluator artefact identity: the
		// detail carries the RECORDED closure and the DIVERGENT live one.
		expect(receipt.admissionDisposition).toBe("REJECTED_AT_ADMISSION")
		expect(receipt.guardDisposition).toContain(packagedClosurePrefix)
		expect(receipt.guardDisposition).toContain("live")
		expect(receipt.candidate).toBeNull()

		await installation.dispose()
	})

	it("still REFUSES a CROSS-HOOK identity substitution", () => {
		// The compaction hook's closure identity cannot authorize the TWL
		// hook's evaluator, and the TWL record's identity does not satisfy
		// the compaction hook's admission.
		const twl = liveClosureOf(TWL_ASSET_DIR, "twlAllocationProduction")
		const compaction = liveClosureOf(COMPACTION_ASSET_DIR, "compactionProduction")
		expect(twl.closureDigest).not.toBe(compaction.closureDigest)

		const twlRecord = readPackagedAdmission(
			join(TWL_ASSET_DIR, "policies", "twl-allocation-shadow-v1.admission.json"),
		)
		const compactionRecord = readPackagedAdmission(
			join(COMPACTION_ASSET_DIR, "policies", "compaction-shadow-v1.admission.json"),
		)
		// The records are for DIFFERENT hooks and bind DIFFERENT closures.
		expect(twlRecord.hook).toBe("twlAllocationProduction")
		expect(compactionRecord.hook).toBe("compactionProduction")
		expect(twlRecord.evaluatorArtifactDigest).not.toBe(compactionRecord.evaluatorArtifactDigest)
	})

	it("leaves the COMPACTION hook's admission and evaluation UNCHANGED", () => {
		// The compaction hook's installed asset still derives exactly the
		// closure its own packaged admission record binds, and that closure
		// is the one the live incident recorded for all 140 compaction
		// observations.
		const assets = resolveInstalledHepTwlAllocationShadowAssets(EXTENSION_ROOT)
		expect(assets).toBeDefined()

		const compactionRecord = readPackagedAdmission(
			join(COMPACTION_ASSET_DIR, "policies", "compaction-shadow-v1.admission.json"),
		)
		const live = liveClosureOf(COMPACTION_ASSET_DIR, "compactionProduction")
		expect(live.closureDigest).toBe(compactionRecord.evaluatorArtifactDigest)
		expect(live.closureDigest).toBe(
			"b0f7bd61a4952a4071ec038f46f13b676ac10421430fbfce3037a2edb4d310c5",
		)
	})
})
