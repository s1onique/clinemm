/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — W7 policy identity binding.
 *
 * Establishes a MINIMAL REPRODUCIBLE IDENTITY for a policy: the exact source
 * bytes, their SHA-256, the language and its implementation version, the
 * evaluator artefact identity, the hook contract identity, the ENABLED
 * language surface and host functions, the verification-domain identity and
 * the invariant-contract identity.
 *
 * Two things are MEASURED here rather than asserted:
 *
 *   - the enabled host surface, by asking the real evaluator for host
 *     identifiers and recording what it does with them;
 *   - the evaluator artefact digest, by hashing the resolved package entry
 *     point that would actually be loaded at runtime.
 *
 * The normalised/checked representation digest is deliberately NOT claimed:
 * `cel-js` exposes only `evaluate`/`parse`, so no canonical representation is
 * produced, and an AST or serialised digest must not be called a semantic
 * hash unless the equivalence properties have been established.
 */
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { dirname, join, relative } from "node:path"
import { evaluate as celEvaluate } from "cel-js"
import { HOOK_IDENTITY, INPUT_PROVENANCE, SHADOW_CONTRACT_VERSION } from "./shadow-witness"
import { CLAIM, ENUMERATE_DOMAIN, EXPECTED_DECISION } from "./verification"

const TOOL_ROOT = join(import.meta.dirname, "..")

export const sha256 = (data: string | Buffer): string =>
	createHash("sha256").update(data).digest("hex")

/**
 * Host identifiers a policy might try to reach. Each is asked for against the
 * REAL evaluator; the recorded outcome is the measured enabled surface.
 */
const HOST_IDENTIFIER_PROBES = [
	"Math.PI",
	"Date.now()",
	"globalThis",
	"process.env",
	"require('fs')",
	"__dirname",
	"os.Getenv('HOME')",
	"readFile('/etc/hosts')",
]

export interface HostSurfaceProbe {
	readonly expression: string
	readonly outcome: "REFUSED" | "RESOLVED"
	readonly detail: string
}

export interface PolicyIdentity {
	readonly hookIdentity: string
	readonly contractVersion: string
	readonly contractSha256: string
	readonly policySourcePath: string
	readonly policySourceBytes: number
	readonly policySourceSha256: string
	readonly language: string
	readonly languageImplementation: string
	readonly languageImplementationVersion: string
	readonly evaluatorPackage: {
		readonly name: string
		readonly version: string
		readonly license: string
		readonly entryPoint: string
		readonly entryPointSha256: string
	}
	readonly enabledLanguageSurface: {
		readonly hostIdentifiersProbed: readonly HostSurfaceProbe[]
		readonly hostFunctionsAvailable: readonly string[]
		readonly importsSupported: boolean
		readonly macrosAvailable: readonly string[]
	}
	readonly verificationDomain: {
		readonly claim: string
		readonly stateCount: number
		readonly domainSha256: string
		readonly expectedDecisionTableSha256: string
	}
	readonly invariantContract: {
		readonly path: string
		readonly sha256: string
	}
	readonly normalisedRepresentation: {
		readonly available: boolean
		readonly digest: string | null
		readonly reason: string
	}
}

/** Probe the real evaluator for host identifiers it does NOT expose. */
export const measureHostSurface = (): HostSurfaceProbe[] =>
	HOST_IDENTIFIER_PROBES.map((expression) => {
		try {
			const value = celEvaluate(expression, { h: { probe: true } })
			return {
				expression,
				outcome: "RESOLVED" as const,
				detail: `resolved to ${JSON.stringify(value)}`,
			}
		} catch (error) {
			return {
				expression,
				outcome: "REFUSED" as const,
				detail: String(error instanceof Error ? error.message : error).slice(0, 160),
			}
		}
	})

/** Bind the identity of the policy at `policyPath` (relative to the tool root). */
export const bindPolicyIdentity = (policyPath: string): PolicyIdentity => {
	const absolute = join(TOOL_ROOT, policyPath)
	const source = readFileSync(absolute, "utf8")
	const packageJson = JSON.parse(
		readFileSync(join(TOOL_ROOT, "node_modules", "cel-js", "package.json"), "utf8"),
	) as { name: string; version: string; license: string; main?: string; module?: string }
	const entryPoint = packageJson.module ?? packageJson.main ?? "dist/index.js"
	const entryAbsolute = join(TOOL_ROOT, "node_modules", "cel-js", entryPoint)
	const guardPath = join(import.meta.dirname, "guard.ts")
	const domain = JSON.stringify(ENUMERATE_DOMAIN.map((state) => ({ ...state })))

	return {
		hookIdentity: HOOK_IDENTITY,
		contractVersion: SHADOW_CONTRACT_VERSION,
		contractSha256: sha256(
			JSON.stringify({
				hook: HOOK_IDENTITY,
				version: SHADOW_CONTRACT_VERSION,
				fields: INPUT_PROVENANCE,
			}),
		),
		policySourcePath: policyPath,
		policySourceBytes: Buffer.byteLength(source, "utf8"),
		policySourceSha256: sha256(source),
		language: "CEL",
		languageImplementation: "cel-js",
		languageImplementationVersion: packageJson.version,
		evaluatorPackage: {
			name: packageJson.name,
			version: packageJson.version,
			license: packageJson.license,
			entryPoint: relative(TOOL_ROOT, entryAbsolute),
			entryPointSha256: sha256(readFileSync(entryAbsolute)),
		},
		enabledLanguageSurface: {
			hostIdentifiersProbed: measureHostSurface(),
			hostFunctionsAvailable: [],
			importsSupported: false,
			macrosAvailable: [],
		},
		verificationDomain: {
			claim: CLAIM,
			stateCount: ENUMERATE_DOMAIN.length,
			domainSha256: sha256(domain),
			expectedDecisionTableSha256: sha256(JSON.stringify(EXPECTED_DECISION)),
		},
		invariantContract: {
			path: "tools/hep-qualification/src/guard.ts",
			sha256: sha256(readFileSync(guardPath)),
		},
		normalisedRepresentation: {
			available: false,
			digest: null,
			reason:
				"cel-js exposes only `evaluate` and `parse`; it produces no normalised or checked representation, so no representation digest is claimed and no AST digest is called a semantic hash.",
		},
	}
}
