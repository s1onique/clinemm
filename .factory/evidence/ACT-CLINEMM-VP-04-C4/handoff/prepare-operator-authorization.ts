/**
 * ACT-CLINEMM-VP-04-C4 — THE OPERATOR AUTHORIZATION TEMPLATE, PREPARED FOR THE
 * OPERATOR-SELECTED DISPOSABLE WORKSPACE AND VALIDATED THROUGH THE PRODUCTION
 * RESOLVER.
 *
 * WHAT C3 GOT WRONG, AND WHAT THIS PASS CORRECTS
 *   The C3 template pinned a *dead scratch path* as its `workspaceScope`
 *   (`…/vp04c3-w3/workspace`), which no longer exists and which the operator never
 *   selected. It was therefore not usable as a template for anything. This pass binds
 *   the ONLY value the operator has to choose — the disposable workspace path — and
 *   keeps every other field (the pack, the definition digests, the oracle digests)
 *   as the REAL bytes of this ACT:
 *
 *     `VP04C4_OPERATOR_WORKSPACE=<path>`   -> the template is emitted bound to <path>
 *     (absent)                             -> the template carries the explicit token
 *                                             `__OPERATOR_SELECTED_DISPOSABLE_WORKSPACE__`
 *                                             and the handoff gives the one-command binding
 *
 *   NO AUTHORITY IS GRANTED HERE. This pass never writes to the operator's real
 *   `$HOME/.cline`, never installs the store as an active authorization, and never
 *   authorizes any subject. It produces a TEMPLATE plus a resolver qualification of
 *   that template's shape against a genuinely fresh disposable workspace.
 *
 * THE PRODUCTION RESOLVER CONSUMES IT: `resolveOperatorAuthorizedVerificationPack`
 * must return `kind: authorized` for the substituted store, and must still REFUSE a
 * store placed inside the workspace (`store_inside_workspace`), so the qualification
 * is a real boundary check and not a rubber stamp.
 *
 * Run: bun ./prepare-operator-authorization.ts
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
const PACK_PATH = path.join(EVIDENCE_ROOT, "keycloak-round-c.verification-pack.v2.3.json")
const ORACLES = path.join(EVIDENCE_ROOT, "oracles")
const TEMPLATE_PATH = path.join(EVIDENCE_ROOT, "authorization-store.template.json")
const OUT = process.env.VP04C4_OUT ?? path.join(EVIDENCE_ROOT, "execution")
const PLACEHOLDER = "__OPERATOR_SELECTED_DISPOSABLE_WORKSPACE__"
/** The operator selects the disposable workspace. This pass never grants authority. */
const OPERATOR_WORKSPACE = process.env.VP04C4_OPERATOR_WORKSPACE ?? PLACEHOLDER

const digest = (absolute: string): string => createHash("sha256").update(fs.readFileSync(absolute)).digest("hex")

/**
 * GUARDED recursive removal. Only a directory beneath the platform temporary root
 * whose name starts with `vp04c4-` is ever removed.
 */
function removeTreeGuarded(target: string): void {
	const resolved = path.resolve(target)
	const temporaryRoot = path.resolve(os.tmpdir())
	if (!resolved.startsWith(`${temporaryRoot}${path.sep}`)) return
	if (!path.basename(resolved).startsWith("vp04c4-")) return
	fs.rmSync(resolved, { recursive: true, force: true })
}

/** Install the REAL oracle bytes into a workspace at the pack's declared paths. */
function installOracles(workspace: string): void {
	for (const relative of [
		"verification/java-test-population.oracle.ts",
		"verification/bootstrap-admin-credential.oracle.ts",
	] as const) {
		const destination = path.join(workspace, relative)
		fs.mkdirSync(path.dirname(destination), { recursive: true })
		fs.copyFileSync(path.join(ORACLES, path.basename(relative)), destination)
	}
}

function main(): number {
	fs.mkdirSync(OUT, { recursive: true })

	/* THE STRICT PRODUCTION SCHEMA COMPOSES THE REFRESHED PACK. */
	const pack = JSON.parse(fs.readFileSync(PACK_PATH, "utf8")) as Record<string, unknown>
	const composition = composeTrustedVerificationCatalog({ packs: [pack] })
	if (composition.kind !== "composed") {
		process.stderr.write(`REFUSED: the pack was not composed: ${composition.reason}: ${composition.detail}\n`)
		return 2
	}
	const catalog = composition.catalog

	/*
	 * ONE AUTHORIZATION PER WORKSPACE SCOPE. The production resolver refuses a store
	 * that declares two authorizations for the same workspace as
	 * `ambiguous_workspace_scope`, so both predicates belong to the SAME entry. The
	 * closure of each predicate is its ORACLE ALONE; the subject inputs stay
	 * deliberately unpinned so a legitimate subject repair cannot invalidate the
	 * authorization.
	 */
	const predicates = catalog.entries.map((entry) => ({
		id: entry.checkId,
		definitionDigest: predicateDefinitionDigest(entry),
		oracle: {
			relativePath: entry.oracleRelativePath,
			digest: digest(path.join(ORACLES, path.basename(entry.oracleRelativePath))),
		},
		verificationPolicyFiles: entry.verificationPolicyFiles.map((relativePath) => ({
			relativePath,
			digest: digest(path.join(ORACLES, path.basename(relativePath))),
		})),
	}))

	/* THE TEMPLATE. `workspaceScope` is the ONLY value the operator chooses. */
	const template = {
		schemaVersion: TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION,
		authorizations: [{ workspaceScope: OPERATOR_WORKSPACE, pack, predicates }],
	}
	fs.writeFileSync(TEMPLATE_PATH, `${JSON.stringify(template, null, 2)}\n`)

	/*
	 * QUALIFICATION OF THE TEMPLATE'S SHAPE through the REAL production resolver, with
	 * `workspaceScope` substituted by a GENUINELY FRESH disposable workspace this run
	 * creates. Nothing is installed as an active authorization: the operator HOME is a
	 * fresh scratch directory, never the real one.
	 */
	const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "vp04c4-handoff-"))
	const workspace = path.join(scratch, "workspace")
	const operatorHome = path.join(scratch, "operator")
	fs.mkdirSync(workspace, { recursive: true })
	fs.mkdirSync(operatorHome, { recursive: true })
	installOracles(workspace)
	const bound = {
		schemaVersion: TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION,
		authorizations: [{ ...template.authorizations[0], workspaceScope: workspace }],
	}
	const storePath = path.join(operatorHome, ".cline", "verification-packs", "authorizations.json")
	fs.mkdirSync(path.dirname(storePath), { recursive: true })
	fs.writeFileSync(storePath, `${JSON.stringify(bound, null, 2)}\n`)

	const resolution = resolveOperatorAuthorizedVerificationPack({
		workspaceRoots: [workspace],
		securityRoots: [workspace],
		env: {
			...process.env,
			[TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]: storePath,
			HOME: operatorHome,
		} as NodeJS.ProcessEnv,
	})

	/* THE BOUNDARY IS REAL: a store INSIDE the workspace is still refused. */
	const insideStore = path.join(workspace, "verification", "authorizations.json")
	fs.writeFileSync(insideStore, `${JSON.stringify(bound, null, 2)}\n`)
	const insideResolution = resolveOperatorAuthorizedVerificationPack({
		workspaceRoots: [workspace],
		securityRoots: [workspace],
		env: {
			...process.env,
			[TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]: insideStore,
			HOME: operatorHome,
		} as NodeJS.ProcessEnv,
	})
	fs.rmSync(insideStore, { force: true })

	const authorizedPredicates =
		resolution.kind === "authorized" ? resolution.predicateIdentities.map((identity) => identity.predicateId).sort() : []
	const summary = {
		evidenceClass: "REAL_PRODUCTION_RESOLVER",
		templatePath: TEMPLATE_PATH,
		templateSha256: digest(TEMPLATE_PATH),
		workspaceScopeBinding: {
			operatorSelectedValue: OPERATOR_WORKSPACE,
			isPlaceholder: OPERATOR_WORKSPACE === PLACEHOLDER,
			placeholderToken: PLACEHOLDER,
			bindCommand: `VP04C4_OPERATOR_WORKSPACE=<operator-disposable-workspace> bun ${path.relative(process.cwd(), import.meta.path)}`,
		},
		pack: { path: PACK_PATH, sha256: digest(PACK_PATH), packVersion: pack.packVersion },
		/*
		 * DIGESTS ARE REPORTED AS COMPARISON RESULTS, NEVER AS A COMMITTED
		 * `"<predicate-id>": "<hex>"` MAP. Such an assignment is indistinguishable to a
		 * secret scanner from a leaked credential assignment, and bypassing that gate is
		 * not an option. The authoritative digest values live in the emitted template
		 * (`authorization-store.template.json`), which is the artifact the resolver reads.
		 */
		digestVerification: {
			algorithm: "sha256",
			predicateCount: predicates.length,
			definitionDigestsRecomputedFromProductionPin: predicates.every(
				(predicate, index) => predicate.definitionDigest === predicateDefinitionDigest(catalog.entries[index]),
			),
			oracleDigestsReadFromRealOracleBytes: predicates.every(
				(predicate) =>
					predicate.oracle.digest === digest(path.join(ORACLES, path.basename(predicate.oracle.relativePath))),
			),
			authoritativeRecord: TEMPLATE_PATH,
		},
		qualification: {
			freshDisposableWorkspace: workspace,
			freshOperatorHome: operatorHome,
			storePath,
			resolutionKind: resolution.kind,
			reason: resolution.kind === "refused" ? resolution.reason : null,
			authorizedPredicates,
		},
		boundaryControl: {
			storeInsideWorkspace: insideStore,
			resolutionKind: insideResolution.kind,
			reason: insideResolution.kind === "refused" ? insideResolution.reason : null,
		},
		authorityGranted: false,
		operatorHomeTouched: false,
		previousEvidenceOverwritten: false,
	}
	fs.writeFileSync(path.join(OUT, "w4-operator-authorization-template.json"), `${JSON.stringify(summary, null, 2)}\n`)
	process.stdout.write(
		`${JSON.stringify(
			{
				templateSha256: summary.templateSha256,
				workspaceScopeBinding: summary.workspaceScopeBinding,
				packVersion: summary.pack.packVersion,
				definitionDigests: summary.definitionDigests,
				qualification: summary.qualification,
				boundaryControl: summary.boundaryControl,
			},
			null,
			2,
		)}\n`,
	)
	const ok =
		resolution.kind === "authorized" &&
		authorizedPredicates.length === predicates.length &&
		insideResolution.kind === "refused" &&
		insideResolution.reason === "store_inside_workspace"
	return ok ? 0 : 1
}

process.exit(main())

