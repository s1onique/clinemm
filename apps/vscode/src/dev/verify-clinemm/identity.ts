/**
 * ACT-CLINEMM-APPLICATION-VERIFICATION-01-CORRECTION-01 (W1) — INDEPENDENT IDENTITY.
 *
 * This module answers one question: "what SHOULD this run be?" — using only the RUN REQUEST
 * and the AUTHORITATIVE REPOSITORY/BUILD STATE. It never reads an evidence record.
 *
 * That separation is the whole point. The predecessor derived its expectations from the very
 * record it judged, so a substituted record was indistinguishable from a valid one (R5).
 *
 * SOURCE IDENTITY vs BUILD IDENTITY
 * ---------------------------------
 *   - SOURCE identity: the git commit the run was planned against and the commit it executed.
 *   - BUILD identity: the extension version, the digest of the COMPILED Elm kernel the TWL
 *     seam actually loads, and the digest of the SDK build the run actually executes.
 *
 * They are distinct claims and are verified separately.
 */

import { execFileSync, spawnSync } from "node:child_process"
import { createHash, randomUUID } from "node:crypto"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { resolveTaskWorkLedgerKernelPath } from "@/sdk/task-work-ledger/kernel-path"
import { sha256OfFile, type PilotExpectations } from "./evidence"

/** The repository root, derived from this module's own location. */
export const REPO_ROOT = new URL("../../../../../", import.meta.url).pathname

/**
 * The SDK packages whose BUILT artifacts the pilot executes. The digest covers the built
 * entry points, so it changes when the executed code changes.
 */
const SDK_BUILD_ENTRIES = [
	"sdk/packages/shared/dist/index.js",
	"sdk/packages/agents/dist/index.js",
	"sdk/packages/core/dist/index.js",
] as const

/** The git commit of the repository. */
export function repositoryHead(repoRoot: string = REPO_ROOT): string {
	try {
		return execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim()
	} catch {
		return "UNKNOWN"
	}
}

/** The extension version declared by the extension package. */
export function extensionVersion(repoRoot: string = REPO_ROOT): string {
	try {
		const raw = readFileSync(join(repoRoot, "apps/vscode/package.json"), "utf8")
		const version = (JSON.parse(raw) as { version?: string }).version
		return typeof version === "string" && version.length > 0 ? version : "UNKNOWN"
	} catch {
		return "UNKNOWN"
	}
}

/**
 * The digest of the COMPILED Elm TWL kernel the seam actually loads.
 *
 * It is read through the PRODUCTION resolver (`resolveTaskWorkLedgerKernelPath`), so the
 * digest is bound to the kernel the run really executed — not to a path the driver invented.
 */
export function twlKernelDigest(): string | null {
	const kernelPath = resolveTaskWorkLedgerKernelPath()
	return existsSync(kernelPath) ? sha256OfFile(kernelPath) : null
}

/**
 * The digest of the SDK build the run actually executes.
 *
 * A REQUIRED build entry that is ABSENT makes the whole build identity UNAVAILABLE: the
 * digest of a partially-present build is not an authoritative identity of anything, so this
 * returns `null` instead of a hash over `ABSENT` placeholders (A3).
 */
export function sdkBuildDigest(repoRoot: string = REPO_ROOT): string | null {
	const hash = createHash("sha256")
	for (const entry of SDK_BUILD_ENTRIES) {
		const absolute = join(repoRoot, entry)
		const digest = existsSync(absolute) ? sha256OfFile(absolute) : null
		if (digest === null) return null
		hash.update(`${entry}:${digest}\n`)
	}
	return hash.digest("hex")
}

/** The SDK build entries whose presence the build identity depends on. */
export const REQUIRED_SDK_BUILD_ENTRIES = SDK_BUILD_ENTRIES

/** What the caller asked the run to be. */
export interface RunRequest {
	readonly runId: string
	/**
	 * The CALLER-ALLOCATED identity of THIS invocation (A1).
	 *
	 * The caller allocates it BEFORE the drive, so the expectations are established
	 * independently of anything the run captures.
	 */
	readonly invocationId: string
	/**
	 * The CALLER-ALLOCATED evidence namespace for THIS invocation (A1/A2).
	 *
	 * Every evidence path the verifier accepts must resolve inside it.
	 */
	readonly evidenceNamespace: string
	readonly sessionId: string
	readonly taskId: string
	/** The caller's declared evidence destination. */
	readonly evidenceRoot: string
	/** The commit the run is planned against (ENTRY_HEAD). */
	readonly entryHead: string
}

/**
 * Build the verifier's expectations from the RUN REQUEST and the AUTHORITATIVE identities.
 *
 * The expectations are the acceptance criteria. They are computed here, once, from sources
 * that are independent of any evidence record.
 */
export function buildExpectations(request: RunRequest, repoRoot: string = REPO_ROOT): PilotExpectations {
	const kernelDigest = twlKernelDigest()
	const sdkDigest = sdkBuildDigest(repoRoot)
	return {
		runId: request.runId,
		invocationId: request.invocationId,
		evidenceNamespace: request.evidenceNamespace,
		sessionId: request.sessionId,
		taskId: request.taskId,
		foreignSessionIds: [],
		evidenceRoot: request.evidenceRoot,
		subject: {
			entryHead: request.entryHead,
			sourceHead: repositoryHead(repoRoot),
			build: {
				extensionVersion: extensionVersion(repoRoot),
				twlKernelSha256: kernelDigest ?? "UNKNOWN",
				// A build whose required SDK entry is absent has NO authoritative digest (A3),
				// so the expectation is UNKNOWN rather than a plausible-looking hash.
				sdkBuildSha256: sdkDigest ?? "UNKNOWN",
			},
		},
		artifact: {
			requiredMarkers: ["PILOT-ENTRY", "PILOT-EXIT"],
		},
		twl: {
			itemId: PILOT_TWL_ITEM_ID,
			expectedVerdict: "verified",
			expectedItemState: "verified",
		},
		incident: {
			// The declared scenario of this pilot: the run never manufactures an incident, so
			// the export preparation is expected NOT to resolve one.
			expectedClassification: "missing",
		},
	}
}

/** The ledger item the pilot commits and verifies. */
export const PILOT_TWL_ITEM_ID = "pilot-artifact"

/**
 * Allocate the per-invocation identity and evidence namespace for ONE invocation.
 *
 * The CALLER owns both: they are established BEFORE the drive, so the verifier's
 * expectations never have to be derived from the record they judge (A1/A2).
 */
export function allocateInvocation(evidenceDir: string): { invocationId: string; evidenceNamespace: string } {
	const invocationId = randomUUID()
	const evidenceNamespace = mkdtempSync(join(resolve(evidenceDir), "inv-"))
	return { invocationId, evidenceNamespace }
}

/** The identity of ONE invocation, as the caller established it before the drive. */
export interface InvocationIdentity {
	readonly invocationId: string
	readonly evidenceNamespace: string
}

/**
 * The SDK build identity as the run actually observed it.
 *
 * `available` is false when a REQUIRED build entry is absent: in that case there is NO
 * authoritative build digest, and the caller must not be handed a plausible-looking hash
 * (A3).
 */
export interface SdkBuildIdentity {
	readonly available: boolean
	readonly digest: string | null
	readonly missingEntries: readonly string[]
}

/** The SDK build identity, distinguishing "absent" from "present with this digest". */
export function sdkBuildIdentity(repoRoot: string = REPO_ROOT): SdkBuildIdentity {
	const missing: string[] = []
	for (const entry of SDK_BUILD_ENTRIES) {
		if (!existsSync(join(repoRoot, entry))) missing.push(entry)
	}
	if (missing.length > 0) return { available: false, digest: null, missingEntries: missing }
	return { available: true, digest: sdkBuildDigest(repoRoot), missingEntries: [] }
}

/**
 * The build identity of a repository that has NO built SDK at all.
 *
 * The A3 witness uses a synthetic repository root whose required SDK entries are absent, so
 * the identity facility itself is exercised on a controlled fixture.
 */
export function sdkBuildIdentityOf(root: string): SdkBuildIdentity {
	const missing: string[] = []
	for (const entry of SDK_BUILD_ENTRIES) {
		if (!existsSync(join(root, entry))) missing.push(entry)
	}
	if (missing.length > 0) return { available: false, digest: null, missingEntries: missing }
	const hash = createHash("sha256")
	for (const entry of SDK_BUILD_ENTRIES) {
		hash.update(`${entry}:${sha256OfFile(join(root, entry))}\n`)
	}
	return { available: true, digest: hash.digest("hex"), missingEntries: [] }
}

/**
 * The qualification runner's contract (A4).
 *
 * The runner OWNS the gates it executes: it records every gate's exit status in a
 * diagnostic manifest, it removes the resources it created, and it returns a NONZERO exit
 * status when a mandatory gate fails. Success is never inferred from the last command's
 * exit status.
 */
export interface QualificationGate {
	readonly id: string
	readonly command: string
	readonly args: readonly string[]
	readonly cwd?: string
	/** A mandatory gate makes the whole qualification FAIL when it fails. */
	readonly mandatory: boolean
}

export interface QualificationGateResult {
	readonly id: string
	readonly mandatory: boolean
	readonly exitCode: number
	/** The tail of the gate's own output, so a failing gate is diagnosable. */
	readonly outputTail: string
}

export interface QualificationRunResult {
	/** The process exit status the runner must return: 0 only when every gate passed. */
	readonly exitCode: number
	/** The diagnostic manifest the runner retained, including every gate's exit status. */
	readonly manifestPath: string
	readonly gates: readonly QualificationGateResult[]
	/** Whether the runner's own owned resources were removed. */
	readonly ownedResourcesRemoved: boolean
}

/**
 * Execute the qualification gates and OBSERVE their outcomes (A4).
 *
 * THE CONTRACT
 * ------------
 *   - Every gate's exit status is recorded in the diagnostic manifest.
 *   - The manifest is RETAINED even when a gate fails.
 *   - The resources the runner created are removed.
 *   - The returned exit code is NONZERO when any MANDATORY gate failed. It is never
 *     inferred from the last command's exit status.
 *
 * A gate that cannot even be started is a failed gate, not a skipped one.
 */
export function runQualificationGates(
	gates: readonly QualificationGate[],
	options: { manifestPath: string; ownedResourcePaths?: readonly string[]; cwd?: string },
): QualificationRunResult {
	const results: QualificationGateResult[] = []
	for (const gate of gates) {
		let exitCode: number
		let output = ""
		try {
			const outcome = spawnSync(gate.command, [...gate.args], {
				cwd: gate.cwd ?? options.cwd,
				encoding: "utf8",
			})
			exitCode = typeof outcome.status === "number" ? outcome.status : 1
			if (outcome.error) exitCode = exitCode === 0 ? 1 : exitCode
			// The gate's OWN output is retained: a failing gate must be diagnosable from
			// the manifest alone, without re-running it.
			output = `${outcome.stdout ?? ""}${outcome.stderr ?? ""}`
		} catch (error) {
			exitCode = 1
			output = error instanceof Error ? error.message : String(error)
		}
		results.push({
			id: gate.id,
			mandatory: gate.mandatory,
			exitCode,
			outputTail: output.slice(-4000),
		})
	}

	const failedMandatory = results.some((gate) => gate.mandatory && gate.exitCode !== 0)
	const manifest = {
		gates: results,
		failedMandatory,
		exitCode: failedMandatory ? 1 : 0,
	}
	writeFileSync(options.manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8")

	// The runner's OWNED resources are removed; the manifest survives.
	let ownedResourcesRemoved = true
	for (const owned of options.ownedResourcePaths ?? []) {
		try {
			rmSync(owned, { recursive: true, force: true })
		} catch {
			ownedResourcesRemoved = false
		}
	}

	return {
		exitCode: failedMandatory ? 1 : 0,
		manifestPath: options.manifestPath,
		gates: results,
		ownedResourcesRemoved,
	}
}
