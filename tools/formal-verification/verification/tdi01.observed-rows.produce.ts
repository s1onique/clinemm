// ACT-CLINEMM-TDI-01-DETERMINISTIC-TOOLCHAIN-INJECTION-AND-EXECUTION-CONTEXT-PARITY-01
//
// REAL PRODUCTION RECEIVING-PATH OBSERVED ROWS.
//
// Drives the REAL production modules (never a copy, never an oracle):
//   - apps/vscode/src/sdk/toolchain-dependency-binding.ts
//       createHostToolchainBindingProvider — the host-owned resolution
//   - sdk/packages/core/src/runtime/sandbox/environment.ts
//       materializeEnvironment — the sanitized child environment, incl. the
//       TDI-01 step 3b toolchain projection
//
// Emits TDI01_OBS rows that the comparator diffs against the COMPILED model's
// TDI01_ROW oracle rows. No oracle logic lives here: each row is the ACTUAL
// return value of the production function for the REAL filesystem fixture.
//
// Usage: bun tdi01.observed-rows.produce.ts [outfile]
import { createHash } from "node:crypto"
import {
	chmodSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	unlinkSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import * as path from "node:path"
import { createHostToolchainBindingProvider } from "../../../apps/vscode/src/sdk/toolchain-dependency-binding"
import { createHostExecutionEnvironmentProvider } from "../../../apps/vscode/src/sdk/execution-context-binding"
import {
	decodeTrustedToolchainConfiguration,
	resolveTrustedToolchainConfiguration,
	resolveTrustedToolchainConfigurationRevision,
} from "../../../apps/vscode/src/sdk/trusted-toolchain-configuration"
import {
	deriveContextBoundToolchainReadiness,
	TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
} from "../../../apps/vscode/src/sdk/toolchain-readiness-diagnostic"
import { createHostToolchainReadinessObservationProvider } from "../../../apps/vscode/src/sdk/toolchain-readiness-observation-provider"
import { materializeEnvironment } from "../../../sdk/packages/core/src/runtime/sandbox/environment"

const outFile = process.argv[2]

const rows: string[] = []
const emit = (key: string, fields: Record<string, string>): void => {
	const body = Object.entries(fields)
		.map(([k, v]) => `${k}=${v}`)
		.join("|")
	rows.push(`TDI01_OBS|${key}|origin=production_observed|${body}`)
}

/** Normalize a production reason token (`tool_missing:node`) to its base class. */
const reasonBase = (reason: string): string => reason.split(":")[0] ?? reason

const root = mkdtempSync(path.join(tmpdir(), "tdi01-obs-"))
try {
	const admitted = path.join(root, "admitted")
	const admittedB = path.join(root, "admitted-b")
	const foreign = path.join(root, "foreign")
	for (const d of [admitted, admittedB, foreign]) {
		require("node:fs").mkdirSync(d, { recursive: true })
	}
	const writeNode = (dir: string, body: string): void => {
		const p = path.join(dir, "node")
		writeFileSync(p, `#!/bin/sh\necho ${body}\n`, "utf8")
		chmodSync(p, 0o755)
	}
	writeNode(admitted, "v22.11.0")
	// ACT-CLINEMM-TDI-01-C3: the C2 repair made a configured requirement pin the
	// exact executable CONTENT identity (SHA-256) as well as the observable
	// version. A name-only requirement is now REFUSED (tool_requirement_unpinned),
	// so the fixtures below pin the real digest of the real shim.
	const digestOf = (file: string): string =>
		createHash("sha256").update(readFileSync(file)).digest("hex")
	const dA = digestOf(path.join(admitted, "node"))

	// --- F1 resolution outcomes (REAL provider) ---------------------------
	const unique = createHostToolchainBindingProvider({
		pathProjection: [admitted],
		required: [{ tool: "node", expectedVersion: "v22.11.0", expectedIdentity: dA }],
	})
	emit("RES-UNIQUE", {
		resolution: unique.resolve().kind === "resolved" ? "RESOLVED" : "UNEXPECTED",
	})

	// SUPERSEDED (P0.2 / R02): the predecessor row RES-EMPTY-REQUIREMENTS recorded
	// "an EMPTY required inventory resolves" — the very defect this ACT repaired.
	// Production now fails closed, so the predecessor key is intentionally NO
	// LONGER emitted and is replaced by the successor key C02-EMPTY-INVENTORY
	// (emitted in the C1 block below). The comparator enforces the supersession
	// EXPLICITLY rather than silently dropping the row.


	const missing = createHostToolchainBindingProvider({ pathProjection: [admittedB], required: [{ tool: "node" }] })
	const missingRes = missing.resolve()
	emit("RES-MISSING", {
		resolution:
			missingRes.kind === "unavailable"
				? `UNAVAILABLE:${reasonBase(missingRes.reason)}`
				: "UNEXPECTED",
	})

	writeNode(admittedB, "v9.9.9")
	const ambiguous = createHostToolchainBindingProvider({
		pathProjection: [admitted, admittedB],
		required: [{ tool: "node" }],
	})
	const ambRes = ambiguous.resolve()
	emit("RES-AMBIGUOUS", {
		resolution:
			ambRes.kind === "unavailable"
				? `UNAVAILABLE:${reasonBase(ambRes.reason)}`
				: "UNEXPECTED",
	})

	// a real `node` executable exists ONLY outside the admitted projection
	writeNode(foreign, "v22.11.0")
	const foreignProj = createHostToolchainBindingProvider({
		pathProjection: [path.join(root, "empty")],
		required: [{ tool: "node" }],
	})
	require("node:fs").mkdirSync(path.join(root, "empty"), { recursive: true })
	const foreignRes = foreignProj.resolve()
	emit("RES-FOREIGN-DIR-DOES-NOT-RESOLVE", {
		resolution:
			foreignRes.kind === "unavailable"
				? `UNAVAILABLE:${reasonBase(foreignRes.reason)}`
				: "UNEXPECTED",
	})

	// --- F4 environment materialization (REAL materializeEnvironment) -----
	const allowList = ["PATH", "HOME", "LANG"]
	const parentEnv = {
		PATH: "/ambient/bin",
		AWS_SECRET_ACCESS_KEY: "x",
		HOME: "/h",
		LANG: "C",
	} as NodeJS.ProcessEnv
	const projected = materializeEnvironment(
		{ mode: "sanitized", allow: allowList },
		{ parentEnv, toolchainPathProjection: [admitted] },
	)
	emit("ENV-PROJECTION-WINS", { pathIsProjection: projected.PATH === admitted ? "true" : "false" })
	// THE DECISION: is the ambient secret VALUE present in the child env?
	// (production may emit an empty-string placeholder for a secret-shaped name;
	// an empty value is NOT a leak)
	const secretValue = projected.AWS_SECRET_ACCESS_KEY
	emit("ENV-NO-AMBIENT-SECRET", {
		leaked: typeof secretValue === "string" && secretValue.length > 0 ? "true" : "false",
	})
	const legacy = materializeEnvironment({ mode: "sanitized", allow: allowList }, { parentEnv })
	emit("ENV-LEGACY-AMBIENT-PATH", { pathIsAmbient: legacy.PATH === "/ambient/bin" ? "true" : "false" })

	// --- C1 SUCCESSOR rows (REAL provider, REAL ephemeral fixture) ----------
	// These are the production counterparts of the successor oracle rows added
	// to tdi01.correspondence-harness.dfy. Each drives the real
	// createHostToolchainBindingProvider over the real filesystem fixture.
	// ACT-CLINEMM-TDI-01-C3: the C2 repair pins BOTH the observable version AND
	// the exact executable content identity, and refuses an UNPINNED
	// requirement. The fixtures below pin the REAL digest of the REAL shim.
	const dB = digestOf(path.join(admittedB, "node"))
	const reqPinned = [{ tool: "node", expectedVersion: "v22.11.0", expectedIdentity: dA }]
	const resolveOf = (p: ReturnType<typeof createHostToolchainBindingProvider>): string => {
		const r = p.resolve()
		return r.kind === "resolved" ? "RESOLVED" : `UNAVAILABLE:${reasonBase(r.reason)}`
	}

	// C01 composition — a CONFIGURED selection reaches the provider decision
	emit("C01-CONFIGURED-RESOLVED", {
		compose: resolveOf(
			createHostToolchainBindingProvider({ pathProjection: [admitted], required: reqPinned }),
		),
	})
	emit("C01-CONFIGURED-UNAVAILABLE", {
		compose: resolveOf(createHostToolchainBindingProvider({ pathProjection: [admitted], required: [] })),
	})

	// C02 exact identity
	emit("C02-PINNED-MATCH", {
		resolution: resolveOf(
			createHostToolchainBindingProvider({ pathProjection: [admitted], required: reqPinned }),
		),
	})
	// WRONG IDENTITY: the content identity MATCHES (dB) but the observed version
	// differs from the pinned v22.11.0 -> tool_identity_mismatch.
	emit("C02-WRONG-IDENTITY", {
		resolution: resolveOf(
			createHostToolchainBindingProvider({
				pathProjection: [admittedB],
				required: [{ tool: "node", expectedVersion: "v22.11.0", expectedIdentity: dB }],
			}),
		),
	})
	emit("C02-EMPTY-INVENTORY", {
		resolution: resolveOf(createHostToolchainBindingProvider({ pathProjection: [admitted], required: [] })),
	})
	emit("C02-EMPTY-PROJECTION", {
		resolution: resolveOf(createHostToolchainBindingProvider({ pathProjection: [], required: reqPinned })),
	})
	// SUPERSEDED (ACT-CLINEMM-TDI-01-C2, P0.3): the predecessor key
	// C02-UNPINNED-LEGACY recorded that a NAME-ONLY requirement RESOLVED. The
	// repair refuses an unpinned requirement, so that key is RETIRED and
	// REPLACED by K02-UNPINNED-REFUSED — declared in the comparator's
	// supersession map, never silently dropped.

	// --- C03 projection safety (REAL resolver decisions) -------------------
	// ACCEPTED  == the real resolver qualified from this projection
	// REJECTED  == the real resolver refused with a toolchain_projection_* reason
	const projDecision = (
		p: ReturnType<typeof createHostToolchainBindingProvider>,
	): string => {
		const r = p.resolve()
		if (r.kind === "resolved") return "ACCEPTED"
		const base = reasonBase(r.reason)
		return base.startsWith("toolchain_projection_") ? "REJECTED" : `UNAVAILABLE:${base}`
	}

	emit("C03-CANONICAL-ACCEPTED", {
		projection: projDecision(
			createHostToolchainBindingProvider({ pathProjection: [admitted], required: reqPinned }),
		),
	})
	emit("C03-RELATIVE-REJECTED", {
		projection: projDecision(
			createHostToolchainBindingProvider({
				pathProjection: ["relative/bin"],
				required: reqPinned,
			}),
		),
	})
	emit("C03-EMPTY-ENTRY-REJECTED", {
		projection: projDecision(
			createHostToolchainBindingProvider({ pathProjection: [""], required: reqPinned }),
		),
	})
	emit("C03-SEPARATOR-REJECTED", {
		projection: projDecision(
			createHostToolchainBindingProvider({ pathProjection: ["/a:/b"], required: reqPinned }),
		),
	})
	emit("C03-ALIAS-REJECTED", {
		projection: projDecision(
			createHostToolchainBindingProvider({
				pathProjection: [admitted, admitted],
				required: reqPinned,
			}),
		),
	})
	const writableDir = path.join(root, "writable")
	require("node:fs").mkdirSync(writableDir, { recursive: true })
	chmodSync(writableDir, 0o777)
	writeNode(writableDir, "v22.11.0")
	emit("C03-WRITABLE-REJECTED", {
		projection: projDecision(
			createHostToolchainBindingProvider({ pathProjection: [writableDir], required: reqPinned }),
		),
	})

	// =========================================================================
	// C3 ROWS — K01..K05
	//   K01 operator configuration origin
	//   K02 pinned (version AND content) identity
	//   K03 freshness: retarget / same-path replacement invalidate
	//   K04 the ONE shared receiving binding receipt decision
	//   K05 configured lookup, unavailable, no ambient fallback
	// =========================================================================
	const c3rev = "cfg:r1"
	const c3otherrev = "cfg:r2"
	const cfgA = path.join(root, "c3-config-a.json")
	const cfgB = path.join(root, "c3-config-b.json")
	const cfgInvalid = path.join(root, "c3-config-invalid.json")
	writeFileSync(
		cfgA,
		JSON.stringify({
			configurationRevision: c3rev,
			pathProjection: [admitted],
			required: [{ tool: "node", expectedVersion: "v22.11.0", expectedIdentity: dA }],
		}),
		"utf8",
	)
	writeFileSync(
		cfgB,
		JSON.stringify({
			configurationRevision: c3otherrev,
			pathProjection: [admitted],
			required: [{ tool: "node", expectedVersion: "v22.11.0", expectedIdentity: dA }],
		}),
		"utf8",
	)
	// a REAL malformed operator configuration (the `required` inventory is absent)
	writeFileSync(cfgInvalid, JSON.stringify({ pathProjection: [admitted] }), "utf8")

	// --- K01 — the operator configuration origin ---------------------------
	const originComposeOf = (selector: string): string => {
		const resolution = resolveTrustedToolchainConfiguration(selector)
		if (resolution.kind === "unconfigured") return "UNAVAILABLE:not_configured"
		return resolveOf(createHostToolchainBindingProvider(resolution.selection))
	}
	emit("K01-CONFIGURED-ORIGIN-RESOLVED", { compose: originComposeOf(cfgA) })
	emit("K01-UNCONFIGURED-LEGACY", { compose: originComposeOf("") })
	emit("K01-INVALID-FAILCLOSED", { compose: originComposeOf(cfgInvalid) })
	emit("K01-INVALID-DISTINCT", {
		distinct: originComposeOf(cfgInvalid) !== originComposeOf("") ? "true" : "false",
	})
	emit("K01-REVISION-CHANGES", {
		changed:
			resolveTrustedToolchainConfigurationRevision(cfgA) !==
			resolveTrustedToolchainConfigurationRevision(cfgB)
				? "true"
				: "false",
	})

	// --- K02 — pinned (version AND content) identity -----------------------
	emit("K02-EXACT-IDENTITY-MATCH", {
		resolution: resolveOf(
			createHostToolchainBindingProvider({ pathProjection: [admitted], required: reqPinned }),
		),
	})
	emit("K02-OMITTED-VERSION", {
		resolution: resolveOf(
			createHostToolchainBindingProvider({
				pathProjection: [admitted],
				required: [{ tool: "node", expectedIdentity: dA }],
			}),
		),
	})
	emit("K02-OMITTED-IDENTITY", {
		resolution: resolveOf(
			createHostToolchainBindingProvider({
				pathProjection: [admitted],
				required: [{ tool: "node", expectedVersion: "v22.11.0" }],
			}),
		),
	})
	emit("K02-UNPINNED-REFUSED", {
		resolution: resolveOf(
			createHostToolchainBindingProvider({
				pathProjection: [admitted],
				required: [{ tool: "node" }],
			}),
		),
	})
	emit("K02-WRONG-VERSION", {
		resolution: resolveOf(
			createHostToolchainBindingProvider({
				pathProjection: [admitted],
				required: [{ tool: "node", expectedVersion: "v9.9.9", expectedIdentity: dA }],
			}),
		),
	})
	emit("K02-SAME-VERSION-WRONG-BYTES", {
		resolution: resolveOf(
			createHostToolchainBindingProvider({
				pathProjection: [admittedB],
				required: [{ tool: "node", expectedVersion: "v22.11.0", expectedIdentity: dA }],
			}),
		),
	})
	emit("K02-AMBIGUOUS", {
		resolution: resolveOf(
			createHostToolchainBindingProvider({ pathProjection: [admitted, admittedB], required: reqPinned }),
		),
	})
	emit("K02-MISSING", {
		resolution: resolveOf(
			createHostToolchainBindingProvider({
				pathProjection: [path.join(root, "empty")],
				required: reqPinned,
			}),
		),
	})

	// --- K03 — freshness: retarget / same-path replacement invalidate -------
	const targetA = path.join(root, "c3-target-a")
	const targetB = path.join(root, "c3-target-b")
	mkdirSync(targetA, { recursive: true })
	mkdirSync(targetB, { recursive: true })
	writeNode(targetA, "v22.11.0")
	writeNode(targetB, "v9.9.9")
	const dTargetA = digestOf(path.join(targetA, "node"))
	const linkDir = path.join(root, "c3-link")
	mkdirSync(linkDir, { recursive: true })
	const linkPath = path.join(linkDir, "node")
	symlinkSync(path.join(targetA, "node"), linkPath)
	const retargetProvider = createHostToolchainBindingProvider({
		pathProjection: [linkDir],
		required: [{ tool: "node", expectedVersion: "v22.11.0", expectedIdentity: dTargetA }],
	})
	const beforeRetarget = retargetProvider.resolve()
	unlinkSync(linkPath)
	symlinkSync(path.join(targetB, "node"), linkPath)
	const afterRetarget = retargetProvider.resolve()
	emit("K03-RETARGET-INVALIDATES", {
		reusable:
			beforeRetarget.kind === "resolved" && afterRetarget.kind === "unavailable" ? "false" : "UNEXPECTED",
	})

	const replaceDir = path.join(root, "c3-replace")
	mkdirSync(replaceDir, { recursive: true })
	writeNode(replaceDir, "v22.11.0")
	const replacePath = path.join(replaceDir, "node")
	const dReplace = digestOf(replacePath)
	const replaceProvider = createHostToolchainBindingProvider({
		pathProjection: [replaceDir],
		required: [{ tool: "node", expectedVersion: "v22.11.0", expectedIdentity: dReplace }],
	})
	const beforeReplace = replaceProvider.resolve()
	writeFileSync(replacePath, "#!/bin/sh\necho v9.9.9\n", "utf8")
	chmodSync(replacePath, 0o755)
	const afterReplace = replaceProvider.resolve()
	emit("K03-SAME-PATH-REPLACEMENT-INVALIDATES", {
		reusable:
			beforeReplace.kind === "resolved" && afterReplace.kind === "unavailable" ? "false" : "UNEXPECTED",
	})

	// --- K04 — the ONE shared receiving binding receipt decision -----------
	const envProviderA = createHostExecutionEnvironmentProvider({
		provenance: "configured",
		resolveConfiguredEnvironment: () => ({ PATH: admitted }),
	})
	const envProviderB = createHostExecutionEnvironmentProvider({
		provenance: "configured",
		resolveConfiguredEnvironment: () => ({ PATH: admitted }),
	})
	const envA = envProviderA.resolve()
	const envB = envProviderB.resolve()
	const bindingA = envA.kind === "resolved" ? envA.binding : ""
	const bindingB = envB.kind === "resolved" ? envB.binding : ""
	const observationProvider = createHostToolchainReadinessObservationProvider({
		ownerId: "tdi01-c3-roster",
		resolveConfigurationRevision: () => c3rev,
	})
	observationProvider.recordHostObservation({
		tool: "node",
		observed: "AVAILABLE",
		environment: "backgroundExec",
		packageIdentity: "tdi01-c3",
		effectiveBinding: bindingA,
	})
	const receiptDecision = (
		context: { readonly configurationRevision: string; readonly effectiveBinding: string },
		tool: string,
	): string => {
		const status = deriveContextBoundToolchainReadiness({
			tools: [tool],
			context: {
				environment: "backgroundExec",
				packageIdentity: "tdi01-c3",
				configurationRevision: context.configurationRevision,
				effectiveBinding: context.effectiveBinding,
			},
			observations: observationProvider.getObservations() ?? [],
			now: Date.now(),
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const entry = status.entries[0]
		return entry?.readiness === "KNOWN_AVAILABLE" ? "ACCEPTED" : "REJECTED"
	}
	emit("K04-SAME-BINDING-ACCEPTED", {
		receipt: receiptDecision({ configurationRevision: c3rev, effectiveBinding: bindingA }, "node"),
	})
	emit("K04-DIFFERENT-BINDING-REJECTED", {
		receipt: receiptDecision({ configurationRevision: c3rev, effectiveBinding: bindingB }, "node"),
	})
	emit("K04-OLD-REVISION-REJECTED", {
		receipt: receiptDecision({ configurationRevision: c3otherrev, effectiveBinding: bindingA }, "node"),
	})
	emit("K04-DIFFERENT-IDENTITY-REJECTED", {
		receipt: receiptDecision({ configurationRevision: c3rev, effectiveBinding: bindingA }, "bun"),
	})

	// --- K05 — configured lookup, unavailable, no ambient fallback ---------
	const configuredOrigin = resolveTrustedToolchainConfiguration(cfgA)
	emit("K05-DIRECT-CONFIGURED-LOOKUP", {
		resolution:
			configuredOrigin.kind === "configured"
				? resolveOf(createHostToolchainBindingProvider(configuredOrigin.selection))
				: "UNEXPECTED",
	})
	const unavailableCfg = path.join(root, "c3-config-unavailable.json")
	writeFileSync(
		unavailableCfg,
		JSON.stringify({
			configurationRevision: c3rev,
			pathProjection: [path.join(root, "empty")],
			required: [{ tool: "node", expectedVersion: "v22.11.0", expectedIdentity: dA }],
		}),
		"utf8",
	)
	const unavailableOrigin = resolveTrustedToolchainConfiguration(unavailableCfg)
	emit("K05-CONFIGURED-UNAVAILABLE-NO-FALLBACK", {
		resolution:
			unavailableOrigin.kind === "configured"
				? resolveOf(createHostToolchainBindingProvider(unavailableOrigin.selection))
				: "UNEXPECTED",
	})

	const text = `${rows.join("\n")}\n`
	if (outFile !== undefined) writeFileSync(outFile, text, "utf8")
	process.stdout.write(text)
} finally {
	rmSync(root, { recursive: true, force: true })
}
