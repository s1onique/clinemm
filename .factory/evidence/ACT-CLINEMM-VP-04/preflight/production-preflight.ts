/**
 * ACT-CLINEMM-VP-04 (W3) — THE PRODUCTION-SEAM PREFLIGHT.
 *
 * WHAT THIS EXERCISES. Not a re-implementation: the REAL incumbent modules, in
 * the REAL order of the production trust chain, against the REAL external
 * subject (an isolated committed Keycloak worktree):
 *
 *   declarative external pack
 *     -> composeTrustedVerificationCatalog        <-- REAL (strict schema)
 *       -> predicateDefinitionDigest              <-- REAL (pin computation)
 *         -> operator authorization store         <-- disposable fixture
 *           -> resolveOperatorAuthorizedVerificationPack  <-- REAL
 *             -> resolveVerificationRuntime       <-- REAL (host-resolved)
 *               -> actual execution of both predicates
 *
 * NEGATIVE CONTROLS. The preflight refuses an authorization whose oracle bytes
 * changed, and one whose store lives inside the workspace. A preflight that
 * only ever observed success would prove nothing about admission.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM + REAL_EXTERNAL_ENGINEERING_SUBJECT, and
 * explicitly NOT_LIVE_INSTALLED_EXTENSION.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"

import { resolveVerificationRuntime } from "../../../../apps/vscode/src/sdk/task-work-ledger/local-qualification-selection"
import {
	predicateDefinitionDigest,
	resolveOperatorAuthorizedVerificationPack,
	TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION,
	TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV,
} from "../../../../apps/vscode/src/sdk/task-work-ledger/operator-authorized-verification-pack"
import { composeTrustedVerificationCatalog } from "../../../../apps/vscode/src/sdk/task-work-ledger/trusted-verification-catalog"

const SUBJECT = process.env.VP04_SUBJECT_ROOT ?? "/tmp/vp04/keycloak-subject"
const PACK_PATH =
	process.env.VP04_PACK_PATH ??
	path.resolve(import.meta.dir, "..", "keycloak-round-c.verification-pack.json")
const SCRATCH = process.env.VP04_SCRATCH ?? "/tmp/vp04/preflight"

const results: Record<string, unknown> = {}
let failures = 0

function record(name: string, ok: boolean, detail: unknown): void {
	results[name] = { ok, detail }
	if (!ok) failures += 1
}

function sha256File(absolute: string): string {
	return createHash("sha256").update(readFileSync(absolute)).digest("hex")
}

const pack = JSON.parse(readFileSync(PACK_PATH, "utf8")) as Record<string, unknown>

/* 1. THE STRICT SCHEMA COMPOSES THE PACK INTO A TRUSTED CATALOG. */
const composition = composeTrustedVerificationCatalog({ packs: [pack] })
if (composition.kind !== "composed") {
	record("01-external-pack-schema", false, composition)
	process.stdout.write(`${JSON.stringify(results, null, 2)}\n`)
	process.exit(1)
}
const catalog = composition.catalog
const expectedIds = ["keycloak-java-test-population-executed", "keycloak-bootstrap-admin-credential-absent"]
record(
	"01-external-pack-schema",
	catalog.identities.length === expectedIds.length && expectedIds.every((id) => catalog.identities.includes(id)),
	{ packIds: catalog.packIds, identities: catalog.identities },
)

/* 2. THE DEFINITION IDENTITIES ARE COMPUTED FROM THE COMPOSED CATALOG. */
const pinnedPredicates = expectedIds.map((id) => {
	const entry = catalog.entryFor(id)
	if (entry === undefined) throw new Error(`the composed catalog lost "${id}"`)
	return {
		id,
		definitionDigest: predicateDefinitionDigest(entry),
		oracle: {
			relativePath: entry.oracleRelativePath,
			digest: sha256File(path.join(SUBJECT, entry.oracleRelativePath)),
		},
		verificationPolicyFiles: entry.verificationPolicyFiles.map((relativePath) => ({
			relativePath,
			digest: sha256File(path.join(SUBJECT, relativePath)),
		})),
		entry,
	}
})
record("02-definition-identities", pinnedPredicates.length === 2, {
	digests: pinnedPredicates.map((pinned) => ({ id: pinned.id, definitionDigest: pinned.definitionDigest })),
})

/* 3. THE OPERATOR AUTHORIZATION STORE — a DISPOSABLE FIXTURE, outside the workspace. */
rmSync(SCRATCH, { recursive: true, force: true })
mkdirSync(SCRATCH, { recursive: true })
const storePath = path.join(SCRATCH, "authorizations.json")
const authorizationEntry = {
	workspaceScope: SUBJECT,
	pack,
	predicates: pinnedPredicates.map((pinned) => ({
		id: pinned.id,
		definitionDigest: pinned.definitionDigest,
		oracle: pinned.oracle,
		verificationPolicyFiles: pinned.verificationPolicyFiles,
	})),
}
writeFileSync(
	storePath,
	`${JSON.stringify({ schemaVersion: TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION, authorizations: [authorizationEntry] }, null, 2)}\n`,
)
const authorizationEnv = {
	...process.env,
	[TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]: storePath,
	HOME: SCRATCH,
} as NodeJS.ProcessEnv

/* 4. THE REAL PRODUCTION RESOLVER ADMITS THE AUTHORIZED PACK. */
const resolution = resolveOperatorAuthorizedVerificationPack({
	workspaceRoots: [SUBJECT],
	securityRoots: [SUBJECT],
	env: authorizationEnv,
})
record("03-operator-authorization-admitted", resolution.kind === "authorized", {
	kind: resolution.kind,
	reason: resolution.kind === "authorized" ? undefined : resolution.reason,
	detail: resolution.kind === "authorized" ? undefined : resolution.detail,
	workspaceScope: resolution.kind === "authorized" ? resolution.workspaceScope : undefined,
	authorizedIdentities:
		resolution.kind === "authorized" ? resolution.predicateIdentities.map((p) => p.predicateId) : undefined,
})



/* 5. NEGATIVE CONTROL A — oracle bytes that are not the authorized bytes are REFUSED. */
const tamperedStorePath = path.join(SCRATCH, "authorizations-tampered.json")
const tampered = authorizationEntry.predicates.map((pinned, index) =>
	index === 0 ? { ...pinned, oracle: { ...pinned.oracle, digest: "0".repeat(64) } } : pinned,
)
writeFileSync(
	tamperedStorePath,
	`${JSON.stringify({ schemaVersion: TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION, authorizations: [{ ...authorizationEntry, predicates: tampered }] }, null, 2)}\n`,
)
const tamperedResolution = resolveOperatorAuthorizedVerificationPack({
	workspaceRoots: [SUBJECT],
	securityRoots: [SUBJECT],
	env: { ...authorizationEnv, [TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]: tamperedStorePath } as NodeJS.ProcessEnv,
})
record("04-negative-control-oracle-digest", tamperedResolution.kind === "refused" && tamperedResolution.reason === "oracle_digest_mismatch", {
	kind: tamperedResolution.kind,
	reason: tamperedResolution.kind === "refused" ? tamperedResolution.reason : undefined,
})

/* 6. NEGATIVE CONTROL B — a store INSIDE the workspace cannot confer trust. */
const insideStorePath = path.join(SUBJECT, "authorizations.json")
writeFileSync(insideStorePath, readFileSync(storePath))
const insideResolution = resolveOperatorAuthorizedVerificationPack({
	workspaceRoots: [SUBJECT],
	securityRoots: [SUBJECT],
	env: { ...authorizationEnv, [TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]: insideStorePath } as NodeJS.ProcessEnv,
})
rmSync(insideStorePath, { force: true })
record("05-negative-control-store-containment", insideResolution.kind === "refused" && insideResolution.reason === "store_inside_workspace", {
	kind: insideResolution.kind,
	reason: insideResolution.kind === "refused" ? insideResolution.reason : undefined,
})

/* 7. ACTUAL EXECUTION OF BOTH AUTHORIZED PREDICATES, through the host runtime resolver. */
if (resolution.kind === "authorized") {
	for (const pinned of pinnedPredicates) {
		const runtimePath = resolveVerificationRuntime(pinned.entry.runtime)
		if (runtimePath === null) {
			record(`06-execute-${pinned.id}`, false, { reason: `the host cannot resolve the runtime \"${pinned.entry.runtime}\"` })
			continue
		}
		let exitCode = 0
		let output = ""
		try {
			output = execFileSync(runtimePath, [...pinned.entry.argv], {
				cwd: path.join(SUBJECT, pinned.entry.cwdRelative),
				timeout: pinned.entry.executionDeadlineMs,
				encoding: "utf8",
				stdio: ["ignore", "pipe", "pipe"],
			})
		} catch (error) {
			const failure = error as { status?: number; stdout?: string; stderr?: string }
			exitCode = typeof failure.status === "number" ? failure.status : -1
			output = `${failure.stdout ?? ""}${failure.stderr ?? ""}`
		}
		const verdict = /\"verdict\":\s*\"([A-Z_]+)\"/.exec(output)?.[1] ?? "UNPARSED"
		record(`06-execute-${pinned.id}`, true, {
			runtime: pinned.entry.runtime,
			argv: pinned.entry.argv,
			exitCode,
			verdict,
			satisfied: exitCode === 0,
		})
	}
}

const summary = {
	subject: SUBJECT,
	pack: { path: PACK_PATH, sha256: sha256File(PACK_PATH), packId: pack.packId ?? null, packVersion: pack.packVersion ?? null },
	stageFailures: failures,
	results,
}
process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`)
process.exit(failures === 0 ? 0 : 1)
