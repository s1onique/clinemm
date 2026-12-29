/**
 * ACT-CLINEMM-ALM-01-C2 (W1b) — exact RECEIVING capability conservation for
 * capability-bound Learn admission.
 *
 * C1 computed an envelope identity by PROJECTING A BUILDER INVOCATION
 * (`computeLearnEnvelopeIdentity` → `buildExperimentalReconCapability(...)`).
 * It never compared that against the capability the RECEIVER actually handed
 * to the sandbox backend. This module is the single narrow canonical
 * projection over the ACTUAL receiving capability, so the authorized
 * observation and the receiving observation are compared as two genuinely
 * independent values.
 *
 * It adds NO authority of its own: it is a pure canonicalization + digest
 * over the incumbent `CommandCapability` contract
 * (`sdk/packages/core/src/runtime/sandbox/types.ts`). Every effect-bearing
 * field on that contract is projected; omitting one would be a defect.
 */
import { createHash } from "node:crypto"
import type { CommandCapability } from "@cline/core"
import type { LearnEnvelopeIdentity } from "./alm01c1.learn-admission"

/**
 * Canonical, effect-bearing projection of a receiving capability.
 *
 * `cwd` is deliberately NOT in the authority projection: it is the resolution
 * INPUT (the controller's last-known workspace root vs the command's own
 * working directory), it grants nothing, and binding it here would reject the
 * ordinary positive path. The exact cwd/invocation is bound separately as the
 * confirmed SUBJECT, never as a capability grant.
 */
export interface LearnReceivingCapabilityProjection {
	readonly readonlyRoots: readonly string[]
	readonly writableRoots: readonly string[]
	readonly denyReadSubpaths: readonly string[]
	readonly createOnlyRoots: readonly string[]
	readonly network: "allow" | "deny"
	readonly sshAgent: "agent" | "deny"
	readonly environmentMode: "inherit" | "sanitized" | "unknown"
	readonly environmentAllow: readonly string[]
	readonly digest: string
}

function canon(values: readonly string[] | undefined): string[] {
	return [...new Set((values ?? []).filter((v) => typeof v === "string" && v.length > 0))].sort()
}

function projectCore(input: {
	readonly readonlyRoots?: readonly string[]
	readonly writableRoots?: readonly string[]
	readonly denyReadSubpaths?: readonly string[]
	readonly createOnlyRoots?: readonly string[]
	readonly network: "allow" | "deny"
	readonly sshAgent: "agent" | "deny"
	readonly environmentMode: "inherit" | "sanitized" | "unknown"
	readonly environmentAllow?: readonly string[]
}) {
	const core = {
		readonlyRoots: canon(input.readonlyRoots),
		writableRoots: canon(input.writableRoots),
		denyReadSubpaths: canon(input.denyReadSubpaths),
		createOnlyRoots: canon(input.createOnlyRoots),
		network: input.network,
		sshAgent: input.sshAgent,
		environmentMode: input.environmentMode,
		environmentAllow: input.environmentMode === "sanitized" ? canon(input.environmentAllow) : [],
	}
	const digest = createHash("sha256").update(JSON.stringify(core)).digest("hex")
	return { ...core, digest }
}

/**
 * Project the ACTUAL receiving capability (what is handed to
 * `SandboxBackend.prepare`). Every effect-bearing field of `CommandCapability`
 * is projected, including the typed per-command `createOnlyRoots` addition
 * that the job manager attaches for this job.
 */
export function projectLearnReceivingCapability(capability: CommandCapability): LearnReceivingCapabilityProjection {
	const sshMode = (capability.sshAuthenticationAuthority as { mode?: unknown } | undefined)?.mode
	const environment = capability.environment
	const environmentMode = environment?.mode === "sanitized" || environment?.mode === "inherit" ? environment.mode : "unknown"
	return projectCore({
		readonlyRoots: capability.readonlyRoots,
		writableRoots: capability.writableRoots,
		denyReadSubpaths: capability.denyReadSubpaths,
		createOnlyRoots: capability.createOnlyRoots,
		network: capability.network === "allow" ? "allow" : "deny",
		sshAgent: sshMode === "agent" ? "agent" : "deny",
		environmentMode,
		environmentAllow: environment?.mode === "sanitized" ? environment.allow : [],
	})
}

/**
 * Project the AUTHORIZED envelope identity (the operator-visible, confirmed
 * envelope) into the SAME canonical shape, so the authorized value and the
 * receiving value are comparable without either being derived from the other.
 */
export function projectAuthorizedLearnEnvelope(identity: LearnEnvelopeIdentity): LearnReceivingCapabilityProjection {
	return projectCore({
		readonlyRoots: identity.readonlyRoots,
		writableRoots: identity.writableRoots,
		denyReadSubpaths: identity.denyReadSubpaths,
		createOnlyRoots: identity.createOnlyRoots,
		network: identity.network,
		sshAgent: identity.sshAgent,
		environmentMode:
			identity.environmentMode === "sanitized" || identity.environmentMode === "inherit"
				? identity.environmentMode
				: "unknown",
		environmentAllow: identity.environmentAllow,
	})
}

/**
 * Exact conservation: the receiving capability projection must be byte-equal
 * to the authorized envelope projection. Unknown is NEVER a match; a
 * per-command addition is ONLY accepted when it does not change the canonical
 * projection (i.e. it adds no effect-bearing authority).
 */
export function learnReceivingCapabilityConserved(authorizedDigest: string, capability: CommandCapability): boolean {
	if (typeof authorizedDigest !== "string" || authorizedDigest.length === 0) {
		return false
	}
	return projectLearnReceivingCapability(capability).digest === authorizedDigest
}
