/**
 * ACT-CLINEMM-DOGFOOD-ENGINEERING-CARRIER-ACTIVATION-01 (DECA-01).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Every claim below is made through the
 * seams production actually runs — the effective execution policy, the composed
 * local-qualification activation, and the authoritative identity boundary
 * (`attachTaskWorkLedgerForStartedSession`), whose COMMITTED ledger model is read
 * back. Nothing is re-implemented here and no policy is shadowed.
 *
 * WHY THIS ACT EXISTS
 * -------------------
 * The ledger CARRIER is the only carrier a task qualification requirement can
 * live in (EQI-03), so the carrier is what makes a task an eligible engineering
 * task. Before DECA-01 the carrier could be established in exactly two ways:
 *
 *   - an explicit `CLINEMM_TASK_WORK_LEDGER` switch, or
 *   - a MODEL-SPECIFIC default (`MODEL_EXECUTION_DEFAULTS`, which covers only the
 *     MiniMax M3.1 Flash routings).
 *
 * An ordinary dogfood launch therefore obtained the qualified engineering
 * control plane only when the operator happened to be running one hard-coded
 * model identity. D11 (`deb7aee8d`) observed exactly that: the operator's
 * DeepSeek identity produced `carrier false -> task_not_eligible`, with no
 * mandate and no check, unless a manual switch was set.
 *
 * WHAT WAS REPAIRED (W2). One bounded addition: `resolveDogfoodEngineeringScope`
 * decides, from HOST data only (the launcher-owned runtime profile and the
 * ACTUAL workspace's host-owned engineering artifacts), whether an activation is
 * inside the QUALIFIED DOGFOOD ENGINEERING SCOPE; `resolveEffectiveExecutionPolicy`
 * consumes that decision at a NEW host-composition precedence level that sits
 * BELOW the model-specific default. No model registry was added, no parallel
 * configuration framework, and no intent classifier.
 *
 * WHAT IS DELIBERATELY UNCHANGED. The carrier is separated from semantic
 * attestation, from the executable-qualification REQUIREMENT, from local check
 * selection and from sandbox/resource authority. This suite asserts each
 * separation rather than assuming it.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { isDogfoodFeatureEnabled } from "../dogfood-feature-profile"
import {
	bindSessionExecutionPolicy,
	clearSessionExecutionPolicy,
	type EffectiveExecutionPolicy,
	resolveEffectiveExecutionPolicy,
	resolveTaskQualificationRequirement,
} from "../task-work-ledger/activation-policy"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED, TWL_QUALIFICATION_NONE } from "../task-work-ledger/contracts"
import {
	resolveDogfoodEngineeringScope,
	resolveLocalQualificationActivation,
} from "../task-work-ledger/local-qualification-selection"
import { hasAuthorizedLocalCheckCapability } from "../task-work-ledger/local-working-copy-qualification"
import { attachTaskWorkLedgerForStartedSession, disposeTaskWorkLedgerBinding } from "../task-work-ledger/session-host"

const REPO_ROOT = path.resolve(fileURLToPath(new URL("../../../../..", import.meta.url)))
const RUNTIME_PROFILE = "CLINEMM_RUNTIME_PROFILE"
const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const QUALIFICATION_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
const SELECTION_SWITCH = "CLINEMM_TWL_LOCAL_QUALIFICATION"
const DEMONSTRATION_SWITCH = "CLINEMM_TWL_QUALIFICATION_DEMONSTRATION"

/**
 * THE OPERATOR'S ACTUAL IDENTITIES (W0), taken from the operator's own provider
 * configuration rather than from a guess: the DeepSeek routings, the
 * OpenCode-compatible aliases that route to the same DeepSeek family, the
 * OpenAI-compatible routing the live dogfood session runs, and one unrelated
 * vendor. NONE of them appears in `MODEL_EXECUTION_DEFAULTS`, which is the point
 * — the qualified control plane must not depend on which one is selected.
 */
const OPERATOR_IDENTITIES: ReadonlyArray<{ readonly providerId: string; readonly modelId: string }> = [
	{ providerId: "deepseek", modelId: "deepseek-chat" },
	{ providerId: "deepseek", modelId: "deepseek-flash" },
	{ providerId: "opencode", modelId: "deepseek-v4.1-flash" },
	{ providerId: "opencode-go", modelId: "deepseek-v4.1-flash" },
	{ providerId: "openai-compatible", modelId: "minimax-m3" },
	{ providerId: "anthropic", modelId: "claude-sonnet-4-5" },
]

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const openedSessions = new Set<string>()
const savedEnv = new Map<string, string | undefined>()

beforeEach(() => {
	// MANUAL_ENVIRONMENT_OVERRIDES=NONE. Every activation switch is cleared, so
	// nothing below can be produced by an inherited fixture value.
	for (const key of [
		RUNTIME_PROFILE,
		LEDGER_SWITCH,
		QUALIFICATION_SWITCH,
		SELECTION_SWITCH,
		DEMONSTRATION_SWITCH,
		"CLINE_DIR",
	]) {
		savedEnv.set(key, process.env[key])
		delete process.env[key]
	}
})

afterEach(() => {
	for (const sessionId of openedSessions) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
		clearSessionExecutionPolicy(sessionId)
	}
	openedSessions.clear()
	while (managers.length > 0) managers.pop()?.dispose()
	while (tempRoots.length > 0) fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	for (const [key, value] of savedEnv) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
	savedEnv.clear()
})

function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

/**
 * THE PRODUCTION COMPOSITION, composed exactly the way the host composes it:
 * scope first (host data), then the effective policy, then the qualification
 * activation whose eligibility input is the policy's own carrier.
 */
function productionComposition(
	identity: { readonly providerId: string; readonly modelId: string },
	workspaceRoots: readonly string[] | undefined,
) {
	const scope = resolveDogfoodEngineeringScope({ workspaceRoots })
	const policy = resolveEffectiveExecutionPolicy({
		providerId: identity.providerId,
		modelId: identity.modelId,
		dogfoodEngineeringScope: scope.eligible,
	})
	const activation = resolveLocalQualificationActivation({
		workspaceRoots,
		engineeringTaskEligible: policy.taskWorkLedger.enabled,
	})
	return { scope, policy, activation }
}

describe("DECA-01 W1 — the RED condition, executed as the pre-repair composition", () => {
	test("with no host scope composed, the dogfood engineering carrier and its mandate are absent", () => {
		process.env[RUNTIME_PROFILE] = "dogfood"
		expect(fs.existsSync(path.join(REPO_ROOT, "factory/scripts/repository-hygiene.test.ts"))).toBe(true)
		expect(fs.existsSync(path.join(REPO_ROOT, "apps/vscode/src/sdk/task-work-ledger/activation-policy.ts"))).toBe(true)

		const unscoped = resolveEffectiveExecutionPolicy({ providerId: "deepseek", modelId: "deepseek-chat" })
		expect(unscoped.taskWorkLedger.enabled).toBe(false)
		expect(unscoped.taskWorkLedger.source).toBe("disabled_default")

		const activation = resolveLocalQualificationActivation({
			workspaceRoots: [REPO_ROOT],
			// ELIGIBLE_ENGINEERING_TASK is a consequence of the carrier (EQI-03),
			// and the carrier is exactly what is missing here.
			engineeringTaskEligible: unscoped.taskWorkLedger.enabled,
		})
		expect(activation.source).toBe("task_not_eligible")
		expect(activation.requirement).toBe(TWL_QUALIFICATION_NONE)
		expect(activation.contract).toBeUndefined()
	})
})

describe("DECA-01 W3 — positive controls: model-independent dogfood activation", () => {
	for (const identity of OPERATOR_IDENTITIES) {
		test(`${identity.providerId}/${identity.modelId}: the qualified scope establishes the carrier and its mandate with no switches`, () => {
			process.env[RUNTIME_PROFILE] = "dogfood"
			const { scope, policy, activation } = productionComposition(identity, [REPO_ROOT])

			expect(scope.eligible).toBe(true)
			expect(scope.source).toBe("dogfood_applicable_workspace")

			expect(policy.taskWorkLedger.enabled).toBe(true)
			// The carrier came from the HOST composition, never from a model table.
			expect(policy.taskWorkLedger.source).toBe("host_composition")

			expect(activation.source).toBe("dogfood_profile_default")
			expect(activation.requirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
			expect(activation.contract).toBeDefined()
			expect(activation.contract?.check.checkId).toBe("repository-hygiene")
			expect(hasAuthorizedLocalCheckCapability(activation.contract?.check as object)).toBe(true)
		})
	}

	test("COMMITTED authority, not resolver output: the DeepSeek task's own durable ledger carries the requirement", async () => {
		process.env[RUNTIME_PROFILE] = "dogfood"
		const identity = { providerId: "deepseek", modelId: "deepseek-chat" }
		const { policy, activation } = productionComposition(identity, [REPO_ROOT])

		const sessionId = "session-deca01-w3-commit"
		process.env.CLINE_DIR = path.join(tempDir("deca01-commit-cline-"), ".cline")
		// The activation decision is bound first, exactly as `SdkTaskStartCoordinator`
		// does; the identity boundary CONSUMES it rather than re-resolving.
		bindSessionExecutionPolicy(sessionId, policy)
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Carry out the requested engineering task and report what was observed.",
			mode: "act",
			sessionsDir: tempDir("deca01-commit-sessions-"),
			workspaceRoots: [REPO_ROOT],
			qualificationExecutor: manager(),
			providerId: identity.providerId,
			modelId: identity.modelId,
			taskQualificationRequirement: activation.requirement,
			localQualificationContract: activation.contract as never,
		})
		expect(binding).not.toBeNull()
		openedSessions.add(sessionId)

		const model = (binding as NonNullable<typeof binding>).coordinator.model() as unknown as Record<string, unknown>
		expect(model.qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
	})
})
describe("DECA-01 W3 — conservation controls", () => {
	test("the stable profile never activates the scope and changes nothing", () => {
		// `CLINEMM_RUNTIME_PROFILE` is absent (cleared by the fixture) => stable.
		const { scope, policy, activation } = productionComposition({ providerId: "deepseek", modelId: "deepseek-chat" }, [
			REPO_ROOT,
		])
		expect(scope.eligible).toBe(false)
		expect(scope.source).toBe("stable_profile")
		expect(policy.taskWorkLedger.enabled).toBe(false)
		expect(policy.taskWorkLedger.source).toBe("disabled_default")
		expect(activation.source).toBe("stable_profile_default")
		expect(activation.requirement).toBe(TWL_QUALIFICATION_NONE)
		expect(activation.contract).toBeUndefined()
	})

	test("an explicit operator disable wins inside the dogfood scope", () => {
		process.env[RUNTIME_PROFILE] = "dogfood"
		process.env[LEDGER_SWITCH] = "0"
		const { scope, policy, activation } = productionComposition({ providerId: "deepseek", modelId: "deepseek-chat" }, [
			REPO_ROOT,
		])
		// The scope IS applicable; the operator's decision still wins.
		expect(scope.eligible).toBe(true)
		expect(policy.taskWorkLedger.enabled).toBe(false)
		expect(policy.taskWorkLedger.source).toBe("environment")
		expect(activation.requirement).toBe(TWL_QUALIFICATION_NONE)
		expect(activation.contract).toBeUndefined()
	})

	test("an explicit operator enable is conserved outside the dogfood scope", () => {
		process.env[LEDGER_SWITCH] = "1"
		const { policy } = productionComposition({ providerId: "deepseek", modelId: "deepseek-chat" }, [REPO_ROOT])
		expect(policy.taskWorkLedger.enabled).toBe(true)
		expect(policy.taskWorkLedger.source).toBe("environment")
	})

	test("the model-specific default keeps precedence, so its behaviour is unchanged", () => {
		process.env[RUNTIME_PROFILE] = "dogfood"
		const { policy } = productionComposition({ providerId: "minimax", modelId: "MiniMax-M3.1-Flash" }, [REPO_ROOT])
		expect(policy.taskWorkLedger.enabled).toBe(true)
		expect(policy.taskWorkLedger.source).toBe("model_configuration_default")
	})

	test("no implicit semantic-attestation, demonstration or requirement grant", () => {
		process.env[RUNTIME_PROFILE] = "dogfood"
		const { policy } = productionComposition({ providerId: "deepseek", modelId: "deepseek-chat" }, [REPO_ROOT])
		expect(policy.semanticAttestation.enabled).toBe(false)
		expect(policy.semanticAttestation.source).toBe("disabled_default")
		expect(policy.executableQualificationProfile.profile).toBe("none")
		expect(policy.executableQualification.source).toBe("disabled_default")
		// The scope establishes the CARRIER; it does not create a task requirement.
		expect(policy.taskQualificationRequirement?.requirement).toBe(TWL_QUALIFICATION_NONE)
	})
	test("a conversational (non-eligible) task gains no mandate even in an applicable workspace", () => {
		process.env[RUNTIME_PROFILE] = "dogfood"
		const { policy } = productionComposition({ providerId: "deepseek", modelId: "deepseek-chat" }, [REPO_ROOT])
		expect(policy.taskWorkLedger.enabled).toBe(true)
		const conversational = resolveLocalQualificationActivation({
			workspaceRoots: [REPO_ROOT],
			engineeringTaskEligible: false,
		})
		expect(conversational.source).toBe("task_not_eligible")
		expect(conversational.requirement).toBe(TWL_QUALIFICATION_NONE)
		expect(conversational.contract).toBeUndefined()
	})

	test("an unrelated repository receives neither the carrier nor a ClineMM-specific check", () => {
		process.env[RUNTIME_PROFILE] = "dogfood"
		const unrelated = tempDir("deca01-unrelated-")
		const { scope, policy, activation } = productionComposition({ providerId: "deepseek", modelId: "deepseek-chat" }, [
			unrelated,
		])
		expect(scope.eligible).toBe(false)
		expect(scope.source).toBe("repository_not_applicable")
		expect(policy.taskWorkLedger.enabled).toBe(false)
		expect(activation.source).toBe("task_not_eligible")
		expect(activation.requirement).toBe(TWL_QUALIFICATION_NONE)
		expect(activation.contract).toBeUndefined()
	})

	test("a previously committed qualification requirement is never downgraded", () => {
		process.env[RUNTIME_PROFILE] = "dogfood"
		process.env[LEDGER_SWITCH] = "0"
		const carrierless = resolveEffectiveExecutionPolicy({
			providerId: "deepseek",
			modelId: "deepseek-chat",
			dogfoodEngineeringScope: true,
		})
		expect(carrierless.taskWorkLedger.enabled).toBe(false)
		const committed: EffectiveExecutionPolicy = {
			...carrierless,
			taskQualificationRequirement: {
				requirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
				source: "host_task_authorization",
			},
		}
		const resolved = resolveTaskQualificationRequirement(committed)
		expect(resolved.requirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		expect(resolved.source).toBe("host_task_authorization")
	})

	test("the seatbelt refusal stays fail-closed: a committed requirement with no carrier is refused", async () => {
		process.env[RUNTIME_PROFILE] = "dogfood"
		process.env[LEDGER_SWITCH] = "0"
		const carrierless = resolveEffectiveExecutionPolicy({
			providerId: "deepseek",
			modelId: "deepseek-chat",
			dogfoodEngineeringScope: true,
		})
		const sessionId = "session-deca01-w3-refusal"
		process.env.CLINE_DIR = path.join(tempDir("deca01-refusal-cline-"), ".cline")
		bindSessionExecutionPolicy(sessionId, carrierless)
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Carry out the requested engineering task and report what was observed.",
			mode: "act",
			sessionsDir: tempDir("deca01-refusal-sessions-"),
			workspaceRoots: [REPO_ROOT],
			qualificationExecutor: manager(),
			taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		})
		expect(binding).toBeNull()
	})
})

describe("DECA-01 W4 — registry conservation", () => {
	test("the delivered composition is dogfood-default-on and the switch semantics are untouched", () => {
		expect(isDogfoodFeatureEnabled("twl-dogfood-engineering-carrier", {}, "dogfood")).toBe(true)
		expect(isDogfoodFeatureEnabled("twl-dogfood-engineering-carrier", {}, "stable")).toBe(false)
		// The operator's own switch gains NO profile default: its semantics are
		// unchanged and the delivered default is the SEPARATE composition.
		expect(isDogfoodFeatureEnabled("task-work-ledger-enablement", {}, "dogfood")).toBe(false)
		expect(isDogfoodFeatureEnabled("task-work-ledger-enablement", { CLINEMM_TASK_WORK_LEDGER: "1" }, "dogfood")).toBe(true)
		// Semantic attestation remains an explicit operator act in every profile.
		expect(isDogfoodFeatureEnabled("twl-semantic-attestation", {}, "dogfood")).toBe(false)
	})
})
