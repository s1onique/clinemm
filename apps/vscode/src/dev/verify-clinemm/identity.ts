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

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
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

/** The digest of the SDK build the run actually executes. */
export function sdkBuildDigest(repoRoot: string = REPO_ROOT): string {
	const hash = createHash("sha256")
	for (const entry of SDK_BUILD_ENTRIES) {
		const absolute = join(repoRoot, entry)
		const digest = existsSync(absolute) ? sha256OfFile(absolute) : null
		hash.update(`${entry}:${digest ?? "ABSENT"}\n`)
	}
	return hash.digest("hex")
}

/** What the caller asked the run to be. */
export interface RunRequest {
	readonly runId: string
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
	return {
		runId: request.runId,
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
				sdkBuildSha256: sdkBuildDigest(repoRoot),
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
