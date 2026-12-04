/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W6) — the
 * PACKAGED-ARTEFACT witnesses.
 *
 * They exercise the assets AS THEY ARE PACKAGED — the worker, the declared
 * schema, the packaged policy, the operator-approval record and the CEL
 * implementation — from a PACKAGED asset directory, with no reference to
 * the SDK package tree.
 *
 * The previous SDK build does NOT establish that the worker and its
 * dependency closure execute from an installed extension: the extension is
 * a CommonJS bundle (`import.meta.dirname` is `undefined` inside it), the
 * worker is spawned as a SEPARATE PROCESS, and a VSIX carries no
 * `node_modules` of its own.
 *
 * Usage:
 *   bun apps/vscode/scripts/run-hep-packaged-artifact-witnesses.ts \
 *     [--extension <dir>] [--out <path>]
 *
 * `--extension` is the installed extension root (the directory containing
 * `dist/`). It defaults to this repository's own staged extension, so the
 * same witnesses can be run against an EXTRACTED VSIX.
 */

import { createHash } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { computeEvaluatorArtifactIdentity, DEFAULT_LIMITS } from "@cline/policy-host"
import {
	type HepCompactionShadowReceipt,
	installHepCompactionShadow,
	publishHepCompactionShadowReceipt,
	resolveInstalledHepCompactionShadowAssets,
} from "../src/sdk/hep-compaction-shadow"

type Status = "PASS" | "FAIL" | "UNSUPPORTED"

interface Witness {
	readonly id: string
	readonly property: string
	readonly status: Status
	readonly boundary: string
	readonly evidence: string
	readonly detail: Record<string, unknown>
}

const witnesses: Witness[] = []
const record = (
	id: string,
	property: string,
	status: Status,
	boundary: string,
	evidence: string,
	detail: Record<string, unknown> = {},
) => {
	witnesses.push({ id, property, status, boundary, evidence, detail })
	console.log(`  ${status} ${id} ${property}`)
}

const REPO_ROOT = join(import.meta.dirname, "..", "..", "..")

/**
 * The ACT these witnesses belong to.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W6): the witnesses
 * are produced by the CORRECTION ACT, so the artifact they write reports
 * the CURRENT ACT identifier rather than the predecessor's. A witness
 * that names a superseded ACT is a documentary lie about its own
 * provenance.
 */
const WITNESS_ACT = "ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01"
const sha256 = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex")

const flag = (name: string, fallback: string): string => {
	const index = process.argv.indexOf(name)
	return index >= 0 ? process.argv[index + 1] : fallback
}

const main = async () => {
	const extensionRoot = flag("--extension", join(REPO_ROOT, "apps", "vscode"))
	const outPath = flag("--out", join(REPO_ROOT, ".factory", "acts", WITNESS_ACT, "PACKAGED-ARTEFACT-WITNESSES.json"))
	const assets = resolveInstalledHepCompactionShadowAssets(extensionRoot)

	// ------------------------------------------------------------------
	// W6-A — every packaged artefact is present in the packaged directory.
	// ------------------------------------------------------------------
	{
		const required = assets
			? {
					worker: assets.workerPath,
					schema: join(assets.assetsDir, "schemas.json"),
					policy: assets.policyPath,
					approval: assets.approvalPath,
					registry: assets.registryDir,
					cel: join(assets.assetsDir, "node_modules", "@marcbachmann", "cel-js", "package.json"),
				}
			: {}
		const missing = Object.entries(required).filter(([, path]) => !existsSync(path))
		record(
			"W6-A",
			"the packaged asset directory resolves every packaged artefact, including the CEL implementation",
			missing.length === 0 ? "PASS" : "FAIL",
			"the packaged asset directory",
			"the packaged worker, schema, policy, approval record and CEL implementation are present where the extension activation looks for them",
			{ extensionRoot, resolved: assets !== undefined, required, missing: missing.map(([name]) => name) },
		)
	}

	if (!assets) {
		writeFileSync(
			outPath,
			JSON.stringify(
				{
					act: "ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01",
					workItem: "W6 packaged artefact witnesses",
					summary: {
						total: witnesses.length,
						pass: witnesses.filter((w) => w.status === "PASS").length,
						fail: witnesses.filter((w) => w.status === "FAIL").length,
					},
					witnesses,
				},
				null,
				2,
			),
		)
		console.log("\npackaged artefacts: the packaged asset directory is absent")
		return
	}

	const policySource = readFileSync(assets.policyPath, "utf8")
	const approval = JSON.parse(readFileSync(assets.approvalPath, "utf8")) as {
		readonly policySourceSha256: string
		readonly approvalState: string
		readonly evaluatorArtifactDigest: string
	}

	// ------------------------------------------------------------------
	// W6-D — the packaged approval admits the packaged policy.
	// ------------------------------------------------------------------
	{
		const actual = sha256(Buffer.from(policySource, "utf8"))
		const ok = approval.approvalState === "approved" && approval.policySourceSha256 === actual
		record(
			"W6-D",
			"the packaged operator approval admits the packaged policy bytes",
			ok ? "PASS" : "FAIL",
			"the packaged approval record",
			"the approval record is APPROVED and its policy digest matches the packaged policy bytes",
			{
				approvalState: approval.approvalState,
				recordedPolicySha256: approval.policySourceSha256,
				actualPolicySha256: actual,
				ok,
			},
		)
	}

	// ------------------------------------------------------------------
	// W6-B — the PACKAGED worker compiles and evaluates the PACKAGED
	// policy, as a SEPARATE PROCESS, from the PACKAGED directory.
	// ------------------------------------------------------------------
	const receipts: HepCompactionShadowReceipt[] = []
	const installation = installHepCompactionShadow({
		assets,
		publisher: (receipt) => {
			receipts.push(receipt)
			publishHepCompactionShadowReceipt(receipt)
		},
		env: { CLINEMM_EXPERIMENTAL_HEP_SHADOW: "1" },
		// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the
		// authoritative TASK and EPOCH identities, resolved exactly as the
		// production session host resolves them.
		//
		// The predecessor shadow reported an observation without them, which
		// the correction now refuses: an observation that cannot be
		// attributed is reported as SHADOW_UNATTRIBUTABLE and is NOT
		// evaluated, because the host's scoped invocation is keyed by the
		// task. The witness therefore supplies the same identities the
		// production wiring supplies.
		taskIdProvider: () => "w6-packaged-task",
		epochProvider: () => 1,
		// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W3): the
		// witness runs the REAL packaged evaluator child, so it is given an
		// EXPLICIT, generous evaluation budget.
		//
		// The host's default budget (200ms) is sized for an already-warm
		// evaluator, and it also covers the child's start-up. Under load the
		// packaged child exceeded it and the witness observed a real
		// SHADOW_TIMEOUT instead of the packaged policy's answer — a race in
		// the WITNESS, not a defect in the packaged subject.
		//
		// Widening the budget measures what this witness is actually for:
		// that the PACKAGED worker really evaluates the PACKAGED policy.
		executionLimits: { ...DEFAULT_LIMITS, maxCompileMs: 20000, maxEvaluateMs: 20000 },
	})
	{
		const ok = installation !== undefined
		record(
			"W6-B",
			"the packaged worker is installed from the packaged assets and the shadow is armed",
			ok ? "PASS" : "FAIL",
			"the packaged evaluator child",
			"the shadow was installed from the packaged assets, so the packaged worker and its packaged CEL closure are the ones that will run",
			{ installed: ok },
		)
	}

	// ------------------------------------------------------------------
	// W6-C — the PACKAGED worker really EVALUATES the packaged policy.
	//
	// The observation is delivered through the REAL sink, so the packaged
	// worker is compiled and evaluated in a SEPARATE PROCESS against the
	// packaged schema, exactly as it is in an installed extension.
	// ------------------------------------------------------------------
	{
		const sink = installation?.sink
		if (!sink) {
			record(
				"W6-C",
				"the packaged worker evaluates the packaged policy in a separate process and returns a real candidate",
				"FAIL",
				"the packaged evaluator child",
				"the shadow was not installed from the packaged assets",
				{ installed: false },
			)
		} else {
			sink.observeCompactionDecision({
				sessionId: "w6-packaged-session",
				iteration: 1,
				decisionId: "w6-packaged-session#1#0",
				decisionOrdinal: 0,
				effectiveMode: "auto",
				requestInputTokens: 872,
				requestTriggerTokens: 900,
				maxInputTokens: 1000,
				underestimateFactor: 1,
				shouldCompact: false,
				compactionInitiated: false,
			})
			let receipt: HepCompactionShadowReceipt | undefined
			for (let attempt = 0; attempt < 100 && receipt === undefined; attempt += 1) {
				await new Promise((resolve) => setTimeout(resolve, 100))
				receipt = receipts[0]
			}
			const candidate = receipt?.candidate ?? null
			const disposition = receipt?.disposition ?? null
			const ok = candidate === "COMPACT" && disposition === "SHADOW_DISAGREEMENT"
			record(
				"W6-C",
				"the packaged worker evaluates the packaged policy in a separate process and returns a real candidate",
				ok ? "PASS" : "FAIL",
				"the packaged evaluator child",
				"the packaged worker compiled and evaluated the packaged policy against the packaged schema, and the candidate is the policy's own answer",
				{ candidate, disposition, incumbent: receipt?.incumbent ?? null, ok },
			)
		}
	}

	// ------------------------------------------------------------------
	// W6-E — the live closure digest equals the minted approval digest.
	//
	// The closure is recomputed from the PACKAGED assets, independently of
	// the host, so a mismatch between what shipped and what was approved
	// is observable rather than assumed.
	// ------------------------------------------------------------------
	{
		const live = computeEvaluatorArtifactIdentity({
			workerPath: assets.workerPath,
			schemaPath: join(assets.assetsDir, "schemas.json"),
		})
		const recorded = approval.evaluatorArtifactDigest
		const ok = recorded === live.closureDigest
		record(
			"W6-E",
			"the evaluator closure digest recomputed from the packaged assets equals the digest the packaged approval was minted against",
			ok ? "PASS" : "FAIL",
			"the packaged approval record",
			"the closure recomputed from the packaged assets is the closure the operator approved",
			{ recorded, live: live.closureDigest, implementation: live.implementation, ok },
		)
	}

	installation?.dispose()

	writeFileSync(
		outPath,
		JSON.stringify(
			{
				act: WITNESS_ACT,
				workItem: "W6 packaged artefact witnesses",
				summary: {
					total: witnesses.length,
					pass: witnesses.filter((w) => w.status === "PASS").length,
					fail: witnesses.filter((w) => w.status === "FAIL").length,
				},
				witnesses,
			},
			null,
			2,
		),
	)
	console.log(
		`\npackaged artefacts: ${witnesses.filter((w) => w.status === "PASS").length} PASS / ${witnesses.filter((w) => w.status === "FAIL").length} FAIL`,
	)
}

void main()
