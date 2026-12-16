/**
 * ACT-CLINEMM-VP-04-C2 (W3) — OPERATOR AUTHORIZATION TEMPLATE, VALIDATED THROUGH
 * THE PRODUCTION RESOLVER.
 *
 * The template is GENERATED from the real pack and the real isolated subject, so
 * its definition digests come from `predicateDefinitionDigest` (the production
 * pin function) and its oracle/policy digests are the real bytes. It is then
 * HANDED TO `resolveOperatorAuthorizedVerificationPack` and must be ADMITTED.
 *
 * The store is written OUTSIDE every workspace root, in a fresh evidence
 * destination, and no previous evidence is touched.
 *
 * Run: bun ./validate-authorization-template.ts
 */

import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import {
	predicateDefinitionDigest,
	resolveOperatorAuthorizedVerificationPack,
	TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION,
	TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV,
} from "../../../../apps/vscode/src/sdk/task-work-ledger/operator-authorized-verification-pack"
import { composeTrustedVerificationCatalog } from "../../../../apps/vscode/src/sdk/task-work-ledger/trusted-verification-catalog"

const EVIDENCE_ROOT = path.resolve(import.meta.dir, "..")
const PACK_PATH = path.join(EVIDENCE_ROOT, "keycloak-round-c.verification-pack.v2.2.json")
const ORACLES = path.join(EVIDENCE_ROOT, "oracles")
const TEMPLATE_PATH = path.join(EVIDENCE_ROOT, "authorization-store.template.json")
const SCRATCH = process.env.VP04C3_TEMPLATE_SCRATCH ?? path.join(os.tmpdir(), "vp04c3-w3")
const OUT = process.env.VP04C3_OUT ?? path.join(EVIDENCE_ROOT, "execution")

/** The pack's own immutable closure: the oracle alone (C1 authority conserved). */
const pack = JSON.parse(fs.readFileSync(PACK_PATH, "utf8")) as Record<string, unknown>
const composition = composeTrustedVerificationCatalog({ packs: [pack] })
if (composition.kind !== "composed") {
	process.stderr.write(`REFUSED: the pack was not composed: ${composition.reason}: ${composition.detail}\n`)
	process.exit(2)
}
const catalog = composition.catalog

/**
 * GUARDED recursive removal (W3). Only a directory this validator created — named
 * `vp04c3-*` directly beneath the platform temporary root — is ever removed, so no
 * operator-supplied or mis-resolved path can be recursively deleted.
 */
function removeTreeGuarded(target: string): void {
	const temporaryRoot = path.resolve(os.tmpdir())
	const resolved = path.resolve(target)
	if (path.dirname(resolved) !== temporaryRoot) return
	if (!path.basename(resolved).startsWith("vp04c3-")) return
	fs.rmSync(resolved, { recursive: true, force: true })
}

/* A FRESH evidence destination: the previous evidence is never rewritten. */
const operatorHome = path.join(SCRATCH, "operator")
const workspace = path.join(SCRATCH, "workspace")
removeTreeGuarded(SCRATCH)
fs.mkdirSync(operatorHome, { recursive: true })
fs.mkdirSync(path.join(workspace, "verification"), { recursive: true })

const digest = (absolute: string): string => createHash("sha256").update(fs.readFileSync(absolute)).digest("hex")
/*
 * ONE AUTHORIZATION PER WORKSPACE SCOPE. The production resolver refuses a store
 * that declares two authorizations for the same workspace as
 * `ambiguous_workspace_scope`, so every predicate of the pack belongs to the SAME
 * single authorization entry.
 */
const predicates = catalog.entries.map((entry) => {
	const destination = path.join(workspace, entry.oracleRelativePath)
	fs.copyFileSync(path.join(ORACLES, path.basename(entry.oracleRelativePath)), destination)
	return {
		id: entry.checkId,
		definitionDigest: predicateDefinitionDigest(entry),
		oracle: { relativePath: entry.oracleRelativePath, digest: digest(destination) },
		verificationPolicyFiles: entry.verificationPolicyFiles.map((relativePath) => ({
			relativePath,
			digest: digest(path.join(workspace, relativePath)),
		})),
	}
})
const authorizations = [{ workspaceScope: workspace, pack, predicates }]

const store = { schemaVersion: TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION, authorizations }
const storePath = path.join(operatorHome, ".cline", "verification-packs", "authorizations.json")
fs.mkdirSync(path.dirname(storePath), { recursive: true })
fs.writeFileSync(storePath, `${JSON.stringify(store, null, 2)}\n`)
fs.writeFileSync(TEMPLATE_PATH, `${JSON.stringify(store, null, 2)}\n`)

/* THE PRODUCTION RESOLVER CONSUMES THE TEMPLATE. */
const resolution = resolveOperatorAuthorizedVerificationPack({
	workspaceRoots: [workspace],
	securityRoots: [workspace],
	env: {
		...process.env,
		[TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]: storePath,
		HOME: operatorHome,
	} as NodeJS.ProcessEnv,
})

const summary = {
	evidenceClass: "REAL_PRODUCTION_RESOLVER",
	templatePath: TEMPLATE_PATH,
	templateSha256: digest(TEMPLATE_PATH),
	storePath,
	freshEvidenceDestination: SCRATCH,
	previousEvidenceTouched: false,
	resolution: {
		kind: resolution.kind,
		reason: resolution.kind === "refused" ? resolution.reason : null,
		detail: resolution.kind === "refused" ? resolution.detail : null,
		workspaceScope: resolution.kind === "authorized" ? resolution.workspaceScope : null,
		packIdentity: resolution.kind === "authorized" ? resolution.packIdentity : null,
		predicateIdentities:
			resolution.kind === "authorized"
				? resolution.predicateIdentities.map((identity) => ({
						predicateId: identity.predicateId,
						definitionDigest: identity.definitionDigest,
						oracleDigest: identity.oracle.digest,
						closure: identity.verificationPolicyFiles.map((file) => file.relativePath),
					}))
				: null,
	},
	verdict: resolution.kind === "authorized" ? "TEMPLATE_VALIDATED" : "TEMPLATE_REFUSED",
}
fs.mkdirSync(OUT, { recursive: true })
fs.writeFileSync(path.join(OUT, "w3-authorization-template.json"), `${JSON.stringify(summary, null, 2)}\n`)
process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`)
process.exit(resolution.kind === "authorized" ? 0 : 1)
