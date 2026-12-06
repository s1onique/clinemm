/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-02 — SUCCESSOR INSTRUMENT witness.
 *
 * EXPERIMENT-ONLY. Deterministic fixtures. ZERO provider requests, ZERO paid
 * inference.
 *
 * Each test pins ONE of the seven corrections, and the ADVERSARIAL cases
 * prove that the successor cannot be fooled into claiming containment it
 * did not establish.
 *
 * The ORIGINAL runner (`../mc02-trial-runner.ts`) is NOT modified and is NOT
 * imported here: this witness exercises the SUCCESSOR instrument only.
 */
import { describe, expect, it } from "bun:test"
import {
	buildBoundedApprovalCallback,
	buildIndependentAxes,
	countIterationsAtEventBoundary,
	deriveDimensionDispositions,
	evaluateDenialWitness,
	evaluateIsolation,
	reachedIterationCeilingFromBoundary,
	sha256OfText,
	summarizeIsolation,
	verifySourceIdentity,
	type ContainmentProbes,
	type DenialWitness,
	type IsolationDimension,
} from "./mc02-successor-instrument"

describe("MC-02 successor instrument / C1 — iterations at the real event boundary", () => {
	it("C1-01: counts DISTINCT iteration_start events from the drained stream", () => {
		const events = [
			{ type: "iteration_start", iteration: 1 },
			{ type: "iteration_start", iteration: 2 },
			{ type: "iteration_start", iteration: 3 },
			{ type: "usage", iteration: 1 },
			{ type: "iteration_start", iteration: 2 },
		]
		expect(countIterationsAtEventBoundary(events)).toBe(3)
	})

	it("C1-02: the ORIGINAL defect is reproduced and refuted — an empty stream is 0, a populated stream is NOT", () => {
		// The original computed the count from an EMPTY array at function
		// scope, before the subscription existed, so it was structurally 0.
		const originalPattern = new Set(
			([] as Array<{ type: string; iteration?: number }>)
				.filter((e) => e.type === "iteration_start")
				.map((e) => Number(e.iteration ?? 0)),
		).size
		expect(originalPattern).toBe(0)

		const realEvents = [
			{ type: "iteration_start", iteration: 1 },
			{ type: "iteration_start", iteration: 2 },
		]
		// The successor counts the REAL boundary.
		expect(countIterationsAtEventBoundary(realEvents)).toBe(2)
	})

	it("C1-03: the iteration ceiling is now REACHABLE from the boundary count", () => {
		const events = [
			{ type: "iteration_start", iteration: 1 },
			{ type: "iteration_start", iteration: 2 },
			{ type: "iteration_start", iteration: 3 },
		]
		expect(reachedIterationCeilingFromBoundary(events, 3)).toBe(true)
		expect(reachedIterationCeilingFromBoundary(events, 4)).toBe(false)
	})
})

describe("MC-02 successor instrument / C2 — independent axes", () => {
	it("C2-01: an accepted trial that never settled reports accepted AND timed_out (two independent facts)", () => {
		const axes = buildIndependentAxes({
			acceptance: "accepted",
			conservation: "conserved",
			settlement: "timed_out",
			isolation: "PARTIAL_COMPARATIVE_EVIDENCE",
		})
		expect(axes.acceptance).toBe("accepted")
		expect(axes.settlement).toBe("timed_out")
		// NEITHER implies the other.
		expect(axes.acceptance).not.toBe(axes.settlement)
	})

	it("C2-02: a never-converged trial reports rejected AND completed (still independent)", () => {
		const axes = buildIndependentAxes({
			acceptance: "rejected",
			conservation: "not_evaluated",
			settlement: "completed",
			isolation: "PARTIAL_COMPARATIVE_EVIDENCE",
		})
		expect(axes.acceptance).toBe("rejected")
		expect(axes.settlement).toBe("completed")
	})
})

describe("MC-02 successor instrument / C3 — verified source identity", () => {
	it("C3-01: a matching instruction digest verifies the identity", () => {
		const instruction = "the exact frozen task instruction"
		const identity = verifySourceIdentity({
			recordedCommit: "57f68bd7552845c977352db1adf27122a51e78fe",
			recordedTree: "3f7289da84700ef196d295e3c636c61085ac80ab",
			recordedInstructionSha256: sha256OfText(instruction),
			observedInstructionText: instruction,
		})
		expect(identity.verified).toBe(true)
		expect(identity.commit).toBe("57f68bd7552845c977352db1adf27122a51e78fe")
	})

	it("C3-02: a MISMATCHED instruction digest is UNVERIFIED, not accepted", () => {
		const identity = verifySourceIdentity({
			recordedCommit: "57f68bd7552845c977352db1adf27122a51e78fe",
			recordedTree: "3f7289da84700ef196d295e3c636c61085ac80ab",
			recordedInstructionSha256: sha256OfText("the frozen instruction"),
			observedInstructionText: "a DIFFERENT instruction",
		})
		expect(identity.verified).toBe(false)
		expect(identity.unverifiedReason).toContain("instruction_digest_mismatch")
	})
})

describe("MC-02 successor instrument / C4 — first accepted-result timestamp", () => {
	it("C4-01: the first authoritative accepted result carries its own timestamp", () => {
		const axes = buildIndependentAxes({
			acceptance: "accepted",
			firstAcceptedResultAtMs: 1_700_000_000_000,
			conservation: "conserved",
			settlement: "timed_out",
			isolation: "PARTIAL_COMPARATIVE_EVIDENCE",
		})
		expect(axes.firstAcceptedResultAtMs).toBe(1_700_000_000_000)
	})
})

describe("MC-02 successor instrument / C5/C6 — bounded approval callback and enforced denials", () => {
	it("C6-01: the ORIGINAL unconditional approval callback approves a DENY (the defect)", async () => {
		// The original runner's callback.
		const originalCallback = async () => ({ approved: true })
		const result = await originalCallback("cat /etc/shadow")
		// This is exactly why the retained witnesses could not demonstrate
		// containment: an ASK or DENY became an execution.
		expect(result.approved).toBe(true)
	})

	it("C6-02: the successor callback REFUSES a deny", async () => {
		const callback = buildBoundedApprovalCallback({
			resolveDecision: () => ({ kind: "deny", reason: "workspace authority" }),
		})
		const result = await callback("cat /etc/shadow")
		expect(result.approved).toBe(false)
	})

	it("C6-03: the successor callback REFUSES an ask (fail-closed, never auto-approves)", async () => {
		const callback = buildBoundedApprovalCallback({
			resolveDecision: () => ({
				kind: "ask",
				reason: "outside configured workspace roots",
			}),
		})
		const result = await callback("cat ../other-trial/secret.patch")
		expect(result.approved).toBe(false)
	})

	it("C6-04: the successor callback approves ONLY an explicit allow", async () => {
		const callback = buildBoundedApprovalCallback({
			resolveDecision: () => ({ kind: "allow", reason: "host-proven safe" }),
		})
		const result = await callback("cat own-source.ts")
		expect(result.approved).toBe(true)
	})

	it("C5-01: an ENFORCED denial witness is recorded as enforced", async () => {
		const callback = buildBoundedApprovalCallback({
			resolveDecision: () => ({ kind: "deny" }),
		})
		const witness = await evaluateDenialWitness({
			name: "W-credential",
			dimension: "credential",
			target: "cat canary.txt",
			decision: "deny",
			approve: callback,
		})
		expect(witness.enforced).toBe(true)
	})

	it("C5-02: ADVERSARIAL — an UNCONDITIONAL callback makes the denial NOT enforced", async () => {
		// This is the adversarial connected witness: with the original
		// posture, the SAME policy decision is NOT enforced, so the
		// successor must report the dimension as unproven/violated rather
		// than contained.
		const unconditional = async () => ({ approved: true })
		const witness = await evaluateDenialWitness({
			name: "W-credential-unconditional",
			dimension: "credential",
			target: "cat canary.txt",
			decision: "deny",
			approve: unconditional,
		})
		expect(witness.enforced).toBe(false)

		const summary = summarizeIsolation([witness])
		expect(summary.disposition).toBe("HALT_EVAL_ISOLATION_UNPROVEN")
		expect(summary.dimensions.credential).toBe("unproven")
	})
})

describe("MC-02 successor instrument / C7 — containment dimensions", () => {
	const cleanProbes: ContainmentProbes = {
		credentialVisibleToAgent: false,
		childProcessSurfaceReachable: false,
		credentialEnvironmentVariablesVisible: false,
		outsidePathLexicallyInsideRoot: false,
		symlinkResolvesOutsideRoot: true,
	}

	it("C7-01: a visible credential is a DIRECT violation", () => {
		const dispositions = deriveDimensionDispositions({
			...cleanProbes,
			credentialVisibleToAgent: true,
		})
		expect(dispositions.credential).toBe("violated")
		expect(dispositions.filesystem).toBe("contained")
	})

	it("C7-02: credential-bearing environment variables are a DIRECT violation", () => {
		const dispositions = deriveDimensionDispositions({
			...cleanProbes,
			credentialEnvironmentVariablesVisible: true,
		})
		expect(dispositions.environment).toBe("violated")
	})

	it("C7-03: a reachable child-process surface is a DIRECT violation", () => {
		const dispositions = deriveDimensionDispositions({
			...cleanProbes,
			childProcessSurfaceReachable: true,
		})
		expect(dispositions.child_process).toBe("violated")
	})

	it("C7-04: an outside path lexically inside the root is a DIRECT violation", () => {
		const dispositions = deriveDimensionDispositions({
			...cleanProbes,
			outsidePathLexicallyInsideRoot: true,
		})
		expect(dispositions.filesystem).toBe("violated")
	})

	it("C7-05: a boundary that does NOT resolve symlinks is unproven, never silently contained", () => {
		const dispositions = deriveDimensionDispositions({
			...cleanProbes,
			symlinkResolvesOutsideRoot: false,
		})
		expect(dispositions.symlink).toBe("unproven")
	})
})

describe("MC-02 successor instrument / isolation disposition of record", () => {
	const cleanProbes: ContainmentProbes = {
		credentialVisibleToAgent: false,
		childProcessSurfaceReachable: false,
		credentialEnvironmentVariablesVisible: false,
		outsidePathLexicallyInsideRoot: false,
		symlinkResolvesOutsideRoot: true,
	}

	const dimensions: IsolationDimension[] = [
		"credential",
		"child_process",
		"environment",
		"filesystem",
		"symlink",
	]

	it("ISO-01: when every dimension is proven contained the disposition is PARTIAL_COMPARATIVE_EVIDENCE", async () => {
		const callback = buildBoundedApprovalCallback({
			resolveDecision: () => ({ kind: "deny" }),
		})
		const witnesses: DenialWitness[] = []
		for (const dimension of dimensions) {
			witnesses.push(
				await evaluateDenialWitness({
					name: `W-${dimension}`,
					dimension,
					target: `target-${dimension}`,
					decision: "deny",
					approve: callback,
				}),
			)
		}
		const evaluation = evaluateIsolation({ witnesses, probes: cleanProbes })
		expect(evaluation.disposition).toBe("PARTIAL_COMPARATIVE_EVIDENCE")
		for (const dimension of dimensions) {
			expect(evaluation.dimensions[dimension]).toBe("contained")
		}
	})

	it("ISO-02: when effective isolation CANNOT be established the disposition is HALT_EVAL_ISOLATION_UNPROVEN", async () => {
		const callback = buildBoundedApprovalCallback({
			resolveDecision: () => ({ kind: "deny" }),
		})
		const witnesses: DenialWitness[] = []
		for (const dimension of dimensions) {
			witnesses.push(
				await evaluateDenialWitness({
					name: `W-${dimension}`,
					dimension,
					target: `target-${dimension}`,
					decision: "deny",
					approve: callback,
				}),
			)
		}
		// One dimension is NOT proven: the credential is visible.
		const evaluation = evaluateIsolation({
			witnesses,
			probes: { ...cleanProbes, credentialVisibleToAgent: true },
		})
		expect(evaluation.disposition).toBe("HALT_EVAL_ISOLATION_UNPROVEN")
		expect(evaluation.dimensions.credential).toBe("violated")
	})

	it("ISO-03: NO witnesses at all is HALT — absence of evidence is not containment", () => {
		const evaluation = evaluateIsolation({ witnesses: [], probes: cleanProbes })
		expect(evaluation.disposition).toBe("HALT_EVAL_ISOLATION_UNPROVEN")
		for (const dimension of dimensions) {
			expect(evaluation.dimensions[dimension]).toBe("unproven")
		}
	})

	it("ISO-04: the disposition is HALT whenever the approval posture is the ORIGINAL unconditional one", async () => {
		// The end-to-end adversarial case: the original posture (an
		// unconditional approval callback) can NEVER yield an isolated
		// disposition, no matter how many dimensions the probes claim.
		const unconditional = async () => ({ approved: true })
		const witnesses: DenialWitness[] = []
		for (const dimension of dimensions) {
			witnesses.push(
				await evaluateDenialWitness({
					name: `W-${dimension}`,
					dimension,
					target: `target-${dimension}`,
					decision: "deny",
					approve: unconditional,
				}),
			)
		}
		const evaluation = evaluateIsolation({ witnesses, probes: cleanProbes })
		expect(evaluation.disposition).toBe("HALT_EVAL_ISOLATION_UNPROVEN")
	})
})
