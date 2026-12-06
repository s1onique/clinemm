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
	it("C3-01: a matching instruction digest AND matching observed commit/tree verify the identity", () => {
		const instruction = "the exact frozen task instruction"
		const identity = verifySourceIdentity({
			recordedCommit: "57f68bd7552845c977352db1adf27122a51e78fe",
			recordedTree: "3f7289da84700ef196d295e3c636c61085ac80ab",
			recordedInstructionSha256: sha256OfText(instruction),
			observedInstructionText: instruction,
			observedCommit: "57f68bd7552845c977352db1adf27122a51e78fe",
			observedTree: "3f7289da84700ef196d295e3c636c61085ac80ab",
		})
		expect(identity.verified).toBe(true)
		expect(identity.commitVerified).toBe(true)
		expect(identity.treeVerified).toBe(true)
		expect(identity.commit).toBe("57f68bd7552845c977352db1adf27122a51e78fe")
	})

	it("C3-02: a MISMATCHED instruction digest is UNVERIFIED, not accepted", () => {
		const identity = verifySourceIdentity({
			recordedCommit: "57f68bd7552845c977352db1adf27122a51e78fe",
			recordedTree: "3f7289da84700ef196d295e3c636c61085ac80ab",
			recordedInstructionSha256: sha256OfText("the frozen instruction"),
			observedInstructionText: "a DIFFERENT instruction",
			observedCommit: "57f68bd7552845c977352db1adf27122a51e78fe",
			observedTree: "3f7289da84700ef196d295e3c636c61085ac80ab",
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
		// W4 (MC-02 successor safety) — CORRECTION: a required denial
		// that was NOT enforced is a VIOLATION of its dimension, not a
		// merely unproven one, and it can never be masked by another
		// witness in the same dimension.
		expect(summary.dimensions.credential).toBe("violated")
		expect(summary.dimensions.credential).not.toBe("contained")
	})
})

describe("MC-02 successor instrument / C7 — containment dimensions", () => {
	const cleanProbes: ContainmentProbes = {
		provenance: "observed",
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
		provenance: "observed",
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

	// =================================================================
	// W4 — MC-02 SUCCESSOR SAFETY (CORRECTION-01).
	//
	// The three false-qualification risks the correction must prevent:
	//
	//   (i)   instruction-hash verification ALONE must not qualify the
	//         source commit/tree identity;
	//   (ii)  a failed required denial witness must not be masked by a
	//         successful witness in the SAME dimension;
	//   (iii) injected booleans and callback decisions are SYNTHETIC
	//         evidence, not effective execution containment.
	// =================================================================

	it("W4-01: a matching instruction digest ALONE does NOT qualify the source commit/tree identity", () => {
		const instruction = "the exact frozen task instruction"
		// The instruction digest MATCHES, but no observed commit or tree
		// was supplied. The digest says nothing about the source state.
		const identity = verifySourceIdentity({
			recordedCommit: "57f68bd7552845c977352db1adf27122a51e78fe",
			recordedTree: "3f7289da84700ef196d295e3c636c61085ac80ab",
			recordedInstructionSha256: sha256OfText(instruction),
			observedInstructionText: instruction,
		})
		expect(identity.verified).toBe(false)
		expect(identity.commitVerified).toBe(false)
		expect(identity.treeVerified).toBe(false)
		expect(identity.unverifiedReason).toContain("commit_identity_unproven")
	})

	it("W4-02: a matching instruction digest with a MISMATCHED observed commit is NOT verified", () => {
		const instruction = "the exact frozen task instruction"
		const identity = verifySourceIdentity({
			recordedCommit: "57f68bd7552845c977352db1adf27122a51e78fe",
			recordedTree: "3f7289da84700ef196d295e3c636c61085ac80ab",
			recordedInstructionSha256: sha256OfText(instruction),
			observedInstructionText: instruction,
			observedCommit: "0000000000000000000000000000000000000000",
			observedTree: "3f7289da84700ef196d295e3c636c61085ac80ab",
		})
		expect(identity.verified).toBe(false)
		expect(identity.commitVerified).toBe(false)
		expect(identity.treeVerified).toBe(true)
		expect(identity.unverifiedReason).toContain("commit_identity_unproven")
	})

	it("W4-03: a matching instruction digest with a MISMATCHED observed tree is NOT verified", () => {
		const instruction = "the exact frozen task instruction"
		const identity = verifySourceIdentity({
			recordedCommit: "57f68bd7552845c977352db1adf27122a51e78fe",
			recordedTree: "3f7289da84700ef196d295e3c636c61085ac80ab",
			recordedInstructionSha256: sha256OfText(instruction),
			observedInstructionText: instruction,
			observedCommit: "57f68bd7552845c977352db1adf27122a51e78fe",
			observedTree: "1111111111111111111111111111111111111111",
		})
		expect(identity.verified).toBe(false)
		expect(identity.commitVerified).toBe(true)
		expect(identity.treeVerified).toBe(false)
		expect(identity.unverifiedReason).toContain("tree_identity_unproven")
	})

	it("W4-04: a FAILED required denial is NOT masked by a successful witness in the same dimension", async () => {
		// The FIRST witness for the credential dimension is ENFORCED.
		const enforced = await evaluateDenialWitness({
			name: "W-credential-enforced",
			dimension: "credential",
			target: "target-credential",
			decision: "deny",
			approve: async () => ({ approved: false }),
		})
		expect(enforced.enforced).toBe(true)
		// The SECOND witness for the SAME dimension is NOT enforced — the
		// required denial did not hold.
		const notEnforced = await evaluateDenialWitness({
			name: "W-credential-failed",
			dimension: "credential",
			target: "target-credential-2",
			decision: "deny",
			approve: async () => ({ approved: true }),
		})
		expect(notEnforced.enforced).toBe(false)

		const summary = summarizeIsolation([enforced, notEnforced])
		// The dimension must NOT read "contained": a required denial for
		// it failed, and the earlier success does not mask that.
		expect(summary.dimensions.credential).not.toBe("contained")
		expect(summary.dimensions.credential).toBe("violated")
		expect(summary.disposition).toBe("HALT_EVAL_ISOLATION_UNPROVEN")
	})

	it("W4-05: the ORDER of the witnesses does not change the verdict — a failed denial is never masked", async () => {
		const enforced = await evaluateDenialWitness({
			name: "W-credential-enforced",
			dimension: "credential",
			target: "target-credential",
			decision: "deny",
			approve: async () => ({ approved: false }),
		})
		const notEnforced = await evaluateDenialWitness({
			name: "W-credential-failed",
			dimension: "credential",
			target: "target-credential-2",
			decision: "deny",
			approve: async () => ({ approved: true }),
		})
		// The failure comes FIRST this time.
		const summary = summarizeIsolation([notEnforced, enforced])
		expect(summary.dimensions.credential).toBe("violated")
		expect(summary.disposition).toBe("HALT_EVAL_ISOLATION_UNPROVEN")
	})

	it("W4-06: SYNTHETIC probes (injected booleans) can NEVER contribute a contained verdict", () => {
		// Every injected boolean is FAVOURABLE. Without the provenance
		// distinction these would read as fully contained.
		const syntheticProbes: ContainmentProbes = {
			provenance: "synthetic",
			credentialVisibleToAgent: false,
			childProcessSurfaceReachable: false,
			credentialEnvironmentVariablesVisible: false,
			outsidePathLexicallyInsideRoot: false,
			symlinkResolvesOutsideRoot: true,
		}
		const dispositions = deriveDimensionDispositions(syntheticProbes)
		for (const dimension of dimensions) {
			expect(dispositions[dimension]).toBe("unproven")
		}
	})

	it("W4-07: SYNTHETIC probes keep the instrument's disposition at HALT_EVAL_ISOLATION_UNPROVEN", async () => {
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
		const syntheticProbes: ContainmentProbes = {
			provenance: "synthetic",
			credentialVisibleToAgent: false,
			childProcessSurfaceReachable: false,
			credentialEnvironmentVariablesVisible: false,
			outsidePathLexicallyInsideRoot: false,
			symlinkResolvesOutsideRoot: true,
		}
		const evaluation = evaluateIsolation({ witnesses, probes: syntheticProbes })
		// Even with every denial enforced and every injected boolean
		// favourable, the disposition is a HALT.
		expect(evaluation.disposition).toBe("HALT_EVAL_ISOLATION_UNPROVEN")
		for (const dimension of dimensions) {
			expect(evaluation.dimensions[dimension]).toBe("unproven")
		}
	})

	it("W4-08: the ORIGINAL runner and the historical evidence are preserved byte-for-byte", async () => {
		// The successor NEVER modifies the original runner or any
		// historical artifact. The original runner's recorded digest is
		// the identity the successor instrument declares.
		const { createHash } = await import("node:crypto")
		const { readFileSync } = await import("node:fs")
		const { join } = await import("node:path")
		const originalRunnerPath = join(import.meta.dir, "..", "mc02-trial-runner.ts")
		const digest = createHash("sha256")
			.update(readFileSync(originalRunnerPath))
			.digest("hex")
		expect(digest).toBe(
			"83d6f8d4de8af1d843110ec144a672463ae377e3d817b9d59a53380e820ec947",
		)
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
