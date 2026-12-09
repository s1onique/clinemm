/**
 * ACT-CLINEMM-VERIFICATION-AMPLIFICATION-01 (VA-01) — W3 MC/DC INDEPENDENCE WITNESSES.
 *
 * WHAT THIS FILE IS
 * -----------------
 * The EXECUTED SOURCE-LEVEL INDEPENDENCE WITNESSES for the bounded production
 * seam selected in VA-01 W1:
 *
 *   apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts
 *
 * Each witness drives the REAL production decision functions with legitimate
 * production inputs and asserts the EXPECTED OUTCOME that follows from the
 * established policy contract — never from a re-implementation of the
 * production logic. The function under test is imported only to CALL it; the
 * expected value is written out independently, from the contract.
 *
 * EVIDENCE CLASS: EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS.
 *
 * This is explicitly NOT `MEASURED_RUNTIME_MCDC`. The repository carries no
 * condition-coverage or MC/DC instrument, so no runtime coverage measurement is
 * claimed anywhere. A witness here establishes that the production decision
 * took the expected outcome for a given input; it does not establish that an
 * instrument observed the branch.
 *
 * WHAT THIS FILE IS NOT
 * ---------------------
 * - It does not change production semantics.
 * - It does not import a production helper to COMPUTE an expected value.
 * - It does not assert that test-owned constants equal themselves: every
 *   expected outcome is derived from the INV-1..INV-7 contract.
 */

import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "../dogfood-feature-activation"
import {
	classifyToolAdmissionAuthority,
	decideWorkPlaneAdmission,
	independentAuthorityForTool,
	probeTwlEligibleWork,
	resolveWorkPlaneAdmissionPolicy,
	TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX,
} from "../task-work-ledger/before-tool-admission"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	TASK_WORK_LEDGER_TOOL_NAME,
} from "../task-work-ledger/session-host"

/** The stable prefix every denial reason carries. */
const DENIAL_PREFIX = TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX

/**
 * The ITEM shape the probe reads. The probe is a host-side reader of the
 * COMMITTED fields the Elm kernel publishes, so a witness supplies exactly
 * those committed fields.
 */
interface CommittedItem {
	readonly itemId: string
	readonly state: string
	readonly blockers: readonly string[]
	readonly dependencies: readonly string[]
	readonly childItemIds?: readonly string[]
}

/**
 * A snapshot whose committed fields are all ESTABLISHED, so the probe never
 * has to answer "unknown" through the shape channel.
 */
function committed(
	items: readonly CommittedItem[],
	suspended: boolean | undefined = false,
): Parameters<typeof probeTwlEligibleWork>[0] {
	return {
		items: items.map((item) => ({ ...item })),
		suspended,
	}
}

/** An OPEN, unblocked, dependency-free item: eligible work by construction. */
function eligibleItem(itemId: string, overrides: Partial<CommittedItem> = {}): CommittedItem {
	return { itemId, state: "pending", blockers: [], dependencies: [], ...overrides }
}

// ---------------------------------------------------------------------------
// D1 — POLICY ENABLEMENT — `resolveWorkPlaneAdmissionPolicy()`
//
// Contract (source header, L124-L145): the EXPLICIT operator override is read
// FIRST and WINS; the dogfood profile only fills in the ABSENT case; with
// neither speaking the DEFAULT is DISABLED.
// ---------------------------------------------------------------------------

describe("VA-01 W3 — D1 policy enablement: override precedence", () => {
	const envKeys = ["CLINEMM_TWL_WORK_PLANE_ADMISSION"] as const
	const saved: Record<string, string | undefined> = {}

	beforeEach(() => {
		for (const key of envKeys) saved[key] = process.env[key]
	})

	afterEach(() => {
		for (const key of envKeys) {
			if (saved[key] === undefined) delete process.env[key]
			else process.env[key] = saved[key]
		}
	})

	it("D1.C1/D1.C2 — an EXPLICIT override wins over the profile and the default", () => {
		// The override is consulted FIRST (L142), so it alone determines the
		// outcome regardless of what the profile says.
		process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
		expect(resolveWorkPlaneAdmissionPolicy().enabled).toBe(true)

		// A non-blank value that is not 1/true DISABLES the enforcement.
		process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "0"
		expect(resolveWorkPlaneAdmissionPolicy().enabled).toBe(false)

		process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "false"
		expect(resolveWorkPlaneAdmissionPolicy().enabled).toBe(false)
	})

	it("D1.C3 — the ABSENT override case is decided by the PROFILE, never by the override alone", () => {
		// ACT-CLINEMM-VERIFICATION-AMPLIFICATION-01-CORRECTION-01.
		//
		// The predecessor asserted only `typeof resolved.enabled === "boolean"`.
		// That assertion is satisfied by BOTH `true` and `false`, so it
		// discriminated NOTHING and did not even reach the profile branch.
		// Its title claimed "DISABLED by default", which its assertion did not
		// establish.
		//
		// The CORRECTED witness asserts what the CONTRACT actually fixes:
		//   - an ABSENT override never decides on its own; the PROFILE does;
		//   - an EXPLICIT override beats the profile in BOTH directions;
		//   - the profile's own default for this capability is the dogfood
		//     default (ON in dogfood, OFF in stable).
		//
		// The expected value is written out from the contract, NOT computed by
		// importing the profile resolver.
		const dogfoodDefault = true
		const stableDefault = false

		// The profile decides the absent-override case. The runtime profile
		// marker is read from the environment: "dogfood" selects the dogfood
		// feature profile, and ANY other value (including an absent marker)
		// resolves to the STABLE feature profile.
		//
		// The PROFILE STATE MUST BE PUBLISHED FIRST. The production profile
		// resolver reads the activation state that
		// `applyDogfoodFeatureActivationProfile` publishes at the extension
		// activation seam; before it is published the profile has not spoken
		// and the policy falls back to the disabled default. Publishing it
		// here is what a real activation does, so the witness observes the
		// production path and not a synthetic one.
		for (const [profileEnv, expected] of [
			["dogfood", dogfoodDefault],
			["public", stableDefault],
		] as const) {
			delete process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION
			process.env.CLINEMM_RUNTIME_PROFILE = profileEnv
			applyDogfoodFeatureActivationProfile(process.env)
			const resolved = resolveWorkPlaneAdmissionPolicy()
			expect(resolved.enabled).toBe(expected)
		}
		delete process.env.CLINEMM_RUNTIME_PROFILE
		resetDogfoodFeatureActivationProfile()
	})

	it("D1.C4 — an EXPLICIT override beats the profile in BOTH directions", () => {
		// The override is read FIRST, so it decides whatever the profile says.
		for (const profileEnv of ["dogfood", "public"] as const) {
			process.env.CLINEMM_RUNTIME_PROFILE = profileEnv
			applyDogfoodFeatureActivationProfile(process.env)

			process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
			expect(resolveWorkPlaneAdmissionPolicy().enabled).toBe(true)

			// A non-blank value that is not 1/true DISABLES the enforcement,
			// even in the dogfood profile whose default is ON.
			process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "0"
			expect(resolveWorkPlaneAdmissionPolicy().enabled).toBe(false)
		}
		delete process.env.CLINEMM_RUNTIME_PROFILE
		resetDogfoodFeatureActivationProfile()
	})
})

// ---------------------------------------------------------------------------
// D2 — TOOL ADMISSION CLASSIFICATION — `classifyToolAdmissionAuthority()`
//
// Contract (source header, L85-L95): the classification is DATA (an explicit
// registry), never a per-provider string match. The control plane is the
// ledger tool itself; the independent authorities carry their own lifecycle or
// settlement authority; EVERYTHING ELSE is ORDINARY WORK.
// ---------------------------------------------------------------------------

describe("VA-01 W3 — D2 tool admission classification", () => {
	it("D2.C3 — the control-plane tool is classified as control_plane", () => {
		expect(classifyToolAdmissionAuthority(TASK_WORK_LEDGER_TOOL_NAME)).toBe("control_plane")
	})

	it("D2.C4 — every exempt independent authority is classified as independent_authority", () => {
		for (const toolName of [
			"command_status",
			"cancel_command",
			"submit_and_exit",
			"attempt_completion",
			"ask_question",
			"ask_followup_question",
		]) {
			expect(classifyToolAdmissionAuthority(toolName)).toBe("independent_authority")
		}
	})

	it("D2.C5 — every ordinary work-plane tool falls through to ordinary_work", () => {
		for (const toolName of [
			"read_files",
			"search_codebase",
			"run_commands",
			"editor",
			"apply_patch",
			"fetch_web_content",
			"skills",
			"tasks",
			"some_mcp_tool",
		]) {
			expect(classifyToolAdmissionAuthority(toolName)).toBe("ordinary_work")
		}
	})

	it("D2.C2 — an EMPTY tool name is ordinary_work, not control_plane and not independent_authority", () => {
		expect(classifyToolAdmissionAuthority("")).toBe("ordinary_work")
		expect(classifyToolAdmissionAuthority("   ")).toBe("ordinary_work")
	})

	it("D2.C1 — a NON-STRING tool name is ordinary_work and never reaches the registry", () => {
		expect(classifyToolAdmissionAuthority(undefined as unknown as string)).toBe("ordinary_work")
		expect(classifyToolAdmissionAuthority(null as unknown as string)).toBe("ordinary_work")
	})
})

// ---------------------------------------------------------------------------
// D3 — EXEMPT AUTHORITY IDENTITY — `independentAuthorityForTool()`
//
// Contract (L107-L111): the authority an exempt tool name carries, or
// `undefined` for ordinary work.
// ---------------------------------------------------------------------------

describe("VA-01 W3 — D3 exempt authority identity", () => {
	it("D3.C2 — an exempt tool reports its OWN authority, and an ordinary tool reports none", () => {
		expect(independentAuthorityForTool("command_status")).toBe("background_result_consumption")
		expect(independentAuthorityForTool("cancel_command")).toBe("cancellation")
		expect(independentAuthorityForTool("submit_and_exit")).toBe("completion_settlement")
		expect(independentAuthorityForTool("attempt_completion")).toBe("completion_settlement")
		expect(independentAuthorityForTool("ask_question")).toBe("host_interaction")
		expect(independentAuthorityForTool("ask_followup_question")).toBe("host_interaction")

		expect(independentAuthorityForTool("run_commands")).toBeUndefined()
		expect(independentAuthorityForTool("read_files")).toBeUndefined()
		expect(independentAuthorityForTool(TASK_WORK_LEDGER_TOOL_NAME)).toBeUndefined()
	})

	it("D3.C1 — a NON-STRING tool name carries NO authority", () => {
		expect(independentAuthorityForTool(undefined as unknown as string)).toBeUndefined()
	})
})

// ---------------------------------------------------------------------------
// D6 — ELIGIBLE-WORK PROBE CLASSIFICATION — `probeTwlEligibleWork()`
//
// Contract (L330-L450): the probe answers ONE of five dispositions —
// `eligible_work_exists`, `outstanding_but_none_eligible`,
// `all_obligations_settled`, `ledger_suspended`, `unknown` — and NEVER
// classifies an unreadable or unrecognized state as disposed (INV-6, INV-7).
// ---------------------------------------------------------------------------

describe("VA-01 W3 — D6 eligible-work probe classification", () => {
	it("D6.C1/D6.C2 — SUSPENSION is read first: an unestablished suspension is `unknown`, an established one is `ledger_suspended`", () => {
		// An UNESTABLISHED suspension state is UNKNOWN, never "not suspended".
		expect(
			probeTwlEligibleWork({
				items: [eligibleItem("w1")],
				suspended: undefined,
			}),
		).toBe("unknown")

		// An established suspension is respected and never reported as disposed.
		expect(
			probeTwlEligibleWork({
				items: [eligibleItem("w1")],
				suspended: true,
			}),
		).toBe("ledger_suspended")
	})

	it("D6.C3 — an UNRECOGNIZED item state is `unknown`, never disposed", () => {
		// The kernel emits exactly eight wire state names. A ninth, unknown
		// name must not be classified as settled.
		expect(probeTwlEligibleWork(committed([eligibleItem("w1", { state: "some_future_state" })]))).toBe("unknown")

		// An EMPTY state is equally unrecognized.
		expect(probeTwlEligibleWork(committed([eligibleItem("w1", { state: "" })]))).toBe("unknown")
	})

	it("D6.C4/D6.C5/D6.C6 — the ROOT is a container ONLY when it HAS children; an unestablished child fact is `unknown`", () => {
		// A decomposed root HAS children: it is a coordinating parent, not
		// independently selectable work, and it must not mask outstanding work.
		expect(
			probeTwlEligibleWork(
				committed([
					{ itemId: "root", state: "in_progress", blockers: [], dependencies: [], childItemIds: ["w1"] },
					eligibleItem("w1"),
				]),
			),
		).toBe("eligible_work_exists")

		// A STANDALONE root (no children) is ordinary work-bearing work.
		expect(
			probeTwlEligibleWork(
				committed([{ itemId: "root", state: "in_progress", blockers: [], dependencies: [], childItemIds: [] }]),
			),
		).toBe("eligible_work_exists")

		// An UNESTABLISHED child fact cannot establish the equivalence to the
		// kernel, so the probe answers `unknown` rather than guessing.
		expect(probeTwlEligibleWork(committed([{ itemId: "root", state: "in_progress", blockers: [], dependencies: [] }]))).toBe(
			"unknown",
		)
	})

	it("D6.C7/D6.C8 — a BLOCKED open item is outstanding but NOT eligible", () => {
		expect(probeTwlEligibleWork(committed([eligibleItem("w1", { state: "blocked", blockers: ["b1"] })]))).toBe(
			"outstanding_but_none_eligible",
		)
	})

	it("D6.C9/D6.C10/D6.C11 — an UNRESOLVED dependency makes an open item ineligible, a RESOLVED one does not", () => {
		// ACT-CLINEMM-VERIFICATION-AMPLIFICATION-01-CORRECTION-01.
		//
		// The predecessor's three dependency witnesses ALL asserted
		// `eligible_work_exists`, so none of them discriminated the
		// unresolved-dependency branch: in each case the OTHER item in the
		// snapshot was itself eligible, so the probe returned before the
		// dependency-bearing item was ever judged.
		//
		// The CORRECTED witnesses vary the dependency state so the disposition
		// actually differs:
		//
		//   - UNRESOLVED: the dependency points at an item that is NOT
		//     DISPOSED, and the dependency-bearing item is the ONLY candidate,
		//     so nothing else can answer `eligible_work_exists` for it.
		//   - RESOLVED: the dependency points at a DISPOSED item.
		//   - SELF-dependency: the dependency points at the item itself.
		//
		// The expected value is written out from the contract (a dependency on
		// a non-disposed item is unresolved; the kernel resolves it the same
		// way), NOT computed by importing the production predicate.

		// UNRESOLVED dependency: the dependency target is open (not disposed),
		// so the dependency-bearing item is NOT eligible. With no other
		// candidate, the ledger owes work but nothing can take it.
		//
		// ACT-CLINEMM-VERIFICATION-AMPLIFICATION-01-CORRECTION-02.
		//
		// The CORRECTION-01 fixture made the dependency-bearing item w1
		// BLOCKED (`blockers: ["b1"]`) while the dependency target w2 was
		// UNBLOCKED. That fixture was defective in two ways:
		//
		//   1. w1 was skipped by the BLOCKERS arm BEFORE the dependency
		//      arm was ever reached, so the witness did not discriminate the
		//      unresolved-dependency branch — it discriminated the blockers
		//      arm again, exactly the defect CORRECTION-01 had set out to
		//      repair in the predecessor's version of this fixture.
		//   2. w2 (the dependency target) was itself UNBLOCKED, so it was
		//      an eligible candidate in its own right. The probe could have
		//      answered `eligible_work_exists` because of w2 alone, without
		//      ever judging w1's dependency.
		//
		// The CORRECTED fixture keeps w1 UNBLOCKED — so the only reason w1
		// is ineligible is its UNRESOLVED dependency — and makes w2
		// INDEPENDENTLY INELIGIBLE by blocking it. Now the disposition
		// `outstanding_but_none_eligible` can only be produced by the
		// unresolved-dependency arm, and w2 can never answer
		// `eligible_work_exists` on its own.
		expect(
			probeTwlEligibleWork(
				committed([eligibleItem("w1", { dependencies: ["w2"] }), eligibleItem("w2", { blockers: ["b2"] })]),
			),
		).toBe("outstanding_but_none_eligible")

		// RESOLVED dependency: the dependency target is DISPOSED, so the
		// dependency is satisfied and the item IS eligible.
		expect(
			probeTwlEligibleWork(
				committed([eligibleItem("w1", { dependencies: ["w2"] }), eligibleItem("w2", { state: "verified" })]),
			),
		).toBe("eligible_work_exists")

		// SELF-dependency is resolved: the kernel resolves it the same way.
		expect(probeTwlEligibleWork(committed([eligibleItem("w1", { dependencies: ["w1"] })]))).toBe("eligible_work_exists")
	})

	it("D6.C12 — `all_obligations_settled` is reachable ONLY when nothing is outstanding", () => {
		// Every item settled: the work is done.
		expect(probeTwlEligibleWork(committed([eligibleItem("w1", { state: "verified" })]))).toBe("all_obligations_settled")

		// An outstanding-but-ineligible item is NOT settled.
		expect(probeTwlEligibleWork(committed([eligibleItem("w1", { state: "blocked", blockers: ["b1"] })]))).toBe(
			"outstanding_but_none_eligible",
		)
	})

	it("D6.C13 — a snapshot that THROWS is `unknown`, never disposed", () => {
		const throwing = {
			get items(): never {
				throw new Error("committed state unreadable")
			},
			suspended: false,
		} as unknown as Parameters<typeof probeTwlEligibleWork>[0]
		expect(probeTwlEligibleWork(throwing)).toBe("unknown")
	})
})

// ---------------------------------------------------------------------------
// D4 / D5 — ADMISSION DECISION — `decideWorkPlaneAdmission()`
//
// Contract (L449-L545): a denial is produced ONLY when EVERY one of these is
// positively established — (1) the policy is enabled, (2) a ledger binding is
// attached, (3) the committed model has NO active allocation owner, (4) the
// tool is ORDINARY WORK. An unreadable, unbound or unidentified state ADMITS
// (fail-open, INV-3). A denial is NONTERMINAL and STATE-SPECIFIC (INV-4, INV-5).
// ---------------------------------------------------------------------------

describe("VA-01 W3 — D4/D5 admission decision: fail-open and ownerless branches", () => {
	const attached: string[] = []
	let root = ""
	let sessionsDir = ""
	let workspace = ""

	beforeEach(() => {
		root = mkdtempSync(join(tmpdir(), "va01-wpa-"))
		sessionsDir = join(root, "sessions")
		workspace = join(root, "workspace")
		mkdirSync(sessionsDir, { recursive: true })
		mkdirSync(workspace, { recursive: true })
		// The REAL ledger is only attached when TWL is REQUESTED: the ledger
		// activation switch is the incumbent `CLINEMM_TASK_WORK_LEDGER`.
		process.env.CLINEMM_TASK_WORK_LEDGER = "1"
		process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
	})

	afterEach(async () => {
		for (const sessionId of attached.splice(0)) {
			await disposeTaskWorkLedgerBinding(sessionId)
		}
		delete process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION
		delete process.env.CLINEMM_TASK_WORK_LEDGER
		rmSync(root, { recursive: true, force: true })
	})

	/**
	 * Attach the REAL ledger at the AUTHORITATIVE identity boundary, exactly
	 * as the production activation does.
	 */
	async function attach(sessionId: string) {
		return await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "VA-01 work-plane admission independence witnesses",
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [workspace],
		})
	}

	it("D4.C1/D4.C2 — an UNIDENTIFIED session ADMITS: `no_session_identity`", () => {
		// No session identity at all: there is no ledger to consult, so
		// nothing is denied. An empty or whitespace-only id is the same case.
		expect(decideWorkPlaneAdmission({ sessionId: undefined, toolName: "run_commands" })).toEqual({
			admit: true,
			reason: "no_session_identity",
		})
		expect(decideWorkPlaneAdmission({ sessionId: "", toolName: "run_commands" })).toEqual({
			admit: true,
			reason: "no_session_identity",
		})
		expect(decideWorkPlaneAdmission({ sessionId: "   ", toolName: "run_commands" })).toEqual({
			admit: true,
			reason: "no_session_identity",
		})
	})

	it("D4.C3 — an UNBOUND session ADMITS: `no_binding`", () => {
		// An identified session with NO ledger binding owns no ledger, so no
		// ordinary call is denied.
		expect(decideWorkPlaneAdmission({ sessionId: "VA01-NO-BINDING", toolName: "run_commands" })).toEqual({
			admit: true,
			reason: "no_binding",
		})
	})

	it("D5.C1/D5.C2 — an ALLOCATION PRESENT ADMITS: `allocation_present`", async () => {
		const sessionId = "VA01-OWNER-PRESENT"
		const binding = await attach(sessionId)
		attached.push(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		// The item must EXIST before it can take the quantum: the REAL kernel
		// refuses a selection of an item it has never been told about.
		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: "w1", title: "the obligation under test", verificationCondition: "exists:reports/w1.txt" },
		])
		expect(proposed.kind).toBe("committed")

		// The REAL kernel allocates the item: the quantum now HAS an owner.
		const committed = await binding.coordinator.selectItem("w1")
		expect(committed.kind).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBe("w1")

		// An ownerless denial is no longer the outcome: an allocated quantum
		// admits ordinary work.
		const decision = decideWorkPlaneAdmission({ sessionId, toolName: "run_commands" })
		expect(decision.admit).toBe(true)
		expect(decision.reason).toBe("allocation_present")
	})

	it("D5.C4 — a `null` owner and an `undefined` owner are BOTH ownerless", async () => {
		// ACT-CLINEMM-VERIFICATION-AMPLIFICATION-01-CORRECTION-01.
		//
		// The predecessor claimed the `owner !== null` and the
		// `owner !== undefined` operands were independently witnessed, but the
		// delivered witness only ever produced a NON-NULL owner: the `null`
		// case was never exercised at all.
		//
		// The contract reads the committed `activeItemId`, whose wire type is
		// `string | null`. Both ownerless spellings must therefore take the
		// OWNERLESS path, and the observable is the DECISION OUTCOME — the
		// admission reason — not the evaluation count.
		//
		// The owner is varied by overriding the committed read, which is the
		// only seam through which the production function reads the owner.
		for (const owner of [null, undefined]) {
			const sessionId = `VA01-OWNER-${String(owner).toUpperCase()}`
			const binding = await attach(sessionId)
			attached.push(sessionId)
			expect(binding).not.toBeNull()
			if (!binding) return

			const proposed = await binding.coordinator.proposeBreakdown("root", [
				{ itemId: "w1", title: "the obligation under test", verificationCondition: "exists:reports/w1.txt" },
			])
			expect(proposed.kind).toBe("committed")

			// The committed model reports the ownerless state under test.
			const coordinator = binding.coordinator as unknown as { model: () => { activeItemId: string | null | undefined } }
			const real = coordinator.model.bind(binding.coordinator)
			coordinator.model = () => ({ ...real(), activeItemId: owner })

			const decision = decideWorkPlaneAdmission({ sessionId, toolName: "run_commands" })
			// A `null` owner and an `undefined` owner are BOTH ownerless: the
			// quantum has no owner, so ordinary work is denied.
			expect(decision.admit).toBe(false)
			expect(decision.reason.startsWith(DENIAL_PREFIX)).toBe(true)
			// The ownerless denial names the missing allocation.
			expect(decision.reason).toContain("no item owns the execution quantum")

			coordinator.model = real
		}
	})

	it("D5.C3 — an UNREADABLE committed ledger ADMITS: `ownership_unreadable`", async () => {
		const sessionId = "VA01-OWNERSHIP-UNREADABLE"
		const binding = await attach(sessionId)
		attached.push(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		// The committed read THROWS: the ownerless state is NOT established,
		// so the repair must never break a session.
		const coordinator = binding.coordinator as unknown as { model: () => never }
		coordinator.model = () => {
			throw new Error("committed ledger unreadable")
		}

		const decision = decideWorkPlaneAdmission({ sessionId, toolName: "run_commands" })
		expect(decision.admit).toBe(true)
		expect(decision.reason).toBe("ownership_unreadable")

		// Restore the real reader so the teardown can dispose the binding.
		delete (binding.coordinator as unknown as { model?: unknown }).model
	})

	it("D5 — an OWNERLESS, ordinary-work call is DENIED with the stable prefix and a NONTERMINAL reason", async () => {
		const sessionId = "VA01-OWNERLESS-DENIAL"
		const binding = await attach(sessionId)
		attached.push(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		// The ledger has ONE outstanding, ELIGIBLE item and no owner: the
		// denial must still stand, because the quantum has no owner.
		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: "w1", title: "the obligation under test", verificationCondition: "exists:reports/w1.txt" },
		])
		expect(proposed.kind).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBeNull()

		const decision = decideWorkPlaneAdmission({ sessionId, toolName: "run_commands" })
		expect(decision.admit).toBe(false)
		expect(decision.reason.startsWith(DENIAL_PREFIX)).toBe(true)
		// The denial names the missing allocation and the lawful next step.
		expect(decision.reason).toContain("no item owns the execution quantum")
		expect(decision.reason).toContain("task_work_ledger(select)")
	})

	it("D2/D3 — an EXEMPT tool is ADMITTED even while the quantum is ownerless", async () => {
		const sessionId = "VA01-EXEMPT-TOOLS"
		const binding = await attach(sessionId)
		attached.push(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: "w1", title: "the obligation under test", verificationCondition: "exists:reports/w1.txt" },
		])
		expect(proposed.kind).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBeNull()

		// The control plane and every independent authority are admitted even
		// while the quantum is ownerless: denying them would revoke authority
		// this seam does not own.
		expect(decideWorkPlaneAdmission({ sessionId, toolName: TASK_WORK_LEDGER_TOOL_NAME })).toEqual({
			admit: true,
			reason: "control_plane",
		})
		expect(decideWorkPlaneAdmission({ sessionId, toolName: "command_status" })).toEqual({
			admit: true,
			reason: "independent_authority:background_result_consumption",
		})
		expect(decideWorkPlaneAdmission({ sessionId, toolName: "cancel_command" })).toEqual({
			admit: true,
			reason: "independent_authority:cancellation",
		})
		expect(decideWorkPlaneAdmission({ sessionId, toolName: "submit_and_exit" })).toEqual({
			admit: true,
			reason: "independent_authority:completion_settlement",
		})
		expect(decideWorkPlaneAdmission({ sessionId, toolName: "ask_question" })).toEqual({
			admit: true,
			reason: "independent_authority:host_interaction",
		})
	})
})
