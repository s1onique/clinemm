/**
 * ACT-CLINEMM-VERIFIED-EXECUTION-DOGFOOD-DEFAULTS-01 (VEDD-01) — VERIFIED
 * EXECUTION AS AN ORDINARY DOGFOOD DEFAULT.
 *
 * THE DEFECT THIS QUALIFIES (W0)
 * ------------------------------
 * DEV-04 distinguished an explicit environment mandate from a profile-derived
 * default, and that distinction was load-bearing: the product provisioning
 * boundary read `CLINEMM_TWL_EXECUTABLE_QUALIFICATION` DIRECTLY, so promoting
 * the feature registry alone would have made the profile activate the
 * CAPABILITY while no executable OBLIGATION was ever provisioned. Qualifying
 * the configuration would then have said nothing about the behaviour.
 *
 * WHAT IS ASSERTED HERE
 * ---------------------
 *   - AC-01 both capabilities are effective in dogfood with NO environment
 *     override (`twl-executable-qualification` newly promoted,
 *     `twl-work-plane-admission` verified as already effective);
 *   - AC-02 the SDK/stable defaults are CONSERVED (both remain OFF);
 *   - AC-03 an explicit `=0` still disables the respective feature;
 *   - AC-04 an explicit `=1` is still supported, in either profile;
 *   - AC-05 a NORMAL dogfood session provisions the authorized executable
 *     obligation through the REAL provisioning boundary and the REAL product
 *     attach seam — not by asserting a registry constant;
 *   - AC-06 a mandated, applicable obligation whose provisioning failed is a
 *     REFUSAL, identically for the profile-derived and the explicit mandate;
 *   - AC-07 an unrelated repository receives no ClineMM-specific predicate and
 *     no automatic requirement;
 *   - AC-08 the provisioned mandatory obligation holds dependent ordinary-work
 *     admission until it is qualified;
 *   - AC-09 the committed obligation does not lose its assurance requirement on
 *     restoration.
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 * Only the temporary filesystem root, the session-data directory and the
 * workspace fixture. The policy resolution, the provenance vocabulary, the
 * closed host catalog, the provisioning decision, the fail-closed assertion and
 * the product attach seam are the production ones.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	applyDogfoodFeatureActivationProfile,
	resetDogfoodFeatureActivationProfile,
	resolveTwlCapabilityEnabledFromProfile,
	TWL_WORK_PLANE_ADMISSION_FEATURE_ID,
} from "../dogfood-feature-activation"
import { isDogfoodFeatureEnabled } from "../dogfood-feature-profile"
import {
	bindSessionExecutionPolicy,
	resolveEffectiveExecutionPolicy,
	resolveExecutableQualificationMandate,
	resolveExecutableQualificationProfileDefault,
	resolveQualificationCapability,
	resolveSessionExecutionPolicy,
	TWL_EXECUTABLE_QUALIFICATION_FEATURE_ID,
	TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR,
} from "../task-work-ledger/activation-policy"
import {
	TWL_ASSURANCE_EXECUTABLE_VERIFICATION,
	TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
	TWL_QUALIFICATION_NONE,
} from "../task-work-ledger/contracts"
import {
	resolveBunExecutable,
	resolveDogfoodEngineeringScope,
	resolveLocalQualificationActivation,
} from "../task-work-ledger/local-qualification-selection"
import {
	assertProductExecutableObligationProvisioning,
	resolveProductExecutableObligationActivation,
	TWLProductExecutableObligationProvisioningError,
} from "../task-work-ledger/product-executable-obligation-selection"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

const RUNTIME_PROFILE = "CLINEMM_RUNTIME_PROFILE"
const QUALIFICATION_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
const ADMISSION_SWITCH = "CLINEMM_TWL_WORK_PLANE_ADMISSION"
const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const SELECTION_SWITCH = "CLINEMM_TWL_LOCAL_QUALIFICATION"

const WATCHED_SWITCHES = [
	RUNTIME_PROFILE,
	QUALIFICATION_SWITCH,
	ADMISSION_SWITCH,
	LEDGER_SWITCH,
	SELECTION_SWITCH,
	"CLINEMM_EXPERIMENTAL_SANDBOX",
	"CLINE_DIR",
] as const

const SAVED: Record<string, string | undefined> = {}
const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const attached = new Set<string>()

/** The dogfood context with NEITHER switch set: the whole point of the ACT. */
const DOGFOOD_ENV = { CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv
/** The ordinary SDK/stable context with neither switch set. */
const STABLE_ENV = {} as NodeJS.ProcessEnv

beforeEach(() => {
	for (const key of WATCHED_SWITCHES) SAVED[key] = process.env[key]
	// An ORDINARY dogfood launch: nothing but the launcher-owned profile.
	process.env[RUNTIME_PROFILE] = "dogfood"
	delete process.env[QUALIFICATION_SWITCH]
	delete process.env[ADMISSION_SWITCH]
	delete process.env[LEDGER_SWITCH]
	delete process.env[SELECTION_SWITCH]
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	resetDogfoodFeatureActivationProfile()
	for (const sessionId of attached) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	attached.clear()
	while (managers.length > 0) managers.pop()?.dispose()
	while (tempRoots.length > 0) {
		const dir = tempRoots.pop() as string
		try {
			fs.chmodSync(dir, 0o755)
		} catch {
			// Already writable or already gone.
		}
		fs.rmSync(dir, { recursive: true, force: true })
	}
	for (const key of WATCHED_SWITCHES) {
		const value = SAVED[key]
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
})

function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

function gitIn(root: string, args: string[]): string {
	return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
}

function initRepo(root: string): void {
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "vedd01@example.invalid"])
	gitIn(root, ["config", "user.name", "VEDD-01"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
}

/** A working copy that carries the CLOSED catalog's host artifacts AND its oracle. */
function makeApplicableWorkspace(): string {
	const root = tempDir("vedd01-applicable-")
	initRepo(root)
	fs.mkdirSync(path.join(root, "factory/scripts"), { recursive: true })
	fs.mkdirSync(path.join(root, "apps/vscode/src/sdk/task-work-ledger"), { recursive: true })
	fs.writeFileSync(path.join(root, "factory/scripts/repository-hygiene.test.ts"), "export {}\n")
	fs.writeFileSync(path.join(root, "apps/vscode/src/sdk/task-work-ledger/activation-policy.ts"), "export {}\n")
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: host catalog artifacts"])
	return root
}

/** A working copy WITHOUT any catalog artifact: an unrelated repository. */
function makeUnrelatedWorkspace(): string {
	const root = tempDir("vedd01-unrelated-")
	initRepo(root)
	fs.writeFileSync(path.join(root, "impl.js"), "exports.total = (values) => values.length\n")
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: unrelated repository"])
	return root
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

function bindingFor(sessionId: string) {
	const binding = getTaskWorkLedgerBinding(sessionId)
	expect(binding).toBeDefined()
	return binding as NonNullable<ReturnType<typeof getTaskWorkLedgerBinding>>
}

function committedItem(sessionId: string, itemId: string): Record<string, unknown> | undefined {
	const model = bindingFor(sessionId).coordinator.model() as unknown as Record<string, unknown>
	const items = Array.isArray(model.items) ? (model.items as Array<Record<string, unknown>>) : []
	return items.find((candidate) => candidate.itemId === itemId)
}

// ---------------------------------------------------------------------------
// AC-01 / AC-02 / AC-03 / AC-04 — the EFFECTIVE activation matrix.
// ---------------------------------------------------------------------------
describe("VEDD-01 W1 — the dogfood default and the conserved SDK default", () => {
	test("AC-01: BOTH capabilities are effective in dogfood with no environment override", () => {
		// The newly promoted capability, read from the registry's own authority.
		expect(isDogfoodFeatureEnabled(TWL_EXECUTABLE_QUALIFICATION_FEATURE_ID, DOGFOOD_ENV, "dogfood")).toBe(true)
		// ... and the one that was already dogfood-default ON. Verified, not assumed.
		expect(isDogfoodFeatureEnabled(TWL_WORK_PLANE_ADMISSION_FEATURE_ID, DOGFOOD_ENV, "dogfood")).toBe(true)

		// The PRODUCTION activation seam is what actually arms them per process.
		const state = applyDogfoodFeatureActivationProfile(DOGFOOD_ENV)
		expect(state.profile).toBe("dogfood")
		expect(state.twl.workPlaneAdmission).toBe(true)
		expect(resolveTwlCapabilityEnabledFromProfile(TWL_WORK_PLANE_ADMISSION_FEATURE_ID)).toBe(true)
	})

	test("AC-02: the SDK defaults are unchanged — no profile default leaks into stable", () => {
		for (const featureId of [TWL_EXECUTABLE_QUALIFICATION_FEATURE_ID, TWL_WORK_PLANE_ADMISSION_FEATURE_ID]) {
			expect(isDogfoodFeatureEnabled(featureId, STABLE_ENV, "stable")).toBe(false)
		}
		// No profile level speaks outside dogfood.
		expect(resolveExecutableQualificationProfileDefault(STABLE_ENV)).toBeUndefined()

		// The mandate reports the INTRINSIC default, with its OWN provenance.
		const stable = resolveExecutableQualificationMandate(STABLE_ENV)
		expect(stable.mandated).toBe(false)
		expect(stable.authority).toBe("SDK_DEFAULT")

		process.env[RUNTIME_PROFILE] = "stable"
		const policy = resolveEffectiveExecutionPolicy({})
		expect(policy.executableQualification.enabled).toBe(false)
		expect(policy.executableQualification.source).toBe("disabled_default")
		expect(resolveQualificationCapability(policy).kind).toBe("unavailable")
	})

	test("AC-01: the dogfood profile default is reported as ITS OWN source", () => {
		const mandate = resolveExecutableQualificationMandate(DOGFOOD_ENV)
		expect(mandate.mandated).toBe(true)
		expect(mandate.authority).toBe("DOGFOOD_PROFILE_DEFAULT")

		const policy = resolveEffectiveExecutionPolicy({})
		expect(policy.executableQualification.enabled).toBe(true)
		expect(policy.executableQualification.source).toBe("dogfood_profile_default")
		// Availability, NOT a session-wide operator mandate: the requirement
		// still has to pass its own eligibility and applicability gates.
		const capability = resolveQualificationCapability(policy)
		expect(capability.kind).toBe("available")
		expect(capability.kind === "available" ? capability.source : null).toBe("profile_default")
	})

	test("AC-03: an explicit =0 disables it during dogfood", () => {
		const env = { [RUNTIME_PROFILE]: "dogfood", [QUALIFICATION_SWITCH]: "0" } as NodeJS.ProcessEnv
		const mandate = resolveExecutableQualificationMandate(env)
		expect(mandate.mandated).toBe(false)
		expect(mandate.authority).toBe("EXPLICIT_ENVIRONMENT_OVERRIDE")

		process.env[QUALIFICATION_SWITCH] = "0"
		const policy = resolveEffectiveExecutionPolicy({})
		expect(policy.executableQualification.enabled).toBe(false)
		expect(policy.executableQualification.source).toBe("environment")
		expect(resolveQualificationCapability(policy)).toEqual({ kind: "unavailable", cause: "operator_disabled" })

		// The task composition honours the same disable: nothing is committed.
		const composition = resolveLocalQualificationActivation({
			workspaceRoots: [makeApplicableWorkspace()],
			engineeringTaskEligible: true,
			env,
		})
		expect(composition.source).toBe("explicit_operator_disable")
		expect(composition.requirement).toBe(TWL_QUALIFICATION_NONE)
		expect(composition.contract).toBeUndefined()
	})

	test("AC-04: an explicit =1 is still supported, in either profile", () => {
		for (const profile of ["dogfood", "stable"] as const) {
			const env = { [RUNTIME_PROFILE]: profile, [QUALIFICATION_SWITCH]: "1" } as NodeJS.ProcessEnv
			const mandate = resolveExecutableQualificationMandate(env)
			expect(mandate.mandated).toBe(true)
			expect(mandate.authority).toBe("EXPLICIT_ENVIRONMENT_OVERRIDE")
		}
		// The operator's own mandate is still a SESSION-WIDE requirement.
		process.env[RUNTIME_PROFILE] = "stable"
		process.env[QUALIFICATION_SWITCH] = "1"
		const policy = resolveEffectiveExecutionPolicy({})
		expect(policy.executableQualification.source).toBe("environment")
		expect(policy.taskQualificationRequirement?.requirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
	})
})

// ---------------------------------------------------------------------------
// AC-05 / AC-06 / AC-07 — the REAL provisioning boundary.
// ---------------------------------------------------------------------------
describe("VEDD-01 W2 — product provisioning with both environment variables absent", () => {
	test("AC-05: the dogfood default provisions the SAME authorized obligation as an explicit mandate", () => {
		const applicable = makeApplicableWorkspace()

		// 1. BOTH SWITCHES ABSENT, dogfood profile: the profile-derived mandate
		//    reaches the provisioning boundary on its own.
		const profileDerived = resolveProductExecutableObligationActivation({
			workspaceRoots: [applicable],
			env: DOGFOOD_ENV,
		})
		expect(profileDerived.source).not.toBe("requirement_not_explicit")

		// 2. The same decision from the operator's own mandate, for comparison.
		const mandated = resolveProductExecutableObligationActivation({
			workspaceRoots: [applicable],
			env: { [QUALIFICATION_SWITCH]: "1" } as NodeJS.ProcessEnv,
		})

		if (resolveBunExecutable() === null) {
			// Truthful environment outcome, never a substitution: no runtime
			// means no executed expectation, so no obligation is imposed — and
			// for an APPLICABLE repository that is a REFUSAL (AC-06).
			expect(profileDerived.source).toBe("no_executable_route")
			expect(profileDerived.spec).toBeUndefined()
			expect(() => assertProductExecutableObligationProvisioning(profileDerived)).toThrow(
				TWLProductExecutableObligationProvisioningError,
			)
			return
		}

		// The obligation itself is IDENTICAL; only the authority differs.
		expect(profileDerived.source).toBe("profile_default_catalog_check")
		expect(mandated.source).toBe("operator_mandated_catalog_check")
		expect(profileDerived.spec).toBeDefined()
		expect(profileDerived.spec?.itemId).toBe(TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR)
		expect(profileDerived.spec?.oracleRelativePath).toBe("factory/scripts/repository-hygiene.test.ts")
		expect(profileDerived.spec?.argv).toEqual(["test", "./factory/scripts/repository-hygiene.test.ts"])
		expect(profileDerived.spec?.requiredAssurance).toBe("LOCAL_ENGINEERING_CHECK")
		expect(profileDerived.spec?.itemId).toBe(mandated.spec?.itemId)
		expect(profileDerived.spec?.verificationCondition).toBe(mandated.spec?.verificationCondition)

		// Fail-closed protection applies to the profile-derived obligation too.
		expect(() => assertProductExecutableObligationProvisioning(profileDerived)).not.toThrow()
	})

	test("AC-06: an applicable mandatory provisioning failure is a refusal, for EITHER authority", () => {
		// The assertion is authority-blind by construction: it reads the
		// DECISION, so the same failure refuses activation whatever authorized
		// the obligation. Both provisioning failures are covered.
		for (const source of ["oracle_not_declarable", "no_executable_route"] as const) {
			expect(() =>
				assertProductExecutableObligationProvisioning({
					source,
					detail: "the provisioning premise is missing",
				}),
			).toThrow(TWLProductExecutableObligationProvisioningError)
		}
		// Every LAWFUL absence stays silent: no mandate, or an inapplicable
		// repository. A refusal here would break ordinary sessions.
		for (const source of ["requirement_not_explicit", "repository_not_applicable"] as const) {
			expect(() =>
				assertProductExecutableObligationProvisioning({ source, detail: "no obligation is required" }),
			).not.toThrow()
		}

		// And the REAL decision for an applicable repository under the dogfood
		// default is either provisioned or refused — never silently absent.
		const decision = resolveProductExecutableObligationActivation({
			workspaceRoots: [makeApplicableWorkspace()],
			env: DOGFOOD_ENV,
		})
		if (decision.spec === undefined) {
			expect(["oracle_not_declarable", "no_executable_route"]).toContain(decision.source)
			expect(() => assertProductExecutableObligationProvisioning(decision)).toThrow(
				TWLProductExecutableObligationProvisioningError,
			)
		} else {
			expect(decision.source).toBe("profile_default_catalog_check")
		}
	})

	test("AC-07: an unrelated repository receives no unauthorized predicate and no requirement", () => {
		const unrelated = makeUnrelatedWorkspace()

		// AN ORDINARY DOGFOOD SESSION over an unrelated repository.
		const decision = resolveProductExecutableObligationActivation({
			workspaceRoots: [unrelated],
			env: DOGFOOD_ENV,
		})
		expect(decision.source).toBe("repository_not_applicable")
		expect(decision.spec).toBeUndefined()
		expect(() => assertProductExecutableObligationProvisioning(decision)).not.toThrow()

		// The host-owned engineering SCOPE is not established either, so the
		// carrier — and therefore any automatic requirement — is absent.
		const scope = resolveDogfoodEngineeringScope({ workspaceRoots: [unrelated], env: DOGFOOD_ENV })
		expect(scope.eligible).toBe(false)
		expect(scope.source).toBe("repository_not_applicable")

		const composition = resolveLocalQualificationActivation({
			workspaceRoots: [unrelated],
			engineeringTaskEligible: scope.eligible,
			env: DOGFOOD_ENV,
		})
		expect(composition.requirement).toBe(TWL_QUALIFICATION_NONE)
		expect(composition.contract).toBeUndefined()
	})
})

// ---------------------------------------------------------------------------
// AC-05 / AC-08 / AC-09 — the REAL product attach seam, end to end.
// ---------------------------------------------------------------------------
describe("VEDD-01 W2 — a NORMAL dogfood session, end to end", () => {
	test("AC-05/AC-08/AC-09: the ordinary dogfood launch provisions the obligation and holds its dependants", async () => {
		const workspace = makeApplicableWorkspace()
		const sessionId = "vedd01-dogfood-session"
		process.env.CLINE_DIR = path.join(tempDir("vedd01-cline-"), ".cline")

		// ---- THE PRODUCTION COMPOSITION, in the production order. ----
		// Nothing here sets a qualification switch: the profile is the only input.
		const scope = resolveDogfoodEngineeringScope({ workspaceRoots: [workspace] })
		// The task-START coordinator BINDS the activation decision it resolved,
		// and the identity boundary CONSUMES that same decision
		// (`settleSessionExecutionPolicy`). Resolving without binding would hand
		// the boundary a second, carrier-less resolution — the exact drift
		// DECA-01 had to repair — so the binding is part of the production path.
		bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({ dogfoodEngineeringScope: scope.eligible }))
		const sessionExecutionPolicy = resolveSessionExecutionPolicy(sessionId, {
			providerId: null,
			modelId: null,
			dogfoodEngineeringScope: scope.eligible,
		})
		// The ledger carrier is what makes the task an eligible engineering task.
		expect(sessionExecutionPolicy.taskWorkLedger.enabled).toBe(true)
		expect(sessionExecutionPolicy.executableQualification.source).toBe("dogfood_profile_default")

		const localQualificationActivation = resolveLocalQualificationActivation({
			workspaceRoots: [workspace],
			engineeringTaskEligible: sessionExecutionPolicy.taskWorkLedger.enabled,
		})
		const executableObligationActivation = resolveProductExecutableObligationActivation({
			workspaceRoots: [workspace],
		})

		if (executableObligationActivation.spec === undefined) {
			// No Bun runtime: the mandate exists and the repository is
			// applicable, so the ONLY lawful outcome is the refusal (AC-06).
			// An activation that silently attached WITHOUT the obligation would
			// be the very defect this ACT exists to prevent.
			expect(() => assertProductExecutableObligationProvisioning(executableObligationActivation)).toThrow(
				TWLProductExecutableObligationProvisioningError,
			)
			return
		}

		assertProductExecutableObligationProvisioning(executableObligationActivation)
		const sessionsDir = tempDir("vedd01-sessions-")
		const bind = async () => {
			process.env.CLINE_DIR = path.join(tempDir("vedd01-cline-"), ".cline")
			return attachTaskWorkLedgerForStartedSession({
				sessionId,
				objective: "Repair the implementation until the authorized check passes.",
				mode: "act",
				sessionsDir,
				workspaceRoots: [workspace],
				qualificationExecutor: manager(),
				...(localQualificationActivation.requirement === TWL_QUALIFICATION_EXECUTABLE_REQUIRED
					? { taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED }
					: {}),
				...(localQualificationActivation.contract === undefined
					? {}
					: { localQualificationContract: localQualificationActivation.contract }),
				executableObligation: executableObligationActivation.spec,
			})
		}

		const bound = await bind()
		expect(bound).not.toBeNull()
		attached.add(sessionId)

		// AC-05: the mandatory obligation IS in the committed ledger, named by
		// the CLOSED catalog, with the executable assurance class.
		const item = committedItem(sessionId, TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR)
		expect(item).toBeDefined()
		expect(item?.assuranceRequirement).toBe(TWL_ASSURANCE_EXECUTABLE_VERIFICATION)

		// AC-08: a dependent ordinary-work item cannot be admitted while its
		// mandatory prerequisite is unqualified.
		const coordinator = bindingFor(sessionId).coordinator
		const dependentId = "vedd01-dependent"
		const proposed = await coordinator.proposeBreakdown("root", [
			{
				itemId: dependentId,
				title: "The dependent work rests on the authorized check",
				dependencies: [TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR],
				verificationCondition: "the dependent work rests on the authorized check",
			},
		])
		expect(proposed.kind).toBe("committed")
		expect((await coordinator.selectItem(dependentId)).kind).toBe("refused")

		// AC-09: a RESTORED session conserves the obligation's assurance
		// requirement — it can never be silently downgraded.
		disposeTaskWorkLedgerBinding(sessionId)
		attached.delete(sessionId)
		const restored = await bind()
		expect(restored).not.toBeNull()
		attached.add(sessionId)
		expect(committedItem(sessionId, TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR)?.assuranceRequirement).toBe(
			TWL_ASSURANCE_EXECUTABLE_VERIFICATION,
		)
		expect((await bindingFor(sessionId).coordinator.selectItem(dependentId)).kind).toBe("refused")
	})
})
