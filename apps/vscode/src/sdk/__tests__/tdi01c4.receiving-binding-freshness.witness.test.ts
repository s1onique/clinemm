/**
 * ACT-CLINEMM-TDI-01-C4-RECEIVING-BINDING-FRESHNESS-AND-NATIVE-ACCEPTANCE-01
 *
 * W1 — NORMATIVE RED WITNESSES at the REAL receiving boundary.
 *
 * P0-FRESH (independently reproduced):
 *   The real host connects the C2 resolver `hostToolchainBindingProvider.resolve()`
 *   to the configured execution environment provider
 *   `createHostExecutionEnvironmentProvider({ provenance: "configured",
 *   resolveConfiguredEnvironment: ... })`. The C2 resolver revalidates the
 *   CURRENT lookup on every `resolve()`, so a lookup symlink retarget (keeping
 *   the old referent intact) makes the MANAGED resolution unavailable
 *   (`tool_content_mismatch:<tool>`). But the execution-environment provider
 *   MEMOISES its FIRST resolved-or-unavailable result and thereafter NEVER calls
 *   the configured resolver again — so the configured verification environment
 *   keeps returning the STALE `ee:<n>` binding and the configured resolver is
 *   called only ONCE.
 *
 * The witnesses drive the ACTUAL production modules over controlled ephemeral
 * executable fixtures. This is REAL PRODUCTION SEAM module evidence, NOT
 * recorded OS-managed launch.
 */

import { createHash } from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { createHostExecutionEnvironmentProvider } from "../execution-context-binding"
import { createHostToolchainBindingProvider, type HostToolchainSelection } from "../toolchain-dependency-binding"
import { deriveContextBoundToolchainReadiness } from "../toolchain-readiness-diagnostic"
import { createHostToolchainReadinessObservationProvider } from "../toolchain-readiness-observation-provider"
import {
	createToolchainVerificationProducer,
	mintOperatorToolchainVerificationAuthorization,
} from "../toolchain-verification-producer"

let root = ""

function identityOf(file: string): string {
	return createHash("sha256").update(fs.readFileSync(file)).digest("hex")
}

function writeShim(dir: string, name: string, identity: string, body = ""): string {
	fs.mkdirSync(dir, { recursive: true })
	const file = path.join(dir, name)
	fs.writeFileSync(
		file,
		`#!/bin/sh\n# ${body}\nif [ "$1" = "--version" ]; then printf '%s\\n' '${identity}'; exit 0; fi\nprintf 'ran:%s\\n' '${identity}'\n`,
		{ encoding: "utf8", mode: 0o755 },
	)
	fs.chmodSync(file, 0o755)
	return file
}

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "tdi01c4-w1-"))
})

afterAll(() => {
	fs.rmSync(root, { recursive: true, force: true })
})

/**
 * The PRODUCTION host's exact adapter relation (`vscode-session-host.ts`) AFTER
 * the C4 repair: the freshness-aware configured adapter. It connects the C2
 * resolver's opaque binding token (`tb:<n>`) as the authoritative IDENTITY the
 * effective binding is keyed to.
 */
function productionAdapter(
	resolver: ReturnType<typeof createHostToolchainBindingProvider>,
	onConfiguredCall?: () => void,
): ReturnType<typeof createHostExecutionEnvironmentProvider> {
	return createHostExecutionEnvironmentProvider({
		provenance: "configured",
		observeConfiguredEnvironment: () => {
			onConfiguredCall?.()
			const resolution = resolver.resolve()
			if (resolution.kind !== "resolved") {
				return { kind: "unavailable", reason: resolution.reason }
			}
			return {
				kind: "resolved",
				authoritativeIdentity: resolution.binding,
				env: { PATH: resolution.pathProjection.join(":") },
			}
		},
	})
}

interface RetargetFixture {
	readonly binDir: string
	readonly targetA: string
	readonly targetB: string
	readonly lookup: string
	readonly selection: HostToolchainSelection
}

function makeFixture(label: string, versionA = "v22.11.0", versionB = "unexpected-version"): RetargetFixture {
	const base = path.join(root, label)
	const binDir = path.join(base, "bin")
	fs.mkdirSync(binDir, { recursive: true })
	const targetA = writeShim(path.join(base, "target-a"), "node-real", versionA, `target A ${label}`)
	const targetB = writeShim(path.join(base, "target-b"), "node-real", versionB, `target B ${label}`)
	const lookup = path.join(binDir, "node")
	fs.symlinkSync(targetA, lookup)
	const selection: HostToolchainSelection = {
		configurationRevision: `cfg:${label}`,
		pathProjection: [binDir],
		required: [{ tool: "node", expectedVersion: versionA, expectedIdentity: identityOf(targetA) }],
	}
	return { binDir, targetA, targetB, lookup, selection }
}

function retargetLookup(fixture: RetargetFixture): void {
	fs.rmSync(fixture.lookup, { force: true })
	fs.symlinkSync(fixture.targetB, fixture.lookup)
	expect(fs.existsSync(fixture.targetA), "the previous canonical target must stay intact").toBe(true)
}

describe("ACT-CLINEMM-TDI-01-C4 C4-R01 — exact retarget: managed refusal must preclude a stale configured environment", () => {
	it("C4-R01: after a lookup retarget the managed resolver refuses AND the configured env must NOT stay resolved", () => {
		const fixture = makeFixture("c4r01")
		const resolver = createHostToolchainBindingProvider(fixture.selection)
		let configuredCalls = 0
		const envProvider = productionAdapter(resolver, () => {
			configuredCalls += 1
		})

		// Step 1 — initial genuine resolve through the actual C2 provider.
		const managed1 = resolver.resolve()
		expect(managed1.kind, "step 1 — the initial managed resolution resolves").toBe("resolved")
		const managed1Binding = managed1.kind === "resolved" ? managed1.binding : undefined
		expect(managed1Binding, "the first managed binding is an opaque tb:<n> token").toMatch(/^tb:/)

		const env1 = envProvider.resolve()
		expect(env1.kind, "step 1 — the configured environment resolves").toBe("resolved")
		const env1Binding = env1.kind === "resolved" ? env1.binding : undefined
		expect(env1Binding, "the first effective binding is an opaque ee:<n> token").toMatch(/^ee:/)
		expect(configuredCalls, "step 1 — the configured resolver is consulted once").toBe(1)

		// Step 2 — retarget the LOOKUP while the old referent stays intact.
		retargetLookup(fixture)

		// The managed resolver must now REFUSE (C2 lookup-revalidation). The
		// configured verification environment must NOT keep replaying the stale
		// resolved PATH — it must be unavailable too, and the configured
		// resolver must be consulted again.
		const managed2 = resolver.resolve()
		expect(managed2.kind, "step 2 — the CURRENT managed resolution refuses after the retarget").toBe("unavailable")
		if (managed2.kind === "unavailable") {
			expect(managed2.reason, "the managed refusal names the content mismatch").toContain("tool_content_mismatch")
		}

		const env2 = envProvider.resolve()
		expect(
			env2.kind,
			"step 2 — the configured verification environment must NOT resolve from stale memoisation after the current managed refusal",
		).toBe("unavailable")
		expect(
			configuredCalls,
			"the configured resolver must be re-observed on the second resolve (never memoised forever)",
		).toBeGreaterThan(1)
	})
})

describe("ACT-CLINEMM-TDI-01-C4 C4-R02 — a stale receipt cannot qualify a later readiness after the current binding is refused", () => {
	it("C4-R02: an old valid receipt must not authorize readiness once the current configured binding is refused, and the fixed producer must refuse before invoking", async () => {
		const fixture = makeFixture("c4r02")
		const resolver = createHostToolchainBindingProvider(fixture.selection)
		const envProvider = productionAdapter(resolver)

		const NOW = 1_800_000_000_000
		const REV = "cfg:c4r02"
		const CONTEXT = {
			environment: "vscodeTerminal",
			packageIdentity: "pkg:tdi01c4",
			configurationRevision: REV,
		} as const

		const observationProvider = createHostToolchainReadinessObservationProvider({
			ownerId: "tdi01c4-c4r02-owner",
			resolveConfigurationRevision: () => REV,
			now: () => NOW,
		})
		const producer = createToolchainVerificationProducer({
			provider: observationProvider,
			resolveWorkspaceTrust: () => true,
			resolveContext: () => CONTEXT,
			resolveExecutionEnvironment: envProvider,
			now: () => NOW,
		})

		// Step 1 — a genuine valid receipt is recorded under the valid current binding.
		const auth1 = mintOperatorToolchainVerificationAuthorization({
			tools: ["node"],
			context: CONTEXT,
			now: NOW,
		})
		const first = await producer.verify(auth1)
		expect(first.executed, "step 1 — the authorized fixed check executed").toBe(true)
		const nodeFirst = first.results.find((r) => r.tool === "node")
		expect(nodeFirst?.outcome, "step 1 — the node check observed its identity").toBe("VERIFIED_AVAILABLE")
		expect(nodeFirst?.recorded, "step 1 — a receipt was recorded").toBe(true)

		const validBinding = first.context?.effectiveBinding
		expect(validBinding, "the recorded context carries the opaque effective binding").toMatch(/^ee:/)

		// Sanity: the receipt qualifies readiness right now.
		const obsBefore = observationProvider.getObservations() ?? []
		const readinessBefore = deriveContextBoundToolchainReadiness({
			tools: ["node"],
			context: { ...CONTEXT, effectiveBinding: validBinding },
			observations: obsBefore,
			now: NOW,
			maxObservationAgeMs: 600_000,
		})
		expect(readinessBefore.entries[0]?.readiness, "step 1 — a freshly-recorded valid receipt yields KNOWN_AVAILABLE").toBe(
			"KNOWN_AVAILABLE",
		)

		// Step 2 — invalidate the CURRENT configured binding by retargeting the lookup.
		retargetLookup(fixture)

		expect(resolver.resolve().kind, "step 2 — the current managed resolution refuses").toBe("unavailable")

		// The fixed verification producer must REFUSE before invoking any check
		// (no `executed`), because the configured environment is unavailable.
		const auth2 = mintOperatorToolchainVerificationAuthorization({
			tools: ["node"],
			context: CONTEXT,
			now: NOW,
		})
		const second = await producer.verify(auth2)
		expect(
			second.executed,
			"step 2 — the fixed producer must refuse BEFORE invoking after the configured binding is refused",
		).toBe(false)

		// And the readiness consumer must NOT promote the old receipt: the current
		// effective binding (resolved from the same provider) is now unavailable,
		// so the request context is unestablished and the stale receipt cannot
		// qualify.
		const currentResolution = envProvider.resolve()
		const consumerContext =
			currentResolution.kind === "resolved"
				? { ...CONTEXT, effectiveBinding: currentResolution.binding }
				: { ...CONTEXT, effectiveContextUnestablished: true as const }
		const readinessAfter = deriveContextBoundToolchainReadiness({
			tools: ["node"],
			context: consumerContext,
			observations: observationProvider.getObservations() ?? [],
			now: NOW,
			maxObservationAgeMs: 600_000,
		})
		expect(
			readinessAfter.entries[0]?.readiness,
			"step 2 — the stale receipt must NOT qualify readiness after the current configured binding is refused",
		).not.toBe("KNOWN_AVAILABLE")
	})
})

describe("ACT-CLINEMM-TDI-01-C4 C4-R03 — unchanged stable current binding retains equivalent identity", () => {
	it("C4-R03: repeated use of an unchanged validated current binding keeps the SAME effective binding identity", () => {
		const fixture = makeFixture("c4r03")
		const resolver = createHostToolchainBindingProvider(fixture.selection)
		const envProvider = productionAdapter(resolver)

		const first = envProvider.resolve()
		expect(first.kind, "the initial resolve is resolved").toBe("resolved")
		const firstBinding = first.kind === "resolved" ? first.binding : undefined

		const second = envProvider.resolve()
		expect(second.kind, "a repeated resolve is still resolved").toBe("resolved")
		const secondBinding = second.kind === "resolved" ? second.binding : undefined

		expect(
			secondBinding,
			"an unchanged validated current binding must keep a STABLE effective binding identity (no gratuitous new identity per call)",
		).toBe(firstBinding)
	})
})

describe("ACT-CLINEMM-TDI-01-C4 C4-R04 — recovery gives a fresh context with no resurrection of the old receipt", () => {
	it("C4-R04: restoring a NEW valid current binding after unavailability yields a NEW effective binding and the old receipt stays invalid", () => {
		const fixture = makeFixture("c4r04")
		const resolver = createHostToolchainBindingProvider(fixture.selection)
		const envProvider = productionAdapter(resolver)

		const valid1 = envProvider.resolve()
		expect(valid1.kind, "the initial binding resolves").toBe("resolved")
		const binding1 = valid1.kind === "resolved" ? valid1.binding : undefined

		// Make the current binding unavailable.
		retargetLookup(fixture)
		expect(resolver.resolve().kind, "the current managed resolution is unavailable").toBe("unavailable")
		expect(envProvider.resolve().kind, "the configured env reports unavailable").toBe("unavailable")

		// Restore a valid lookup (recovery). We point the lookup BACK to A but the
		// opaque identity must be a NEW effective binding — the old receipt from
		// the first binding must not be resurrected.
		fs.rmSync(fixture.lookup, { force: true })
		fs.symlinkSync(fixture.targetA, fixture.lookup)
		expect(resolver.resolve().kind, "the recovered managed resolution resolves").toBe("resolved")

		const recovered = envProvider.resolve()
		expect(recovered.kind, "the recovered configured env resolves").toBe("resolved")
		const bindingRecovered = recovered.kind === "resolved" ? recovered.binding : undefined
		expect(
			bindingRecovered,
			"a recovered occurrence must mint a NEW effective binding, not resurrect the pre-unavailability identity",
		).not.toBe(binding1)
	})
})

describe("ACT-CLINEMM-TDI-01-C4 C4-R05 — the intentional unconfigured ambient lane is unchanged", () => {
	it("C4-R05: an unconfigured default-ambient provider keeps its provenance and is distinct from an invalid configured route", () => {
		const ambient = createHostExecutionEnvironmentProvider({
			provenance: "default-ambient",
			ambientEnvironment: { PATH: "/usr/bin:/bin" },
		})
		const resolved = ambient.resolve()
		expect(resolved.kind, "an unconfigured ambient lane resolves").toBe("resolved")
		expect(resolved.kind === "resolved" ? resolved.provenance : undefined, "ambient provenance is default-ambient").toBe(
			"default-ambient",
		)

		// Distinguish: an INVALID configured route is unavailable, never ambient.
		const fixture = makeFixture("c4r05")
		const resolver = createHostToolchainBindingProvider(fixture.selection)
		retargetLookup(fixture)
		expect(resolver.resolve().kind, "the invalid configured route refuses").toBe("unavailable")
		const configured = productionAdapter(resolver).resolve()
		expect(
			configured.kind,
			"an invalid configured route must be UNAVAILABLE, distinct from the intentional ambient lane",
		).toBe("unavailable")
	})
})
