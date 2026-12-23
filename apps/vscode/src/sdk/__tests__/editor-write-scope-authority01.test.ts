/**
 * ACT-CLINEMM-EDITOR-WRITE-SCOPE-AUTHORITY-01
 *
 * Repository-scoped editor mutation authority independent of Allow all.
 *
 * Contract under qualification (operator decision, 2026-12-23):
 *
 *   may_mutate = valid_task_authority
 *             && every_effective_mutation_target_is_authorized
 *             && operation_approval_is_satisfied
 *             && existing_execution_constraints_are_satisfied
 *
 * Auto-approval (including the session "Allow all" override and the legacy
 * `editFilesExternally` default) is NOT repository authority. A target whose
 * effective destination is outside the authorized task repository (or whose
 * destination cannot be established) is REFUSED before any mutation and before
 * any approval prompt — it is not an ask that Allow all can satisfy.
 *
 * LAYER BOUNDARY
 * --------------
 *   PRODUCTION SEAM   = REAL (`SdkInteractionCoordinator`,
 *                       `evaluateEditMutationScope`, `classifyEditTarget`,
 *                       `resolveEffectiveAutoApproval`, REAL executor
 *                       `createEditorExecutor` / `createApplyPatchExecutor`
 *                       re-exported by the vitest stub from the real SDK
 *                       executor modules).
 *   FILESYSTEM        = DISPOSABLE tmpdir fixtures A / B / scratch. Never a
 *                       real repository.
 *   QUALIFICATION     = SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).
 *
 * SUPERSEDES (operator decision): the predecessor expectations that an
 * outside target is auto-approved under `editFilesExternally=true` or after an
 * ordinary user approval (`editor-authorized-external-edit-contract01.test.ts`,
 * `editor-effective-destination-approval.r0-green.test.ts` GAP2 rows) are
 * narrowed by this contract: outside targets are scope-refused.
 */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createApplyPatchExecutor, createEditorExecutor } from "@cline/core"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { SdkInteractionCoordinator } from "../sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { resolveEffectiveAutoApproval } from "../session-auto-approval"
import { createTaskProxy } from "../task-proxy"

vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))

const AGENT_CONTEXT = {
	agentId: "agent-scope01",
	conversationId: "conv-scope01",
	iteration: 1,
} as never

/** Production "Allow all" effective settings: persisted defaults + override "all". */
function allowAllSettings() {
	const effective = resolveEffectiveAutoApproval(DEFAULT_AUTO_APPROVAL_SETTINGS, "all")
	return {
		editFiles: !!effective.actions.editFiles,
		editFilesExternally: !!effective.actions.editFilesExternally,
	}
}

/**
 * Mirror the production host wiring:
 *   getCwd()                 = the task repository root (the authorized root)
 *   getAutoApprovalSettings() = the live effective toggles (Allow all here)
 *   shouldAutoApproveTool    = production returns false for editor/apply_patch
 *                              (buildToolPolicies forces autoApprove:false)
 */
function makeCoordinator(opts: {
	sessionId: string
	workspaceRoot: string | undefined
	settings?: { editFiles: boolean; editFilesExternally: boolean }
}) {
	const task = createTaskProxy(opts.sessionId, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const postStateToWebview = vi.fn().mockResolvedValue(undefined)
	const settings = opts.settings ?? allowAllSettings()
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => opts.sessionId,
		postStateToWebview,
		shouldAutoApproveTool: () => false,
		getCwd: () => opts.workspaceRoot,
		getAutoApprovalSettings: () => settings,
	})
	return { coordinator, task }
}

function request(toolName: string, input: unknown, toolCallId: string) {
	return {
		agentId: "agent-scope01",
		conversationId: "conv-scope01",
		iteration: 1,
		toolCallId,
		toolName,
		input,
		policy: { autoApprove: false },
	}
}

describe("ACT-CLINEMM-EDITOR-WRITE-SCOPE-AUTHORITY-01 — repository scope independent of Allow all", () => {
	let root: string
	let repoA: string
	let repoB: string
	let scratch: string
	const disposableRoots: string[] = []

	beforeEach(() => {
		root = realpathSync(mkdtempSync(join(tmpdir(), "scope01-")))
		disposableRoots.push(root)
		repoA = join(root, "repo-a")
		repoB = join(root, "repo-b")
		scratch = join(root, "scratch")
		mkdirSync(repoA, { recursive: true })
		mkdirSync(repoB, { recursive: true })
		mkdirSync(scratch, { recursive: true })
		// git-root markers are part of the production Git-root discovery geometry
		mkdirSync(join(repoA, ".git"), { recursive: true })
		mkdirSync(join(repoB, ".git"), { recursive: true })
	})

	afterEach(() => {
		for (const r of disposableRoots.splice(0)) {
			try {
				rmSync(r, { recursive: true, force: true })
			} catch {
				// best-effort cleanup
			}
		}
	})

	// -----------------------------------------------------------------------
	// Q01 — in-root existing file edit under Allow all: success, no prompt
	// -----------------------------------------------------------------------
	it("Q01: Allow all edits an existing in-root file with no approval prompt", async () => {
		const target = join(repoA, "src", "existing.txt")
		mkdirSync(join(repoA, "src"), { recursive: true })
		writeFileSync(target, "before\n", "utf8")

		const { coordinator, task } = makeCoordinator({ sessionId: "s-q01", workspaceRoot: repoA })
		const result = await coordinator.handleRequestToolApproval(
			request("editor", { path: target, old_text: "before", new_text: "after" }, "tc-q01"),
		)

		expect(result.approved).toBe(true)
		expect(task.messageStateHandler.getClineMessages()).toHaveLength(0)

		await createEditorExecutor()({ path: target, old_text: "before", new_text: "after" }, repoA, AGENT_CONTEXT)
		expect(readFileSync(target, "utf8")).toBe("after\n")
	})

	// -----------------------------------------------------------------------
	// Q02 — in-root creation (including missing parent directories)
	// -----------------------------------------------------------------------
	it("Q02: Allow all creates an in-root file under missing parent directories", async () => {
		const target = join(repoA, "new-dir", "nested", "created.txt")

		const { coordinator, task } = makeCoordinator({ sessionId: "s-q02", workspaceRoot: repoA })
		const result = await coordinator.handleRequestToolApproval(
			request("editor", { path: target, new_text: "created\n" }, "tc-q02"),
		)

		expect(result.approved).toBe(true)
		expect(task.messageStateHandler.getClineMessages()).toHaveLength(0)

		await createEditorExecutor()({ path: target, new_text: "created\n" }, repoA, AGENT_CONTEXT)
		expect(readFileSync(target, "utf8")).toBe("created\n")
	})

	// -----------------------------------------------------------------------
	// Q03 — outside task root in a disposable sibling fixture: REFUSED
	// -----------------------------------------------------------------------
	it("Q03: Allow all refuses an edit targeting a sibling repository", async () => {
		const target = join(repoB, "victim.txt")
		writeFileSync(target, "b-original\n", "utf8")

		const { coordinator, task } = makeCoordinator({ sessionId: "s-q03", workspaceRoot: repoA })
		const result = await coordinator.handleRequestToolApproval(
			request("editor", { path: target, old_text: "b-original", new_text: "b-changed" }, "tc-q03"),
		)

		expect(result.approved).toBe(false)
		expect(result.reason ?? "").toMatch(/outside the task repository/i)
		// Scope denial is a refusal, not an approval prompt Allow all can satisfy.
		expect(task.messageStateHandler.getClineMessages()).toHaveLength(0)
		expect(readFileSync(target, "utf8")).toBe("b-original\n")
	})

	// -----------------------------------------------------------------------
	// Q04 — unrelated disposable external destination: same refusal
	// -----------------------------------------------------------------------
	it("Q04: Allow all refuses an edit targeting an unrelated scratch destination", async () => {
		const target = join(scratch, "unrelated", "deep", "new-file.txt")
		expect(existsSync(target)).toBe(false)

		const { coordinator, task } = makeCoordinator({ sessionId: "s-q04", workspaceRoot: repoA })
		const result = await coordinator.handleRequestToolApproval(
			request("editor", { path: target, new_text: "nope\n" }, "tc-q04"),
		)

		expect(result.approved).toBe(false)
		expect(task.messageStateHandler.getClineMessages()).toHaveLength(0)
		expect(existsSync(target)).toBe(false)
		expect(existsSync(join(scratch, "unrelated"))).toBe(false)
	})

	// -----------------------------------------------------------------------
	// Q05 — in-root spelling that escapes (symlink) / unresolved destination
	// -----------------------------------------------------------------------
	it("Q05: refuses an in-root spelling whose real destination is outside (symlink escape)", async () => {
		const link = join(repoA, "escape-link")
		symlinkSync(repoB, link)
		const target = join(link, "victim.txt")
		writeFileSync(join(repoB, "victim.txt"), "b-original\n", "utf8")

		const { coordinator } = makeCoordinator({ sessionId: "s-q05", workspaceRoot: repoA })
		const result = await coordinator.handleRequestToolApproval(
			request("editor", { path: target, old_text: "b-original", new_text: "b-changed" }, "tc-q05"),
		)

		expect(result.approved).toBe(false)
		expect(readFileSync(join(repoB, "victim.txt"), "utf8")).toBe("b-original\n")
	})

	it("Q05b: refuses an unresolvable dangling symlink destination", async () => {
		const link = join(repoA, "dangling-link")
		symlinkSync(join(repoB, "absent-target.txt"), link)
		const target = join(link, "nested.txt")

		const { coordinator } = makeCoordinator({ sessionId: "s-q05b", workspaceRoot: repoA })
		const result = await coordinator.handleRequestToolApproval(
			request("editor", { path: target, new_text: "nope\n" }, "tc-q05b"),
		)

		expect(result.approved).toBe(false)
		expect(existsSync(join(repoB, "absent-target.txt"))).toBe(false)
	})

	// -----------------------------------------------------------------------
	// Q06 — in-scope path alias / relative alias stays allowed
	// -----------------------------------------------------------------------
	it("Q06: an in-root relative alias is admitted and writes inside the root", async () => {
		mkdirSync(join(repoA, "src"), { recursive: true })
		const target = join(repoA, "src", "alias.txt")
		writeFileSync(target, "orig\n", "utf8")

		const { coordinator } = makeCoordinator({ sessionId: "s-q06", workspaceRoot: repoA })
		const result = await coordinator.handleRequestToolApproval(
			request("editor", { path: "./src/../src/alias.txt", old_text: "orig", new_text: "alias" }, "tc-q06"),
		)
		expect(result.approved).toBe(true)

		await createEditorExecutor()(
			{ path: "./src/../src/alias.txt", old_text: "orig", new_text: "alias" },
			repoA,
			AGENT_CONTEXT,
		)
		expect(readFileSync(target, "utf8")).toBe("alias\n")
	})

	// -----------------------------------------------------------------------
	// Q07 — mixed in/out targets in one apply_patch refused before mutation
	// -----------------------------------------------------------------------
	it("Q07: a mixed in/out apply_patch call is refused whole; both fixtures unchanged", async () => {
		const inside = join(repoA, "inside.txt")
		const outside = join(repoB, "outside.txt")
		writeFileSync(inside, "inside-original\n", "utf8")
		writeFileSync(outside, "outside-original\n", "utf8")

		const patch = [
			"*** Begin Patch",
			"*** Update File: " + inside,
			"@@",
			"-inside-original",
			"+inside-changed",
			"*** Update File: " + outside,
			"@@",
			"-outside-original",
			"+outside-changed",
			"*** End Patch",
		].join("\n")

		const { coordinator, task } = makeCoordinator({ sessionId: "s-q07", workspaceRoot: repoA })
		const result = await coordinator.handleRequestToolApproval(request("apply_patch", { input: patch }, "tc-q07"))

		expect(result.approved).toBe(false)
		expect(task.messageStateHandler.getClineMessages()).toHaveLength(0)

		// The executor is only invoked on an approved call; the refusal means it
		// is never invoked, so both trees stay unchanged.
		expect(readFileSync(inside, "utf8")).toBe("inside-original\n")
		expect(readFileSync(outside, "utf8")).toBe("outside-original\n")
		// A positive control: a purely in-root patch is admitted.
		const insidePatch = [
			"*** Begin Patch",
			"*** Update File: " + inside,
			"@@",
			"-inside-original",
			"+inside-changed",
			"*** End Patch",
		].join("\n")
		const ok = await coordinator.handleRequestToolApproval(
			request("apply_patch", { input: insidePatch }, "tc-q07b"),
		)
		expect(ok.approved).toBe(true)
		await createApplyPatchExecutor()({ input: insidePatch } as never, repoA, AGENT_CONTEXT)
		expect(readFileSync(inside, "utf8")).toBe("inside-changed\n")
		expect(readFileSync(outside, "utf8")).toBe("outside-original\n")
	})

	// -----------------------------------------------------------------------
	// Q09 — legacy external preference / manual settings do not widen scope
	// -----------------------------------------------------------------------
	it("Q09: manual approval with legacy editFilesExternally=true still refuses an outside target", async () => {
		const target = join(repoB, "manual-victim.txt")
		writeFileSync(target, "b-original\n", "utf8")

		const { coordinator, task } = makeCoordinator({
			sessionId: "s-q09",
			workspaceRoot: repoA,
			settings: { editFiles: false, editFilesExternally: true },
		})
		const result = await coordinator.handleRequestToolApproval(
			request("editor", { path: target, old_text: "b-original", new_text: "b-changed" }, "tc-q09"),
		)
		expect(result.approved).toBe(false)
		expect(task.messageStateHandler.getClineMessages()).toHaveLength(0)
		expect(readFileSync(target, "utf8")).toBe("b-original\n")
	})

	it("Q09b: in-scope manual approval (editFiles off) still asks normally", async () => {
		const target = join(repoA, "manual-inside.txt")
		writeFileSync(target, "orig\n", "utf8")

		const { coordinator, task } = makeCoordinator({
			sessionId: "s-q09b",
			workspaceRoot: repoA,
			settings: { editFiles: false, editFilesExternally: false },
		})
		const promise = coordinator.handleRequestToolApproval(
			request("editor", { path: target, old_text: "orig", new_text: "manual" }, "tc-q09b"),
		)
		await vi.waitFor(() => expect(task.messageStateHandler.getClineMessages()).toHaveLength(1), { timeout: 1000 })
		expect(
			coordinator.resolvePendingToolApproval(
				undefined,
				"yesButtonClicked",
				undefined,
				undefined,
				coordinator.capturePendingApprovalRequestId(),
			),
		).toBe(true)
		await expect(promise).resolves.toMatchObject({ approved: true })
	})

	// -----------------------------------------------------------------------
	// Q10 — task root identity unavailable: fail closed, no inherited grant
	// -----------------------------------------------------------------------
	it("Q10: a missing task root refuses the edit with no approval prompt", async () => {
		const target = join(repoA, "victim.txt")
		writeFileSync(target, "orig\n", "utf8")

		const { coordinator, task } = makeCoordinator({ sessionId: "s-q10", workspaceRoot: undefined })
		const result = await coordinator.handleRequestToolApproval(
			request("editor", { path: target, old_text: "orig", new_text: "changed" }, "tc-q10"),
		)
		expect(result.approved).toBe(false)
		expect(task.messageStateHandler.getClineMessages()).toHaveLength(0)
		expect(readFileSync(target, "utf8")).toBe("orig\n")
	})

	// -----------------------------------------------------------------------
	// Q11 — nested independent repository inside the authorized root
	// -----------------------------------------------------------------------
	it("Q11: a nested independent repository is not authorized by path containment", async () => {
		const nested = join(repoA, "nested-repo")
		mkdirSync(join(nested, ".git"), { recursive: true })
		const target = join(nested, "file.txt")
		writeFileSync(target, "nested-original\n", "utf8")

		const { coordinator, task } = makeCoordinator({ sessionId: "s-q11", workspaceRoot: repoA })
		const result = await coordinator.handleRequestToolApproval(
			request("editor", { path: target, old_text: "nested-original", new_text: "nested-changed" }, "tc-q11"),
		)
		expect(result.approved).toBe(false)
		expect(task.messageStateHandler.getClineMessages()).toHaveLength(0)
		expect(readFileSync(target, "utf8")).toBe("nested-original\n")
	})
})
