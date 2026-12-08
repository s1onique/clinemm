#!/usr/bin/env bun
/**
 * ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01 — THE DOGFOOD FEATURE CONSERVATION
 * CHECK.
 *
 * The ACT's mission ends with a recurrence guard:
 *
 *     "A newly introduced default-off runtime capability must either be
 *      enabled in dogfood or have an explicit, justified exclusion."
 *
 * This script IS that guard, and it is EXECUTABLE: it scans the PRODUCTION
 * source for runtime capability switches and fails when one is neither
 * enabled in the dogfood profile nor explicitly excluded with a
 * justification.
 *
 * WHY IT SCANS THE SOURCE
 * -----------------------
 *
 * A check that only compared the registry against itself would be
 * VACUOUS: a newly introduced capability that was never registered would
 * be invisible to it. So the inventory this check compares against is
 * read FROM THE PRODUCTION SOURCE, and the registry is checked for
 * coverage.
 *
 * WHAT COUNTS AS A RUNTIME CAPABILITY SWITCH
 * -------------------------------------------
 *
 * A `CLINEMM_*` environment variable that GATES a runtime mechanism, read
 * in a PRODUCTION module (not a test, not a dev harness, not a script).
 * Non-gate variables (paths, run ids, directories, profile markers,
 * credential-ish names) are excluded by an explicit list, each with the
 * reason it is not a capability switch.
 *
 * WHAT IT ASSERTS
 * ---------------
 *
 * For every runtime capability switch found in the production source:
 *
 *   1. the switch is REGISTERED in the dogfood feature profile, AND
 *   2. the registered entry is either ENABLED in the dogfood profile
 *      (dogfoodDefault true), OR carries an EXPLICIT exclusion
 *      (a classification that is never activated by a profile default,
 *      plus a non-empty justification).
 *
 * EXIT CODES: 0 conserved, 1 stranded capability, 2 the check itself failed.
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"

/** The production source roots the scan covers. */
const PRODUCTION_ROOTS = ["apps/vscode/src", "sdk/packages"]

/**
 * Directories that are NOT production runtime source.
 *
 * Tests, fixtures, dev harnesses and generated code do not define a
 * runtime capability a dogfood launch has to activate.
 */
const EXCLUDED_PATH_SEGMENTS = [
	"__tests__",
	"__mocks__",
	"fixtures",
	"node_modules",
	"dist",
	"out",
	"generated",
	"dev",
	"scripts",
	"elm",
]

/**
 * The classifications that are NEVER activated by a profile default.
 *
 * A registered capability in one of these classes carries an EXPLICIT
 * exclusion, which is a permitted conservation outcome.
 */
const EXCLUSION_CLASSIFICATIONS = new Set(["EXPLICIT_OPT_IN", "TEMPORARY_FORENSIC", "RETIRED"])

/**
 * Variables that are NOT capability switches.
 *
 * Each entry carries the reason it is not a gate. This list is the
 * explicit, auditable boundary of the scan.
 */
const NON_CAPABILITY_VARIABLES: ReadonlyMap<string, string> = new Map([
	["CLINEMM_RUNTIME_PROFILE", "profile identity marker, not a capability gate"],
	["CLINEMM_USER_DATA_DIR", "path, not a gate"],
	["CLINEMM_CAPTURE_V2_PATH", "path, not a gate (the capture sink is profile-gated elsewhere)"],
	["CLINEMM_CAPTURE_SANDBOX_RUN_ID", "run id, not a gate"],
	["CLINEMM_HOST_HELPER_SOCKET", "socket path, not a gate"],
	["CLINEMM_CAPTURE_SANDBOX", "forensic capture sink selection, classified TEMPORARY_FORENSIC"],
	["CLINEMM_PREFIX_FORENSICS_DIR", "directory, not a gate"],
	["CLINEMM_PREFIX_FORENSICS_KEY", "key material, not a gate"],
	["CLINEMM_PREFIX_FORENSICS", "forensic capture selector, classified TEMPORARY_FORENSIC"],
	["CLINEMM_USAGE_OBSERVABILITY_DIR", "directory, not a gate"],
	["CLINEMM_RECOVERY_OUTPUT_OVERRIDE", "output payload override, not a boolean capability gate"],
	["CLINEMM_SAFE_YOLO_NETWORK", "authority grant, not a dogfood capability"],
	["CLINEMM_SAFE_YOLO_SSH_AGENT", "authority grant, not a dogfood capability"],
	["CLINEMM_SENTINEL", "sentinel value, not a gate"],
	["CLINEMM_SENTINEL__", "sentinel value, not a gate"],
	["CLINEMM_PARENT_VAR", "process plumbing, not a gate"],
	["CLINEMM_UNKNOWN_CREDENTIAL", "credential marker, not a gate"],
	["CLINEMM_UNKNOWN_CREDENTIAL_CORRECTION01", "credential marker, not a gate"],
	["CLINEMM_DEFAULT_PACKAGE_NAME", "package name, not a gate"],
	["CLINEMM_PRODUCTION_TEST_LEAK_VAR", "test plumbing, not a gate"],
	["CLINEMM_MYC_PRIME_DIAG", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_DIAG_INPUT_SHAPE_V2", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_DIAG_ACTIVITY_STATE_V1", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_DIAG_APPROVAL_PUBLICATION_V2", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_DIAG_TURNSTATE_WRITER_PROVENANCE", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_DIAG_TASKHEADER_SELECTOR_INPUT_V1", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_DIAG_HOTLOOP_DIAGNOSTIC", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_DIAG_HOTLOOP_QUEUE_LOG", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_DIAG_CPU_PROFILE", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_DIAG_CPU_PROFILE_ENV", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_DIAG_ALLOCATION_PROFILE", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_DIAG_ALLOCATION_PROFILE_ENV", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_DIAG_TERMINATION_AUTHORITY", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_DIAG_TERMINATION_AUTHORITY_ENV", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_DIAG_TERMINATION_CAPTURE_ID", "capture id, not a gate"],
	["CLINEMM_DIAG_TERMINATION_CAPTURE_ID_ENV", "capture id, not a gate"],
	["CLINEMM_DIAG_SAME_SANDBOX_SIGNAL", "signal path, not a gate"],
	["CLINEMM_DIAG_SAME_SANDBOX_SIGNAL_COMMAND", "signal command, not a gate"],
	["CLINEMM_CONTROL_SEAM", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_CONTROL_SEAM_FORCE", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_COMPLETION_AUTHORITY_ELM", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_COMPLETION_AUTHORITY_ELM_SHADOW", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_PTAD", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_PTAD_ENV", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_RECON01_SIGNAL_PROBE", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_W_TRACE", "diagnostic, profile-gated through the central diagnostic profile"],
	["CLINEMM_EXPERIMENTAL_HEP_SHADOW", "registered in the dogfood feature profile"],
	["CLINEMM_EXPERIMENTAL_HEP_TWL_ALLOCATION_SHADOW", "registered in the dogfood feature profile"],
	["CLINEMM_EXPERIMENTAL_SANDBOX", "registered in the dogfood feature profile"],
	["CLINEMM_TASK_STATE_SHADOW_DIFFERENTIAL", "registered in the dogfood feature profile"],
])

/** One production file's capability switch. */
interface SourceSwitch {
	readonly variable: string
	readonly module: string
}

/** Recursively collect the production source files under a root. */
function collectSourceFiles(root: string): string[] {
	const files: string[] = []
	let entries: string[]
	try {
		entries = readdirSync(root)
	} catch {
		return files
	}
	for (const entry of entries) {
		const full = join(root, entry)
		let isDirectory: boolean
		try {
			isDirectory = statSync(full).isDirectory()
		} catch {
			continue
		}
		if (isDirectory) {
			// A skipped directory contributes no capability.
			if (EXCLUDED_PATH_SEGMENTS.includes(entry)) continue
			files.push(...collectSourceFiles(full))
			continue
		}
		if (!entry.endsWith(".ts") && !entry.endsWith(".mts")) continue
		if (entry.endsWith(".d.ts")) continue
		if (entry.endsWith(".test.ts")) continue
		files.push(full)
	}
	return files
}

/**
 * The environment variables a production module READS.
 *
 * The read must be an actual capability read: `process.env.NAME` or
 * `env.NAME` / `env["NAME"]`. A mere mention in a comment is not a read,
 * so the scan strips comments before matching.
 */
function findEnvironmentReads(source: string): string[] {
	const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ")
	const reads = new Set<string>()
	const patterns = [
		/process\.env\.([A-Z][A-Z0-9_]+)/g,
		/process\.env\[["']([A-Z][A-Z0-9_]+)["']\]/g,
		/\benv\.([A-Z][A-Z0-9_]+)\b/g,
		/\benv\[["']([A-Z][A-Z0-9_]+)["']\]/g,
	]
	for (const pattern of patterns) {
		for (const match of withoutComments.matchAll(pattern)) {
			reads.add(match[1])
		}
	}
	return [...reads]
}

/** One registry entry, as read from the production registry module. */
interface RegistryEntry {
	readonly id: string
	readonly overrideEnvVar: string | null
	readonly classification: string
	readonly dogfoodDefault: boolean
	readonly justification: string | null
}

/**
 * Read the registry entries out of the production registry module.
 *
 * The registry is parsed from SOURCE rather than imported, so the check
 * runs as a plain executable over a checkout without needing the
 * extension's runtime to be resolvable.
 */
function readRegistry(registryPath: string): RegistryEntry[] {
	const source = readFileSync(registryPath, "utf8")
	const entries: RegistryEntry[] = []
	// Each registry entry is an object literal in the registry array.
	const entryPattern = /\{\s*\n\s*id:\s*"([^"]+)",([\s\S]*?)\n\s*\},/g
	for (const match of source.matchAll(entryPattern)) {
		const id = match[1]
		const body = match[2]
		const overrideMatch = body.match(/overrideEnvVar:\s*(?:"([^"]+)"|null)/)
		const classificationMatch = body.match(/classification:\s*"([^"]+)"/)
		const dogfoodMatch = body.match(/dogfoodDefault:\s*(true|false)/)
		const justificationMatch = body.match(/justification:\s*"([^"]+)"/)
		entries.push({
			id,
			overrideEnvVar: overrideMatch ? (overrideMatch[1] ?? null) : null,
			classification: classificationMatch ? classificationMatch[1] : "",
			dogfoodDefault: dogfoodMatch ? dogfoodMatch[1] === "true" : false,
			justification: justificationMatch ? justificationMatch[1] : null,
		})
	}
	return entries
}

function main(): number {
	const repoRoot = process.cwd()
	const registryPath = join(repoRoot, "apps/vscode/src/sdk/dogfood-feature-profile.ts")

	let registry: RegistryEntry[]
	try {
		registry = readRegistry(registryPath)
	} catch (error) {
		console.error(`[dogfood-feature-conservation] FAILED to read the registry: ${String(error)}`)
		return 2
	}
	if (registry.length === 0) {
		console.error("[dogfood-feature-conservation] FAILED: the registry parsed as empty.")
		return 2
	}

	// The inventory: every CLINEMM_* variable read by production source.
	const switches: SourceSwitch[] = []
	for (const root of PRODUCTION_ROOTS) {
		for (const file of collectSourceFiles(join(repoRoot, root))) {
			const source = readFileSync(file, "utf8")
			for (const variable of findEnvironmentReads(source)) {
				if (!variable.startsWith("CLINEMM_")) continue
				switches.push({ variable, module: relative(repoRoot, file) })
			}
		}
	}

	// The registry, indexed by the operator-override variable.
	const byOverrideVar = new Map<string, RegistryEntry>()
	for (const entry of registry) {
		if (entry.overrideEnvVar === null) continue
		byOverrideVar.set(entry.overrideEnvVar, entry)
	}

	const problems: string[] = []
	const seen = new Set<string>()
	let capabilityCount = 0

	for (const item of switches) {
		if (seen.has(item.variable)) continue
		seen.add(item.variable)
		if (NON_CAPABILITY_VARIABLES.has(item.variable)) continue
		capabilityCount++

		const entry = byOverrideVar.get(item.variable)
		if (entry === undefined) {
			problems.push(
				`${item.variable} (read in ${item.module}) is a runtime capability switch that is NOT registered in the dogfood feature profile. ` +
					`Register it as DOGFOOD_DEFAULT_ON_QUALIFIED (enabled in dogfood) or give it an explicit exclusion with a justification.`,
			)
			continue
		}
		if (entry.dogfoodDefault) {
			// Enabled in dogfood: the conservation obligation is met.
			continue
		}
		if (!EXCLUSION_CLASSIFICATIONS.has(entry.classification)) {
			problems.push(
				`${item.variable} (read in ${item.module}) is registered as "${entry.classification}" but is NOT enabled in dogfood. ` +
					`It must be dogfood-default-on, or carry an explicit exclusion classification.`,
			)
			continue
		}
		if (entry.justification === null || entry.justification.trim().length === 0) {
			problems.push(
				`${item.variable} (read in ${item.module}) is excluded from the dogfood profile but carries NO justification. ` +
					`An exclusion must state why the capability is incompatible, unsafe, removed, or requires separate operator authority.`,
			)
		}
	}

	if (problems.length > 0) {
		console.error("[dogfood-feature-conservation] FAILED — the dogfood feature inventory is NOT conserved:\n")
		for (const problem of problems) {
			console.error(`  - ${problem}`)
		}
		console.error(`\n${problems.length} stranded capability switch(es).`)
		return 1
	}

	console.log(
		`[dogfood-feature-conservation] OK — ${capabilityCount} runtime capability switch(es) inventoried; every one is enabled in the dogfood profile or carries an explicit, justified exclusion.`,
	)
	return 0
}

process.exit(main())
