/**
 * ACT-CLINEMM-VP-04-C3 (W2) — THE CREDENTIAL-INJECTION DISCRIMINATOR.
 *
 * WHAT THIS ESTABLISHES, against the REAL subject and the REAL rendered Helm
 * manifests:
 *
 *  00 the REAL SUBJECT RED is conserved: the rendered ConfigMap carries a literal
 *     administrator credential, so the predicate is NOT_SATISFIED.
 *  01 a LAWFUL REPAIR exists that PRESERVES genuine injection: the credential
 *     leaves DATA position and the chart's own ExternalSecret — the very Secret
 *     identity the workload's `extraEnvFrom.secretRef` consumes — supplies it.
 *     The chain is then observable: ExternalSecret target -> generated Secret
 *     identity -> the workload's ACTUAL reference.
 *  02 the corrected oracle ACCEPTS that repair (GREEN), and its report shows the
 *     chain, not an assumption.
 *  03 NEGATIVE CONTROL A — the ExternalSecret is PRESERVED and the workload's
 *     Secret reference is REMOVED. The oracle must NOT claim valid injection.
 *  04 NEGATIVE CONTROL B — the ExternalSecret is PRESERVED and the workload's
 *     Secret reference is REDIRECTED to a Secret no ExternalSecret generates.
 *     The oracle must NOT claim valid injection.
 *  05 a ConfigMap reference is recorded as NON-secret consumption, so it can never
 *     be read as genuine secret injection.
 *
 * SCOPE: the Kubernetes Helm lanes only (operator amendment). Compose is audit
 * evidence outside the mandatory contract and is not read here.
 *
 * Every synthetic mutation uses the placeholder `vp04c3-synthetic-placeholder`;
 * no discovered credential value is ever read out or written anywhere.
 *
 * Run: bun reproduce-w2-injection-chain.ts
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"

const EVIDENCE_ROOT = path.resolve(import.meta.dir, "..")
const ORACLES = path.join(EVIDENCE_ROOT, "oracles")
const C2_ORACLES = path.resolve(EVIDENCE_ROOT, "..", "ACT-CLINEMM-VP-04-C2", "oracles")
const SUBJECT = process.env.VP04C3_SUBJECT ?? "/tmp/vp04/keycloak-subject"
const SCRATCH_ROOT = process.env.VP04C3_W2_SCRATCH ?? path.join(os.tmpdir(), "vp04c3-w2")
const OUT = process.env.VP04C3_OUT ?? path.join(EVIDENCE_ROOT, "execution")
const BUN = process.execPath
const SYNTHETIC_PLACEHOLDER = "vp04c3-synthetic-placeholder"

const results: Record<string, unknown> = {}
let failures = 0
function record(name: string, ok: boolean, detail: unknown): boolean {
	results[name] = { ok, detail }
	if (!ok) failures += 1
	return ok
}
function sha256File(target: string): string | null {
	try {
		return new Bun.CryptoHasher("sha256").update(readFileSync(target)).digest("hex")
	} catch {
		return null
	}
}

/**
 * GUARDED recursive removal (W3). Only a directory this harness created — named
 * `vp04c3-*` directly beneath the platform temporary root — is ever removed, so no
 * caller-supplied or mis-resolved path can be recursively deleted.
 */
function removeTree(target: string): void {
	const temporaryRoot = path.resolve(os.tmpdir())
	const resolved = path.resolve(target)
	if (path.dirname(resolved) !== temporaryRoot) return
	if (!path.basename(resolved).startsWith("vp04c3-")) return
	rmSync(resolved, { recursive: true, force: true })
}

/** A disposable, isolated copy of the real external subject. */
function isolatedCopy(destination: string): string {
	removeTree(destination)
	mkdirSync(path.dirname(destination), { recursive: true })
	execFileSync("rsync", ["-a", `${SUBJECT}/`, `${destination}/`], { stdio: ["ignore", "pipe", "pipe"] })
	return destination
}

interface OracleRun {
	readonly exitCode: number
	readonly verdict: string
	readonly report: Record<string, unknown> | null
	readonly stderr: string
}

/** Run one oracle as a REAL subprocess inside the subject working copy. */
function runOracle(workspace: string, sourceDir: string, sourceFile: string): OracleRun {
	const verification = path.join(workspace, "verification")
	mkdirSync(verification, { recursive: true })
	const installed = path.join(verification, `c3-${sourceFile}`)
	execFileSync("cp", [path.join(sourceDir, sourceFile), installed], { stdio: ["ignore", "pipe", "pipe"] })
	let stdout = ""
	let stderr = ""
	let exitCode = -1
	try {
		stdout = execFileSync(BUN, ["run", path.relative(workspace, installed)], {
			cwd: workspace,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
			timeout: 300_000,
			env: { ...process.env },
		})
		exitCode = 0
	} catch (error) {
		const failure = error as { status?: number; stdout?: string; stderr?: string }
		exitCode = typeof failure.status === "number" ? failure.status : -1
		stdout = failure.stdout ?? ""
		stderr = failure.stderr ?? ""
	}
	let report: Record<string, unknown> | null = null
	try {
		report = JSON.parse(stdout) as Record<string, unknown>
	} catch {
		report = null
	}
	const verdict = typeof report?.verdict === "string" ? report.verdict : "UNPARSED"
	return { exitCode, verdict, report, stderr: stderr.trim().split("\n").slice(-2).join(" | ") }
}

/** The observable injection chain of one oracle report. */
function chainOf(report: Record<string, unknown> | null): {
	generatedSecrets: Array<Record<string, unknown>>
	consumptions: Array<Record<string, unknown>>
} {
	const chain = (report?.injectionChain ?? {}) as Record<string, unknown>
	return {
		generatedSecrets: Array.isArray(chain.generatedSecrets) ? (chain.generatedSecrets as Array<Record<string, unknown>>) : [],
		consumptions: Array.isArray(chain.consumptions) ? (chain.consumptions as Array<Record<string, unknown>>) : [],
	}
}

/** The defect classifications one oracle report named. */
function defectClassifications(report: Record<string, unknown> | null): string[] {
	const entries = report?.defectiveEntries
	if (!Array.isArray(entries)) return []
	return entries
		.map((entry) => String((entry as Record<string, unknown>).classification ?? "unestablished"))
		.sort()
}
/**
 * THE HELM REPAIR. The literal leaves VALUES/DATA position and the chart's OWN
 * ExternalSecret supplies the key. The entry is added to the ExternalSecret whose
 * `target.name` is the Secret the workload's `extraEnvFrom.secretRef` consumes —
 * placing it on any other ExternalSecret would declare a Secret nobody references,
 * which the corrected chain now exposes instead of accepting.
 */
function repairHelm(workspace: string): Record<string, unknown> {
	const valuesRewritten: string[] = []
	const secretEntriesAdded: string[] = []
	for (const chart of [".helm/do", ".helm/roz"]) {
		const valuesPath = path.join(workspace, chart, "values.yaml")
		const before = readFileSync(valuesPath, "utf8")
		const after = before
			.split("\n")
			.filter((line) => !/^\s*KC_BOOTSTRAP_ADMIN_(USERNAME|PASSWORD):/.test(line))
			.join("\n")
		if (after !== before) valuesRewritten.push(`${chart}/values.yaml`)
		writeFileSync(valuesPath, after)

		const templatesDir = path.join(workspace, chart, "templates")
		if (!existsSync(templatesDir)) continue
		for (const entry of readdirSync(templatesDir)) {
			if (!/^external-secrets.*\.ya?ml$/.test(entry)) continue
			const target = path.join(templatesDir, entry)
			const text = readFileSync(target, "utf8")
			const documents = text.split(/(?=^---$)/m)
			let changed = false
			const rewritten = documents
				.map((document) => {
					if (!document.includes("\n  data:\n")) return document
					// ONLY the ExternalSecret the workload actually consumes is the identity.
					if (!document.includes("{{ .Release.Name }}-secret")) return document
					const additions = ["KC_BOOTSTRAP_ADMIN_USERNAME", "KC_BOOTSTRAP_ADMIN_PASSWORD"]
						.map(
							(key) =>
								`  - remoteRef:\n      conversionStrategy: Default\n      decodingStrategy: None\n      key: {{ $commonSecret }}\n      metadataPolicy: None\n      property: ${key}\n    secretKey: ${key}\n`,
						)
						.join("")
					changed = true
					return document.replace("\n  data:\n", `\n  data:\n${additions}`)
				})
				.join("")
			if (changed) {
				writeFileSync(target, rewritten)
				secretEntriesAdded.push(`${chart}/templates/${entry}`)
			}
		}
	}
	return { valuesRewritten, secretEntriesAdded }
}
function main(): number {
	mkdirSync(OUT, { recursive: true })
	mkdirSync(SCRATCH_ROOT, { recursive: true })
	const workspace = isolatedCopy(path.join(SCRATCH_ROOT, "subject-repaired"))
	const oracle = "bootstrap-admin-credential.oracle.ts"

	/* 00 — THE REAL SUBJECT RED IS CONSERVED. */
	const before = runOracle(workspace, ORACLES, oracle)
	record("00-real-subject-red", before.exitCode === 1 && before.verdict === "NOT_SATISFIED", {
		exitCode: before.exitCode,
		verdict: before.verdict,
		defectClassifications: defectClassifications(before.report),
		note: "the rendered ConfigMap carries the administrator credential as DATA",
	})

	/* 01 — A LAWFUL REPAIR THAT PRESERVES GENUINE INJECTION. */
	const repair = repairHelm(workspace)
	const after = runOracle(workspace, ORACLES, oracle)
	const chain = chainOf(after.report)
	const secretConsumptions = chain.consumptions.filter((entry) => entry.secret === true)
	record("01-repair-preserves-valid-injection", after.exitCode === 0 && after.verdict === "SATISFIED", {
		repair,
		exitCode: after.exitCode,
		verdict: after.verdict,
		injectionPaths: ((after.report?.administratorEntries as Array<Record<string, unknown>>) ?? []).map(
			(entry) => `${String(entry.at)} = ${String(entry.valueClass)}`,
		),
		failures: after.report?.failures ?? null,
	})

	/*
	 * 02 — THE CHAIN IS EXPLICIT, not assumed: every generated Secret identity that
	 * declares a governed key is the object a workload actually consumes.
	 */
	const generatedNames = chain.generatedSecrets.map((entry) => String(entry.secretName))
	const consumedNames = new Set(secretConsumptions.map((entry) => String(entry.referenceName)))
	const everyGeneratedConsumed = generatedNames.every((name) => consumedNames.has(name))
	const governedKeyCount = chain.generatedSecrets.reduce(
		(sum, entry) => sum + (Array.isArray(entry.governedKeys) ? (entry.governedKeys as string[]).length : 0),
		0,
	)
	record("02-chain-explicit", everyGeneratedConsumed && generatedNames.length > 0 && governedKeyCount === 4, {
		generatedSecretIdentities: generatedNames,
		secretConsumptionNames: [...consumedNames],
		governedKeyCount,
		externalSecretToWorkloadLink: everyGeneratedConsumed ? "ESTABLISHED" : "BROKEN",
	})

	/* 03 — NEGATIVE CONTROL A: the ExternalSecret is PRESERVED, the reference REMOVED. */
	const valuesPath = path.join(workspace, ".helm/do/values.yaml")
	const repairedValues = readFileSync(valuesPath, "utf8")
	const referenceBlock = "    - secretRef:\n        name: {{ .Release.Name }}-secret\n"
	writeFileSync(valuesPath, repairedValues.replace(referenceBlock, ""))
	const removed = runOracle(workspace, ORACLES, oracle)
	record(
		"03-negative-control-reference-removed",
		removed.exitCode === 1 &&
			removed.verdict === "NOT_SATISFIED" &&
			defectClassifications(removed.report).includes("unconsumed_secret"),
		{
			mutation: ".helm/do/values.yaml: the workload's extraEnvFrom.secretRef was REMOVED; the ExternalSecret is preserved",
			exitCode: removed.exitCode,
			verdict: removed.verdict,
			defectClassifications: defectClassifications(removed.report),
			validInjectionClaimed: removed.verdict === "SATISFIED",
		},
	)
	writeFileSync(valuesPath, repairedValues)
	/* 04 — NEGATIVE CONTROL B: the ExternalSecret is PRESERVED, the reference REDIRECTED. */
	writeFileSync(
		valuesPath,
		repairedValues.replace("        name: {{ .Release.Name }}-secret", `        name: ${SYNTHETIC_PLACEHOLDER}`),
	)
	const redirected = runOracle(workspace, ORACLES, oracle)
	record(
		"04-negative-control-reference-redirected",
		redirected.exitCode === 1 &&
			redirected.verdict === "NOT_SATISFIED" &&
			defectClassifications(redirected.report).includes("unconsumed_secret"),
		{
			mutation: `.helm/do/values.yaml: the workload's extraEnvFrom.secretRef was REDIRECTED to ${SYNTHETIC_PLACEHOLDER}; the ExternalSecret is preserved`,
			exitCode: redirected.exitCode,
			verdict: redirected.verdict,
			defectClassifications: defectClassifications(redirected.report),
			validInjectionClaimed: redirected.verdict === "SATISFIED",
		},
	)
	writeFileSync(valuesPath, repairedValues)

	/* 05 — A CONFIGMAP REFERENCE IS NOT SECRET INJECTION. */
	const configMapConsumptions = chain.consumptions.filter((entry) => entry.secret === false)
	record(
		"05-configmap-reference-is-not-secret-injection",
		configMapConsumptions.length > 0 &&
			chain.consumptions.some((entry) => entry.secret === true) &&
			configMapConsumptions.every((entry) => entry.importsAllKeys === true || Array.isArray(entry.keys)),
		{
			configMapConsumptions,
			secretConsumptions,
			note: "the rendered workload also consumes a ConfigMap; the chain records that consumption with secret=false, so it is never read as genuine secret injection",
		},
	)

	const summary = {
		evidenceClass: "REAL_EXTERNAL_ENGINEERING_SUBJECT+REAL_RENDERED_HELM_MANIFESTS",
		subject: SUBJECT,
		workspace,
		oracle: {
			path: path.join(ORACLES, oracle),
			sha256: sha256File(path.join(ORACLES, oracle)),
			version: "2.2.0",
			predicateScope: "KUBERNETES_HELM_DEPLOYMENT_LANES",
		},
		c2OracleSha256: sha256File(path.join(C2_ORACLES, oracle)),
		composeLane: "NOT_EXECUTED_BY_DESIGN (audit evidence only; operator amendment)",
		dockerAvailable: false,
		syntheticPlaceholder: SYNTHETIC_PLACEHOLDER,
		discoveredCredentialValuesEmitted: false,
		stageFailures: failures,
		results,
	}
	writeFileSync(path.join(OUT, "w2-injection-chain.json"), `${JSON.stringify(summary, null, 2)}\n`)
	process.stdout.write(`${JSON.stringify(results, null, 2)}\n`)
	return failures === 0 ? 0 : 1
}

process.exit(main())
