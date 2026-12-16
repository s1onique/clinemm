/**
 * ACT-CLINEMM-VP-04-C1 (W3, W4) — THE CORRECTED PRODUCTION-SEAM PREFLIGHT.
 *
 * WHAT THIS EXERCISES. Not a re-implementation: the REAL incumbent modules, in the
 * REAL order of the production trust chain, against the REAL external subject.
 *
 *   declarative external pack
 *     -> composeTrustedVerificationCatalog             <-- REAL (strict schema)
 *       -> predicateDefinitionDigest                   <-- REAL (pin computation)
 *         -> operator authorization store              <-- disposable fixture, OUTSIDE every workspace
 *           -> resolveOperatorAuthorizedVerificationPack  <-- REAL
 *             -> resolveVerificationRuntime            <-- REAL (host-resolved)
 *               -> actual execution by real `bun` subprocesses
 *
 * TWO DEFECTS OF THE ACCEPTED PREFLIGHT ARE CORRECTED HERE (W4):
 *
 * 1. UNCONDITIONAL SUCCESS RECORDING. The accepted preflight recorded `ok: true`
 *    for every predicate execution whatever the exit status was, so a crashed
 *    oracle or an unparsed verdict was recorded as a success. Every stage's `ok`
 *    is now DERIVED from the observed outcome, and three distinct questions are
 *    recorded SEPARATELY: did the machinery work, was the authorized expectation
 *    met, and was a refusal named. A successful execution of a predicate that
 *    legitimately reports NOT_SATISFIED is a MACHINERY success and an EXPECTATION
 *    non-satisfaction — never a false success, never a chain failure.
 * 2. UNSAFE SCRATCH-PATH HANDLING. The accepted preflight recursively deleted a
 *    path taken verbatim from the environment. `assertDisposableScratch` refuses
 *    any scratch root that is relative, is a filesystem/operator root, overlaps the
 *    subject or the repository, or is an unmarked non-empty directory — and the
 *    preflight no longer writes anything into the subject at all.
 *
 * W3 JOURNEY. Authorize the corrected pack, execute against the real defective
 * subject, observe LEGITIMATE non-satisfaction, repair an ISOLATED COPY of the
 * engineering subject WITHOUT touching the authorized oracle or policy bytes, and
 * execute again: the SAME authorization is still admitted and the SAME oracle bytes
 * still produce the verdict, so the failure-to-success transition is attributable
 * to the repair alone.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM + REAL_EXTERNAL_ENGINEERING_SUBJECT, and
 * explicitly NOT_LIVE_INSTALLED_EXTENSION. The settlement reader below is an
 * INDEPENDENT consumer of the emitted receipts, not the live host obligation store.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"

import { resolveVerificationRuntime } from "../../../../apps/vscode/src/sdk/task-work-ledger/local-qualification-selection"
import {
	predicateDefinitionDigest,
	resolveOperatorAuthorizedVerificationPack,
	TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION,
	TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV,
} from "../../../../apps/vscode/src/sdk/task-work-ledger/operator-authorized-verification-pack"
import { composeTrustedVerificationCatalog } from "../../../../apps/vscode/src/sdk/task-work-ledger/trusted-verification-catalog"

const EVIDENCE_ROOT = path.resolve(import.meta.dir, "..")
const REPO_ROOT = path.resolve(EVIDENCE_ROOT, "..", "..", "..")
const SUBJECT = process.env.VP04C1_SUBJECT ?? "/tmp/vp04/keycloak-subject"
const PACK_PATH = process.env.VP04C1_PACK_PATH ?? path.join(EVIDENCE_ROOT, "keycloak-round-c.verification-pack.v1_1.json")
const SCRATCH = process.env.VP04C1_SCRATCH ?? "/tmp/vp04c1"
const OUT = process.env.VP04C1_OUT ?? path.join(EVIDENCE_ROOT, "execution")
const BUN = process.env.VP04C1_BUN ?? process.execPath
const SCRATCH_MARKER = ".vp04c1-scratch"

const results: Record<string, unknown> = {}
let failures = 0

/** Record one stage. `ok` is DERIVED by the caller; nothing is recorded blindly. */
function record(name: string, ok: boolean, detail: unknown): boolean {
	results[name] = { ok, detail }
	if (!ok) failures += 1
	return ok
}

function sha256Bytes(bytes: Buffer | string): string {
	return createHash("sha256").update(bytes).digest("hex")
}

function sha256File(absolute: string): string | null {
	try {
		return sha256Bytes(readFileSync(absolute))
	} catch {
		return null
	}
}

function isInside(candidate: string, root: string): boolean {
	const relative = path.relative(path.resolve(root), path.resolve(candidate))
	if (relative.length === 0) return true
	if (path.isAbsolute(relative)) return false
	return relative.split(path.sep)[0] !== ".."
}

/**
 * W4 — A SCRATCH ROOT MUST BE PROVABLY DISPOSABLE BEFORE ANYTHING IS DELETED.
 *
 * The accepted preflight called `rmSync(scratch, {recursive:true, force:true})` on
 * an environment-supplied path, so a misconfigured variable would have deleted a
 * checkout, an operator directory or the filesystem root. Disposability is now a
 * property that has to be ESTABLISHED before it is acted on.
 */
function assertDisposableScratch(candidate: string): string {
	if (!path.isAbsolute(candidate)) {
		throw new Error(`the scratch root "${candidate}" is not absolute, so it names no disposable location`)
	}
	const resolved = path.resolve(candidate)
	const home = process.env.HOME === undefined ? null : path.resolve(process.env.HOME)
	if (resolved === path.parse(resolved).root) {
		throw new Error(`the scratch root "${resolved}" is a filesystem root, so it is never disposable`)
	}
	if (home !== null && resolved === home) {
		throw new Error(`the scratch root "${resolved}" is the operator home directory, so it is never disposable`)
	}
	for (const protectedRoot of [SUBJECT, REPO_ROOT, OUT]) {
		if (isInside(resolved, protectedRoot) || isInside(protectedRoot, resolved)) {
			throw new Error(
				`the scratch root "${resolved}" overlaps the protected root "${protectedRoot}", so it is never disposable`,
			)
		}
	}
	if (existsSync(resolved)) {
		const entries = readdirSync(resolved)
		if (entries.length > 0 && !entries.includes(SCRATCH_MARKER)) {
			throw new Error(
				`the scratch root "${resolved}" is a non-empty directory without the "${SCRATCH_MARKER}" marker, so it is not this harness's to delete`,
			)
		}
		rmSync(resolved, { recursive: true, force: true })
	}
	mkdirSync(resolved, { recursive: true })
	writeFileSync(path.join(resolved, SCRATCH_MARKER), `created by ACT-CLINEMM-VP-04-C1 at ${new Date().toISOString()}\n`)
	return resolved
}

/**
 * Copy the subject WITHOUT its git metadata, so that repairing the copy cannot
 * touch the original checkout.
 */
function cloneSubject(destination: string): string {
	rmSync(destination, { recursive: true, force: true })
	mkdirSync(path.dirname(destination), { recursive: true })
	execFileSync("rsync", ["-a", "--exclude", ".git", `${SUBJECT}/`, `${destination}/`], {
		stdio: ["ignore", "pipe", "pipe"],
	})
	return destination
}

interface ExecutionReceipt {
	readonly predicateId: string
	readonly workspaceScope: string
	readonly packIdentity: string
	readonly definitionDigest: string
	readonly oracle: { readonly relativePath: string; readonly digest: string }
	readonly policyClosure: readonly { readonly relativePath: string; readonly digest: string }[]
	readonly runtime: string
	readonly argv: readonly string[]
	readonly exitCode: number
	readonly verdict: string
	readonly expectationMet: boolean
	readonly machineryOk: boolean
	readonly outputSha256: string | null
}

interface ExecutableEntry {
	readonly checkId: string
	readonly runtime: string
	readonly argv: readonly string[]
	readonly cwdRelative: string
	readonly executionDeadlineMs: number
	readonly oracleRelativePath: string
	readonly verificationPolicyFiles: readonly string[]
}

/**
 * Execute ONE authorized predicate through the host runtime resolver and emit a
 * receipt. MACHINERY SUCCESS and EXPECTATION SATISFACTION are separate facts: an
 * oracle that ran correctly and reported NOT_SATISFIED is machinery-ok and
 * expectation-unmet, which is exactly the legitimate non-satisfaction W3 needs —
 * and reporting that as `ok: true` for the WRONG question is the accepted
 * preflight's defect this replaces.
 */
function executePredicate(
	workspaceScope: string,
	entry: ExecutableEntry,
	definitionDigest: string,
	packIdentity: string,
): ExecutionReceipt {
	const runtimePath = resolveVerificationRuntime(entry.runtime as never)
	const argv = [...entry.argv]
	let exitCode = runtimePath === null ? -1 : -2
	let output = ""
	if (runtimePath !== null) {
		try {
			output = execFileSync(runtimePath, argv, {
				cwd: path.join(workspaceScope, entry.cwdRelative),
				timeout: entry.executionDeadlineMs,
				encoding: "utf8",
				stdio: ["ignore", "pipe", "pipe"],
			})
			exitCode = 0
		} catch (error) {
			const failure = error as { status?: number; stdout?: string; stderr?: string }
			exitCode = typeof failure.status === "number" ? failure.status : -2
			output = `${failure.stdout ?? ""}${failure.stderr ?? ""}`
		}
	}
	const verdict = /"verdict":\s*"([A-Z_]+)"/.exec(output)?.[1] ?? "UNPARSED"
	// A verdict is only trustworthy when the runtime resolved, the oracle reached
	// one of its own defined statuses (0 satisfied, 1 not satisfied, 2 refused) and
	// its report parsed. Anything else is a MACHINERY failure, never a success.
	const machineryOk = runtimePath !== null && (exitCode === 0 || exitCode === 1 || exitCode === 2) && verdict !== "UNPARSED"
	const expectationMet = exitCode === 0 && verdict === "SATISFIED"
	return {
		predicateId: entry.checkId,
		workspaceScope,
		packIdentity,
		definitionDigest,
		oracle: {
			relativePath: entry.oracleRelativePath,
			digest: sha256File(path.join(workspaceScope, entry.oracleRelativePath)) ?? "UNREADABLE",
		},
		policyClosure: entry.verificationPolicyFiles.map((relativePath) => ({
			relativePath,
			digest: sha256File(path.join(workspaceScope, relativePath)) ?? "UNREADABLE",
		})),
		runtime: entry.runtime,
		argv,
		exitCode,
		verdict,
		expectationMet,
		machineryOk,
		outputSha256: output.length === 0 ? null : sha256Bytes(output),
	}
}

/**
 * The INDEPENDENT settlement reader: it consumes ONLY the emitted receipts and the
 * authorized definition identities. It shares no code path with the executor, so a
 * success has to be established from the artefacts rather than assumed by the
 * producer.
 */
function settleObligations(
	definitionDigests: ReadonlyMap<string, string>,
	receipts: readonly ExecutionReceipt[],
): Record<string, { settled: boolean; state: string; because: string }> {
	const settlement: Record<string, { settled: boolean; state: string; because: string }> = {}
	for (const [predicateId, authorizedDigest] of definitionDigests) {
		const receipt = receipts.find((candidate) => candidate.predicateId === predicateId)
		if (receipt === undefined) {
			settlement[predicateId] = { settled: false, state: "NO_RECEIPT", because: "no execution receipt exists" }
			continue
		}
		if (receipt.definitionDigest !== authorizedDigest) {
			settlement[predicateId] = {
				settled: false,
				state: "REJECTED",
				because: "the receipt was produced against a different authorized definition",
			}
			continue
		}
		if (!receipt.machineryOk) {
			settlement[predicateId] = {
				settled: false,
				state: "MACHINERY_FAILED",
				because: `the oracle produced no trustworthy verdict (exit ${receipt.exitCode}, verdict ${receipt.verdict})`,
			}
			continue
		}
		settlement[predicateId] = receipt.expectationMet
			? { settled: true, state: "SETTLED", because: "the authorized oracle reported SATISFIED with exit status 0" }
			: {
					settled: false,
					state: "UNSATISFIED",
					because: `the authorized oracle legitimately reported ${receipt.verdict} (exit ${receipt.exitCode})`,
				}
	}
	return settlement
}

function main(): number {
	mkdirSync(OUT, { recursive: true })
	const scratch = assertDisposableScratch(path.join(SCRATCH, "preflight"))
	const engineeringCopy = cloneSubject(path.join(scratch, "engineering-subject"))
	const pack = JSON.parse(readFileSync(PACK_PATH, "utf8")) as Record<string, unknown>

	/* 1. THE STRICT SCHEMA COMPOSES THE CORRECTED PACK INTO A TRUSTED CATALOG. */
	const composition = composeTrustedVerificationCatalog({ packs: [pack] })
	if (composition.kind !== "composed") {
		record("01-external-pack-schema", false, composition)
		process.stdout.write(`${JSON.stringify({ stageFailures: failures, results }, null, 2)}\n`)
		return 1
	}
	const catalog = composition.catalog
	const expectedIds = ["keycloak-java-test-population-executed", "keycloak-bootstrap-admin-credential-absent"]
	record(
		"01-external-pack-schema",
		catalog.identities.length === expectedIds.length && expectedIds.every((id) => catalog.identities.includes(id)),
		{ packIds: catalog.packIds, identities: catalog.identities, packVersion: pack.packVersion },
	)

	/* 2. THE PINS COVER IMMUTABLE VERIFICATION-POLICY INPUTS ONLY. */
	interface Pin {
		readonly definitionDigest: string
		readonly oracle: { readonly relativePath: string; readonly digest: string }
		readonly closure: readonly { readonly relativePath: string; readonly digest: string }[]
		readonly entry: ExecutableEntry
	}
	const pins = new Map<string, Pin>()
	for (const id of expectedIds) {
		const catalogEntry = catalog.entryFor(id)
		if (catalogEntry === undefined) throw new Error(`the composed catalog lost "${id}"`)
		const entry: ExecutableEntry = {
			checkId: catalogEntry.checkId,
			runtime: catalogEntry.runtime,
			argv: catalogEntry.argv,
			cwdRelative: catalogEntry.cwdRelative,
			executionDeadlineMs: catalogEntry.executionDeadlineMs,
			oracleRelativePath: catalogEntry.oracleRelativePath,
			verificationPolicyFiles: catalogEntry.verificationPolicyFiles,
		}
		const immutable = (relativePath: string): string => {
			const digest = sha256File(path.join(EVIDENCE_ROOT, "oracles", path.basename(relativePath)))
			if (digest === null) throw new Error(`the immutable verification input "${relativePath}" cannot be read`)
			return digest
		}
		pins.set(id, {
			definitionDigest: predicateDefinitionDigest(catalogEntry),
			oracle: { relativePath: entry.oracleRelativePath, digest: immutable(entry.oracleRelativePath) },
			closure: entry.verificationPolicyFiles.map((relativePath) => ({ relativePath, digest: immutable(relativePath) })),
			entry,
		})
	}
	const closureMembers = [...pins.values()].flatMap((pin) => pin.closure.map((file) => file.relativePath))
	record(
		"02-pins-cover-immutable-inputs-only",
		closureMembers.length === 2 && closureMembers.every((file) => file.startsWith("verification/")),
		{
			closure: closureMembers,
			note: "the authorized closure is the ORACLE alone: every mutable engineering-subject input (Dockerfile.do, helm values, compose files) is an applicability/relevance input, so repairing the subject cannot invalidate the authorization",
			pins: [...pins.entries()].map(([id, pin]) => ({ id, definitionDigest: pin.definitionDigest, oracle: pin.oracle })),
		},
	)
	for (const pin of pins.values()) {
		const destination = path.join(engineeringCopy, pin.entry.oracleRelativePath)
		mkdirSync(path.dirname(destination), { recursive: true })
		writeFileSync(destination, readFileSync(path.join(EVIDENCE_ROOT, "oracles", path.basename(pin.entry.oracleRelativePath))))
	}

	function writeStore(
		target: string,
		sourcePins: Map<string, Pin>,
		scope: string,
		sourcePack: Record<string, unknown>,
	): string {
		const authorizations = [
			{
				workspaceScope: scope,
				pack: sourcePack,
				predicates: [...sourcePins.entries()].map(([id, pin]) => ({
					id,
					definitionDigest: pin.definitionDigest,
					oracle: pin.oracle,
					verificationPolicyFiles: pin.closure,
				})),
			},
		]
		mkdirSync(path.dirname(target), { recursive: true })
		writeFileSync(
			target,
			`${JSON.stringify({ schemaVersion: TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION, authorizations }, null, 2)}\n`,
		)
		return target
	}

	/* 3. THE OPERATOR STORE IS A DISPOSABLE FIXTURE OUTSIDE EVERY WORKSPACE ROOT. */
	const operatorHome = path.join(scratch, "operator")
	const storePath = writeStore(path.join(operatorHome, ".cline", "verification-packs", "authorizations.json"), pins, engineeringCopy, pack)
	const authorizationEnv = {
		...process.env,
		[TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]: storePath,
		HOME: operatorHome,
	} as NodeJS.ProcessEnv

	/* 4. THE REAL PRODUCTION RESOLVER ADMITS THE AUTHORIZED PACK. */
	const resolution = resolveOperatorAuthorizedVerificationPack({
		workspaceRoots: [engineeringCopy],
		securityRoots: [engineeringCopy],
		env: authorizationEnv,
	})
	record("03-operator-authorization-admitted", resolution.kind === "authorized", {
		kind: resolution.kind,
		reason: resolution.kind === "refused" ? resolution.reason : undefined,
		detail: resolution.kind === "refused" ? resolution.detail : undefined,
		workspaceScope: resolution.kind === "authorized" ? resolution.workspaceScope : undefined,
		packIdentity: resolution.kind === "authorized" ? resolution.packIdentity : undefined,
		authorizedIdentities:
			resolution.kind === "authorized" ? resolution.predicateIdentities.map((pin) => pin.predicateId) : undefined,
	})

	/* 5. NEGATIVE CONTROLS — a preflight that only observes success proves nothing. */
	const resolve = (env: NodeJS.ProcessEnv, roots: string[]) =>
		resolveOperatorAuthorizedVerificationPack({ workspaceRoots: roots, securityRoots: roots, env })

	const tamperedOraclePins = new Map(pins)
	const firstId = expectedIds[0]
	const firstPin = pins.get(firstId)
	if (firstPin === undefined) throw new Error(`the pin for "${firstId}" is absent`)
	tamperedOraclePins.set(firstId, { ...firstPin, oracle: { ...firstPin.oracle, digest: "0".repeat(64) } })
	const tamperedOracleStore = writeStore(path.join(scratch, "tampered-oracle.json"), tamperedOraclePins, engineeringCopy, pack)
	const tamperedOracleResolution = resolve(
		{ ...authorizationEnv, [TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]: tamperedOracleStore } as NodeJS.ProcessEnv,
		[engineeringCopy],
	)
	record(
		"04-negative-control-oracle-digest",
		tamperedOracleResolution.kind === "refused" && tamperedOracleResolution.reason === "oracle_digest_mismatch",
		{
			kind: tamperedOracleResolution.kind,
			reason: tamperedOracleResolution.kind === "refused" ? tamperedOracleResolution.reason : undefined,
			detail: tamperedOracleResolution.kind === "refused" ? tamperedOracleResolution.detail : undefined,
		},
	)

	const tamperedDefinitionPins = new Map(pins)
	tamperedDefinitionPins.set(firstId, { ...firstPin, definitionDigest: "1".repeat(64) })
	const tamperedDefinitionStore = writeStore(path.join(scratch, "tampered-definition.json"), tamperedDefinitionPins, engineeringCopy, pack)
	const tamperedDefinitionResolution = resolve(
		{ ...authorizationEnv, [TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]: tamperedDefinitionStore } as NodeJS.ProcessEnv,
		[engineeringCopy],
	)
	record(
		"05-negative-control-definition-digest",
		tamperedDefinitionResolution.kind === "refused" && tamperedDefinitionResolution.reason === "definition_digest_mismatch",
		{
			kind: tamperedDefinitionResolution.kind,
			reason: tamperedDefinitionResolution.kind === "refused" ? tamperedDefinitionResolution.reason : undefined,
		},
	)

	// A store inside ANY open workspace folder is repository content. A DEDICATED
	// disposable root is declared so the control never writes into the subject.
	const declaredWorkspace = path.join(scratch, "declared-workspace")
	mkdirSync(declaredWorkspace, { recursive: true })
	const containedStore = path.join(declaredWorkspace, "authorizations.json")
	writeFileSync(containedStore, readFileSync(storePath))
	const containedResolution = resolve(
		{ ...authorizationEnv, [TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]: containedStore } as NodeJS.ProcessEnv,
		[engineeringCopy, declaredWorkspace],
	)
	record(
		"06-negative-control-store-containment",
		containedResolution.kind === "refused" && containedResolution.reason === "store_inside_workspace",
		{
			kind: containedResolution.kind,
			reason: containedResolution.kind === "refused" ? containedResolution.reason : undefined,
		},
	)

	/** The repair of the ISOLATED engineering copy. Never an oracle or policy byte. */
	function repairEngineeringCopy(): Record<string, unknown> {
		const dockerfile = path.join(engineeringCopy, "Dockerfile.do")
		const dockerfileBefore = readFileSync(dockerfile, "utf8")
		const dockerfileAfter = dockerfileBefore.replace(/mvn package\s+-T 1C -B -DskipTests/g, "mvn package -T 1C -B")
		writeFileSync(dockerfile, dockerfileAfter)
		let rewritten = 0
		for (const relative of [
			".helm/do/values.yaml",
			".helm/roz/values.yaml",
			"docker-compose.local.yml",
			"docker-compose.do.local.yml",
		]) {
			const target = path.join(engineeringCopy, relative)
			const before = readFileSync(target, "utf8")
			const after = before.replace(
				/^(\s*)(KC_BOOTSTRAP_ADMIN_(?:USERNAME|PASSWORD)):\s*(\S.*)$/gm,
				(_match, indent: string, key: string) => `${indent}${key}: \${${key}}`,
			)
			if (after !== before) rewritten += 1
			writeFileSync(target, after)
		}
		return {
			dockerfileChanged: dockerfileBefore !== dockerfileAfter,
			credentialInputsRewritten: rewritten,
			note: "the R7 skip switches were removed and every literal administrator credential was replaced by a ${VAR} external reference; no oracle and no verification-policy byte was touched",
		}
	}

	/* 6. THE ACCEPTED PACK CANNOT SURVIVE A REPAIR — the authority defect W3 corrects. */
	const acceptedPackPath = path.resolve(EVIDENCE_ROOT, "..", "ACT-CLINEMM-VP-04", "keycloak-round-c.verification-pack.json")
	const acceptedPack = JSON.parse(readFileSync(acceptedPackPath, "utf8")) as Record<string, unknown>
	const acceptedComposition = composeTrustedVerificationCatalog({ packs: [acceptedPack] })
	const acceptedPins = new Map<string, Pin>()
	if (acceptedComposition.kind === "composed") {
		for (const id of expectedIds) {
			const acceptedEntry = acceptedComposition.catalog.entryFor(id)
			if (acceptedEntry === undefined) continue
			const liveDigest = (relativePath: string): string =>
				sha256File(path.join(engineeringCopy, relativePath)) ?? "UNREADABLE"
			acceptedPins.set(id, {
				definitionDigest: predicateDefinitionDigest(acceptedEntry),
				oracle: { relativePath: acceptedEntry.oracleRelativePath, digest: liveDigest(acceptedEntry.oracleRelativePath) },
				closure: acceptedEntry.verificationPolicyFiles.map((relativePath) => ({ relativePath, digest: liveDigest(relativePath) })),
				entry: {
					checkId: acceptedEntry.checkId,
					runtime: acceptedEntry.runtime,
					argv: acceptedEntry.argv,
					cwdRelative: acceptedEntry.cwdRelative,
					executionDeadlineMs: acceptedEntry.executionDeadlineMs,
					oracleRelativePath: acceptedEntry.oracleRelativePath,
					verificationPolicyFiles: acceptedEntry.verificationPolicyFiles,
				},
			})
		}
	}
	const acceptedStore = writeStore(path.join(scratch, "accepted-pack-authorization.json"), acceptedPins, engineeringCopy, acceptedPack)
	const acceptedClosure = [...acceptedPins.values()].flatMap((pin) => pin.closure.map((file) => file.relativePath))
	record(
		"07-accepted-pack-closure-pins-mutable-subject",
		acceptedClosure.some((file) => !file.startsWith("verification/")),
		{
			acceptedClosure,
			note: "the accepted VP-04 closure pinned Dockerfile.do and the helm/compose values, so a legitimate subject repair changes a pinned digest",
		},
	)

	/* 8. EXECUTION AGAINST THE REAL DEFECTIVE SUBJECT: legitimate non-satisfaction. */
	const definitionDigests = new Map([...pins.entries()].map(([id, pin]) => [id, pin.definitionDigest]))
	const beforeReceipts: ExecutionReceipt[] = []
	if (resolution.kind === "authorized") {
		for (const pin of pins.values()) {
			beforeReceipts.push(executePredicate(resolution.workspaceScope, pin.entry, pin.definitionDigest, resolution.packIdentity))
		}
	}
	const beforeSettlement = settleObligations(definitionDigests, beforeReceipts)
	record(
		"08-execute-defective-subject",
		beforeReceipts.length === expectedIds.length &&
			beforeReceipts.every((receipt) => receipt.machineryOk && !receipt.expectationMet) &&
			Object.values(beforeSettlement).every((entry) => !entry.settled),
		{ receipts: beforeReceipts, settlement: beforeSettlement },
	)

	/* 9. REPAIR THE ISOLATED ENGINEERING SUBJECT ONLY, THEN RE-RESOLVE THE SAME AUTHORIZATION. */
	const repair = repairEngineeringCopy()
	const afterResolution = resolve(authorizationEnv, [engineeringCopy])
	const oracleDigestsConserved =
		afterResolution.kind === "authorized" &&
		afterResolution.predicateIdentities.every((identity) => pins.get(identity.predicateId)?.oracle.digest === identity.oracle.digest)
	record("09-repair-then-authorization-conserved", afterResolution.kind === "authorized" && oracleDigestsConserved, {
		kind: afterResolution.kind,
		reason: afterResolution.kind === "refused" ? afterResolution.reason : undefined,
		detail: afterResolution.kind === "refused" ? afterResolution.detail : undefined,
		oracleDigestsConserved,
		repair,
	})

	/* 10. THE ACCEPTED PACK IS NOW REFUSED BY THE SAME REPAIR — the authority defect itself. */
	const acceptedAfterRepair = resolve(
		{ ...authorizationEnv, [TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]: acceptedStore } as NodeJS.ProcessEnv,
		[engineeringCopy],
	)
	record(
		"10-accepted-pack-refused-after-repair",
		acceptedAfterRepair.kind === "refused" && acceptedAfterRepair.reason === "policy_digest_mismatch",
		{
			kind: acceptedAfterRepair.kind,
			reason: acceptedAfterRepair.kind === "refused" ? acceptedAfterRepair.reason : undefined,
			detail: acceptedAfterRepair.kind === "refused" ? acceptedAfterRepair.detail : undefined,
			note: "with the ACCEPTED pack the same legitimate repair invalidates the authorization, because its pinned closure covered mutable subject bytes; the corrected pack's closure does not",
		},
	)

	/* 11. RE-EXECUTION WITH THE SAME AUTHORIZATION AND THE SAME ORACLE BYTES. */
	const afterReceipts: ExecutionReceipt[] = []
	if (afterResolution.kind === "authorized") {
		for (const pin of pins.values()) {
			afterReceipts.push(executePredicate(afterResolution.workspaceScope, pin.entry, pin.definitionDigest, afterResolution.packIdentity))
		}
	}
	const afterSettlement = settleObligations(definitionDigests, afterReceipts)
	record(
		"11-execute-repaired-subject",
		afterReceipts.length === expectedIds.length &&
			afterReceipts.every((receipt) => receipt.machineryOk && receipt.expectationMet) &&
			Object.values(afterSettlement).every((entry) => entry.settled),
		{ receipts: afterReceipts, settlement: afterSettlement },
	)

	/* 12. THE FAILURE-TO-SUCCESS TRANSITION IS ATTRIBUTABLE TO THE REPAIR ALONE. */
	const definitionDigestsConserved =
		beforeReceipts.length === afterReceipts.length &&
		beforeReceipts.every((before, index) => {
			const after = afterReceipts[index]
			return (
				before.predicateId === after.predicateId &&
				before.definitionDigest === after.definitionDigest &&
				before.oracle.digest === after.oracle.digest &&
				after.machineryOk
			)
		})
	const settlementTransitioned = Object.entries(afterSettlement).every(
		([id, entry]) => entry.settled && beforeSettlement[id]?.state === "UNSATISFIED",
	)
	record("12-transition-attributable-to-repair", definitionDigestsConserved && settlementTransitioned, {
		definitionDigestsConserved,
		settlementTransitioned,
		before: Object.fromEntries(Object.entries(beforeSettlement).map(([id, entry]) => [id, entry.state])),
		after: Object.fromEntries(Object.entries(afterSettlement).map(([id, entry]) => [id, entry.state])),
		note: "identical authorized definitions and identical oracle digests before and after, so only the repaired subject bytes differ",
	})

	/* 13. THE W4 SCRATCH CONTROL: an unsafe scratch root is REFUSED, not deleted. */
	let scratchRefusal: string | null = null
	try {
		assertDisposableScratch(SUBJECT)
	} catch (error) {
		scratchRefusal = (error as Error).message
	}
	record("13-unsafe-scratch-refused", scratchRefusal !== null, { attempted: SUBJECT, refusal: scratchRefusal })

	const summary = {
		evidenceClass: "REAL_PRODUCTION_SEAM+REAL_EXTERNAL_ENGINEERING_SUBJECT",
		liveInstalledExtension: false,
		runtime: BUN,
		subject: SUBJECT,
		engineeringCopy,
		scratch,
		pack: { path: PACK_PATH, sha256: sha256File(PACK_PATH), packId: pack.packId ?? null, packVersion: pack.packVersion ?? null },
		authorizationStore: storePath,
		stageFailures: failures,
		results,
	}
	writeFileSync(path.join(OUT, "preflight-result.json"), `${JSON.stringify(summary, null, 2)}\n`)
	process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`)
	return failures === 0 ? 0 : 1
}

process.exit(main())
