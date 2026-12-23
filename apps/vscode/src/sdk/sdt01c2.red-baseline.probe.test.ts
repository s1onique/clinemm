/**
 * ACT-CLINEMM-SDT-01-C2-FINAL-ENVELOPE-AND-TERMINAL-CORRESPONDENCE-CLOSURE-01
 *
 * W0 — RED baseline probe for the three narrowly-scoped defects of the bounded
 * `glob_workspace_files` operation at the C1 FINAL HEAD:
 *
 *   P0   the final output budget is not TOTAL: early-return/refusal envelopes and
 *        an infeasible minimal envelope are assembled OUTSIDE the final
 *        serialized-size check, so a model-visible result can exceed the
 *        host-owned `maxOutputChars` ceiling.
 *   P1-A successful exhaustion is not an absorbing terminal state and
 *        `classifyGlobDiscovery` returns COMPLETE/NO_MATCHES for a state whose
 *        frontier was never observed to be exhausted.
 *   P1-B post-await deadline/abort observation: the observation after an awaited
 *        directory read (in particular a successful EOF) is missing, so a
 *        deadline that crossed DURING the await is not observed before further
 *        work/exhaustion admission.
 *
 * Every assertion encodes the INTENDED repaired behaviour (RED before, GREEN
 * after). It drives the REAL production seams: the tool route
 * (createGlobWorkspaceFilesTool -> host seam -> kernel), the pure decision
 * relation (`stepGlobDiscovery` / `classifyGlobDiscovery` / `isGlobTerminal`),
 * and an injected logical clock + controlled directory handle. No shell, no
 * large hostile fixture, no live workspace. NOT LIVE.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	classifyGlobDiscovery,
	type GlobDecisionCeilings,
	type GlobDecisionState,
	INITIAL_GLOB_DECISION_STATE,
	isGlobTerminal,
	stepGlobDiscovery,
} from "./glob-discovery-decision"
import {
	DEFAULT_GLOB_WORKSPACE_FILES_LIMITS,
	GLOB_MIN_MODEL_OUTPUT_BYTES,
	type GlobWorkspaceFilesResult,
} from "./repository-inspection"
import type { RepositoryInspectionHost } from "./repository-inspection-tool"
import { createGlobWorkspaceFilesTool } from "./repository-inspection-tool"

const context = (overrides: Partial<AgentToolContext> = {}): AgentToolContext =>
	({ agentId: "sdt01c2-red", iteration: 1, ...overrides }) as AgentToolContext

let workspace: string

function makeHost(
	root: string,
	resolvePathAuthority: (absolutePath: string) => boolean | "unavailable" = () => true,
): RepositoryInspectionHost {
	return {
		resolveAuthorityRevision: () => 1,
		resolveAuthority: (decisionEpoch: number) => ({
			authorizedRoot: root,
			taskId: "inert-task",
			ownerId: "inert-owner",
			grantEpoch: 1,
			decisionEpoch,
			valid: true,
			resolvePathAuthority,
		}),
	}
}

function writeFile(rel: string, body = "inert\n"): void {
	const abs = path.join(workspace, rel)
	fs.mkdirSync(path.dirname(abs), { recursive: true })
	fs.writeFileSync(abs, body, "utf8")
}

async function runGlob(
	root: string,
	input: Record<string, unknown>,
	options: {
		resolvePathAuthority?: (absolutePath: string) => boolean | "unavailable"
		globLimits?: Record<string, unknown>
		globRuntime?: unknown
		signal?: AbortSignal
	} = {},
): Promise<GlobWorkspaceFilesResult> {
	const tool = createGlobWorkspaceFilesTool({
		host: makeHost(root, options.resolvePathAuthority),
		...(options.globLimits === undefined ? {} : { globLimits: options.globLimits as never }),
		...(options.globRuntime === undefined ? {} : ({ globRuntime: options.globRuntime } as never)),
	} as never)
	return (await tool.execute(
		{ operationId: "c2-probe", ...input },
		context(options.signal === undefined ? {} : { signal: options.signal }),
	)) as GlobWorkspaceFilesResult
}

const bytes = (value: unknown): number => Buffer.byteLength(JSON.stringify(value), "utf8")

beforeEach(() => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sdt01c2-red-")))
})

afterEach(() => {
	fs.rmSync(workspace, { recursive: true, force: true })
})

// ---------------------------------------------------------------------------
// P0 — the final output budget must be TOTAL over the model-visible result
// ---------------------------------------------------------------------------

describe("SDT-01-C2 RED — P0 total final-output envelope", () => {
	it("an early refusal envelope is bounded by a reduced host cap", async () => {
		// `[]` is outside the bounded glob grammar: refused BEFORE any traversal.
		const baseline = await runGlob(workspace, { glob: "a[]b" })
		expect(baseline.status).toBe("unsupported_input")
		const cap = 300
		const bounded = await runGlob(
			workspace,
			{ glob: "a[]b" },
			{ globLimits: { ...DEFAULT_GLOB_WORKSPACE_FILES_LIMITS, maxOutputChars: cap } },
		)
		expect(bytes(bounded)).toBeLessThanOrEqual(cap)
	})

	it("an early cancelled envelope is bounded by a reduced host cap", async () => {
		const controller = new AbortController()
		controller.abort()
		const cap = 300
		const bounded = await runGlob(
			workspace,
			{ glob: "**/*.ts" },
			{
				globLimits: { ...DEFAULT_GLOB_WORKSPACE_FILES_LIMITS, maxOutputChars: cap },
				signal: controller.signal,
			},
		)
		expect(bounded.status).toBe("cancelled")
		expect(bytes(bounded)).toBeLessThanOrEqual(cap)
	})

	it("an early request_invalid envelope is bounded by a reduced host cap", async () => {
		const cap = 300
		const bounded = await runGlob(
			workspace,
			{ glob: "" },
			{ globLimits: { ...DEFAULT_GLOB_WORKSPACE_FILES_LIMITS, maxOutputChars: cap } },
		)
		expect(bounded.status).toBe("unsupported_input")
		expect(bytes(bounded)).toBeLessThanOrEqual(cap)
	})

	it("a zero-match result is bounded by a reduced host cap", async () => {
		writeFile("docs/one.md", "inert\n")
		const cap = 300
		const bounded = await runGlob(
			workspace,
			{ glob: "docs/**/*.zzz" },
			{ globLimits: { ...DEFAULT_GLOB_WORKSPACE_FILES_LIMITS, maxOutputChars: cap } },
		)
		expect(bytes(bounded)).toBeLessThanOrEqual(cap)
	})

	it("an infeasible minimal envelope never returns a knowingly oversized response", async () => {
		writeFile("docs/one.md", "inert\n")
		// Below the minimum admissible structured-response size.
		const bounded = await runGlob(
			workspace,
			{ glob: "docs/*.md" },
			{ globLimits: { ...DEFAULT_GLOB_WORKSPACE_FILES_LIMITS, maxOutputChars: 24 } },
		)
		// The documented floor: below GLOB_MIN_MODEL_OUTPUT_BYTES no structured
		// response can exist, so the smallest representable envelope is returned —
		// a typed refusal, never a success and never an unbounded disclosure.
		expect(GLOB_MIN_MODEL_OUTPUT_BYTES).toBe(277)
		expect(bytes(bounded)).toBe(GLOB_MIN_MODEL_OUTPUT_BYTES)
		expect(bounded.status).toBe("refused")
		expect(bounded.reason).toBe("request_invalid")
		expect(bounded.entries.length).toBe(0)
	})

	it("at the minimum admissible cap a normal outcome is a bounded refusal", async () => {
		writeFile("docs/one.md", "inert\n")
		const atFloor = await runGlob(
			workspace,
			{ glob: "docs/*.md" },
			{ globLimits: { ...DEFAULT_GLOB_WORKSPACE_FILES_LIMITS, maxOutputChars: GLOB_MIN_MODEL_OUTPUT_BYTES } },
		)
		expect(bytes(atFloor)).toBeLessThanOrEqual(GLOB_MIN_MODEL_OUTPUT_BYTES)
		expect(atFloor.status).not.toBe("complete")
		expect(atFloor.entries.length).toBe(0)
	})

	it("an over-long caller-supplied correlation field cannot bypass the bound", async () => {
		writeFile("docs/one.md", "inert\n")
		const huge = "x".repeat(4000)
		const cap = 512
		const bounded = await runGlob(
			workspace,
			{ glob: "docs/*.md", operationId: huge },
			{ globLimits: { ...DEFAULT_GLOB_WORKSPACE_FILES_LIMITS, maxOutputChars: cap } },
		)
		expect(bytes(bounded)).toBeLessThanOrEqual(cap)
	})

	it("a truncated normal result preserves whole entries and the cause", async () => {
		const names: string[] = []
		for (let i = 0; i < 8; i += 1) {
			const name = `docs/ordinary-name-${String(i).padStart(2, "0")}.md`
			writeFile(name, "inert\n")
			names.push(name)
		}
		const baseline = await runGlob(workspace, { glob: "docs/*.md" })
		expect(baseline.entryCount).toBe(8)
		const cap = bytes(baseline) - 1
		const bounded = await runGlob(
			workspace,
			{ glob: "docs/*.md" },
			{ globLimits: { ...DEFAULT_GLOB_WORKSPACE_FILES_LIMITS, maxOutputChars: cap } },
		)
		expect(bytes(bounded)).toBeLessThanOrEqual(cap)
		expect(bounded.entryCount).toBe(bounded.entries.length)
		// Whole entries only: every returned path is one of the real files.
		for (const entry of bounded.entries) expect(names).toContain(entry.path)
		expect(bounded.truncated).toBe(true)
	})
})

// ---------------------------------------------------------------------------
// P1-A — exhaustion is an absorbing terminal state; classification needs it
// ---------------------------------------------------------------------------

const C0: GlobDecisionCeilings = Object.freeze({
	entryLimit: 4,
	maxVisitedDirectories: 4,
	maxConsideredEntries: 8,
	maxPendingDirectories: 4,
	maxOutputChars: 4096,
	envelopeReserve: 256,
})

describe("SDT-01-C2 RED — P1-A exhaustion soundness and terminal absorption", () => {
	it("an unfinished state is never classified COMPLETE/NO_MATCHES", () => {
		const cls = classifyGlobDiscovery(INITIAL_GLOB_DECISION_STATE)
		expect(cls.status).not.toBe("no_matches")
		expect(cls.status).not.toBe("complete")
	})

	it("successful exhaustion is terminal and absorbs later events", () => {
		const exhausted = stepGlobDiscovery(INITIAL_GLOB_DECISION_STATE, { kind: "exhausted" }, C0).state
		expect(exhausted.exhausted).toBe(true)
		expect(isGlobTerminal(exhausted)).toBe(true)
		const after = stepGlobDiscovery(exhausted, { kind: "match_found", cost: 8 }, C0)
		expect(after.admitted).toBe(false)
		expect(after.state.emittedEntries).toBe(0)
	})

	it("a late event after successful exhaustion does not change the classification", () => {
		const exhausted = stepGlobDiscovery(INITIAL_GLOB_DECISION_STATE, { kind: "exhausted" }, C0).state
		const before = classifyGlobDiscovery(exhausted)
		const after = classifyGlobDiscovery(stepGlobDiscovery(exhausted, { kind: "enumeration_error" }, C0).state)
		expect(after).toEqual(before)
	})

	it("a valid non-terminal sequence still reaches complete with entries", () => {
		const seq = [
			{ kind: "directory_attempted" as const },
			{ kind: "entry_attempted" as const },
			{ kind: "match_found" as const, cost: 40 },
			{ kind: "exhausted" as const },
		]
		let s: GlobDecisionState = INITIAL_GLOB_DECISION_STATE
		for (const e of seq) s = stepGlobDiscovery(s, e, C0).state
		expect(classifyGlobDiscovery(s)).toEqual({ status: "complete" })
	})

	it("a normal empty frontier still reaches no_matches", () => {
		const seq = [{ kind: "directory_attempted" as const }, { kind: "exhausted" as const }]
		let s: GlobDecisionState = INITIAL_GLOB_DECISION_STATE
		for (const e of seq) s = stepGlobDiscovery(s, e, C0).state
		expect(classifyGlobDiscovery(s)).toEqual({ status: "no_matches" })
	})
})

// ---------------------------------------------------------------------------
// P1-B — post-await deadline / abort observation
// ---------------------------------------------------------------------------

function controlledRuntime(
	clock: { now: number },
	spec: { entries?: number; advanceOnRead?: number; advanceOnEof?: number } = {},
) {
	const entries = spec.entries ?? 1
	return {
		now: () => clock.now,
		openDirectory: async () => {
			let reads = 0
			return {
				read: async () => {
					reads += 1
					if (reads <= entries) {
						if (spec.advanceOnRead !== undefined) clock.now += spec.advanceOnRead
						return {
							name: "one.ts",
							isSymbolicLink: () => false,
							isDirectory: () => false,
							isFile: () => true,
						}
					}
					if (spec.advanceOnEof !== undefined) clock.now += spec.advanceOnEof
					return null
				},
				close: async () => {},
			}
		},
	}
}

describe("SDT-01-C2 RED — P1-B post-await deadline observation", () => {
	it("a deadline crossed during an awaited EOF read on an empty directory is NOT success", async () => {
		const clock = { now: 0 }
		const r = await runGlob(
			workspace,
			{ glob: "*.ts" },
			{
				globLimits: { ...DEFAULT_GLOB_WORKSPACE_FILES_LIMITS, maxElapsedMs: 50 },
				globRuntime: controlledRuntime(clock, { entries: 0, advanceOnEof: 1000 }),
			},
		)
		expect(r.status).not.toBe("no_matches")
		expect(r.status).toBe("truncated")
		expect((r as { truncatedBy?: string }).truncatedBy).toBe("time_budget")
	})

	it("a deadline crossed during an awaited entry read admits no further work", async () => {
		const clock = { now: 0 }
		const r = await runGlob(
			workspace,
			{ glob: "*.ts" },
			{
				globLimits: { ...DEFAULT_GLOB_WORKSPACE_FILES_LIMITS, maxElapsedMs: 50 },
				globRuntime: controlledRuntime(clock, { entries: 1, advanceOnRead: 1000 }),
			},
		)
		expect(r.status).toBe("truncated")
		expect((r as { truncatedBy?: string }).truncatedBy).toBe("time_budget")
		expect(r.consideredEntryCount).toBe(0)
	})

	it("ordinary EOF before the deadline is a positive control", async () => {
		const clock = { now: 0 }
		const r = await runGlob(
			workspace,
			{ glob: "*.ts" },
			{
				globLimits: { ...DEFAULT_GLOB_WORKSPACE_FILES_LIMITS, maxElapsedMs: 50 },
				globRuntime: controlledRuntime(clock, { entries: 1 }),
			},
		)
		expect(r.status).toBe("complete")
		expect(r.entries.map((e) => e.path)).toEqual(["one.ts"])
	})

	it("an abort while awaiting a read admits no late output", async () => {
		const controller = new AbortController()
		const clock = { now: 0 }
		const runtime = {
			now: () => clock.now,
			openDirectory: async () => ({
				read: async () => {
					controller.abort()
					return {
						name: "one.ts",
						isSymbolicLink: () => false,
						isDirectory: () => false,
						isFile: () => true,
					}
				},
				close: async () => {},
			}),
		}
		const r = await runGlob(workspace, { glob: "*.ts" }, { globRuntime: runtime, signal: controller.signal })
		expect(r.status).toBe("cancelled")
		expect(r.entries.length).toBe(0)
		expect(r.consideredEntryCount).toBe(0)
	})
})
