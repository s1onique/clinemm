/**
 * ACT-CLINEMM-AA-05-24-C2-ACTUAL-TOOLCHAIN-VERIFICATION-PRODUCER-01.
 *
 * THE OPERATOR-TRIGGERED, BOUNDED TOOLCHAIN VERIFICATION PRODUCER.
 *
 * WHY IT EXISTS
 * -------------
 * AA-05-24 delivered the context-bound readiness CONSUMER. AA-05-24-C1
 * delivered the HOST-OWNED trusted observation PROVIDER, but no producer: in an
 * ordinary session the provider had no legitimate data to consume, so every
 * required tool stayed truthfully `UNKNOWN` forever.
 *
 * This module is the missing PRODUCER. It is an ordinary, operator-triggered
 * local diagnostic:
 *
 *   - it runs ONLY when an OPERATOR action explicitly authorizes it (V1). The
 *     authorization is an in-process capability minted by host code
 *     (`mintOperatorToolchainVerificationAuthorization`); a model request, a
 *     readiness status, a configuration value or a filesystem entry cannot
 *     grant it, and no model-facing tool carries it;
 *   - it verifies ONLY a CLOSED catalog of trusted tool identities, each with a
 *     FIXED, benign check (V2). No arbitrary shell text, no arbitrary argument,
 *     no model-supplied executable path and no untrusted workspace request can
 *     reach the invocation;
 *   - it establishes a POSITIVE status only from a genuine authorized
 *     observation whose OUTPUT carries the identity evidence the identity
 *     requires (V3). Exit 0 alone, output alone, an ambiguous result, a timeout
 *     or a denial never manufacture a positive;
 *   - it records the observation into the incumbent C1 provider intake
 *     (`recordHostObservation`) bound to the SAME execution context and trusted
 *     configuration revision the AA-05-24 consumer resolves (V4), so a stale,
 *     foreign or superseded observation cannot pass the provider's own
 *     freshness/owner/revision re-evaluation (V5);
 *   - the observation can then flow through the REAL producer -> provider ->
 *     consumer contract to the useful diagnostic (V6);
 *   - verification confers NO subsequent execution, read or policy authority
 *     (V7): it records a status fact and returns a report for the operator. It
 *     never mints a grant, never retries automatically and never widens the
 *     containment boundary;
 *   - readiness stays distinct from test completion (V8): a verified tool is
 *     not a passing test, a configured path is not a verified tool, and no
 *     historical occurrence outcome is touched.
 *
 * WHAT IT IS NOT
 * --------------
 * It is NOT a new execution route. It uses the incumbent child-process boundary
 * (`execFile` with `shell: false`) with a fixed executable identity and a fixed
 * argv, bounded by a timeout and an abort signal. It performs no broad
 * filesystem enumeration, no HOME/Nix/Homebrew search, no PATH mutation, no
 * fallback executable selection, no symlink traversal, no package installation
 * and no network request.
 *
 * WHAT IT CANNOT ESTABLISH (explicit)
 * -----------------------------------
 * The trusted host/executor/OS boundary is the extension-host process and the
 * operating system that launches the fixed executable. The producer states what
 * the AUTHORIZED INVOCATION observed in THIS execution context. It does not
 * certify the tool binary, an OS sandbox or native enforcement, and it never
 * discloses environment values, PATH contents or personal paths.
 */

import { execFile } from "node:child_process"

import { createHostExecutionEnvironmentProvider, type HostExecutionEnvironmentProvider } from "./execution-context-binding"
import type { ToolchainExecutionContext } from "./toolchain-readiness-diagnostic"
import type {
	HostToolchainObservationInput,
	HostToolchainReadinessObservationProvider,
} from "./toolchain-readiness-observation-provider"

/**
 * ONE closed catalog entry: a trusted tool identity and its FIXED benign check.
 *
 * `identityPattern` is the INDEPENDENTLY validated identity evidence a positive
 * status requires. It is anchored to the whole trimmed output, so a banner, a
 * usage dump or an arbitrary string can never be accepted as the identity.
 */
export interface ToolchainVerificationCatalogEntry {
	/** The trusted tool identity. Never supplied by a model or a workspace. */
	readonly tool: string
	/** The fixed argv of the benign check. NOT caller-supplied. */
	readonly argv: readonly string[]
	/** Output evidence that identifies THIS tool, anchored to the whole output. */
	readonly identityPattern: RegExp
}

/**
 * The CLOSED verification catalog (V2).
 *
 * The FIVE identities are exactly the tools the AA-05-24 consumer reports
 * (`TOOLCHAIN_READINESS_REQUIRED_TOOLS`). The check is the conventional,
 * side-effect-free `--version` invocation for each identity: it installs
 * nothing, resolves no dependency, touches no repository file and makes no
 * network request. A `--version` output is a VERSION DECLARATION, which by
 * itself establishes nothing — it becomes evidence only because this module
 * also required an authorized invocation AND the identity pattern.
 *
 * ACT-CLINEMM-AA-05-27-C1-NIX-TOOLCHAIN-VERIFICATION-CLOSURE-01: the single
 * `nix` identity is added (a bounded Nix-only extension). Its fixed check is
 * `nix --version` and its strict anchored identity pattern accepts the
 * documented whole-output form `nix (Nix) X.Y.Z` (per the Nix 2.36 manual,
 * `nix version` ≡ `nix --version`, https://nix.dev/manual/nix/2.36/command-ref/new-cli/nix3-version).
 * It REJECTS numeric-only output, `vX.Y.Z`, `nix` with no version, another
 * brand (`nix (Lix) …`), usage/banner/multiline contamination, a malformed
 * version and trailing text — and a version string NEVER authenticates a
 * binary. The original four identities, their order, argv and matchers are
 * conserved unchanged.
 */
export const TOOLCHAIN_VERIFICATION_CATALOG: readonly ToolchainVerificationCatalogEntry[] = Object.freeze(
	[
		{ tool: "bun", argv: ["--version"], identityPattern: /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/ },
		{ tool: "bunx", argv: ["--version"], identityPattern: /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/ },
		{ tool: "node", argv: ["--version"], identityPattern: /^v\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/ },
		{ tool: "npx", argv: ["--version"], identityPattern: /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/ },
		// The bounded Nix identity: documented whole-output form `nix (Nix) X.Y.Z`
		// (optional pre-release/build suffix, mirroring the incumbent family).
		{ tool: "nix", argv: ["--version"], identityPattern: /^nix \(Nix\) \d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/ },
		// ACT-CLINEMM-AA-05-34-C1: the single bounded `dafny` identity. Its fixed
		// check is `dafny --version` and the authorized observed whole-output form
		// is a BARE numeric `X.Y.Z` (optional pre-release/build suffix, mirroring
		// the incumbent numeric family). A banner (`dafny 4.11.0`), another brand,
		// a `v`-prefix, a short `X.Y` spelling, empty output, a multiline usage
		// dump or trailing text are all REJECTED — and a version string NEVER
		// authenticates the binary.
		{ tool: "dafny", argv: ["--version"], identityPattern: /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/ },
	].map((entry) => Object.freeze({ ...entry })),
)

/** The default bound on one verification invocation. */
export const TOOLCHAIN_VERIFICATION_TIMEOUT_MS = 15_000

/** The largest output a verification invocation may return (bytes). */
const MAX_VERIFICATION_OUTPUT_BYTES = 16 * 1024

/**
 * Operator authorization capability (V1).
 *
 * Object-identity capability, in the incumbent style
 * (`local-working-copy-qualification.ts` `AUTHORIZED_CHECKS`): a look-alike
 * literal can NEVER hold it, it is never serialised and no model-facing tool
 * surfaces one. Only host code on the operator-triggered action path calls
 * `mintOperatorToolchainVerificationAuthorization`.
 */
const OPERATOR_VERIFICATION_AUTHORIZATIONS = new WeakSet<object>()

/** The bounded statement an operator action authorizes. */
export interface OperatorToolchainVerificationAuthorization {
	readonly kind: "OPERATOR_TOOLCHAIN_VERIFICATION"
	/** The tool identities the operator authorized (a subset of the catalog). */
	readonly tools: readonly string[]
	/** The execution context the operator authorized verification in. */
	readonly context: ToolchainExecutionContext
	/** Host instant the authorization was granted (epoch ms). */
	readonly grantedAt: number
}

/** Whether this exact object carries host operator authorization. */
export function hasOperatorToolchainVerificationAuthorization(value: unknown): boolean {
	return typeof value === "object" && value !== null && OPERATOR_VERIFICATION_AUTHORIZATIONS.has(value)
}

/**
 * Mint an operator verification authorization.
 *
 * HOST-ONLY: called by the operator-triggered action path. It is never called
 * from a model-facing tool, from an activation path, from a failure path or
 * from a read/status path.
 */
export function mintOperatorToolchainVerificationAuthorization(input: {
	readonly tools: readonly string[]
	readonly context: ToolchainExecutionContext
	readonly now?: number
}): OperatorToolchainVerificationAuthorization {
	const now = input.now ?? Date.now()
	const authorization: OperatorToolchainVerificationAuthorization = Object.freeze({
		kind: "OPERATOR_TOOLCHAIN_VERIFICATION" as const,
		tools: Object.freeze([...input.tools]),
		context: Object.freeze({ ...input.context }),
		grantedAt: Number.isFinite(now) ? now : 0,
	})
	OPERATOR_VERIFICATION_AUTHORIZATIONS.add(authorization)
	return authorization
}

/** The truthful per-tool outcome vocabulary. */
export type ToolchainVerificationToolOutcome =
	| "VERIFIED_AVAILABLE"
	| "OBSERVED_UNAVAILABLE"
	| "VERIFICATION_REFUSED"
	| "VERIFICATION_FAILED"
	| "VERIFICATION_INCONCLUSIVE"

export interface ToolchainVerificationToolResult {
	readonly tool: string
	readonly outcome: ToolchainVerificationToolOutcome
	/** True only when a genuine observation reached the provider intake. */
	readonly recorded: boolean
	/** Bounded, non-sensitive reason token. Never raw output, never a path. */
	readonly reason: string
}

export interface ToolchainVerificationResult {
	/** True only when at least one authorized invocation actually ran. */
	readonly executed: boolean
	readonly context: ToolchainExecutionContext | undefined
	readonly results: readonly ToolchainVerificationToolResult[]
	/** True when the workspace-trust fact refused the whole operation (V1). */
	readonly refusedByWorkspaceTrust: boolean
}

/** Host-owned values the producer composes with. */
export interface ToolchainVerificationProducerOptions {
	/** The incumbent C1 host observation provider (the ONLY intake). */
	readonly provider: HostToolchainReadinessObservationProvider
	/**
	 * The INCUMBENT editor/workspace trust fact. `undefined` is treated exactly
	 * like an untrusted workspace: absence of a trust decision never authorizes
	 * executing a local diagnostic (V1).
	 */
	readonly resolveWorkspaceTrust: () => boolean | undefined
	/**
	 * The execution context the host verifies IN. Resolved at call time from the
	 * SAME host labels the AA-05-24 consumer resolves, so a matching observation
	 * can support a positive status and a mismatched one cannot (V4).
	 */
	readonly resolveContext: () => ToolchainExecutionContext | undefined
	/** Host clock. Injectable for deterministic qualification. */
	readonly now?: () => number
	/** Bound on one invocation. Defaults to `TOOLCHAIN_VERIFICATION_TIMEOUT_MS`. */
	readonly timeoutMs?: number
	/**
	 * GENUINE BOUNDARY SEAM: the child-process environment the fixed check runs
	 * in.
	 *
	 * ACT-CLINEMM-AA-05-32-C3: this is a CONFIGURED-context resolver. A throw or
	 * an `undefined` return is an explicit resolution FAILURE — it refuses the
	 * whole verification (zero attempts, zero starts, no accepted observation)
	 * and NEVER falls back to the ambient environment. An ABSENT resolver is
	 * likewise unbound unless the host declared the `default-ambient` provenance
	 * through `resolveExecutionEnvironment`.
	 */
	readonly resolveChildEnvironment?: () => NodeJS.ProcessEnv | undefined
	/**
	 * ACT-CLINEMM-AA-05-32-C3: the host-owned execution-context provider. When
	 * supplied it is the ONE source of the effective launch snapshot and of the
	 * opaque binding the recorded observation is bound to. A host that wants the
	 * incumbent ambient behaviour must declare it EXPLICITLY by supplying a
	 * provider whose provenance is `default-ambient`; absence is not consent.
	 */
	readonly resolveExecutionEnvironment?: HostExecutionEnvironmentProvider
}

/** The bounded producer the operator action drives. */
export interface ToolchainVerificationProducer {
	/**
	 * Run the authorized verification for the authorized tool identities.
	 *
	 * Refuses without invoking anything when the authorization capability is
	 * absent, the workspace is not trusted, no execution context is resolvable
	 * or the provider is disposed. Never throws.
	 */
	readonly verify: (
		authorization: OperatorToolchainVerificationAuthorization,
		options?: { readonly signal?: AbortSignal },
	) => Promise<ToolchainVerificationResult>
}

function catalogEntryFor(tool: string): ToolchainVerificationCatalogEntry | undefined {
	return TOOLCHAIN_VERIFICATION_CATALOG.find((entry) => entry.tool === tool)
}

interface InvocationOutcome {
	readonly kind: "VERIFIED" | "ABSENT" | "FAILED" | "TIMEOUT" | "ABORTED"
	readonly identityMatched: boolean
}

/**
 * Run ONE fixed benign check through the incumbent child-process boundary.
 *
 * `shell: false` means no shell text is ever interpreted; the executable is the
 * CLOSED-CATALOG identity and the argv is the catalog's FIXED argv. The only
 * caller-controlled inputs are the timeout, the host-owned child environment
 * and the abort signal (V2).
 */
function runFixedCheck(
	entry: ToolchainVerificationCatalogEntry,
	options: {
		readonly timeoutMs: number
		readonly environment: NodeJS.ProcessEnv | undefined
		readonly signal: AbortSignal | undefined
	},
): Promise<InvocationOutcome> {
	return new Promise((resolve) => {
		let settled = false
		const settle = (outcome: InvocationOutcome) => {
			if (settled) return
			settled = true
			resolve(outcome)
		}
		const child = execFile(
			// FIXED executable identity + FIXED argv. `shell: false` means no
			// shell text is ever interpreted (V2).
			entry.tool,
			[...entry.argv],
			{
				shell: false,
				timeout: options.timeoutMs,
				maxBuffer: MAX_VERIFICATION_OUTPUT_BYTES,
				...(options.environment !== undefined ? { env: options.environment } : {}),
				...(options.signal !== undefined ? { signal: options.signal } : {}),
			},
			(error, stdout) => {
				if (error === null) {
					const trimmed = String(stdout ?? "").trim()
					settle({ kind: "VERIFIED", identityMatched: entry.identityPattern.test(trimmed) })
					return
				}
				const code = (error as NodeJS.ErrnoException).code
				const killed = (error as { killed?: boolean }).killed === true
				if (code === "ENOENT") {
					// The OS established that this configured identity does not
					// resolve in this execution context: an AUTHORIZED
					// observation of absence, not an inference from a listing.
					settle({ kind: "ABSENT", identityMatched: false })
					return
				}
				if (code === "ETIMEDOUT" || killed) {
					settle({ kind: "TIMEOUT", identityMatched: false })
					return
				}
				if ((error as { name?: string }).name === "AbortError") {
					settle({ kind: "ABORTED", identityMatched: false })
					return
				}
				settle({ kind: "FAILED", identityMatched: false })
			},
		)
		child.on("error", (error) => {
			const code = (error as NodeJS.ErrnoException).code
			if (code === "ENOENT") {
				settle({ kind: "ABSENT", identityMatched: false })
				return
			}
			if ((error as { name?: string }).name === "AbortError") {
				settle({ kind: "ABORTED", identityMatched: false })
				return
			}
			settle({ kind: "FAILED", identityMatched: false })
		})
	})
}

function recordObservation(provider: HostToolchainReadinessObservationProvider, input: HostToolchainObservationInput): boolean {
	try {
		return provider.recordHostObservation(input) === true
	} catch {
		return false
	}
}

function refused(reason: string, tool: string): ToolchainVerificationToolResult {
	return { tool, outcome: "VERIFICATION_REFUSED", recorded: false, reason }
}

/**
 * Create the bounded operator-triggered verification producer.
 *
 * Ordinary runtime construction hands it the SAME host-owned provider the
 * session already created and the SAME context labels the AA-05-24 consumer
 * resolves, so a genuine observation lands on the consumer's own request with
 * no extra opt-in and no manual state edit.
 */
export function createToolchainVerificationProducer(
	options: ToolchainVerificationProducerOptions,
): ToolchainVerificationProducer {
	const now = options.now ?? (() => Date.now())
	const timeoutMs = options.timeoutMs ?? TOOLCHAIN_VERIFICATION_TIMEOUT_MS

	return {
		verify: async (authorization, verifyOptions) => {
			const context = authorization?.context
			const tools = Array.isArray(authorization?.tools) ? authorization.tools : []

			// V1 — the incumbent authorized operator operation is REQUIRED. A
			// look-alike object, a model request or a configuration value cannot
			// substitute for it.
			if (!hasOperatorToolchainVerificationAuthorization(authorization)) {
				return {
					executed: false,
					context,
					results: tools.map((tool) => refused("authorization_missing", tool)),
					refusedByWorkspaceTrust: false,
				}
			}

			let trusted: boolean | undefined
			try {
				trusted = options.resolveWorkspaceTrust()
			} catch {
				trusted = undefined
			}
			if (trusted !== true) {
				return {
					executed: false,
					context,
					results: tools.map((tool) => refused("workspace_not_trusted", tool)),
					refusedByWorkspaceTrust: true,
				}
			}

			// V4 — the context the observation is recorded for is the host's
			// CURRENT context, resolved at call time. A host that cannot state it
			// cannot bind an observation (fail closed).
			let hostContext: ToolchainExecutionContext | undefined
			try {
				hostContext = options.resolveContext()
			} catch {
				hostContext = undefined
			}
			if (hostContext === undefined || hostContext === null) {
				return {
					executed: false,
					context,
					results: tools.map((tool) => refused("context_unavailable", tool)),
					refusedByWorkspaceTrust: false,
				}
			}
			// The authorized context must be the context that is CURRENT. A grant
			// for a superseded context authorizes nothing here (V5).
			if (
				hostContext.environment !== context.environment ||
				hostContext.packageIdentity !== context.packageIdentity ||
				hostContext.configurationRevision !== context.configurationRevision
			) {
				return {
					executed: false,
					context,
					results: tools.map((tool) => refused("context_changed", tool)),
					refusedByWorkspaceTrust: false,
				}
			}

			// V5 — a disposed provider cannot accept an observation.
			let disposed = false
			try {
				disposed = options.provider.isDisposed() === true
			} catch {
				disposed = true
			}
			if (disposed) {
				return {
					executed: false,
					context,
					results: tools.map((tool) => refused("provider_disposed", tool)),
					refusedByWorkspaceTrust: false,
				}
			}

			// ACT-CLINEMM-AA-05-32-C3 (F1): resolve the effective launch
			// environment ONCE through the host-owned provider. A configured
			// resolution FAILURE (throw / undefined) or an ABSENT binding is an
			// explicit refusal: the launcher is NOT called, no observation is
			// recorded and no ambient environment is inherited as a fallback.
			const environmentProvider: HostExecutionEnvironmentProvider =
				options.resolveExecutionEnvironment ??
				(options.resolveChildEnvironment !== undefined
					? createHostExecutionEnvironmentProvider({
							provenance: "configured",
							resolveConfiguredEnvironment: options.resolveChildEnvironment,
						})
					: {
							resolve: () => ({
								kind: "unavailable" as const,
								reason: "execution_environment_unbound",
							}),
						})
			const environmentResolution = environmentProvider.resolve()
			if (environmentResolution.kind !== "resolved") {
				return {
					executed: false,
					context,
					results: tools.map((tool) => refused(environmentResolution.reason, tool)),
					refusedByWorkspaceTrust: false,
				}
			}
			// ONE snapshot: the frozen environment the binding names is the
			// EXACT value the launch below consumes. No re-read, no mutation.
			const environment = environmentResolution.env
			const effectiveBinding = environmentResolution.binding
			// The context the observation is bound to carries the opaque
			// effective-environment identity, so a receipt taken in one
			// effective environment cannot promote a label-identical other.
			const boundHostContext: ToolchainExecutionContext = {
				...hostContext,
				effectiveBinding,
			}

			const results: ToolchainVerificationToolResult[] = []
			let executed = false

			for (const tool of tools) {
				// V2 — ONLY a closed-catalog trusted identity with its FIXED check
				// can be invoked. Anything else is refused WITHOUT invoking
				// anything, so an arbitrary command cannot become verification.
				const entry = catalogEntryFor(tool)
				if (entry === undefined) {
					results.push(refused("unknown_tool_identity", tool))
					continue
				}
				if (verifyOptions?.signal?.aborted === true) {
					results.push({ tool, outcome: "VERIFICATION_INCONCLUSIVE", recorded: false, reason: "aborted" })
					continue
				}

				executed = true
				const outcome = await runFixedCheck(entry, {
					timeoutMs,
					environment,
					signal: verifyOptions?.signal,
				})

				if (outcome.kind === "VERIFIED") {
					// V3 — a positive status requires the identity evidence, not
					// merely exit 0.
					if (!outcome.identityMatched) {
						results.push({
							tool,
							outcome: "VERIFICATION_INCONCLUSIVE",
							recorded: false,
							reason: "identity_evidence_missing",
						})
						continue
					}
					const observedAt = now()
					const recorded = recordObservation(options.provider, {
						tool,
						observed: "AVAILABLE",
						environment: boundHostContext.environment,
						packageIdentity: boundHostContext.packageIdentity,
						effectiveBinding,
						...(Number.isFinite(observedAt) ? { observedAt } : {}),
					})
					results.push(
						recorded
							? { tool, outcome: "VERIFIED_AVAILABLE", recorded: true, reason: "identity_observed" }
							: { tool, outcome: "VERIFICATION_INCONCLUSIVE", recorded: false, reason: "observation_rejected" },
					)
					continue
				}

				if (outcome.kind === "ABSENT") {
					// An AUTHORIZED observation established absence in THIS
					// context: truthful UNAVAILABLE, not an inference.
					const observedAt = now()
					const recorded = recordObservation(options.provider, {
						tool,
						observed: "UNAVAILABLE",
						environment: boundHostContext.environment,
						packageIdentity: boundHostContext.packageIdentity,
						effectiveBinding,
						...(Number.isFinite(observedAt) ? { observedAt } : {}),
					})
					results.push(
						recorded
							? { tool, outcome: "OBSERVED_UNAVAILABLE", recorded: true, reason: "identity_absent" }
							: { tool, outcome: "VERIFICATION_INCONCLUSIVE", recorded: false, reason: "observation_rejected" },
					)
					continue
				}

				// FAILED / TIMEOUT / ABORTED: never absence and never success. No
				// observation is recorded, so an existing current observation for
				// another tool is untouched and this tool stays UNKNOWN.
				results.push({
					tool,
					outcome: outcome.kind === "FAILED" ? "VERIFICATION_FAILED" : "VERIFICATION_INCONCLUSIVE",
					recorded: false,
					reason:
						outcome.kind === "TIMEOUT"
							? "invocation_timed_out"
							: outcome.kind === "ABORTED"
								? "aborted"
								: "invocation_failed",
				})
			}

			return { executed, context: boundHostContext, results, refusedByWorkspaceTrust: false }
		},
	}
}

/**
 * Render the operator-visible report. Contains only catalog tool identities,
 * bounded outcome/reason tokens and the SANITIZED context labels — never raw
 * output, environment values, PATH contents or personal paths.
 */
export function formatToolchainVerificationReportLines(result: ToolchainVerificationResult): string {
	const context = result.context
	const header =
		context === undefined
			? "[toolchain-verification] context=unspecified"
			: `[toolchain-verification] context environment=${context.environment} package=${context.packageIdentity} config=${context.configurationRevision}`
	const lines = result.results.map(
		(entry) => `[toolchain-verification] tool=${entry.tool} outcome=${entry.outcome} reason=${entry.reason}`,
	)
	return [header, ...lines].join("\n")
}
