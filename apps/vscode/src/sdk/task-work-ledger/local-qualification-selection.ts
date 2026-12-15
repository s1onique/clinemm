/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01 (LQRA-01, W4) —
 * THE HOST-DECLARED CHECK THE OPERATOR CAN SELECT.
 *
 * `activation-policy.ts` resolves the operator's SELECTION (a closed catalog
 * identity, read from `CLINEMM_TWL_LOCAL_QUALIFICATION`). This module turns that
 * selection into the host-capability CHECK the attach seam consumes.
 *
 * WHY IT IS A SEPARATE MODULE: the policy module must stay free of producer
 * dependencies, and the producer module must stay free of policy. This is the
 * one place that composes them, and it composes nothing else.
 *
 * WHAT IT CANNOT DO:
 *   - it never reads an executable, argv, working directory or deadline from the
 *     environment: every field is HOST data from the catalog below;
 *   - it never establishes the task REQUIREMENT (that stays the operator's own
 *     `CLINEMM_TWL_EXECUTABLE_QUALIFICATION` mandate);
 *   - it returns `undefined` whenever the selected check cannot be declared at
 *     all (no Bun runtime on this host), which leaves the qualification unproven
 *     — the truthful state — rather than substituting another command.
 */

import { createHash } from "node:crypto"
import { accessSync, constants, existsSync, readFileSync } from "node:fs"
import path from "node:path"

import { type FeatureProfile, toFeatureProfile } from "../dogfood-feature-profile"
import { resolveClineMmRuntimeProfile } from "../dogfood-runtime-profile"
import {
	readExecutableQualificationEnvironmentOverride,
	readLocalQualificationSelectionOverride,
	resolveLocalQualificationSelection,
	TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR,
	TWL_LOCAL_QUALIFICATION_EXTENSION_TYPECHECK_SELECTOR,
} from "./activation-policy"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED, TWL_QUALIFICATION_NONE, type TWLQualificationRequirement } from "./contracts"
import {
	declareAuthorizedLocalCheck,
	type TWLAuthorizedLocalCheck,
	type TWLAuthorizedOracleIdentity,
	type TWLLocalAssuranceRequirement,
} from "./local-working-copy-qualification"

/** The contract the attach seam consumes. */
export interface TWLLocalQualificationContractSetting {
	readonly check: TWLAuthorizedLocalCheck
	readonly requiredAssurance: TWLLocalAssuranceRequirement
}

/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01-C1 (LQRA-01-C1,
 * AMENDMENT A1) — ONE HOST-OWNED CHECK CATALOG ENTRY.
 *
 * ClineMM is routinely used against repositories OTHER than ClineMM itself, so
 * an automatic qualification default must never run the ClineMM-specific
 * `repository-hygiene` check against an arbitrary repository. Applicability is
 * decided by the HOST-OWNED catalog: the artifacts that must be present for the
 * check to be meaningful in a workspace root.
 *
 * WHY THESE MARKERS AND NOT A TEST-DISCOVERY HEURISTIC: `applicableArtifacts`
 * names the check's OWN artifact (`factory/scripts/repository-hygiene.test.ts`,
 * which the check executes) and the ledger host module that defines it. Neither
 * `Makefile`, `package.json`, a `test` directory nor any other generic layout
 * signal authorizes a command here: a repository that merely looks testable gets
 * NO check and therefore NO automatic requirement.
 */
/**
 * ACT-CLINEMM-DEV-02B-02 (W1.2) — THE CLOSED SET OF HOST CATALOG IDENTITIES.
 *
 * Every member names ONE substantive engineering proposition the host knows how
 * to evaluate. The union is CLOSED: adding a member is a durable host-authority
 * change, and the ONLY way an identity enters it is a new catalog entry below
 * with its own authorized executable, argument vector, working directory,
 * deadline, subject scope and trusted oracle.
 */
export const TWL_LOCAL_QUALIFICATION_CATALOG_IDS = [
	TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR,
	TWL_LOCAL_QUALIFICATION_EXTENSION_TYPECHECK_SELECTOR,
] as const

export type TWLLocalQualificationCatalogCheckId = (typeof TWL_LOCAL_QUALIFICATION_CATALOG_IDS)[number]

interface TWLLocalQualificationCatalogEntry {
	readonly checkId: TWLLocalQualificationCatalogCheckId
	readonly requiredAssurance: TWLLocalAssuranceRequirement
	/** Workspace-relative HOST artifacts that make this check applicable. */
	readonly applicableArtifacts: readonly string[]
	readonly argv: readonly string[]
	readonly cwdRelative: string
	readonly executionDeadlineMs: number
	readonly successCriterion: "exit_status_zero"
	readonly relevantPaths: readonly string[]
	/**
	 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1-A1 (DEV-04-C1-A1,
	 * W2) — THE TRUSTED ORACLE OF THIS CHECK.
	 *
	 * The file whose BYTES define what "passes" means for this check. When the
	 * check is promoted to a host-authorized executable OBLIGATION
	 * (`executableObligation`), this digest is part of the authorized
	 * definition, so a substituted check can never qualify a subject. It is
	 * host catalog data: the environment can select an entry, never supply the
	 * expectation.
	 */
	readonly oracleRelativePath: string
	/**
	 * ACT-CLINEMM-DEV-02C-02 (F94, W2.3) — THE HOST-DECLARED POLICY CLOSURE.
	 *
	 * The oracle pins what the invocation MEANS; these files decide what it
	 * EVALUATES. Both are host catalog data, both are bound to the obligation and
	 * both are re-verified against their live bytes before every execution, so a
	 * committed change to either can never be settled under the previous
	 * authorization.
	 */
	readonly verificationPolicyFiles: readonly string[]
}

/**
 * The CLOSED catalog of host-declared local checks.
 *
 * Every field is host data. The operator's environment can only CHOOSE among
 * these entries — it can never supply an executable, an argv, a working
 * directory or a deadline.
 */
export const TWL_LOCAL_QUALIFICATION_CATALOG: readonly TWLLocalQualificationCatalogEntry[] = [
	{
		checkId: TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR,
		requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		applicableArtifacts: [
			"factory/scripts/repository-hygiene.test.ts",
			"apps/vscode/src/sdk/task-work-ledger/activation-policy.ts",
		],
		argv: ["test", "./factory/scripts/repository-hygiene.test.ts"],
		cwdRelative: "",
		executionDeadlineMs: 180_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["factory/scripts"],
		oracleRelativePath: "factory/scripts/repository-hygiene.test.ts",
		// The hygiene check IS its own oracle file; no separate policy closure.
		verificationPolicyFiles: ["factory/scripts/repository-hygiene.test.ts"],
	},
	/**
	 * ACT-CLINEMM-DEV-02B-02 (W1.2/W1.3) — THE SECOND SUBSTANTIVE INDEPENDENT
	 * TRUSTED PREDICATE.
	 *
	 * PROPOSITION: THE IDENTIFIED EXTENSION SUBJECT SATISFIES THE CANONICAL
	 * TYPESCRIPT QUALIFICATION CONTRACT.
	 *
	 * WHY THIS AND NOT A NARROWER `tsc` CALL. The canonical contract is the
	 * repository's own extension gate, `cd apps/vscode && bun run check-types`,
	 * which is a COMPOSITION: `bun run protos` (regenerating the protobuf
	 * artifacts the compile consumes), `tsc --noEmit` over the extension sources
	 * with `apps/vscode/tsconfig.json`, `tsc --noEmit` over the VS Code
	 * compatibility project, and `tsc --noEmit` over `webview-ui`. Invoking a bare `tsc`
	 * instead would qualify a STRICTLY SMALLER subject while carrying this
	 * proposition's name, which is exactly the substitution the ACT forbids. So
	 * the authorized vector is the repository's own script and nothing else.
	 *
	 * CLASSIFICATION OF THE INPUTS (W1.4)
	 * -----------------------------------
	 *   ENGINEERING_SUBJECT_INPUTS — the TypeScript sources and the compiler
	 *     projects that describe them (`tsconfig.json`, the compatibility
	 *     project, the webview project). They are part of the OBSERVED SUBJECT:
	 *     they are named in `relevantPaths`, so the producer binds their bytes
	 *     into `subjectDigest` and evidence produced before a change cannot
	 *     authorize work after it. They are NOT the oracle: editing them changes
	 *     what is being qualified, it does not change what "passing" MEANS.
	 *
	 *   TRUSTED_VERIFICATION_ORACLE_INPUT — `apps/vscode/package.json`. It is the
	 *     file that gives the authorized argument vector `["run","check-types"]`
	 *     its meaning: the script text IS the dispatch. Replacing that script
	 *     with something that always succeeds would silently redefine the
	 *     proposition, so it is the ONE file the host pins by digest and
	 *     re-verifies against the LIVE bytes immediately before every execution
	 *     (`oracle_not_authorized` on mismatch, never a pass).
	 *
	 *   TOOLCHAIN_INPUTS — the Bun runtime (`resolveBunExecutable`) and the
	 *     installed TypeScript compiler. They are host-resolved, never
	 *     workspace-relative, and a missing runtime refuses provisioning
	 *     (`no_executable_route`) rather than substituting a command.
	 *
	 *   GENERATED_DERIVATIVES — `apps/vscode/src/generated/**` and
	 *     `apps/vscode/src/shared/proto/**`, which `bun run protos` rewrites.
	 *     Both are git-ignored and are deliberately absent from `relevantPaths`,
	 *     so the check's own side effects cannot make its subject look mutated:
	 *     the generated bytes are DERIVED from the compiled `.proto` inputs, not
	 *     an independent engineering input.
	 *
	 * KNOWN, REPORTED LIMITATION (W1.4). The incumbent producer conserves
	 * EXACTLY ONE trusted oracle file. The compiler projects are therefore bound
	 * by SUBJECT IDENTITY (a change invalidates prior evidence and forces a
	 * fresh execution) rather than by oracle AUTHORIZATION (a change does not
	 * revoke this session's admitted predicate). That is the honest boundary of
	 * the incumbent contract, and it is narrower than "the whole dispatch
	 * closure is oracle-pinned".
	 *
	 * APPLICABILITY IS THE EXTENSION ITSELF. The markers are the extension's own
	 * package manifest and its base compiler project — two artifacts that exist
	 * exactly where the extension lives. No `Makefile`, `package.json` at the
	 * repository root, `test` directory or other generic layout signal
	 * authorizes this command: a repository that merely looks testable gets NO
	 * check and therefore NO requirement.
	 */
	{
		checkId: TWL_LOCAL_QUALIFICATION_EXTENSION_TYPECHECK_SELECTOR,
		requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		applicableArtifacts: ["apps/vscode/package.json", "apps/vscode/tsconfig.json"],
		argv: ["run", "check-types"],
		cwdRelative: "apps/vscode",
		// The canonical gate runs three full non-emit compiles. The deadline is
		// generous but BOUNDED: an unbounded check is not a qualification.
		executionDeadlineMs: 900_000,
		successCriterion: "exit_status_zero",
		relevantPaths: [
			"apps/vscode/package.json",
			"apps/vscode/tsconfig.json",
			"apps/vscode/tsconfig.vscode-compat.json",
			"apps/vscode/webview-ui/tsconfig.json",
			"apps/vscode/webview-ui/tsconfig.app.json",
			"apps/vscode/webview-ui/tsconfig.node.json",
		],
		oracleRelativePath: "apps/vscode/package.json",
		// ACT-CLINEMM-DEV-02C-02 (F94, W2.1/W2.3) — THE FULL POLICY CLOSURE.
		//
		// `check-types` is a COMPOSITION: the dispatch runs `tsc --noEmit` over
		// `tsconfig.json`, then the VS Code compatibility project, then the webview
		// project. Pinning only the dispatch left the compiler projects free to
		// remove a diagnostic from the evaluated set while the dispatch and the
		// erroneous implementation stayed byte-identical — measured at entry as a
		// genuine `pass` under the PREVIOUS authorization. Every project the
		// composition evaluates is therefore an authorized policy input.
		//
		// ACT-CLINEMM-DEV-02C-04 (F122/F116) — THE CORRECTED WEBVIEW CLOSURE.
		//
		// The webview step used to be `cd webview-ui && tsc --noEmit`, which reads
		// `webview-ui/tsconfig.json`: a SOLUTION file (`"files": []` plus
		// `references`) that a non-`-b` `tsc --noEmit` compiles as an EMPTY program.
		// The step therefore always exited zero and evaluated no diagnostic at all
		// — measured at entry as exit 0 with a genuine `TS2322` present in
		// `webview-ui/src/main.tsx`. The corrected dispatch names the two intended
		// leaf projects explicitly (`tsconfig.app.json`, `tsconfig.node.json`), so
		// those two files are now the inputs that determine which diagnostics are
		// evaluated and are bound as authorized policy inputs. `tsconfig.json` is
		// retained in the closure: it still declares the project graph, and dropping
		// a previously authorized input would widen what a stale receipt can cover.
		verificationPolicyFiles: [
			"apps/vscode/package.json",
			"apps/vscode/tsconfig.json",
			"apps/vscode/tsconfig.vscode-compat.json",
			"apps/vscode/webview-ui/tsconfig.json",
			"apps/vscode/webview-ui/tsconfig.app.json",
			"apps/vscode/webview-ui/tsconfig.node.json",
		],
	},
]

/** The Bun runtime this host can actually execute a repository gate with. */
export function resolveBunExecutable(): string | null {
	if (path.basename(process.execPath).toLowerCase().includes("bun")) return process.execPath
	for (const directory of (process.env.PATH ?? "").split(path.delimiter)) {
		if (directory.length === 0) continue
		const candidate = path.join(directory, process.platform === "win32" ? "bun.exe" : "bun")
		try {
			accessSync(candidate, constants.X_OK)
			return candidate
		} catch {
			// keep looking
		}
	}
	return null
}

/**
 * Whether one workspace root carries every HOST artifact the entry requires.
 *
 * A root that is blank, missing, or missing ANY marker is not applicable. That
 * is the fail-closed direction: no marker means no check and no automatic
 * requirement.
 */
function repositoryCarriesEntry(root: string | undefined, entry: TWLLocalQualificationCatalogEntry): boolean {
	if (typeof root !== "string") return false
	const trimmed = root.trim()
	if (trimmed.length === 0) return false
	for (const artifact of entry.applicableArtifacts) {
		if (!existsSync(path.join(trimmed, artifact))) return false
	}
	return true
}

/** The catalog entry applicable to the ACTUAL workspace, if any. */
export function findApplicableLocalQualificationCheck(
	workspaceRoots: readonly string[] | undefined,
): TWLLocalQualificationCatalogEntry | undefined {
	if (workspaceRoots === undefined || workspaceRoots.length === 0) return undefined
	for (const entry of TWL_LOCAL_QUALIFICATION_CATALOG) {
		for (const root of workspaceRoots) {
			if (repositoryCarriesEntry(root, entry)) return entry
		}
	}
	return undefined
}

/**
 * ACT-CLINEMM-DEV-02B-02 (W1.5/W3.1) — EVERY catalog entry applicable to this
 * workspace, in CATALOG ORDER.
 *
 * WHY THIS EXISTS. `findApplicableLocalQualificationCheck` (conserved above,
 * unchanged) answers "the ONE check this workspace carries" and stops at the
 * first match. That singular answer is correct for the incumbent single-check
 * activation and is preserved exactly, but it cannot express a TRUSTED SET: with
 * two applicable entries it silently reports the first and hides the second.
 * Expanding the catalog alone therefore does NOT establish plural activation —
 * this function is the explicit answer to "which entries does the subject
 * actually carry".
 *
 * It is a pure applicability read. It authorizes nothing: selection, mandate and
 * commitment remain three separate decisions (W3.2).
 */
export function findApplicableLocalQualificationChecks(
	workspaceRoots: readonly string[] | undefined,
): readonly TWLLocalQualificationCatalogEntry[] {
	if (workspaceRoots === undefined || workspaceRoots.length === 0) return []
	const applicable: TWLLocalQualificationCatalogEntry[] = []
	for (const entry of TWL_LOCAL_QUALIFICATION_CATALOG) {
		if (workspaceRoots.some((root) => repositoryCarriesEntry(root, entry))) applicable.push(entry)
	}
	return applicable
}

/**
 * ACT-CLINEMM-DEV-02B-02 (W3.2/W3.3) — WHAT THE OPERATOR'S SELECTION ACTUALLY
 * SAYS, as one of FOUR distinct facts.
 *
 * The four are NOT interchangeable, and the predecessor conflated three of them
 * into `"none"`:
 *
 *   - `absent`            — nothing was selected. The incumbent composition
 *                            decides (the single applicable catalog entry).
 *   - `explicit_opt_out`  — the operator explicitly declined a local selection
 *                            (`0` / `off` / `false`, or any unrecognised single
 *                            token, which is the incumbent `readLocalQualificationSelectionOverride`
 *                            reading and is CONSERVED). Nothing is imposed.
 *   - `malformed`         — the value names a set that cannot be conserved: an
 *                            empty member, an UNKNOWN capability identity, or a
 *                            DUPLICATE one. Refusing is the fail-closed answer:
 *                            a malformed mandatory set must never silently
 *                            contract into the members that happened to parse.
 *   - `selected`          — a lawful, de-duplicated, catalog-ordered set.
 *
 * The accepted syntax is the incumbent variable with a comma-separated list of
 * closed catalog identities (`apps/vscode/src/sdk/task-work-ledger/activation-policy.ts`):
 *
 *   CLINEMM_TWL_LOCAL_QUALIFICATION=repository-hygiene,extension-typecheck
 *
 * A single identity keeps EXACTLY its incumbent meaning. The operator still
 * cannot supply an executable, an argument vector, a working directory or a
 * deadline: they may only NAME catalog entries.
 */
export type TWLLocalQualificationCapabilitySelection =
	| { readonly kind: "absent" }
	| { readonly kind: "explicit_opt_out"; readonly detail: string }
	| { readonly kind: "malformed"; readonly detail: string }
	| { readonly kind: "selected"; readonly checkIds: readonly TWLLocalQualificationCatalogCheckId[] }

/** The falsy tokens the incumbent feature vocabulary already uses. */
const SELECTION_FALSY_TOKENS: ReadonlySet<string> = new Set(["0", "off", "false"])

/** Read the operator's capability SET selection, classified (never guessed). */
export function readLocalQualificationCapabilitySelection(
	env: NodeJS.ProcessEnv = process.env,
): TWLLocalQualificationCapabilitySelection {
	const raw = env.CLINEMM_TWL_LOCAL_QUALIFICATION
	if (typeof raw !== "string") return { kind: "absent" }
	const value = raw.trim().toLowerCase()
	if (value.length === 0) return { kind: "absent" }
	if (SELECTION_FALSY_TOKENS.has(value)) {
		return { kind: "explicit_opt_out", detail: "the operator explicitly opted out of a local qualification check" }
	}
	const declared = value.split(",").map((token) => token.trim())
	if (declared.some((token) => token.length === 0)) {
		return {
			kind: "malformed",
			detail: `the capability selection "${value}" carries an empty member, so the trusted set cannot be conserved`,
		}
	}
	const seen = new Set<TWLLocalQualificationCatalogCheckId>()
	for (const token of declared) {
		if (!TWL_LOCAL_QUALIFICATION_CATALOG_IDS.includes(token as TWLLocalQualificationCatalogCheckId)) {
			return {
				kind: "malformed",
				detail: `the capability selection names "${token}", which is not a host catalog identity, so the trusted set cannot be authorized`,
			}
		}
		const id = token as TWLLocalQualificationCatalogCheckId
		if (seen.has(id)) {
			return {
				kind: "malformed",
				detail: `the capability selection names "${id}" more than once, so the trusted set is ambiguous`,
			}
		}
		seen.add(id)
	}
	// CANONICAL ORDER: the selection is a SET, so two orderings of the same
	// identities must resolve to the same committed authorization set.
	const checkIds = TWL_LOCAL_QUALIFICATION_CATALOG_IDS.filter((id) => seen.has(id))
	return { kind: "selected", checkIds }
}

/**
 * ACT-CLINEMM-DOGFOOD-ENGINEERING-CARRIER-ACTIVATION-01 (DECA-01, W1/W2) — THE
 * HOST-OWNED QUALIFIED DOGFOOD ENGINEERING SCOPE.
 *
 * WHY THIS EXISTS. The ledger CARRIER is the only carrier a task qualification
 * requirement can live in (EQI-03), so the carrier is what makes a task an
 * eligible engineering task. Before DECA-01 the carrier could be established in
 * exactly two ways: an explicit `CLINEMM_TASK_WORK_LEDGER` switch, or a
 * MODEL-SPECIFIC default (`MODEL_EXECUTION_DEFAULTS`, which today covers only
 * the MiniMax M3.1 Flash routings). An ordinary dogfood launch therefore
 * depended on which model the operator happened to be running — an incidental
 * identity deciding whether the qualified control plane exists at all.
 *
 * WHAT DECIDES THE SCOPE. Host data only, and NOTHING about the model:
 *
 *   1. the launcher-owned runtime profile must be `dogfood` (`stable` keeps the
 *      incumbent behaviour exactly — `stable_profile`), and
 *   2. the ACTUAL workspace must carry the host-owned engineering artifacts the
 *      closed check catalog declares (`repository_not_applicable` otherwise).
 *
 * WHY THE WORKSPACE AND NOT AN INTENT CLASSIFIER. The ACT forbids inventing an
 * LLM-based intent classifier, and ClineMM is routinely used against
 * repositories other than itself. The applicability signal is the SAME closed,
 * host-owned catalog the qualification check itself uses — its own artifact
 * (`factory/scripts/repository-hygiene.test.ts`) and the ledger host module that
 * defines it. No `Makefile`, `package.json`, `test` directory or other generic
 * layout signal authorizes anything here, so an unrelated repository is outside
 * the scope and receives no ClineMM-specific control plane, check or requirement.
 *
 * WHAT IT DOES NOT GRANT. It returns a SCOPE decision, never an authority: it
 * does not authorize semantic attestation, it does not create a qualification
 * requirement, it selects no check, it grants no sandbox permission and it makes
 * no resource grant. Those remain their own independent channels.
 */
export type TWLDogfoodEngineeringScopeSource =
	/** Dogfood profile AND the actual workspace carries the host-owned artifacts. */
	| "dogfood_applicable_workspace"
	/** The stable profile never establishes the carrier automatically. */
	| "stable_profile"
	/** Dogfood profile, but this workspace carries no host-owned engineering artifact. */
	| "repository_not_applicable"

/** One resolved scope decision, with its provenance. */
export interface TWLDogfoodEngineeringScopeDecision {
	readonly eligible: boolean
	readonly source: TWLDogfoodEngineeringScopeSource
}

/** The trusted host inputs for the scope decision. */
export interface TWLDogfoodEngineeringScopeInput {
	/** The ACTUAL workspace roots of this activation. */
	readonly workspaceRoots?: readonly string[] | undefined
	/** The active feature profile; resolved from the runtime-profile authority when omitted. */
	readonly profile?: FeatureProfile | undefined
	/** The environment to read; `process.env` when omitted. */
	readonly env?: NodeJS.ProcessEnv | undefined
}

/**
 * Resolve the qualified dogfood engineering scope for one activation.
 *
 * Pure apart from two read-only filesystem probes and the read-only profile
 * read. It NEVER reads a provider id, a model id or a model default, which is
 * what makes the resulting carrier model-independent.
 */
export function resolveDogfoodEngineeringScope(input: TWLDogfoodEngineeringScopeInput = {}): TWLDogfoodEngineeringScopeDecision {
	const env = input.env ?? process.env
	const profile = input.profile ?? toFeatureProfile(resolveClineMmRuntimeProfile(env))
	if (profile !== "dogfood") return { eligible: false, source: "stable_profile" }
	if (findApplicableLocalQualificationCheck(input.workspaceRoots) === undefined) {
		return { eligible: false, source: "repository_not_applicable" }
	}
	return { eligible: true, source: "dogfood_applicable_workspace" }
}

/**
 * ACT-CLINEMM-DEV-02C-03 (F115, W2.2) — THE LIVE IDENTITY OF ONE DECLARED POLICY
 * INPUT, read by the HOST at the declaration boundary.
 *
 * The catalog declares WHICH files define what this check evaluates. This reads
 * their bytes NOW, from the working copy the host already admitted, with lexical
 * containment, so the definition digest binds the authorized policy instead of
 * whatever the workspace happens to contain at verification time.
 *
 * `null` is a refusal, never an empty identity: an expectation the host cannot
 * read (absent, unreadable, absolute, or outside the working copy) is not an
 * authorization.
 */
function authorizedFileIdentity(workspaceRoot: string, relativePath: string): TWLAuthorizedOracleIdentity | null {
	const normalized = relativePath.replace(/\\/g, "/")
	if (normalized.length === 0 || path.isAbsolute(normalized)) return null
	const root = path.resolve(workspaceRoot)
	const candidate = path.resolve(root, normalized)
	const relative = path.relative(root, candidate)
	if (relative.startsWith("..") || path.isAbsolute(relative)) return null
	try {
		// THE PRODUCER'S OWN IDENTITY FORMAT: `digestWorkspaceFile` emits BARE HEX,
		// so a prefixed digest would never match and every execution would be
		// refused as `oracle_not_authorized`.
		return { relativePath: normalized, digest: createHash("sha256").update(readFileSync(candidate)).digest("hex") }
	} catch {
		return null
	}
}

/** The workspace root that actually carries this entry, if any. */
function applicableRootFor(
	workspaceRoots: readonly string[] | undefined,
	entry: TWLLocalQualificationCatalogEntry,
): string | undefined {
	for (const root of workspaceRoots ?? []) {
		if (repositoryCarriesEntry(root, entry)) return root
	}
	return undefined
}

/**
 * Declare the host-authorised check contract for one applicable entry.
 *
 * ACT-CLINEMM-DEV-02C-03 (F115, W2.2) — THE TASK-LEVEL PATH CARRIES THE SAME
 * AUTHORIZED POLICY AS THE INDIVIDUAL OBLIGATION PATH.
 *
 * Before this correction the declaration bound only the check's SHAPE
 * (executable, argv, cwd, deadline, success criterion, subject paths). The
 * catalog's own `oracleRelativePath` and `verificationPolicyFiles` — the inputs
 * that decide what the invocation MEANS and what it EVALUATES — were dropped on
 * this path, so the definition digest did not cover them and the producer's live
 * re-hash loop had nothing to compare. Measured: a committed compiler-policy
 * narrowing settled the TASK-LEVEL qualification as a genuine `pass` under a
 * definition digest identical to the authorized one.
 *
 * `workspaceRoot` is supplied by the caller from the root that actually carries
 * the entry. When it is absent (the legacy explicit-only caller, which has no
 * roots and is not on the production attach path) the incumbent single-file
 * behaviour is conserved EXACTLY — no oracle and no closure is declared, so
 * every incumbent digest is unchanged.
 */
function declareContract(
	entry: TWLLocalQualificationCatalogEntry,
	workspaceRoot?: string,
): TWLLocalQualificationContractSetting | undefined {
	const executable = resolveBunExecutable()
	// NO BUN RUNTIME IS NOT A SUBSTITUTION OPPORTUNITY: the selected check cannot
	// be declared, so no contract exists and the qualification stays unproven.
	if (executable === null) return undefined

	let authorizedOracle: TWLAuthorizedOracleIdentity | undefined
	let authorizedPolicyFiles: readonly TWLAuthorizedOracleIdentity[] | undefined
	if (workspaceRoot !== undefined) {
		const oracle = authorizedFileIdentity(workspaceRoot, entry.oracleRelativePath)
		// An unreadable expectation is NOT an authorization, and declaring a
		// narrower policy would be a weaker proposition carrying this one's name.
		if (oracle === null) return undefined
		authorizedOracle = oracle
		const closure: TWLAuthorizedOracleIdentity[] = []
		for (const declared of entry.verificationPolicyFiles) {
			const identity = authorizedFileIdentity(workspaceRoot, declared)
			if (identity === null) return undefined
			closure.push(identity)
		}
		authorizedPolicyFiles = closure
	}

	return {
		check: declareAuthorizedLocalCheck({
			checkId: entry.checkId,
			executable,
			argv: [...entry.argv],
			cwdRelative: entry.cwdRelative,
			executionDeadlineMs: entry.executionDeadlineMs,
			successCriterion: entry.successCriterion,
			relevantPaths: [...entry.relevantPaths],
			...(authorizedOracle === undefined ? {} : { authorizedOracle }),
			...(authorizedPolicyFiles === undefined ? {} : { authorizedPolicyFiles }),
		}),
		requiredAssurance: entry.requiredAssurance,
	}
}

/**
 * Resolve the HOST-AUTHORIZED local qualification contract the operator
 * selected, or `undefined` when nothing was selected or nothing can be declared.
 *
 * PRESERVED for the incumbent explicit-only caller: it reads the OPERATOR's
 * selection alone and applies NO profile default. LQRA-01-C1/A1's default
 * activation is composed by `resolveLocalQualificationActivation`, which is the
 * production attach path's single decision.
 */
export function resolveAuthorizedLocalQualificationContract(
	env: NodeJS.ProcessEnv = process.env,
): TWLLocalQualificationContractSetting | undefined {
	if (resolveLocalQualificationSelection(env).selection === "none") return undefined
	const entry = TWL_LOCAL_QUALIFICATION_CATALOG.find(
		(candidate) => candidate.checkId === TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR,
	)
	return entry === undefined ? undefined : declareContract(entry)
}

/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01-C1 (LQRA-01-C1,
 * AMENDMENT A1) — WHERE THE ACTIVATION DECISION CAME FROM.
 *
 * The union is CLOSED and every member names a DIFFERENT reason, so an
 * observation of "not required" can never hide WHY.
 */
export type TWLLocalQualificationActivationSource =
	/** The operator explicitly disabled the qualification requirement. */
	| "explicit_operator_disable"
	/** The operator explicitly opted OUT of a local selection. */
	| "explicit_operator_opt_out"
	/** The operator explicitly selected the catalog check for this session. */
	| "explicit_operator_selection"
	/** The dogfood profile's default for an eligible ClineMM engineering task. */
	| "dogfood_profile_default"
	/** The stable profile's default: never automatic. */
	| "stable_profile_default"
	/** The dogfood profile applied, but the workspace has no applicable check. */
	| "repository_not_applicable"
	/** The dogfood profile applied, but this is not an eligible engineering task. */
	| "task_not_eligible"
	/** The dogfood default could not declare the check, so it imposed nothing. */
	| "check_not_declarable"

/** The composed activation decision: the REQUIREMENT and the CHECK travel together. */
export interface TWLLocalQualificationActivation {
	/** The task-level requirement to COMMIT at the identity boundary. */
	readonly requirement: TWLQualificationRequirement
	/** The authorized local check contract, when one could be declared. */
	readonly contract?: TWLLocalQualificationContractSetting
	/** Why this decision was taken. */
	readonly source: TWLLocalQualificationActivationSource
	/** A human-readable disclosure of the decision. */
	readonly detail: string
}

/** The trusted host inputs for composing the activation. */
export interface TWLLocalQualificationActivationInput {
	/** The ACTUAL workspace roots of this activation. */
	readonly workspaceRoots?: readonly string[] | undefined
	/**
	 * Whether the HOST established that THIS task is an eligible engineering
	 * task — i.e. the task work ledger is the committed carrier of its
	 * engineering state, the only carrier a qualification requirement can live
	 * in (EQI-03). A conversational task has no such carrier, so its incumbent
	 * behaviour is preserved exactly.
	 */
	readonly engineeringTaskEligible: boolean
	/** The active feature profile; resolved from the runtime-profile authority when omitted. */
	readonly profile?: FeatureProfile | undefined
	/** The environment to read; `process.env` when omitted. */
	readonly env?: NodeJS.ProcessEnv | undefined
}

/** The requirement the OPERATOR's own mandate establishes, with no default applied. */
function operatorRequirement(env: NodeJS.ProcessEnv): TWLQualificationRequirement {
	return readExecutableQualificationEnvironmentOverride(env) === true
		? TWL_QUALIFICATION_EXECUTABLE_REQUIRED
		: TWL_QUALIFICATION_NONE
}

/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01-C1 (LQRA-01-C1,
 * AMENDMENT A1) — COMPOSE THE REQUIREMENT **AND** THE CHECK.
 *
 * QAS-01 deliberately separates CAPABILITY, SELECTION and the MANDATORY
 * REQUIREMENT, so enabling only the check selector would be insufficient: the
 * host must also COMMIT the requirement. This is the ONE production composition
 * that does both, from the incumbent policy switches and the incumbent dogfood
 * feature profile — never from a new configuration framework.
 *
 * PRECEDENCE (frozen; every explicit operator act wins over a profile default):
 *
 *   1. `CLINEMM_TWL_EXECUTABLE_QUALIFICATION=0` — an explicit DISABLE of the
 *      requirement. Nothing is composed, in any profile.
 *   2. An explicit local selection override:
 *        - the catalog identity -> that check, when the ACTUAL workspace carries
 *          it. The REQUIREMENT stays the operator's own mandate (LQRA-01/W4
 *          established that and it is conserved); only the check is bound.
 *        - anything else (`none`) -> an explicit OPT-OUT: no automatic
 *          requirement and no automatic check.
 *   3. No explicit selection -> the PROFILE default:
 *        - stable -> never automatic (STABLE_DEFAULT_CHANGED=NO);
 *        - dogfood + eligible engineering task + applicable workspace ->
 *          REQUIREMENT **AND** check, automatically;
 *        - dogfood + non-applicable workspace -> no check and NO automatic
 *          requirement (a ClineMM-specific check is never run against an
 *          arbitrary repository);
 *        - dogfood + non-engineering task -> incumbent behaviour preserved.
 *
 * FAIL CLOSED IS AN EXPLICIT-MANDATE PROPERTY, NOT A DEFAULT PROPERTY. An
 * EXPLICIT requirement with no applicable check is never silently downgraded:
 * the requirement stays in force and the absence of a contract leaves completion
 * unqualified (the incumbent truthful outcome). An AUTOMATIC default that could
 * not declare its check imposes NO requirement, because a default must never
 * make ordinary completion impossible — and that is DISCLOSED here as
 * `check_not_declarable` rather than reported as a satisfied requirement.
 *
 * This function NEVER produces a qualification: it composes the requirement and
 * the authorized check. Execution, the receipt and the completion decision stay
 * with the incumbent producer and completion gate.
 */
export function resolveLocalQualificationActivation(
	input: TWLLocalQualificationActivationInput,
): TWLLocalQualificationActivation {
	const env = input.env ?? process.env
	const profile = input.profile ?? toFeatureProfile(resolveClineMmRuntimeProfile(env))

	// 1. An explicit operator DISABLE of the requirement wins over every default.
	if (readExecutableQualificationEnvironmentOverride(env) === false) {
		return {
			requirement: TWL_QUALIFICATION_NONE,
			source: "explicit_operator_disable",
			detail: "the operator explicitly disabled the executable-qualification requirement",
		}
	}

	// 2. An explicit local selection / opt-out is an operator act and is respected.
	const explicitSelection = readLocalQualificationSelectionOverride(env)
	// ACT-CLINEMM-DEV-02C-03 (W4.3) — A LAWFUL CAPABILITY **SET** IS NOT AN OPTOUT.
	//
	// The PLURAL executable-obligation composition reads the operator's selection
	// through the classified set reader, which accepts a comma-separated catalog
	// set. This singular decision read only the SINGULAR override, which returns
	// `none` for anything that is not the one legacy identity — so a lawful
	// `repository-hygiene,extension-typecheck` selection was reported as an
	// explicit OPT-OUT. Measured: the session committed TWO mandatory executable
	// obligations, committed the task-level REQUIREMENT, and declared NO
	// task-level contract at all, so task qualification could never be satisfied
	// and the incumbent completion gate could only hold.
	//
	// The set branch binds ONE task-level check — the FIRST selected entry the
	// ACTUAL workspace carries, in CLOSED CATALOG ORDER — through the same
	// `declareContract` boundary and the same incumbent consumer. It adds no
	// second producer and no second policy representation, and it authorizes
	// nothing: execution, the receipt and the completion decision stay with the
	// incumbent producer and the kernel.
	if (explicitSelection !== TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR) {
		const capabilitySelection = readLocalQualificationCapabilitySelection(env)
		if (capabilitySelection.kind === "selected") {
			const selectedEntry = TWL_LOCAL_QUALIFICATION_CATALOG.find(
				(entry) =>
					capabilitySelection.checkIds.includes(entry.checkId) &&
					applicableRootFor(input.workspaceRoots, entry) !== undefined,
			)
			const selectedRoot = selectedEntry === undefined ? undefined : applicableRootFor(input.workspaceRoots, selectedEntry)
			const selectedContract =
				selectedEntry === undefined || selectedRoot === undefined
					? undefined
					: declareContract(selectedEntry, selectedRoot)
			return {
				requirement: operatorRequirement(env),
				...(selectedContract === undefined ? {} : { contract: selectedContract }),
				source: "explicit_operator_selection",
				detail:
					selectedContract === undefined
						? "the operator selected a capability set whose checks this workspace cannot declare; the requirement stays the operator's own mandate and completion stays unqualified"
						: "the operator explicitly selected a host-authorized capability set; the task-level contract binds the first selected check this workspace actually carries",
			}
		}
	}
	if (explicitSelection === "none") {
		return {
			requirement: TWL_QUALIFICATION_NONE,
			source: "explicit_operator_opt_out",
			detail: "the operator explicitly opted out of a local qualification check",
		}
	}
	if (explicitSelection === TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR) {
		const selectedEntry = findApplicableLocalQualificationCheck(input.workspaceRoots)
		const selectedContract =
			selectedEntry === undefined
				? undefined
				: declareContract(selectedEntry, applicableRootFor(input.workspaceRoots, selectedEntry))
		return {
			requirement: operatorRequirement(env),
			...(selectedContract === undefined ? {} : { contract: selectedContract }),
			source: "explicit_operator_selection",
			detail:
				selectedContract === undefined
					? "the operator selected a host check this workspace cannot declare; the requirement stays the operator's own mandate and completion stays unqualified"
					: "the operator explicitly selected the host-authorized local check for this workspace",
		}
	}

	// 3. No explicit selection: the PROFILE default decides.
	if (profile !== "dogfood") {
		return {
			requirement: operatorRequirement(env),
			source: "stable_profile_default",
			detail: "the stable profile never activates local qualification automatically",
		}
	}
	if (!input.engineeringTaskEligible) {
		return {
			requirement: operatorRequirement(env),
			source: "task_not_eligible",
			detail: "this activation is not an eligible engineering task, so the dogfood default preserves incumbent behaviour",
		}
	}
	const defaultEntry = findApplicableLocalQualificationCheck(input.workspaceRoots)
	if (defaultEntry === undefined) {
		return {
			requirement: operatorRequirement(env),
			source: "repository_not_applicable",
			detail: "the workspace carries no host-authorized applicable check, so no ClineMM-specific check is imposed",
		}
	}
	const defaultContract = declareContract(defaultEntry, applicableRootFor(input.workspaceRoots, defaultEntry))
	if (defaultContract === undefined) {
		return {
			requirement: operatorRequirement(env),
			source: "check_not_declarable",
			detail: "the host could not declare the applicable check, so the dogfood default imposed no requirement",
		}
	}
	return {
		requirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		contract: defaultContract,
		source: "dogfood_profile_default",
		detail: "the dogfood profile commits mandatory local qualification and binds the host-authorized check for this eligible ClineMM engineering task",
	}
}
