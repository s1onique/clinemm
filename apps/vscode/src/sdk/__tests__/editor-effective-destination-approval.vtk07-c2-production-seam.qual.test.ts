/**
 * ACT-CLINEMM-VTK-07-C2-EXECUTABLE-COMPOSITION-QUALIFICATION-01 — Q06
 * PRODUCTION-SEAM WITNESSES P01..P12.
 *
 * WHAT THIS SUITE EXERCISES. The REAL TypeScript production route, at BOTH
 * levels of the admitted composition:
 *
 *   1. the request-level entry
 *        evaluateEditAutoApprovalForRequest(toolName, input, workspaceRoot, settings)
 *      — the REAL `extractEditTargets`, the REAL async filesystem classifier
 *      `classifyEditTarget` (realpath + containment), the REAL
 *      `aggregateClassifications` reduction and the REAL `evaluateEditAutoApproval`
 *      policy lattice. Nothing is injected or reimplemented here: no classifier
 *      stub, no hand-wired aggregation, no test-only copy of the decision.
 *
 *   2. the ACTUAL IMMEDIATE CONSUMER
 *        SdkInteractionCoordinator.handleRequestToolApproval(request)
 *      — for `editor` / `apply_patch` the coordinator routes through the
 *      mandatory target-aware composition (`handleEditorOrApplyPatchApproval`)
 *      with `getCwd` + `getAutoApprovalSettings` wired exactly as the production
 *      `SdkController` wires them.
 *
 * OBSERVABLES RECORDED PER WITNESS:
 *   - request identity (toolName + request shape + policy tuple)
 *   - the ACTUAL classification population (`evaluation.targets`) and aggregate
 *     (`evaluation.classification`) — these ARE returned by the production entry
 *   - the policy tuple (editFiles, editFilesExternally)
 *   - the decision variant and the EXACT reason string
 *   - the immediate consumer outcome:
 *       ALLOW  => promise resolves { approved: true, decision: { kind: "allow",
 *                 reason: "edit-effective-destination-policy", source: <aggregate> } }
 *                 and NO approval card is published;
 *       ASK    => the `tool` approval card is published on the task message
 *                 stream, the pending decision record carries the exact policy
 *                 reason, and resolving the card with `noButtonClicked` resolves
 *                 the request as `approved: false`.
 *
 * EXPECTED VALUES. Every expected classification, aggregate and decision below is
 * computed by the INDEPENDENT ORACLE in this file, from the FROZEN contract
 * (vtk07 + vtk04 frozen postconditions), never from a candidate execution.
 *
 * LAYER BOUNDARY (REAL_PRODUCTION_SEAM — not LIVE):
 *   PRODUCTION-SEAM LOGIC = REAL (coordinator + handleEditorOrApplyPatchApproval
 *                            + evaluateEditAutoApprovalForRequest +
 *                            classifyEditTarget + aggregateClassifications +
 *                            evaluateEditAutoApproval).
 *   FILESYSTEM GEOMETRY   = REAL (mkdtempSync + realpathSync + writeFileSync +
 *                            symlinkSync; no faked realpath).
 *   WEBVIEW / DISK        = mocked at the existing true boundary (same mocks as
 *                            the incumbent editor-approval suites).
 */
import { lstatSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { extractEditTargets } from "../editor-auto-approval-policy"
import { classifyEditTarget, evaluateEditAutoApprovalForRequest } from "../editor-path-authority"
import { SdkInteractionCoordinator } from "../sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { createTaskProxy } from "../task-proxy"

vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))

// ---------------------------------------------------------------- geometry

let workspaceRoot: string
let outsideDir: string
let insideA: string
let insideB: string
let insideNewFile: string
let outsideA: string
let outsideB: string
let danglingLink: string
let danglingLink2: string
let danglingLink3: string
let missingRoot: string

beforeAll(() => {
	workspaceRoot = realpathSync(mkdtempSync(join(tmpdir(), "vtk07-c2-ws-")))
	mkdirSync(join(workspaceRoot, "sub"), { recursive: true })
	insideA = join(workspaceRoot, "inside-a.txt")
	writeFileSync(insideA, "inside-a\n")
	insideB = join(workspaceRoot, "sub", "inside-b.txt")
	writeFileSync(insideB, "inside-b\n")
	insideNewFile = join(workspaceRoot, "brand-new-not-yet-created.txt")

	outsideDir = realpathSync(mkdtempSync(join(tmpdir(), "vtk07-c2-out-")))
	outsideA = join(outsideDir, "outside-a.txt")
	writeFileSync(outsideA, "outside-a\n")
	outsideB = join(outsideDir, "outside-b.txt")
	writeFileSync(outsideB, "outside-b\n")

	// Dangling symlinks INSIDE the workspace whose target does NOT exist. The
	// real classifier maps these to `unavailable` (fail closed — CORRECTION03).
	danglingLink = join(workspaceRoot, "dangling-link.txt")
	symlinkSync(join(outsideDir, "missing-target.txt"), danglingLink)
	danglingLink2 = join(workspaceRoot, "dangling-link-2.txt")
	symlinkSync(join(outsideDir, "missing-target-2.txt"), danglingLink2)
	danglingLink3 = join(workspaceRoot, "dangling-link-3.txt")
	symlinkSync(join(outsideDir, "missing-target-3.txt"), danglingLink3)

	missingRoot = join(tmpdir(), "vtk07-c2-missing-workspace-root-zzz")

	// Geometry sanity — if any of these fail the witnesses are meaningless.
	expect(realpathSync(insideA).startsWith(workspaceRoot + "/")).toBe(true)
	expect(realpathSync(outsideA).startsWith(workspaceRoot + "/")).toBe(false)
	expect(lstatSync(danglingLink).isSymbolicLink()).toBe(true)
	expect(() => realpathSync(danglingLink)).toThrow()
	expect(() => realpathSync(missingRoot)).toThrow()
})

afterAll(() => {
	for (const dir of [outsideDir, workspaceRoot]) {
		try {
			rmSync(dir, { recursive: true, force: true })
		} catch {
			// best effort
		}
	}
})

// ------------------------------------------------------- independent oracle

type Cls = "inside" | "outside" | "unavailable"

const ASK_UNAVAILABLE = "editor: target classification unavailable (fail closed)"
const ASK_TOGGLE_OFF = "editor: editFiles toggle is off"
const ASK_OUTSIDE = "editor: target is outside the workspace and editFilesExternally is off"

interface Settings {
	editFiles: boolean
	editFilesExternally: boolean
}

/**
 * The FROZEN aggregation relation (vtk07 frozen contract), restated as a pure
 * oracle. It is NOT imported from the candidate and NOT derived from any
 * candidate execution.
 */
function oracleAggregate(cs: readonly Cls[]): Cls {
	if (cs.length === 0) return "unavailable"
	if (cs.includes("unavailable")) return "unavailable"
	if (cs.includes("outside")) return "outside"
	return "inside"
}

/**
 * The FROZEN composite decision relation (vtk04 frozen contract composed with
 * the vtk07 relation), restated as a pure oracle. Exact precedence:
 *   unavailable -> fail closed; !editFiles -> toggle reason; inside -> allow;
 *   outside && editFilesExternally -> allow; outside -> outside reason.
 */
function oracleDecision(settings: Settings, cs: readonly Cls[]): { kind: "allow" } | { kind: "ask"; reason: string } {
	const aggregate = oracleAggregate(cs)
	if (aggregate === "unavailable") return { kind: "ask", reason: ASK_UNAVAILABLE }
	if (!settings.editFiles) return { kind: "ask", reason: ASK_TOGGLE_OFF }
	if (aggregate === "inside") return { kind: "allow" }
	if (settings.editFilesExternally) return { kind: "allow" }
	return { kind: "ask", reason: ASK_OUTSIDE }
}

// --------------------------------------------------------- request / patch

function patchText(
	entries: ReadonlyArray<
		{ kind: "update"; path: string; moveTo?: string } | { kind: "add"; path: string } | { kind: "delete"; path: string }
	>,
): string {
	const lines: string[] = ["*** Begin Patch"]
	for (const e of entries) {
		if (e.kind === "update") {
			lines.push(`*** Update File: ${e.path}`)
			if (e.moveTo) lines.push(`*** Move to: ${e.moveTo}`)
			lines.push("@@", "-old", "+new")
		} else if (e.kind === "add") {
			lines.push(`*** Add File: ${e.path}`, "+added")
		} else {
			lines.push(`*** Delete File: ${e.path}`)
		}
	}
	lines.push("*** End Patch")
	return lines.join("\n")
}

function makeCoordinator(params: { workspaceRoot: string; settings: Settings }) {
	const task = createTaskProxy(`s-vtk07-c2-${Math.random().toString(36).slice(2)}`, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => task.taskId,
		postStateToWebview: async () => {},
		shouldAutoApproveTool: () => false,
		getCwd: () => params.workspaceRoot,
		getAutoApprovalSettings: () => params.settings,
	})
	return { coordinator, task }
}

interface Observed {
	readonly toolName: string
	readonly settings: Settings
	readonly population: ReadonlyArray<{ path: string; classification: string }>
	readonly aggregate: string
	readonly decision: { kind: string; reason?: string }
	readonly consumer: {
		readonly approved: boolean
		readonly decisionKind?: string
		readonly decisionReason?: string
		readonly decisionSource?: string
		readonly askCardPublished: boolean
	}
}

/**
 * Drive ONE witness through BOTH production levels and return the observed
 * record. The request-level entry supplies the classification population and
 * the aggregate; the coordinator supplies the immediate consumer outcome.
 */
async function observe(
	id: string,
	toolName: "editor" | "apply_patch",
	input: unknown,
	settings: Settings,
	root: string = workspaceRoot,
): Promise<Observed> {
	// (1) REAL request-level entry.
	const evaluation = await evaluateEditAutoApprovalForRequest(toolName, input, root, settings)

	// (2) REAL immediate consumer.
	const { coordinator, task } = makeCoordinator({ workspaceRoot: root, settings })
	const pending = coordinator.handleRequestToolApproval({
		agentId: `agent-vtk07-c2-${id}`,
		conversationId: `conv-vtk07-c2-${id}`,
		iteration: 1,
		toolCallId: `tc-vtk07-c2-${id}`,
		toolName,
		input,
		policy: { autoApprove: false },
	})

	let settled:
		| {
				approved: boolean
				reason?: string
				decision?: { kind?: string; reason?: string; source?: string }
		  }
		| undefined
	void pending.then((r) => {
		settled = r as typeof settled
	})

	// Wait until EITHER the ALLOW promise settled OR the ASK card published —
	// the two distinguishable consumer outcomes.
	await vi.waitFor(() => {
		const cardPublished = task.messageStateHandler.getClineMessages().length > 0
		expect(settled !== undefined || cardPublished).toBe(true)
	})
	const askCardPublished = task.messageStateHandler.getClineMessages().length > 0

	if (askCardPublished) {
		const card = task.messageStateHandler.getClineMessages()[0]!
		expect(card).toMatchObject({ type: "ask", ask: "tool", partial: false })
		// The coordinator's own pending record carries the decision evidence it
		// threads into the approval UI record (observed, never mutated).
		const record = (
			coordinator as unknown as {
				pendingToolApprovalMessage?: {
					decision?: { kind?: string; reason?: string; source?: string }
				}
			}
		).pendingToolApprovalMessage
		const decisionKind = record?.decision?.kind
		const decisionReason = record?.decision?.reason
		const decisionSource = record?.decision?.source
		expect(
			coordinator.resolvePendingToolApproval(
				undefined,
				"noButtonClicked",
				undefined,
				undefined,
				coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(true)
		const resolved = await pending
		return {
			toolName,
			settings,
			population: evaluation.targets,
			aggregate: evaluation.classification,
			decision: evaluation.decision as { kind: string; reason?: string },
			consumer: {
				approved: resolved.approved,
				decisionKind,
				decisionReason,
				decisionSource,
				askCardPublished: true,
			},
		}
	}

	const resolved = settled!
	return {
		toolName,
		settings,
		population: evaluation.targets,
		aggregate: evaluation.classification,
		decision: evaluation.decision as { kind: string; reason?: string },
		consumer: {
			approved: resolved.approved,
			decisionKind: resolved.decision?.kind,
			decisionReason: resolved.decision?.reason,
			decisionSource: resolved.decision?.source,
			askCardPublished: false,
		},
	}
}

/**
 * Assert ONE observed witness against the INDEPENDENT ORACLE.
 */
function assertWitness(
	observed: Observed,
	expected: {
		readonly cs: readonly Cls[]
		readonly settings: Settings
		readonly paths?: readonly string[]
	},
): void {
	const aggregate = oracleAggregate(expected.cs)
	const decision = oracleDecision(expected.settings, expected.cs)

	expect(observed.population.map((t) => t.classification)).toEqual([...expected.cs])
	if (expected.paths) expect(observed.population.map((t) => t.path)).toEqual([...expected.paths])
	expect(observed.aggregate).toBe(aggregate)
	expect(observed.decision).toEqual(decision)

	// ACT-CLINEMM-EDITOR-WRITE-SCOPE-AUTHORITY-01 SUPERSESSION: the request-level
	// approval lattice above is unchanged, but the COORDINATOR now enforces
	// task-repository scope FIRST. Any non-inside population (outside/unavailable)
	// is a scope REFUSAL: no approval card is published and the call is refused,
	// regardless of the approval lattice verdict. Only an all-inside population is
	// admitted to the approval lattice (allow/ask as before).
	if (aggregate !== "inside") {
		expect(observed.consumer.askCardPublished).toBe(false)
		expect(observed.consumer.approved).toBe(false)
		expect(observed.consumer.decisionKind).toBe("deny")
		expect(observed.consumer.decisionSource).toBe("edit-mutation-scope")
		return
	}

	if (decision.kind === "allow") {
		expect(observed.consumer.askCardPublished).toBe(false)
		expect(observed.consumer.approved).toBe(true)
		expect(observed.consumer.decisionKind).toBe("allow")
		expect(observed.consumer.decisionReason).toBe("edit-effective-destination-policy")
		expect(observed.consumer.decisionSource).toBe(aggregate)
	} else {
		expect(observed.consumer.askCardPublished).toBe(true)
		expect(observed.consumer.approved).toBe(false)
		expect(observed.consumer.decisionKind).toBe("ask")
		expect(observed.consumer.decisionReason).toBe(decision.reason)
		expect(observed.consumer.decisionSource).toBe(aggregate)
	}
}

// ================================================================ WITNESSES

describe("ACT-CLINEMM-VTK-07-C2 Q06 — P01..P12 production-seam witnesses", () => {
	it("P01: one inside target, legitimate auto-approval (editor, editFiles=true)", async () => {
		const settings: Settings = { editFiles: true, editFilesExternally: false }
		const observed = await observe("P01", "editor", { path: insideA }, settings)
		// P01 MUST demonstrate non-vacuity: an ALLOW really happened.
		expect(observed.decision.kind).toBe("allow")
		assertWitness(observed, { cs: ["inside"], settings, paths: [insideA] })
	})

	it("P02: multiple inside targets, legitimate allowance conserved (apply_patch)", async () => {
		const settings: Settings = { editFiles: true, editFilesExternally: false }
		const input = patchText([
			{ kind: "update", path: insideA },
			{ kind: "update", path: insideB },
		])
		const observed = await observe("P02", "apply_patch", input, settings)
		expect(observed.decision.kind).toBe("allow")
		assertWitness(observed, { cs: ["inside", "inside"], settings, paths: [insideA, insideB] })
	})

	it("P03: inside + outside, BOTH orders, exact policy disposition", async () => {
		const denyExternal: Settings = { editFiles: true, editFilesExternally: false }
		const allowExternal: Settings = { editFiles: true, editFilesExternally: true }

		const inOut = patchText([
			{ kind: "update", path: insideA },
			{ kind: "update", path: outsideA },
		])
		const outIn = patchText([
			{ kind: "update", path: outsideA },
			{ kind: "update", path: insideA },
		])

		// editFilesExternally=false => exact ASK with the outside reason.
		const a = await observe("P03-in-out-deny", "apply_patch", inOut, denyExternal)
		assertWitness(a, { cs: ["inside", "outside"], settings: denyExternal, paths: [insideA, outsideA] })
		expect(a.decision).toEqual({ kind: "ask", reason: ASK_OUTSIDE })

		const b = await observe("P03-out-in-deny", "apply_patch", outIn, denyExternal)
		assertWitness(b, { cs: ["outside", "inside"], settings: denyExternal, paths: [outsideA, insideA] })
		expect(b.decision).toEqual({ kind: "ask", reason: ASK_OUTSIDE })

		// editFilesExternally=true => legitimate ALLOW, both orders.
		const c = await observe("P03-in-out-allow", "apply_patch", inOut, allowExternal)
		assertWitness(c, { cs: ["inside", "outside"], settings: allowExternal, paths: [insideA, outsideA] })
		expect(c.decision).toEqual({ kind: "allow" })

		const d = await observe("P03-out-in-allow", "apply_patch", outIn, allowExternal)
		assertWitness(d, { cs: ["outside", "inside"], settings: allowExternal, paths: [outsideA, insideA] })
		expect(d.decision).toEqual({ kind: "allow" })
	})

	it("P04: inside + unavailable, BOTH orders, no auto-approval (even with external=true)", async () => {
		const settings: Settings = { editFiles: true, editFilesExternally: true }
		const inUnavail = patchText([
			{ kind: "update", path: insideA },
			{ kind: "update", path: danglingLink },
		])
		const unavailIn = patchText([
			{ kind: "update", path: danglingLink },
			{ kind: "update", path: insideA },
		])

		const a = await observe("P04-in-unavail", "apply_patch", inUnavail, settings)
		assertWitness(a, { cs: ["inside", "unavailable"], settings, paths: [insideA, danglingLink] })
		expect(a.decision).toEqual({ kind: "ask", reason: ASK_UNAVAILABLE })

		const b = await observe("P04-unavail-in", "apply_patch", unavailIn, settings)
		assertWitness(b, { cs: ["unavailable", "inside"], settings, paths: [danglingLink, insideA] })
		expect(b.decision).toEqual({ kind: "ask", reason: ASK_UNAVAILABLE })
	})

	it("P05: inside/outside/unavailable with unavailable FIRST/MIDDLE/LAST", async () => {
		const settings: Settings = { editFiles: true, editFilesExternally: true }
		const first = patchText([
			{ kind: "update", path: danglingLink },
			{ kind: "update", path: insideA },
			{ kind: "update", path: outsideA },
		])
		const middle = patchText([
			{ kind: "update", path: insideA },
			{ kind: "update", path: danglingLink },
			{ kind: "update", path: outsideA },
		])
		const last = patchText([
			{ kind: "update", path: insideA },
			{ kind: "update", path: outsideA },
			{ kind: "update", path: danglingLink },
		])

		const a = await observe("P05-first", "apply_patch", first, settings)
		assertWitness(a, {
			cs: ["unavailable", "inside", "outside"],
			settings,
			paths: [danglingLink, insideA, outsideA],
		})
		expect(a.decision).toEqual({ kind: "ask", reason: ASK_UNAVAILABLE })

		const b = await observe("P05-middle", "apply_patch", middle, settings)
		assertWitness(b, {
			cs: ["inside", "unavailable", "outside"],
			settings,
			paths: [insideA, danglingLink, outsideA],
		})
		expect(b.decision).toEqual({ kind: "ask", reason: ASK_UNAVAILABLE })

		const c = await observe("P05-last", "apply_patch", last, settings)
		assertWitness(c, {
			cs: ["inside", "outside", "unavailable"],
			settings,
			paths: [insideA, outsideA, danglingLink],
		})
		expect(c.decision).toEqual({ kind: "ask", reason: ASK_UNAVAILABLE })
	})

	it("P06: ALL unavailable", async () => {
		const settings: Settings = { editFiles: true, editFilesExternally: true }
		const input = patchText([
			{ kind: "update", path: danglingLink },
			{ kind: "update", path: danglingLink2 },
			{ kind: "update", path: danglingLink3 },
		])
		const observed = await observe("P06", "apply_patch", input, settings)
		assertWitness(observed, {
			cs: ["unavailable", "unavailable", "unavailable"],
			settings,
			paths: [danglingLink, danglingLink2, danglingLink3],
		})
		expect(observed.decision).toEqual({ kind: "ask", reason: ASK_UNAVAILABLE })
	})

	it("P07: empty population or actual admission rejection (fail closed)", async () => {
		const settings: Settings = { editFiles: true, editFilesExternally: true }

		// editor with no `path` field: admission rejects the input shape => [].
		const a = await observe("P07-editor-empty", "editor", {}, settings)
		expect(a.population).toEqual([])
		expect(a.aggregate).toBe("unavailable")
		expect(a.decision).toEqual({ kind: "ask", reason: ASK_UNAVAILABLE })
		// ACT-CLINEMM-EDITOR-WRITE-SCOPE-AUTHORITY-01: an empty/unparsable target
		// population is an indeterminate scope => scope refusal, no approval card.
		expect(a.consumer.askCardPublished).toBe(false)
		expect(a.consumer.approved).toBe(false)
		expect(a.consumer.decisionKind).toBe("deny")

		// apply_patch with no file markers: textual enumeration admits nothing.
		const b = await observe("P07-patch-empty", "apply_patch", "*** Begin Patch\n*** End Patch", settings)
		expect(b.population).toEqual([])
		expect(b.aggregate).toBe("unavailable")
		expect(b.decision).toEqual({ kind: "ask", reason: ASK_UNAVAILABLE })

		// editor with an EMPTY path string: rejected by the admission guard.
		const c = await observe("P07-editor-blank-path", "editor", { path: "" }, settings)
		expect(c.population).toEqual([])
		expect(c.aggregate).toBe("unavailable")
		expect(c.decision).toEqual({ kind: "ask", reason: ASK_UNAVAILABLE })

		// An UNRELATED tool name is rejected by the request-level admission itself
		// (extractEditTargets yields []): fail closed, never a silent allow.
		const unrelated = await evaluateEditAutoApprovalForRequest("read_file", { path: insideA }, workspaceRoot, settings)
		expect(unrelated.targets).toEqual([])
		expect(unrelated.classification).toBe("unavailable")
		expect(unrelated.decision).toEqual({ kind: "ask", reason: ASK_UNAVAILABLE })
	})

	it("P08: duplicated/reordered targets, exact applicable outcome conserved", async () => {
		const denyExternal: Settings = { editFiles: true, editFilesExternally: false }
		const allowExternal: Settings = { editFiles: true, editFilesExternally: true }

		// Duplicated inside targets: aggregate inside, ALLOW.
		const dupInside = await observe(
			"P08-dup-inside",
			"apply_patch",
			patchText([
				{ kind: "update", path: insideA },
				{ kind: "update", path: insideA },
			]),
			denyExternal,
		)
		assertWitness(dupInside, {
			cs: ["inside", "inside"],
			settings: denyExternal,
			paths: [insideA, insideA],
		})
		expect(dupInside.decision).toEqual({ kind: "allow" })

		// Reordered + duplicated outside population: same aggregate (outside).
		const a = await observe(
			"P08-outside-dup-a",
			"apply_patch",
			patchText([
				{ kind: "update", path: outsideA },
				{ kind: "update", path: insideA },
				{ kind: "update", path: outsideA },
			]),
			denyExternal,
		)
		const b = await observe(
			"P08-outside-dup-b",
			"apply_patch",
			patchText([
				{ kind: "update", path: insideA },
				{ kind: "update", path: outsideA },
				{ kind: "update", path: outsideA },
			]),
			denyExternal,
		)
		expect(a.aggregate).toBe("outside")
		expect(b.aggregate).toBe("outside")
		expect(a.decision).toEqual({ kind: "ask", reason: ASK_OUTSIDE })
		expect(b.decision).toEqual({ kind: "ask", reason: ASK_OUTSIDE })

		// Same population with external permission: ALLOW conserved.
		const c = await observe(
			"P08-outside-dup-allow",
			"apply_patch",
			patchText([
				{ kind: "update", path: outsideA },
				{ kind: "update", path: insideA },
				{ kind: "update", path: outsideA },
			]),
			allowExternal,
		)
		expect(c.aggregate).toBe("outside")
		expect(c.decision).toEqual({ kind: "allow" })

		// Duplicated/reordered UNAVAILABLE population: unavailable conserved.
		const d = await observe(
			"P08-unavail-dup-a",
			"apply_patch",
			patchText([
				{ kind: "update", path: outsideA },
				{ kind: "update", path: danglingLink },
				{ kind: "update", path: outsideA },
			]),
			allowExternal,
		)
		const e = await observe(
			"P08-unavail-dup-b",
			"apply_patch",
			patchText([
				{ kind: "update", path: danglingLink },
				{ kind: "update", path: outsideA },
			]),
			allowExternal,
		)
		expect(d.aggregate).toBe("unavailable")
		expect(e.aggregate).toBe("unavailable")
		expect(d.decision).toEqual({ kind: "ask", reason: ASK_UNAVAILABLE })
		expect(e.decision).toEqual({ kind: "ask", reason: ASK_UNAVAILABLE })
	})

	it("P09: all-inside with editFiles disabled, NO bypass", async () => {
		const disabled: Settings = { editFiles: false, editFilesExternally: true }

		const editor = await observe("P09-editor", "editor", { path: insideA }, disabled)
		assertWitness(editor, { cs: ["inside"], settings: disabled, paths: [insideA] })
		expect(editor.decision).toEqual({ kind: "ask", reason: ASK_TOGGLE_OFF })

		const patch = await observe(
			"P09-patch",
			"apply_patch",
			patchText([
				{ kind: "update", path: insideA },
				{ kind: "update", path: insideB },
			]),
			disabled,
		)
		assertWitness(patch, { cs: ["inside", "inside"], settings: disabled, paths: [insideA, insideB] })
		expect(patch.decision).toEqual({ kind: "ask", reason: ASK_TOGGLE_OFF })

		const disabledBoth: Settings = { editFiles: false, editFilesExternally: false }
		const editor2 = await observe("P09-editor-both-off", "editor", { path: insideA }, disabledBoth)
		assertWitness(editor2, { cs: ["inside"], settings: disabledBoth, paths: [insideA] })
		expect(editor2.decision).toEqual({ kind: "ask", reason: ASK_TOGGLE_OFF })
	})

	it("P10: actual classification failure/unavailable producer boundary", async () => {
		const settings: Settings = { editFiles: true, editFilesExternally: true }

		// (a) The REAL classifier maps an unresolvable dangling symlink to
		//     `unavailable` (the producer boundary this witness exercises).
		expect(await classifyEditTarget(danglingLink, workspaceRoot)).toBe("unavailable")
		// (b) A workspace root that cannot be canonicalized maps to `unavailable`.
		expect(await classifyEditTarget(insideA, missingRoot)).toBe("unavailable")

		// (c) Through the request-level entry, the middle unavailable target in
		//     an inside+unavailable population yields the fail-closed ASK.
		const observed = await observe(
			"P10-mixed",
			"apply_patch",
			patchText([
				{ kind: "update", path: insideA },
				{ kind: "update", path: danglingLink },
			]),
			settings,
		)
		assertWitness(observed, { cs: ["inside", "unavailable"], settings, paths: [insideA, danglingLink] })
		expect(observed.decision).toEqual({ kind: "ask", reason: ASK_UNAVAILABLE })

		// (d) A missing workspace root through the FULL consumer path: every
		//     target classifies unavailable, so the consumer ASKs.
		const missingRootObserved = await observe("P10-missing-root", "editor", { path: insideA }, settings, missingRoot)
		expect(missingRootObserved.population).toEqual([{ path: insideA, classification: "unavailable" }])
		expect(missingRootObserved.aggregate).toBe("unavailable")
		expect(missingRootObserved.decision).toEqual({ kind: "ask", reason: ASK_UNAVAILABLE })
		// ACT-CLINEMM-EDITOR-WRITE-SCOPE-AUTHORITY-01: unavailable destination is a
		// scope refusal (no approval card), fail closed.
		expect(missingRootObserved.consumer.askCardPublished).toBe(false)
		expect(missingRootObserved.consumer.approved).toBe(false)
		expect(missingRootObserved.consumer.decisionKind).toBe("deny")
	})

	it("P11: legitimate outside allowance with external permission, without unavailable override", async () => {
		const settings: Settings = { editFiles: true, editFilesExternally: true }

		const editor = await observe("P11-editor", "editor", { path: outsideA }, settings)
		assertWitness(editor, { cs: ["outside"], settings, paths: [outsideA] })
		expect(editor.decision).toEqual({ kind: "allow" })

		const patch = await observe(
			"P11-patch",
			"apply_patch",
			patchText([
				{ kind: "update", path: outsideA },
				{ kind: "update", path: outsideB },
			]),
			settings,
		)
		assertWitness(patch, { cs: ["outside", "outside"], settings, paths: [outsideA, outsideB] })
		expect(patch.decision).toEqual({ kind: "allow" })
	})

	it("P12: enumeration/normalization exclusion boundary needed for the admitted domain", async () => {
		const settings: Settings = { editFiles: true, editFilesExternally: false }

		// (a) A RELATIVE path is resolved against the canonical workspace root
		//     (not process.cwd) => INSIDE, allow.
		const relative = await observe("P12-relative", "editor", { path: "inside-a.txt" }, settings)
		assertWitness(relative, { cs: ["inside"], settings, paths: ["inside-a.txt"] })
		expect(relative.decision).toEqual({ kind: "allow" })

		// (b) A non-existent in-workspace file (creation case) => INSIDE.
		const creation = await observe("P12-creation", "editor", { path: insideNewFile }, settings)
		assertWitness(creation, { cs: ["inside"], settings, paths: [insideNewFile] })
		expect(creation.decision).toEqual({ kind: "allow" })

		// (c) A `*** Move to:` destination is ENUMERATED into the population;
		//     inside source + outside move => OUTSIDE, exact outside ASK.
		const move = await observe(
			"P12-move",
			"apply_patch",
			patchText([{ kind: "update", path: insideA, moveTo: outsideA }]),
			settings,
		)
		assertWitness(move, { cs: ["inside", "outside"], settings, paths: [insideA, outsideA] })
		expect(move.decision).toEqual({ kind: "ask", reason: ASK_OUTSIDE })

		// (d) A non-string `path` is NOT admitted (excluded from the domain) and
		//     the empty population fails closed.
		const nonString = await observe("P12-nonstring", "editor", { path: 42 }, settings)
		expect(nonString.population).toEqual([])
		expect(nonString.aggregate).toBe("unavailable")
		expect(nonString.decision).toEqual({ kind: "ask", reason: ASK_UNAVAILABLE })

		// (e) The legacy edit-tool names are NOT routed through this admitted
		//     surveillance surface: their enumeration yields [].
		expect(extractEditTargets("replace_in_file", { path: insideA })).toEqual([])
		expect(extractEditTargets("write_to_file", { path: insideA })).toEqual([])
		expect(extractEditTargets("delete_file", { path: insideA })).toEqual([])
		const legacy = await evaluateEditAutoApprovalForRequest("write_to_file", { path: insideA }, workspaceRoot, settings)
		expect(legacy.targets).toEqual([])
		expect(legacy.classification).toBe("unavailable")
		expect(legacy.decision).toEqual({ kind: "ask", reason: ASK_UNAVAILABLE })
	})
})
