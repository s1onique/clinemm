/**
 * ACT-CLINEMM-ALM-05-C10 — W0 in-checkout RED reproduction of the four reported
 * C9 acceptance defects. Executes the ACTUAL incumbent functions on the admitted
 * baseline; it is a READ-ONLY probe (no production file is edited).
 */
import { createHash } from "node:crypto"
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import {
	ALM05_ADVERSE_CONTROL_IDS,
	ALM05_COMPOSED_ACT_ID,
	ALM05_COMPOSED_EVIDENCE_ROOT,
	ALM05_COMPOSED_PHASE_ROSTER,
	ALM05_COMPOSED_RECEIPT_SCHEMA,
	ALM05_COMPOSED_RECEIPT_SCHEMA_VERSION,
	ALM05_COMPOSED_SCOPE,
	ALM05_COMPOSED_SUBJECT_ID,
	ALM05_EXECUTION_OWNER_ACT_ID,
	ALM05_FINAL_PHASE_ID,
	ALM05_MUTATION_IDS,
	ALM05_MUTATION_OBLIGATIONS,
	ALM05_ORACLE_SUBKEYS,
	ALM05_PHASE_ARTIFACT_FILES,
	ALM05_ROSTER_PATHS,
} from "../../../../tools/formal-verification/verification/alm05.composed.campaign.ts"
import { ALM05_SOURCE_CLOSURE_PATHS } from "../../../../tools/formal-verification/verification/alm05.source.closure.ts"
import { validateAlm05ReceiptContent } from "../../../../tools/formal-verification/status/alm05.composed.content.ts"
import { parseAlm05ComposedReceipt } from "../../../../tools/formal-verification/status/alm05.composed.receipt.ts"

const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")
const out: Record<string, unknown> = {}

function artifactsFor(comparisons: readonly unknown[], m14Log?: string): Record<string, string> {
	const map: Record<string, string> = {
		"model.verify.log": "Dafny program verifier finished with 33 verified, 0 errors\n",
		"model.audit.log": "Dafny audit: 0 findings\n",
		"oracle.verify.log": "Dafny program verifier finished with 1 verified, 0 errors\n",
		"oracle.audit.log": "Dafny audit: 0 findings\n",
		"restore.verify.log": "Dafny program verifier finished with 33 verified, 0 errors\n",
		"restore.audit.log": "Dafny audit: 0 findings\n",
		"oracle.stdout.log": `${ALM05_ORACLE_SUBKEYS.map((k) => `${k}\tPASS`).join("\n")}\n`,
		"correspondence-comparator.json": JSON.stringify(
			{ accepted: true, reasons: [], comparisons, sourceDigest: "0".repeat(64) },
			null,
			2,
		),
	}
	for (const id of ALM05_MUTATION_IDS) {
		map[`mutant.${id}.log`] =
			id === "M14" && m14Log !== undefined
				? m14Log
				: "model.dfy(431,3): Error: A postcondition could not be proved on this return path\n" +
					"Dafny program verifier finished with 33 verified, 1 errors\n"
	}
	for (const id of ALM05_ADVERSE_CONTROL_IDS) map[`adverse.${id}.log`] = "REFUSED cause=intended\n"
	return map
}

function receiptFor(map: Record<string, string>): Record<string, unknown> {
	return {
		schema: ALM05_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: ALM05_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: ALM05_COMPOSED_ACT_ID,
		executionOwnerAct: ALM05_EXECUTION_OWNER_ACT_ID,
		subject: { id: ALM05_COMPOSED_SUBJECT_ID, scope: ALM05_COMPOSED_SCOPE },
		acceptedCurrentClaimed: false,
		productionRuntimeDelta: "NONE",
		finalPhaseId: ALM05_FINAL_PHASE_ID,
		phases: ALM05_COMPOSED_PHASE_ROSTER.map((phaseId) => ({
			phaseId,
			status: "PASS",
			exit: 0,
			artifacts: ALM05_PHASE_ARTIFACT_FILES[phaseId].map((p) => ({
				path: p,
				sha256: sha256(map[p] ?? ""),
			})),
		})),
		oracle: { subkeys: ALM05_ORACLE_SUBKEYS.map((key) => ({ key, emitted: true })) },
		mutations: ALM05_MUTATION_IDS.map((id) => ({
			id,
			intendedObligation: ALM05_MUTATION_OBLIGATIONS[id],
			killed: true,
			cause: "postcondition",
			restored: true,
		})),
		adverseControls: ALM05_ADVERSE_CONTROL_IDS.map((id) => ({
			id,
			refused: true,
			cause: "intended",
		})),
	}
}

function contentProbe(label: string, map: Record<string, string>) {
	const result = validateAlm05ReceiptContent({
		receipt: receiptFor(map),
		readArtifact: (name) => map[name] ?? null,
	})
	out[`W1a_${label}`] = {
		accepted: result.accepted,
		reasons: result.reasons,
		mutantsDerived: result.derived.mutantKills.length,
	}
}

const GOOD_COMPARISONS = [
	{ arm: "D", key: "Q01_host_pre_dispatch_refusal", equal: true },
	{ arm: "D", key: "Q02_operator_decline", equal: true },
]

contentProbe("i_two_of_36_cells", artifactsFor(GOOD_COMPARISONS))
contentProbe("ii_foreign_singleton_R_Q99", artifactsFor([{ arm: "R", key: "Q99", equal: true }]))
contentProbe(
	"iii_duplicated_D_Q01",
	artifactsFor([
		{ arm: "D", key: "Q01_host_pre_dispatch_refusal", equal: true },
		{ arm: "D", key: "Q01_host_pre_dispatch_refusal", equal: true },
	]),
)
contentProbe(
	"iv_unrelated_M14_postcondition",
	artifactsFor(GOOD_COMPARISONS, [
		"model.dfy(999,1): Error: A postcondition could not be proved on this return path",
		"   (unrelated declaration LemmaSomethingElse)",
		"Dafny program verifier finished with 33 verified, 1 errors",
		"",
	].join("\n")),
)

// ------------------------------------------------------------- W1b (C9-P0-02)
{
	const invocationRoot = `${ALM05_COMPOSED_EVIDENCE_ROOT}/w0/probe-root`
	const commit = "a".repeat(40)
	const tree = "b".repeat(40)
	const evidenceBytes = new Map<string, string>()
	const phases = ALM05_COMPOSED_PHASE_ROSTER.map((phaseId) => ({
		phaseId,
		status: "PASS",
		exit: 0,
		artifacts: ALM05_PHASE_ARTIFACT_FILES[phaseId].map((p) => {
			const content = ""
			evidenceBytes.set(`${invocationRoot}/${p}`, content)
			return { path: p, sha256: sha256(content) }
		}),
	}))
	const closure = ALM05_ROSTER_PATHS.map((path) => ({ path, sha256: sha256(`stub:${path}`) }))
	const lines = closure.map((e) => `${e.sha256}  ${e.path}`).sort()
	const fp = sha256(lines.join("\n"))
	const receipt = {
		schema: ALM05_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: ALM05_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: ALM05_COMPOSED_ACT_ID,
		executionOwnerAct: ALM05_EXECUTION_OWNER_ACT_ID,
		subject: { id: ALM05_COMPOSED_SUBJECT_ID, scope: ALM05_COMPOSED_SCOPE },
		acceptedCurrentClaimed: false,
		productionRuntimeDelta: "NONE",
		finalPhaseId: ALM05_FINAL_PHASE_ID,
		invocation: {
			runner: "tools/formal-verification/verification/alm05.composed.campaign.ts",
			startedAt: new Date().toISOString(),
			argv: ["--ref", commit, "--out-dir", invocationRoot],
		},
		qualifyingSubject: {
			requestedRef: commit,
			head: commit,
			tree,
			headAfter: commit,
			treeAfter: tree,
			worktreeCleanBefore: true,
			worktreeCleanAfter: true,
		},
		sourceInputs: { closure, closureFingerprint: fp, closureFingerprintAfter: fp },
		phases,
		oracle: { subkeys: ALM05_ORACLE_SUBKEYS.map((key) => ({ key, emitted: true })) },
		mutations: ALM05_MUTATION_IDS.map((id) => ({
			id,
			intendedObligation: ALM05_MUTATION_OBLIGATIONS[id],
			killed: true,
			cause: "postcondition",
			restored: true,
		})),
		adverseControls: ALM05_ADVERSE_CONTROL_IDS.map((id) => ({
			id,
			refused: true,
			cause: "intended",
		})),
	}
	const result = parseAlm05ComposedReceipt(JSON.stringify(receipt), {
		evidence: {
			readText: (p) => evidenceBytes.get(p) ?? null,
			sha256: (p) => (evidenceBytes.has(p) ? sha256(evidenceBytes.get(p)!) : null),
		},
		provenance: {
			resolveTree: (c) => (c === commit ? tree : null),
			readBlobSha256: (c, p) =>
				c === commit ? (closure.find((e) => e.path === p)?.sha256 ?? null) : null,
			readBlobText: () => null,
		},
	})
	out.W1b_digest_correct_empty_artifacts = {
		acceptanceValid: result.acceptanceValid,
		acceptanceReasons: result.acceptanceReasons,
		artifactCount: result.artifactCount,
	}
}

// ------------------------------------------------------------- W1c (C9-P0-03)
{
	const requiredLoadBearing = [
		"tools/formal-verification/verification/alm05.composed.driver.ts",
		"tools/formal-verification/status/alm05.composed.content.ts",
		"tools/formal-verification/verification/alm05.correspondence.witness.ts",
		"tools/formal-verification/verification/alm05.mutation.roster.ts",
		"tools/formal-verification/verification/alm05.oracle.runner.ts",
		"tools/formal-verification/verification/alm05.adverse.controls.ts",
		"tools/formal-verification/verification/alm05.model.summary.ts",
		"tools/formal-verification/verification/alm05.composed.driver.test.ts",
		"tools/formal-verification/status/alm05.composed.content.test.ts",
	]
	const closureSet = new Set(ALM05_SOURCE_CLOSURE_PATHS)
	out.W1c_closure = {
		closurePathCount: ALM05_SOURCE_CLOSURE_PATHS.length,
		omittedLoadBearing: requiredLoadBearing.filter((p) => !closureSet.has(p)),
	}
}

// ------------------------------------------------------------- W1d (C9-P0-04)
{
	const root = `.factory/evidence/ACT-CLINEMM-ALM-05-C10-NATIVE-ACCEPTANCE-INTEGRITY-AND-CORRESPONDENCE-CLOSURE-01/w0/probe-witness-root`
	mkdirSync(root, { recursive: true })
	writeFileSync(
		join(root, "oracle.stdout.log"),
		`${ALM05_ORACLE_SUBKEYS.map((k) => `${k}\tPASS`).join("\n")}\n`,
		"utf8",
	)
	writeFileSync(join(root, "oracle.exit"), "0\n", "utf8")
	writeFileSync(join(root, "observations.jsonl"), "", "utf8")
	const child = spawnSync(
		process.execPath,
		[
			"tools/formal-verification/verification/alm05.correspondence.witness.ts",
			"--invocation-root",
			root,
			"--run-id",
			"w0-repro",
		],
		{ encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
	)
	const comparatorPath = join(root, "correspondence-comparator.json")
	const summaryPath = join(root, "summary-correspondence-witness.json")
	const comparator = existsSync(comparatorPath)
		? (JSON.parse(readFileSync(comparatorPath, "utf8")) as Record<string, unknown>)
		: null
	const comparisons =
		comparator !== null && Array.isArray(comparator.comparisons)
			? (comparator.comparisons as { equal: boolean }[])
			: []
	out.W1d_witness_missing_observations = {
		childExit: child.status,
		stderr: (child.stderr ?? "").slice(0, 400),
		comparatorAccepted: comparator?.accepted ?? null,
		reasonCount: Array.isArray(comparator?.reasons)
			? (comparator?.reasons as unknown[]).length
			: null,
		comparisonCount: comparisons.length,
		equalTrueCount: comparisons.filter((c) => c.equal === true).length,
		summary: existsSync(summaryPath) ? JSON.parse(readFileSync(summaryPath, "utf8")) : null,
	}
	rmSync(comparatorPath, { force: true })
	rmSync(summaryPath, { force: true })
}

// ---- W1d global-failure variant: reasons carry NO cell id ---------------
{
	const root = `.factory/evidence/ACT-CLINEMM-ALM-05-C10-NATIVE-ACCEPTANCE-INTEGRITY-AND-CORRESPONDENCE-CLOSURE-01/w0/probe-witness-root-global`
	mkdirSync(root, { recursive: true })
	writeFileSync(
		join(root, "oracle.stdout.log"),
		`${ALM05_ORACLE_SUBKEYS.map((k) => `${k}\tPASS`).join("\n")}\n`,
		"utf8",
	)
	writeFileSync(join(root, "oracle.exit"), "0\n", "utf8")
	// a globally malformed observation artifact: no cell id can appear in reasons
	writeFileSync(join(root, "observations.jsonl"), "{ not json\n", "utf8")
	const child = spawnSync(
		process.execPath,
		[
			"tools/formal-verification/verification/alm05.correspondence.witness.ts",
			"--invocation-root",
			root,
			"--run-id",
			"w0-repro-global",
		],
		{ encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
	)
	const comparatorPath = join(root, "correspondence-comparator.json")
	const comparator = existsSync(comparatorPath)
		? (JSON.parse(readFileSync(comparatorPath, "utf8")) as Record<string, unknown>)
		: null
	const comparisons =
		comparator !== null && Array.isArray(comparator.comparisons)
			? (comparator.comparisons as { equal: boolean }[])
			: []
	out.W1d_witness_global_failure = {
		childExit: child.status,
		comparatorAccepted: comparator?.accepted ?? null,
		reasons: comparator?.reasons ?? null,
		comparisonCount: comparisons.length,
		equalTrueCount: comparisons.filter((c) => c.equal === true).length,
	}
	rmSync(comparatorPath, { force: true })
	rmSync(join(root, "summary-correspondence-witness.json"), { force: true })
}

process.stdout.write(`${JSON.stringify(out, null, 2)}\n`)
