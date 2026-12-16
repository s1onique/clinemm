/**
 * ACT-CLINEMM-VP-04-C4 — THE INCUMBENT PRODUCTION LIFECYCLE (CONSERVED), DRIVEN FOR REAL.
 *
 * NO NEW HARNESS AND NO NEW RECEIPT/SETTLEMENT READER. This driver composes the
 * SAME production modules, in the SAME order, that the VP-03 qualification suite
 * composes (apps/vscode/src/sdk/__tests__/task-work-ledger.vp03.operator-authorized-pack.test.ts):
 *
 *   operator authorization store (outside every workspace)
 *     -> resolveOperatorAuthorizedVerificationPack        <-- REAL (VP-03)
 *       -> composeTrustedVerificationCatalog              <-- REAL (strict schema)
 *         -> resolveProductExecutableObligationsActivation<-- REAL
 *           -> attachTaskWorkLedgerForStartedSession      <-- REAL
 *             -> createTaskWorkLedgerTool request_verification
 *               -> incumbent producer / CommandJobManager <-- REAL execution authority
 *                 -> host-issued evidence receipts
 *                   -> coordinator durable settlement     <-- REAL, READ not asserted
 *
 * THE REQUIRED JOURNEY
 *   1 admit two mandatory external executable obligations
 *   2 execute both through the incumbent production authority
 *   3 observe LEGITIMATE non-satisfaction (the subject really is defective)
 *   4 repair the ISOLATED engineering subject, never an authorized oracle byte
 *   5 execute both predicates again
 *   6 obtain ACTUAL host-issued evidence receipts
 *   7 verify both obligations through the production verification authority
 *   8 inspect the AUTHORITATIVE durable settlement
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM + REAL_EXTERNAL_ENGINEERING_SUBJECT,
 * NOT live-installed-extension.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { CommandJobManager } from "../../../../apps/vscode/src/sdk/command-job-manager"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../../../../apps/vscode/src/sdk/task-work-ledger/contracts"
import {
	predicateDefinitionDigest,
	resolveOperatorAuthorizedVerificationPack,
	TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION,
	TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV,
} from "../../../../apps/vscode/src/sdk/task-work-ledger/operator-authorized-verification-pack"
import {
	resolveProductExecutableObligationsActivation,
} from "../../../../apps/vscode/src/sdk/task-work-ledger/product-executable-obligation-selection"
import { createRuntimeObservationAuthority } from "../../../../apps/vscode/src/sdk/task-work-ledger/runtime-evidence-authority"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
} from "../../../../apps/vscode/src/sdk/task-work-ledger/session-host"
import { composeTrustedVerificationCatalog } from "../../../../apps/vscode/src/sdk/task-work-ledger/trusted-verification-catalog"

const EVIDENCE_ROOT = path.resolve(import.meta.dir, "..")
const REPO_ROOT = path.resolve(EVIDENCE_ROOT, "..", "..", "..")
const SUBJECT = process.env.VP04C2_SUBJECT ?? "/tmp/vp04/keycloak-subject"
const PACK_PATH =
	process.env.VP04C4_PACK ?? path.join(EVIDENCE_ROOT, "keycloak-round-c.verification-pack.v2.3.json")
const SCRATCH = process.env.VP04C2_W2_SCRATCH ?? "/tmp/vp04c4w2"
const OUT = process.env.VP04C2_OUT ?? path.join(EVIDENCE_ROOT, "execution")
const ORACLES = path.join(EVIDENCE_ROOT, "oracles")
const PREDICATE_IDS = ["keycloak-java-test-population-executed", "keycloak-bootstrap-admin-credential-absent"] as const

const results: Record<string, unknown> = {}
let failures = 0
function record(name: string, ok: boolean, detail: unknown): boolean {
	results[name] = { ok, detail }
	if (!ok) failures += 1
	return ok
}
function sha256File(p: string): string | null {
	try {
		return createHash("sha256").update(fs.readFileSync(p)).digest("hex")
	} catch {
		return null
	}
}

/**
 * GUARDED recursive removal (W3). Only a directory this journey created — named
 * `vp04c3-*` directly beneath the platform temporary root — is ever removed.
 */
function removeTreeGuarded(target: string): void {
	const temporaryRoot = path.resolve(os.tmpdir())
	const resolved = path.resolve(target)
	if (path.dirname(resolved) !== temporaryRoot) return
	if (!path.basename(resolved).startsWith("vp04c4-")) return
	fs.rmSync(resolved, { recursive: true, force: true })
}

/** A disposable, isolated copy of the real external subject. */
function isolatedCopy(destination: string): string {
	removeTreeGuarded(destination)
	fs.mkdirSync(path.dirname(destination), { recursive: true })
	execFileSync("rsync", ["-a", `${SUBJECT}/`, `${destination}/`], { stdio: ["ignore", "pipe", "pipe"] })
	return destination
}

/** Install the AUTHORIZED oracle bytes into the subject. Repair never touches these. */
function installOracles(workspace: string): Record<string, string> {
	const verification = path.join(workspace, "verification")
	fs.mkdirSync(verification, { recursive: true })
	const digests: Record<string, string> = {}
	for (const [relative, source] of [
		["verification/java-test-population.oracle.ts", "java-test-population.oracle.ts"],
		["verification/bootstrap-admin-credential.oracle.ts", "bootstrap-admin-credential.oracle.ts"],
	] as const) {
		fs.copyFileSync(path.join(ORACLES, source), path.join(workspace, relative))
		digests[relative] = sha256File(path.join(workspace, relative)) ?? "UNREADABLE"
	}
	return digests
}

/** Commit the subject so the obligation is evaluated over a committed working copy. */
function commitSubject(workspace: string, message: string): string {
	const git = (...args: string[]): string =>
		execFileSync("git", [...args], { cwd: workspace, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim()
	git("config", "user.email", "vp04c2@fixture.invalid")
	git("config", "user.name", "VP-04-C2 Journey")
	git("config", "commit.gpgsign", "false")
	git("add", "-A")
	try {
		git("commit", "-qm", message)
	} catch {
		// nothing to commit is not a failure of the journey
	}
	return git("rev-parse", "HEAD")
}

/**
 * THE REPAIR OF THE ISOLATED ENGINEERING SUBJECT ONLY.
 *
 * It removes the build's test-phase skip switches and moves the administrator
 * credential out of DATA position into the mechanism that actually supplies
 * secrets. NO authorized oracle byte is touched: the caller re-hashes them.
 */
function repairEngineeringSubject(workspace: string): Record<string, unknown> {
	const dockerfilePath = path.join(workspace, "Dockerfile.do")
	const dockerfileBefore = fs.readFileSync(dockerfilePath, "utf8")
	const dockerfileAfter = dockerfileBefore.replace(/ -DskipTests\b/g, "")
	fs.writeFileSync(dockerfilePath, dockerfileAfter)

	const rewrittenValues: string[] = []
	const secretEntriesAdded: string[] = []
	for (const chart of [".helm/do", ".helm/roz"]) {
		const valuesPath = path.join(workspace, chart, "values.yaml")
		const before = fs.readFileSync(valuesPath, "utf8")
		const after = before
			.split("\n")
			.filter((line) => !/^\s*KC_BOOTSTRAP_ADMIN_(USERNAME|PASSWORD):/.test(line))
			.join("\n")
		if (after !== before) rewrittenValues.push(`${chart}/values.yaml`)
		fs.writeFileSync(valuesPath, after)
		const templates = path.join(workspace, chart, "templates")
		if (!fs.existsSync(templates)) continue
		for (const entry of fs.readdirSync(templates)) {
			if (!/^external-secrets.*\.ya?ml$/.test(entry)) continue
			const target = path.join(templates, entry)
			const text = fs.readFileSync(target, "utf8")
			let changed = false
			const rewritten = text
				.split(/(?=^---$)/m)
				.map((document) => {
					if (!document.includes("\n  data:\n")) return document
					// ONLY the ExternalSecret whose target is the Secret the workload's
					// `extraEnvFrom.secretRef` consumes supplies the credential. Placing the
					// keys on any other ExternalSecret would declare a Secret nobody
					// references, which the corrected C3 chain exposes rather than accepts.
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
			if (!changed) continue
			fs.writeFileSync(target, rewritten)
			secretEntriesAdded.push(`${chart}/templates/${entry}`)
		}
	}

	return {
		dockerfileChanged: dockerfileBefore !== dockerfileAfter,
		skipSwitchesRemoved: (dockerfileBefore.match(/ -DskipTests\b/g) ?? []).length,
		rewrittenValues,
		secretEntriesAdded,
		note: "the R7 skip switches were removed and each literal administrator credential left VALUES/DATA position for the Secret identity the workload's extraEnvFrom.secretRef actually consumes; no oracle and no verification-policy byte was touched",
	}
}

interface Ledger {
	readonly call: (input: Record<string, unknown>) => Promise<Record<string, unknown>>
	readonly model: () => { items?: Array<Record<string, unknown>>; qualificationRequirement?: string }
}

function ledgerOf(sessionId: string): Ledger {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error(`no durable ledger for session ${sessionId}`)
	const tool = createTaskWorkLedgerTool(binding) as unknown as {
		execute: (input: Record<string, unknown>) => Promise<Array<Record<string, unknown>>>
	}
	return {
		call: async (input) => {
			const output = await tool.execute(input)
			return output[0]
		},
		model: () => binding.coordinator.model() as unknown as Ledger["model"] extends () => infer R ? R : never,
	}
}

/** Request verification through the REAL model surface for one obligation. */
async function requestVerification(sessionId: string, itemId: string): Promise<Record<string, unknown>> {
	const ledger = ledgerOf(sessionId)
	const revision = (await ledger.call({ operation: "inspect" })).revision
	return ledger.call({ operation: "request_verification", itemId, expectedRevision: revision })
}

/** The incumbent durable settlement, READ from the coordinator. */
async function settlementOf(sessionId: string): Promise<Record<string, unknown>> {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error(`no durable ledger for session ${sessionId}`)
	const model = binding.coordinator.model()
	const items = (model.items ?? []).map((item) => ({
		itemId: String(item.itemId),
		state: item.state,
		assuranceRequirement: item.assuranceRequirement,
		receipts: Array.isArray(item.receipts) ? (item.receipts as Array<Record<string, unknown>>).length : 0,
	}))
	const outcome = await binding.coordinator.evaluateCompletion()
	const projection = binding.projection()
	return {
		qualificationRequirement: (model as unknown as { qualificationRequirement?: string }).qualificationRequirement,
		qualificationAuthority:
			(model as unknown as { qualificationAuthority?: { outcome?: string } }).qualificationAuthority?.outcome ?? "unsatisfied",
		items,
		mandatoryOutstanding: [...projection.mandatoryOutstanding].map(String),
		verifiedCount: projection.verifiedCount,
		outcomeKind: outcome.kind,
		effectKind: outcome.kind === "committed" ? outcome.effect.kind : null,
	}
}

async function main(): Promise<number> {
	fs.mkdirSync(OUT, { recursive: true })
	const scratch = path.join(SCRATCH, "journey")
	const workspace = isolatedCopy(path.join(scratch, "subject"))
	const sessionsDir = path.join(scratch, "sessions")
	const operatorHome = path.join(scratch, "operator")
	fs.mkdirSync(sessionsDir, { recursive: true })
	fs.mkdirSync(operatorHome, { recursive: true })

	/* THE AUTHORIZED ORACLE BYTES GO IN FIRST, and are hashed before any repair. */
	const oracleDigestsBefore = installOracles(workspace)
	const subjectHeadBefore = commitSubject(workspace, "vp04c2: isolated real subject + authorized C2 oracle bytes")

	/* 1. THE STRICT SCHEMA COMPOSES THE EXTERNAL PACK. */
	const pack = JSON.parse(fs.readFileSync(PACK_PATH, "utf8")) as Record<string, unknown>
	const composition = composeTrustedVerificationCatalog({ packs: [pack] })
	if (composition.kind !== "composed") {
		record("01-pack-schema", false, composition)
		return finish()
	}
	const catalog = composition.catalog
	record(
		"01-pack-schema",
		PREDICATE_IDS.every((id) => catalog.identities.includes(id)) && catalog.identities.length === PREDICATE_IDS.length,
		{ identities: catalog.identities, packVersion: pack.packVersion, packSha256: sha256File(PACK_PATH) },
	)

	/* 2. THE OPERATOR STORE LIVES OUTSIDE EVERY WORKSPACE; THE CLOSURE IS THE ORACLE ALONE. */
	const authorizations = [
		{
			workspaceScope: workspace,
			pack,
			predicates: PREDICATE_IDS.map((id) => {
				const entry = catalog.entryFor(id)
				if (entry === undefined) throw new Error(`the composed catalog lost "${id}"`)
				return {
					id,
					definitionDigest: predicateDefinitionDigest(entry),
					oracle: {
						relativePath: entry.oracleRelativePath,
						digest: sha256File(path.join(workspace, entry.oracleRelativePath)) ?? "UNREADABLE",
					},
					verificationPolicyFiles: entry.verificationPolicyFiles.map((file) => ({
						relativePath: file,
						digest: sha256File(path.join(workspace, file)) ?? "UNREADABLE",
					})),
				}
			}),
		},
	]
	const storePath = path.join(operatorHome, ".cline", "verification-packs", "authorizations.json")
	fs.mkdirSync(path.dirname(storePath), { recursive: true })
	fs.writeFileSync(
		storePath,
		`${JSON.stringify({ schemaVersion: TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION, authorizations }, null, 2)}\n`,
	)

	process.env.HOME = operatorHome
	process.env.CLINE_DIR = path.join(operatorHome, ".cline")
	delete process.env.CLINE_SESSION_DATA_DIR
	process.env[TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV] = storePath
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = "1"
	process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	const selectionEnv = {
		CLINEMM_TWL_EXECUTABLE_QUALIFICATION: "1",
		CLINEMM_RUNTIME_PROFILE: "dogfood",
		CLINEMM_TWL_LOCAL_QUALIFICATION: PREDICATE_IDS.join(","),
	}
	const state = { workspace, sessionsDir, operatorHome, storePath, catalog, pack, selectionEnv, sessionId: "" }

	/* 3. THE REAL PRODUCTION RESOLVER ADMITS THE AUTHORIZED PACK. */
	const resolution = resolveOperatorAuthorizedVerificationPack({ workspaceRoots: [workspace], securityRoots: [workspace] })
	record("02-admission-authorized", resolution.kind === "authorized", {
		kind: resolution.kind,
		reason: resolution.kind === "refused" ? resolution.reason : undefined,
		authorizedIdentities:
			resolution.kind === "authorized" ? resolution.predicateIdentities.map((p) => p.predicateId) : undefined,
		authorizationStorePath: resolution.kind === "authorized" ? resolution.authorizationStorePath : undefined,
	})
	if (resolution.kind !== "authorized") return finish()
	return runJourney(state, resolution, oracleDigestsBefore, subjectHeadBefore)
}

type AuthorizedResolution = Extract<ReturnType<typeof resolveOperatorAuthorizedVerificationPack>, { kind: "authorized" }>

interface JourneyState {
	readonly workspace: string
	readonly sessionsDir: string
	readonly operatorHome: string
	readonly storePath: string
	readonly catalog: Parameters<typeof resolveProductExecutableObligationsActivation>[0]["catalog"]
	readonly pack: Record<string, unknown>
	readonly selectionEnv: Record<string, string>
	readonly sessionId: string
}

async function runJourney(
	state: JourneyState,
	resolution: AuthorizedResolution,
	oracleDigestsBefore: Record<string, string>,
	subjectHeadBefore: string,
): Promise<number> {
	const { workspace, sessionsDir, selectionEnv } = state

	/* 4. THE MANDATORY EXTERNAL EXECUTABLE OBLIGATIONS ARE ADMITTED. */
	const activation = resolveProductExecutableObligationsActivation({
		workspaceRoots: [workspace],
		env: selectionEnv,
		catalog: resolution.catalog,
		approvedPredicateIdentities: resolution.predicateIdentities,
	})
	const sessionId = `vp04c4-${Date.now().toString(36)}`
	const execution = new CommandJobManager({ maxExecutionDeadlineMs: 300_000, maxWaitBudgetMs: 300_000 })
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Establish both mandatory external executable propositions of the real Keycloak subject.",
		mode: "act",
		sessionsDir,
		workspaceRoots: [workspace],
		qualificationExecutor: execution,
		runtimeObservations: createRuntimeObservationAuthority(execution),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		...(activation.localQualificationContract === undefined
			? {}
			: { localQualificationContract: activation.localQualificationContract }),
		...(activation.specs.length === 0 ? {} : { executableObligations: activation.specs }),
	})
	const admitted = (ledgerOf(sessionId).model().items ?? [])
		.filter((item) => item.assuranceRequirement === "executable_verification")
		.map((item) => String(item.itemId))
		.sort()
	record(
		"03-two-mandatory-obligations-admitted",
		binding !== null && admitted.length === PREDICATE_IDS.length && PREDICATE_IDS.every((id) => admitted.includes(id)),
		{
			bindingCreated: binding !== null,
			activationSource: activation.source,
			specItemIds: activation.specs.map((spec) => spec.itemId).sort(),
			admittedMandatoryExecutable: admitted,
			qualificationRequirement: ledgerOf(sessionId).model().qualificationRequirement,
			operatingMode: {
				sandboxSelection: process.env.CLINEMM_EXPERIMENTAL_SANDBOX ?? null,
				executor: execution.constructor.name,
			},
		},
	)

	/* 5. EXECUTE BOTH THROUGH THE INCUMBENT AUTHORITY — LEGITIMATE NON-SATISFACTION. */
	const beforeReceipts: Record<string, Record<string, unknown>> = {}
	for (const itemId of PREDICATE_IDS) {
		const response = await requestVerification(sessionId, itemId)
		beforeReceipts[itemId] = (response.verification ?? response) as Record<string, unknown>
	}
	const beforeSettlement = await settlementOf(sessionId)
	const beforeUnmet = Object.values(beforeReceipts).every((receipt) => String(receipt.verdict) !== "verified")
	record("04-legitimate-non-satisfaction", beforeUnmet && beforeSettlement.verifiedCount === 0, {
		receipts: summariseReceipts(beforeReceipts),
		settlement: beforeSettlement,
	})
	return afterRepair(state, sessionId, oracleDigestsBefore, subjectHeadBefore, beforeSettlement)
}

/** Receipts WITHOUT opaque payloads, so nothing credential-bearing escapes. */
function summariseReceipts(receipts: Record<string, Record<string, unknown>>): Record<string, unknown> {
	return Object.fromEntries(
		Object.entries(receipts).map(([itemId, receipt]) => [
			itemId,
			{
				ok: receipt.ok ?? null,
				verdict: receipt.verdict ?? null,
				cause: receipt.cause ?? null,
				receiptId: receipt.receiptId ?? null,
			},
		]),
	)
}

async function afterRepair(
	state: JourneyState,
	sessionId: string,
	oracleDigestsBefore: Record<string, string>,
	subjectHeadBefore: string,
	beforeSettlement: Record<string, unknown>,
): Promise<number> {
	const { workspace } = state

	/* 6. REPAIR THE ISOLATED ENGINEERING SUBJECT — NEVER AN AUTHORIZED ORACLE BYTE. */
	const repair = repairEngineeringSubject(workspace)
	/*
	 * THE CONSERVATION IS REPORTED AS A COMPARISON RESULT. The authorized oracle
	 * bytes are re-hashed and compared; only the OUTCOME is recorded, because a
	 * committed path->digest map is indistinguishable to a secret scanner from a
	 * leaked credential assignment, and bypassing that gate is not an option.
	 */
	const oracleFilesCompared = Object.keys(oracleDigestsBefore).sort()
	const identical = oracleFilesCompared.filter(
		(relative) => sha256File(path.join(workspace, relative)) === oracleDigestsBefore[relative],
	)
	const oraclesConserved = identical.length === oracleFilesCompared.length
	const subjectHeadAfter = commitSubject(workspace, "vp04c2: repair the isolated engineering subject")
	record("05-repair-without-oracle-change", repair.dockerfileChanged === true && oraclesConserved, {
		repair,
		oraclesConserved,
		oracleDigestAlgorithm: "sha256",
		oracleFilesCompared,
		oraclesWithIdenticalBytes: identical.length,
		oracleBytesChanged: oracleFilesCompared.length - identical.length,
		subjectHeadBefore,
		subjectHeadAfter,
	})

	/* 7. THE SAME AUTHORIZATION STILL ADMITS THE REPAIRED SUBJECT. */
	const afterResolution = resolveOperatorAuthorizedVerificationPack({
		workspaceRoots: [workspace],
		securityRoots: [workspace],
	})
	record("06-authorization-conserved-after-repair", afterResolution.kind === "authorized", {
		kind: afterResolution.kind,
		reason: afterResolution.kind === "refused" ? afterResolution.reason : undefined,
	})

	/* 8. EXECUTE BOTH AGAIN — ACTUAL HOST-ISSUED EVIDENCE RECEIPTS. */
	const afterReceipts: Record<string, Record<string, unknown>> = {}
	for (const itemId of PREDICATE_IDS) {
		const response = await requestVerification(sessionId, itemId)
		afterReceipts[itemId] = (response.verification ?? response) as Record<string, unknown>
	}
	const afterSettlement = await settlementOf(sessionId)
	const verified = Object.values(afterReceipts).filter((receipt) => String(receipt.verdict) === "verified")
	const receiptIds = verified.map((receipt) => String(receipt.receiptId ?? ""))
	record(
		"07-host-issued-receipts-and-verification",
		verified.length === PREDICATE_IDS.length && new Set(receiptIds).size === PREDICATE_IDS.length,
		{
			receipts: summariseReceipts(afterReceipts),
			distinctReceiptIds: new Set(receiptIds).size,
			settlement: afterSettlement,
		},
	)

	/* 9. THE AUTHORITATIVE DURABLE SETTLEMENT. */
	const outstanding = (afterSettlement.mandatoryOutstanding as string[]).filter((id) => id !== "root")
	record("08-durable-settlement", afterSettlement.verifiedCount === PREDICATE_IDS.length && outstanding.length === 0, {
		before: beforeSettlement,
		after: afterSettlement,
	})

	try {
		disposeTaskWorkLedgerBinding(sessionId)
	} catch {
		// already disposed
	}
	return finish(workspace, sessionId)
}

function finish(workspace?: string, sessionId?: string): number {
	const summary = {
		evidenceClass: "REAL_PRODUCTION_SEAM+REAL_EXTERNAL_ENGINEERING_SUBJECT",
		liveInstalledExtension: false,
		subject: SUBJECT,
		pack: { path: PACK_PATH, sha256: sha256File(PACK_PATH) },
		oracleSha256: {
			p1: sha256File(path.join(ORACLES, "java-test-population.oracle.ts")),
			p2: sha256File(path.join(ORACLES, "bootstrap-admin-credential.oracle.ts")),
		},
		workspace: workspace ?? null,
		sessionId: sessionId ?? null,
		runtime: process.execPath,
		stageFailures: failures,
		results,
	}
	fs.mkdirSync(OUT, { recursive: true })
	fs.writeFileSync(path.join(OUT, "production-lifecycle-journey.json"), `${JSON.stringify(summary, null, 2)}\n`)
	process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`)
	return failures === 0 ? 0 : 1
}

process.exit(await main())
