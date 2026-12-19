/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C2 — REGISTERED NON-MUTANT PROTECTION
 * REGISTRY.
 *
 * Three required protections of the frozen AA contract
 * (`aa01c3c4c1.required-coverage.ts`) carry NO reachable concrete production
 * mutant:
 *
 *   * RP-08-PENDING-CONSERVATION        -> M08        VERIFIED_ACTUAL_GUARD
 *   * RP-14-FRESH-OCCURRENCE-ADMISSIBLE -> M20b       VERIFIED_ACTUAL_GUARD
 *   * RP-03-BLOCKED-ASK-SEPARATE        -> M03,M13,M21 ABSTRACT_ONLY_EXCLUSION
 *
 * A static disposition map entry or a roster row is NOT evidence. This registry
 * is the single declarative authority for the COMPACT producer/validation
 * adapter that replaces roster-only coverage credit for exactly these three
 * obligations: it fixes the witness suite, the binding config, the exact case
 * roster, the required named assertion tokens, the governing source predicates
 * and the emitted event/effect artifact for each obligation.
 *
 * It is deliberately SMALL: no fourth layer is invented, no generic evidence
 * framework is introduced and the registered concrete-mutant roster
 * (`aa01c3c4.production-mutants.roster.ts`) is untouched.
 */

export type Aa01NonMutantDisposition = "VERIFIED_ACTUAL_GUARD" | "ABSTRACT_ONLY_EXCLUSION"

export type Aa01NonMutantEventRole = "rp08-event" | "rp14-effect" | "rp03-barrier"

export interface Aa01NonMutantGoverningSource {
	/** Repo-relative path of the governing production source. */
	readonly file: string
	/** Exact source predicate (symbol/branch) the protection relies on. Never a line number. */
	readonly predicate: string
}

export interface Aa01NonMutantProtectionSpec {
	/** Required protection identity (one entry of REQUIRED_PROTECTIONS). */
	readonly protection: string
	/** Exact proof families this record credits (owned by the protection). */
	readonly proofFamilies: readonly string[]
	readonly disposition: Aa01NonMutantDisposition
	/** Executed witness suite (repo-relative, committed authoritative checkout). */
	readonly witnessSuite: string
	/** Registered Vitest binding config (repo-relative). */
	readonly suiteConfig: string
	/** Exact committed zero-skip case total for the witness suite. */
	readonly suiteTotal: number
	/** Exact case-id prefixes that MUST pass (never a prefix-only coverage claim). */
	readonly requiredCases: readonly string[]
	/** Named semantic discriminator tokens that MUST appear in the witness source. */
	readonly requiredNamedAssertions: readonly string[]
	/** Environment variable the witness uses to emit its event/effect artifact. */
	readonly eventEnv: string
	readonly eventRole: Aa01NonMutantEventRole
	/**
	 * Exact effect facts the canonical validator re-derives from the RAW event/
	 * effect artifact, keyed by case id. Every declared entry must equal the
	 * artifact's own observed value (never inferred from an ack or a retirement).
	 */
	readonly requiredEffects?: Readonly<Record<string, Readonly<Record<string, number | boolean | string>>>>
	/** Governing production source predicates (committed source, no fixed lines). */
	readonly governingSources: readonly Aa01NonMutantGoverningSource[]
	/** Explicit guard/exclusion scope statement and limits. */
	readonly scope: string
}

export const AA01C3C4C1_RP08_SUITE =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4-c1.authentic-queue-consumption.host.test.ts"
export const AA01C3C4C1_RP08_CONFIG = "apps/vscode/vitest.config.aa01c3c3c4c1.ts"
export const AA01C3C4C1_RP08_FIXTURE =
	"apps/vscode/src/sdk/__tests__/fixtures/aa01-c3-c3-c2-host-response-seam.ts"
export const AA01C3C4C1_P09_SUITE =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c3-c1.p09-readmission.host.test.ts"
export const AA01C3C4C1_C5_SUITE =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts"
export const AA01C3C4C1_AGENTS_SOURCE_CONFIG = "apps/vscode/vitest.config.aa01-agents-source.ts"

/** Event/effect artifact environment variables (fixed by the registered witness). */
export const AA01C3C4C1_RP08_EVENT_ENV = "AA01C3C4C2_RP08_EVENT_OUT"
export const AA01C3C4C1_RP14_EFFECT_ENV = "AA01C3C4C1_RP14_EFFECT_OUT"
export const AA01C3C4C1_RP03_BARRIER_ENV = "AA01C5_SP_S02_BARRIER_OUT"

/** Frozen model digest the exclusion's abstract contract is pinned to. */
export const AA01C3C4C1_FROZEN_MODEL_PATH =
	"tools/formal-verification/verification/aa01.auto-approval-authority.dfy"
export const AA01C3C4C1_FROZEN_MODEL_SHA256 =
	"31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3"

export const AA01C3C4C1_NON_MUTANT_PROTECTIONS: readonly Aa01NonMutantProtectionSpec[] = [
	{
		protection: "RP-08-PENDING-CONSERVATION",
		proofFamilies: ["M08"],
		disposition: "VERIFIED_ACTUAL_GUARD",
		witnessSuite: AA01C3C4C1_RP08_SUITE,
		suiteConfig: AA01C3C4C1_RP08_CONFIG,
		suiteTotal: 12,
		requiredCases: ["RP08-1", "RP08-2"],
		requiredNamedAssertions: [
			"RP08_OWNED_PENDING_IDENTITY_CONSERVED",
			"RP08_NO_PRESETTLEMENT_COMPETING_ADMISSION",
			"RP08_OWNED_M_SETTLEMENT_CARDINALITY",
			"RP08_FRESH_POST_SETTLEMENT_ADMISSION",
		],
		eventEnv: AA01C3C4C1_RP08_EVENT_ENV,
		eventRole: "rp08-event",
		requiredEffects: {
			"RP08-1": {
				mAdmissions: 1,
				aAdmissions: 1,
				executorInvocations: 2,
				preSettlementClaimed: 0,
				preSettlementRuntimeTurnsStarted: 1,
			},
			"RP08-2": { mAdmissions: 0 },
		},
		governingSources: [
			{
				file: "sdk/packages/core/src/runtime/host/local-runtime-host.ts",
				predicate:
					"LocalRuntimeHost.runTurn resolvedDelivery = input.delivery ?? (session.interactive && !canStartRun ? 'queue' : undefined) then enqueue+return",
			},
			{
				file: "sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts",
				predicate:
					"PendingPromptsController.scheduleDrain/drain refuse on !session.agent.canStartRun(); requeueFront on refusal",
			},
			{
				file: "sdk/packages/agents/src/agent-runtime.ts",
				predicate:
					"AgentRuntime.execute refuses a second concurrent run ('Agent runtime is already running')",
			},
			{
				file: "apps/vscode/src/sdk/sdk-interaction-coordinator.ts",
				predicate:
					"SdkInteractionCoordinator.settle is identity-bound (approvalRequestIdentityMatches refusal leaves the pending slot untouched; only the matched slot is cleared)",
			},
			{
				file: "apps/vscode/src/sdk/sdk-session-event-coordinator.ts",
				predicate:
					"terminal-wake CB-1 applicability branch manufactures no marker and never writes the pending slot",
			},
		],
		scope:
			"VERIFIED_ACTUAL_GUARD, not a concrete mutant kill. Mutually masking guards: a competing occurrence reaching its own pending would have to defeat resolvedDelivery AND both scheduleDrain/drain canStartRun guards AND the runtime single-run refusal in sequence, so no physically killed M08 is asserted. Excludes any fabricated second pending slot. No live execution claim (REAL_PRODUCTION_SEAM, NOT_LIVE).",
	},
	{
		protection: "RP-14-FRESH-OCCURRENCE-ADMISSIBLE",
		proofFamilies: ["M20b"],
		disposition: "VERIFIED_ACTUAL_GUARD",
		witnessSuite: AA01C3C4C1_P09_SUITE,
		suiteConfig: AA01C3C4C1_AGENTS_SOURCE_CONFIG,
		suiteTotal: 13,
		requiredCases: ["A09-10", "A09-11", "A09-12"],
		requiredNamedAssertions: [
			"RP11_REJECTED_A_ADMISSION_COUNT",
			"RP11_STALE_BOUND_RESPONSE_ROUTE",
			"RP12_FRESH_HOST_IDENTITY",
			"RP12_FOREIGN_TOKEN_PENDING_CONSERVED",
			"RP14_REJECTED_A_ZERO_ADMISSION",
			"RP14_FRESH_B_ADMISSION",
			"RP14_FRESH_C_ADMISSION",
			"RP14_NO_REJECTED_A_REVIVAL",
		],
		eventEnv: AA01C3C4C1_RP14_EFFECT_ENV,
		eventRole: "rp14-effect",
		requiredEffects: {
			"A09-10": {
				rejectedAAdmissions: 0,
				staleBoundQueuedDelta: 0,
				freshBAdmissions: 1,
				executorInvocations: 1,
				freshBIdentityDistinct: true,
				finalPendingSettled: true,
			},
			"A09-11": {
				rejectedAAdmissions: 0,
				freshBAdmissions: 1,
				executorInvocations: 1,
				freshIdentityDistinct: true,
				pendingConservedAfterForeignToken: true,
			},
			"A09-12": {
				rejectedAAdmissions: 0,
				freshBAdmissions: 1,
				freshCAdmissions: 1,
				executorInvocations: 2,
				freshBIdentityDistinct: true,
			},
		},
		governingSources: [
			{
				file: "apps/vscode/src/sdk/sdk-interaction-coordinator.ts",
				predicate:
					"matching-NO settlement clears the pending slot, records denial keyed to the rejected occurrence's own toolCallId, writes NO cross-occurrence state; a fresh occurrence publishes a NEW host-minted pending slot and its own authority evaluates BEFORE any pending is opened",
			},
			{
				file: "apps/vscode/src/sdk/approval-request-identity.ts",
				predicate: "occurrence identity binds sessionId + epoch + fresh host-minted messageTs + toolCallId",
			},
			{
				file: "sdk/packages/agents/src/agent-runtime.ts",
				predicate:
					"AgentRuntime occurrence/admission boundary: per-occurrence messageTs minted on each lawful emission",
			},
			{
				file: "apps/vscode/src/sdk/sdk-followup-coordinator.ts",
				predicate:
					"isBoundApprovalDecisionResponse consumed no-op route guard for a bound approval decision that settled no live pending occurrence",
			},
		],
		scope:
			"VERIFIED_ACTUAL_GUARD with executed adjacent positive and negative controls, not a concrete mutant kill. No speculative rejection-poison flag and no fake concrete M20b mutant exist. Negative controls A09-10/A09-11 and positive fresh occurrence A09-12 are all required; effect observations are emitted by a minimal TEST-ONLY sidecar (no production diagnostics). REAL_PRODUCTION_SEAM, NOT_LIVE.",
	},
	{
		protection: "RP-03-BLOCKED-ASK-SEPARATE",
		proofFamilies: ["M03", "M13", "M21"],
		disposition: "ABSTRACT_ONLY_EXCLUSION",
		witnessSuite: AA01C3C4C1_C5_SUITE,
		suiteConfig: AA01C3C4C1_AGENTS_SOURCE_CONFIG,
		suiteTotal: 51,
		requiredCases: [
			"X04-4",
			"S04a",
			"X04-3a",
			"X04-3b",
			"S04c",
			"S04b",
			"X14-4d",
			"SP-S02-BARRIER",
			"S02",
			"S03a",
			"S03b",
		],
		requiredNamedAssertions: ["SP_S02_BARRIER_DECISION_OBLIGATION_TYPED", "SP_S02_BARRIER_NO_HOST_SHELL_FALLBACK"],
		eventEnv: AA01C3C4C1_RP03_BARRIER_ENV,
		eventRole: "rp03-barrier",
		requiredEffects: {
			"SP-S02-BARRIER": { prepares: 0, supervisors: 0, managerStarts: 1 },
		},
		governingSources: [
			{
				file: "sdk/packages/core/src/runtime/command-policy/command-policy.ts",
				predicate: "canonical typed command-policy lattice CommandDecision kind allow|ask|deny",
			},
			{
				file: "apps/vscode/src/sdk/sdk-tool-policies.ts",
				predicate:
					"evaluateCommandToolApprovalWithPlan decision kinds deny execution_plan_invalid / host_hard_deny, allow host_mode_all / host_mode_safe_only_rule / risk_v2_structured_promotion, ask host_mode_manual / risk_hard_floor",
			},
			{
				file: "apps/vscode/src/sdk/sdk-interaction-coordinator.ts",
				predicate:
					"resolvePendingToolApproval mintApprovalRequestId + approvalRequestIdentityMatches occurrence-bound consume; messageResponse never settles",
			},
			{
				file: "apps/vscode/src/sdk/command-job-manager.ts",
				predicate:
					"mandatorySeatbeltExecutionOnContext -> seatbelt-required-but-unavailable / sandbox-unavailable / sandbox-prepare-failed refusal, zero host-shell fallback",
			},
		],
		scope:
			"ABSTRACT_ONLY_EXCLUSION under the frozen contract's own condition (abstractExclusionPermitted: true; abstract-only exclusion only if no distinct production ingress, with adjacent hard-deny/positive/refusal controls). Owns EXACTLY [M03, M13, M21] production disposition. NOT a concrete-mutant kill, NOT an assertion that a separate BlockedAsk/ESatisfy nonwaivable operator satisfaction transition exists, NOT removal of the M03/M13/M21 proof-family obligations; the frozen model proof mutations are conserved. Source inventory evidence, not a universal proof from absence.",
	},
]

export function aa01c3c4c1NonMutantSpec(protection: string): Aa01NonMutantProtectionSpec | null {
	return AA01C3C4C1_NON_MUTANT_PROTECTIONS.find((s) => s.protection === protection) ?? null
}

/** Families credited by the registered non-mutant records. */
export function aa01c3c4c1NonMutantFamilies(): string[] {
	return AA01C3C4C1_NON_MUTANT_PROTECTIONS.flatMap((s) => [...s.proofFamilies])
}

/**
 * Canonical acceptance record shape for one registered non-mutant protection.
 * Only the canonical validator (`validateAa01NonMutantRecords`) produces this;
 * a caller-supplied enum, prose or JSON boolean is never an accepted record.
 */
export interface Aa01NonMutantAcceptedRecord {
	readonly protection: string
	readonly disposition: Aa01NonMutantDisposition
	readonly proofFamilies: readonly string[]
	/** Digests bound to the committed current source / raw bytes. */
	readonly witnessSha256: string
	readonly configSha256: string
	readonly governingSourceDigests: readonly { readonly file: string; readonly sha256: string }[]
	readonly rawReportSha256: string
	readonly rawLogSha256: string
	readonly eventArtifactSha256: string
	readonly runId: string
	readonly subjectHead: string
	readonly subjectTree: string
	/** Digest over the whole accepted record (receipt/record binding). */
	readonly recordDigest: string
}
