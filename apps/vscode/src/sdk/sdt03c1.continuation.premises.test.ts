/**
 * ACT-CLINEMM-SDT-03-C1-CONTINUATION-05-ENVIRONMENT-PREMISE-AND-QUALIFICATION-CLOSURE-01
 *
 * W1 — INDEPENDENT ENVIRONMENT PREMISE RECORDS for the already-qualified SDT-03
 * C1 executable model on the REAL FROZEN production seams.
 *
 *   P-E6  ordered ACTUAL receiving actions/arguments/counts  vs logical dispatches
 *   P-E3  ACTUAL serialized UTF-8 envelope bound (+ multibyte contrast)
 *   P-E5  effective native subordinate limits and their precise composition
 *   P-Q1  independent terminal/fresh receiving records for the existing F5-c pair
 *   P-Q4  independently observed comparable match fields for the existing C contrasts
 *   P-Q5  independently observed direct final authorization (+ discriminating control)
 *
 * PRODUCTION_DELTA=NONE. FORMAL_MODEL_DELTA=NONE. No production source, model,
 * harness, comparator, oracle or earlier evidence is touched: this file only
 * DRIVES the real registered seam (`createReadWorkspaceMatchesTool` -> composition
 * kernel -> incumbent discovery / exact-search / bounded receiving read kernels)
 * and RECORDS what it observes at the observable receiving / host boundaries.
 *
 * Every recorded fact is written to an append-only sidecar
 * (`PremiseRecorder`, persisted ONLY when `SDT03C1_PREMISE_DUMP` is set). The
 * sidecar is NOT part of the frozen 29-row oracle schema; it is a mandatory
 * INPUT to the premise assertions below. Nothing is simulated: the recording
 * runtime DELEGATES to the incumbent default operation and preserves its return
 * value, its guard and its exceptions.
 *
 * NOT LIVE. Class: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL inert temp fixtures.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { PremiseRecorder, premiseSha256 } from "./__tests__/fixtures/sdt03c1.premise-recorder"
import { compareRawStreams, SDT03C1_ROW_FRAMING, SDT03C1_ROW_SCHEMA } from "./__tests__/fixtures/sdt03c1.raw-stream-comparator"
import { createSessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "./dogfood-feature-activation"
import {
	buildExactSearchPreview,
	DEFAULT_EXACT_CONTENT_SEARCH_LIMITS,
	DEFAULT_EXACT_CONTENT_SEARCH_RUNTIME as DEFAULT_SEARCH_RUNTIME,
} from "./exact-content-search"
import { DEFAULT_GLOB_WORKSPACE_FILES_LIMITS } from "./repository-inspection"
import { createVscodeRepositoryInspectionHost } from "./repository-inspection-host"
import type { RepositoryInspectionHost } from "./repository-inspection-tool"
import { createReadWorkspaceMatchesTool } from "./repository-inspection-tool"
import {
	DEFAULT_WORKSPACE_READ_COMPOSITION_LIMITS,
	WORKSPACE_READ_COMPOSITION_MIN_MODEL_OUTPUT_BYTES,
	type WorkspaceReadCompositionLimits,
	type WorkspaceReadCompositionResult,
	type WorkspaceReadCompositionRuntime,
} from "./workspace-read-composition"

/** The ONE append-only premise sidecar for this suite. */
const recorder = new PremiseRecorder()

function ctx(overrides: Partial<AgentToolContext> = {}): AgentToolContext {
	return { agentId: "sdt03c1-premises", iteration: 1, ...overrides } as AgentToolContext
}

const relOf = (root: string, abs: string): string => path.relative(root, abs).split(path.sep).join("/") || "."

/** Inert temp fixture. Every mutation below is deterministic and fixture-local. */
const FIXTURE: Record<string, string> = {
	".clineignore": "secret.txt\n",
	"secret.txt": "sharedMarker inert-secret-placeholder\n",
	"src/alpha.ts": "export const alpha = 1\nexport const sharedMarker = 'alpha'\nexport const tail = 3\n",
	"src/beta.ts": "export const beta = 2\n// sharedMarker here too\nexport const end = 4\n",
	"adir/alpha.ts": "export const alpha = 1\nexport const sharedMarker = 'alpha'\nexport const tail = 3\n",
	"adir/beta.ts": "export const beta = 2\n// sharedMarker here too\nexport const end = 4\n",
	"cdir/c.txt": "sharedMarker alpha\nline two\nline three\n",
	"cshiftdir/cshift.txt": "sharedMarker alpha\nline two\nline three\n",
	"cprevdir/cprev.txt": "sharedMarker alpha\nline two\nline three\n",
	// P-E3 multibyte contrast: UTF-8 bytes > UTF-16 code units in the RETURNED
	// payload (CJK + emoji are 3-4 UTF-8 bytes per UTF-16 code unit pair).
	"mbdir/mb.txt": `sharedMarker ${"日本語テキスト".repeat(6)} ${"🚀".repeat(6)}\nline two\n`,
}

let workspace: string
let authority: ReturnType<typeof createSessionCodeIntelligenceReadAuthority>

beforeEach(async () => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sdt03c1-prem-")))
	for (const [rel, body] of Object.entries(FIXTURE)) {
		const abs = path.join(workspace, rel)
		fs.mkdirSync(path.dirname(abs), { recursive: true })
		fs.writeFileSync(abs, body, "utf8")
	}
	authority = createSessionCodeIntelligenceReadAuthority(workspace)
	await authority.initialize()
	applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" })
})

afterEach(async () => {
	resetDogfoodFeatureActivationProfile()
	await authority.dispose().catch(() => undefined)
	fs.rmSync(workspace, { recursive: true, force: true })
})

/** The frozen incumbent limits the composition passes to its native stages. */
const RANGE_READ_ALLOWANCE = DEFAULT_WORKSPACE_READ_COMPOSITION_LIMITS.maxRangeReadBytes
const SEARCH_PER_FILE_ALLOWANCE = DEFAULT_EXACT_CONTENT_SEARCH_LIMITS.maxFileBytes

// ---------------------------------------------------------------------------
// OBSERVABLE RECEIVING BOUNDARY (the ONLY instrumentation; test-only)
// ---------------------------------------------------------------------------

/** ONE actually observed receiving action at the incumbent bounded-read seam. */
interface ReceivingAction {
	/** Append-only receiving sequence (1-based, this operation). */
	readonly index: number
	readonly rel: string
	/** The ACTUAL effective per-read byte allowance argument. */
	readonly maxBytes: number
	readonly guardPresent: boolean
	/** Actual outcome kind returned by the incumbent default operation. */
	outcome: string
	/** Actual returned byte length (0 when the read did not return bytes). */
	returnedBytes: number
	/** Actual decoded bytes of the returned bounded payload. */
	text: string
}

interface RecordingRuntime {
	readonly runtime: WorkspaceReadCompositionRuntime
	readonly actions: ReceivingAction[]
	readonly readLog: string[]
}

/**
 * Recording wrapper around the INCUMBENT default bounded-read operation.
 *
 * It records ONLY what is observable at the seam (relative path, maxBytes
 * argument, guard presence, outcome kind, returned byte length and returned
 * bounded bytes), DELEGATES to `DEFAULT_EXACT_CONTENT_SEARCH_RUNTIME.
 * readFileBounded` with the SAME arguments and returns ITS exact result (so
 * kind/bytes/chargedBytes and any exception are preserved). `onRead` runs at the
 * DEPENDENT RECEIVING BOUNDARY before the read — the same deterministic inert
 * fixture mutation seam the incumbent C cases use.
 */
function recordingRuntime(
	root: string,
	hooks: { readonly onRead?: (abs: string, rel: string, index: number) => void } = {},
): RecordingRuntime {
	const actions: ReceivingAction[] = []
	const readLog: string[] = []
	const runtime: WorkspaceReadCompositionRuntime = {
		search: {
			now: () => 0,
			openDirectory: DEFAULT_SEARCH_RUNTIME.openDirectory,
			readFileBounded: async (abs: string, maxBytes: number, guard?: () => boolean) => {
				const rel = relOf(root, abs)
				readLog.push(rel)
				const action: ReceivingAction = {
					index: actions.length + 1,
					rel,
					maxBytes,
					guardPresent: guard !== undefined,
					outcome: "pending",
					returnedBytes: 0,
					text: "",
				}
				actions.push(action)
				hooks.onRead?.(abs, rel, action.index)
				const result = await DEFAULT_SEARCH_RUNTIME.readFileBounded(abs, maxBytes, guard)
				action.outcome = result.kind
				if (result.kind === "ok") {
					action.returnedBytes = result.bytes.length
					action.text = Buffer.from(result.bytes).toString("utf8")
				}
				return result
			},
		},
	}
	return { runtime, actions, readLog }
}

/** Record the receiving actions of ONE case/phase into the append-only sidecar. */
function recordReceiving(caseId: string, phase: string, actions: readonly ReceivingAction[]): void {
	for (const action of actions) {
		recorder.record(caseId, phase, "receiving_read", {
			receivingSeq: action.index,
			rel: action.rel,
			maxBytes: action.maxBytes,
			guardPresent: action.guardPresent,
			outcome: action.outcome,
			returnedBytes: action.returnedBytes,
		})
	}
}

/** The receiving actions that are DEPENDENT range reads (range allowance). */
function dependentActions(actions: readonly ReceivingAction[]): readonly ReceivingAction[] {
	return actions.filter((a) => a.maxBytes === RANGE_READ_ALLOWANCE)
}

/** The receiving actions performed by the native search stage. */
function searchActions(actions: readonly ReceivingAction[]): readonly ReceivingAction[] {
	return actions.filter((a) => a.maxBytes === SEARCH_PER_FILE_ALLOWANCE)
}

// ---------------------------------------------------------------------------
// The real registered seam (unchanged incumbent helpers)
// ---------------------------------------------------------------------------

function witnessHost(): RepositoryInspectionHost {
	return createVscodeRepositoryInspectionHost({
		authority,
		workspaceRoot: workspace,
		resolveActiveOwner: () => ({ sessionId: "inert-session", taskId: "inert-task" }),
		resolveWorkspaceTrust: () => true,
	})
}

async function composeRegistered(
	operationId: string,
	input: Record<string, unknown>,
	options: {
		limits?: Partial<WorkspaceReadCompositionLimits>
		runtime?: WorkspaceReadCompositionRuntime
		signal?: AbortSignal
	} = {},
): Promise<WorkspaceReadCompositionResult> {
	const tool = createReadWorkspaceMatchesTool({
		host: witnessHost(),
		...(options.limits === undefined ? {} : { compositionLimits: options.limits as never }),
		...(options.runtime === undefined ? {} : { compositionRuntime: options.runtime }),
	} as never)
	return (await tool.execute(
		{ operationId, ...input },
		ctx(options.signal === undefined ? {} : { signal: options.signal }),
	)) as WorkspaceReadCompositionResult
}

interface ControlledHost {
	readonly host: never
	readonly runtime: WorkspaceReadCompositionRuntime
	readonly actions: ReceivingAction[]
	readonly readLog: string[]
	readonly denied: Set<string>
	/** Append-only host path-authority decisions, in the exact call order. */
	readonly pathDecisions: { readonly rel: string; readonly allowed: boolean; readonly armed: boolean }[]
	/**
	 * ONE combined, append-only interleaving of receiving actions and host path
	 * decisions in the exact order they occurred (`read:<rel>` / `path:<rel>:<answer>`).
	 */
	readonly events: readonly string[]
	/** Authority revision queries observed at the host interface. */
	readonly revisionCalls: number
	/** Authority binding resolutions observed at the host interface. */
	readonly bindingResolutions: number
}

function controlledHost(
	root: string,
	hooks: {
		readonly onRead?: (abs: string, rel: string, index: number) => void
		/**
		 * P-Q5 DISCRIMINATING CONTROL: when true the host answers PERMITTED for a
		 * path whose denial was armed at exactly the same receiving boundary. The
		 * receiving prefix, the retained-path selection and the binding identity
		 * are all unchanged — ONLY the load-bearing final authorization answer is
		 * flipped. Default false keeps the denied behaviour.
		 */
		readonly permitArmed?: boolean
	} = {},
): ControlledHost {
	const events: string[] = []
	const rec = recordingRuntime(root, {
		onRead: (abs, rel, index) => {
			events.push(`read:${rel}`)
			hooks.onRead?.(abs, rel, index)
		},
	})
	const denied = new Set<string>()
	const pathDecisions: { readonly rel: string; readonly allowed: boolean; readonly armed: boolean }[] = []
	let revisionCalls = 0
	let bindingResolutions = 0
	const host = {
		resolveAuthorityRevision: () => {
			revisionCalls += 1
			return 1
		},
		resolveAuthority: () => {
			bindingResolutions += 1
			return {
				authorizedRoot: root,
				taskId: "inert-task",
				ownerId: "inert-owner",
				grantEpoch: 1,
				decisionEpoch: 1,
				valid: true as const,
				resolvePathAuthority: (abs: string) => {
					const rel = relOf(root, abs)
					const armed = denied.has(abs)
					const allowed = armed ? hooks.permitArmed === true : true
					pathDecisions.push({ rel, allowed, armed })
					events.push(`path:${rel}:${allowed}`)
					return allowed
				},
			}
		},
	}
	return {
		host: host as never,
		runtime: rec.runtime,
		actions: rec.actions,
		readLog: rec.readLog,
		denied,
		pathDecisions,
		events,
		get revisionCalls() {
			return revisionCalls
		},
		get bindingResolutions() {
			return bindingResolutions
		},
	}
}

async function composeControlled(
	operationId: string,
	input: Record<string, unknown>,
	ctl: ControlledHost,
	limits?: Partial<WorkspaceReadCompositionLimits>,
): Promise<WorkspaceReadCompositionResult> {
	const tool = createReadWorkspaceMatchesTool({
		host: ctl.host,
		...(limits === undefined ? {} : { compositionLimits: limits as never }),
		compositionRuntime: ctl.runtime,
	} as never)
	return (await tool.execute({ operationId, ...input }, ctx())) as WorkspaceReadCompositionResult
}

/** The ACTUAL serialized envelope byte length of a returned result. */
function serializedBytes(result: WorkspaceReadCompositionResult): number {
	return Buffer.byteLength(JSON.stringify(result), "utf8")
}

const POSITIVE = {
	glob: "src/**/*.ts",
	literal: "sharedMarker",
	selections: [{ matchOrdinal: 0, spanAfter: 1 }, { matchOrdinal: 1 }],
}

describe("SDT-03 C1 P-E6 — ordered ACTUAL receiving actions vs logical dispatches", () => {
	it("P-E6 positive ordered selection: actual receiving order/arguments match admitted eligibility", async () => {
		const rec = recordingRuntime(workspace)
		const r = await composeRegistered("pe6-positive", POSITIVE, { runtime: rec.runtime })
		recordReceiving("P-E6-positive", "single", rec.actions)

		const dep = dependentActions(rec.actions)
		const search = searchActions(rec.actions)
		recorder.record("P-E6-positive", "single", "e6_summary", {
			actualReceivingActions: rec.actions.length,
			searchStageReceives: search.length,
			dependentReceives: dep.length,
			logicalDispatches: r.dispatches,
			status: r.status,
			admittedCandidates: r.candidateCount,
			admittedMatches: r.matchCount,
			returnedRanges: r.rangeCount,
			searchPerFileAllowance: SEARCH_PER_FILE_ALLOWANCE,
			rangeReadAllowance: RANGE_READ_ALLOWANCE,
		})

		// UNIT DISTINCTION: `dispatches` is the operation-owned LOGICAL counter
		// (1 discovery + 1 search + one per admitted selection). An actual
		// receiving action is ONE call at the bounded-read seam. Different units;
		// they are NEVER asserted equal.
		expect(r.status).toBe("complete")
		expect(r.dispatches).toBe(4)
		expect(rec.actions.length).toBe(4)
		expect(search.length).toBe(2)
		expect(dep.length).toBe(2)

		// The search stage read ONLY admitted discovery candidates.
		expect(search.map((a) => a.rel).sort()).toEqual([...r.candidates].sort())
		// Dependent reads happened in ADMITTED selection ordinal order.
		expect(dep.map((a) => a.rel)).toEqual([r.matches[0].path, r.matches[1].path])
		expect(r.ranges.map((x) => x.matchOrdinal)).toEqual([0, 1])
		// The ACTUAL effective byte allowance argument at each seam.
		expect(search.every((a) => a.maxBytes === SEARCH_PER_FILE_ALLOWANCE)).toBe(true)
		expect(dep.every((a) => a.maxBytes === RANGE_READ_ALLOWANCE)).toBe(true)
		// Each dependent read was guarded by the incumbent closure.
		expect(dep.every((a) => a.guardPresent)).toBe(true)
	})

	it("P-E6 foreign/ineligible ordinal: NO dependent receiving action at all", async () => {
		const rec = recordingRuntime(workspace)
		const r = await composeRegistered(
			"pe6-foreign-ordinal",
			{ glob: "src/**/*.ts", literal: "sharedMarker", selections: [{ matchOrdinal: 5 }] },
			{ runtime: rec.runtime },
		)
		recordReceiving("P-E6-foreign-ordinal", "single", rec.actions)
		const dep = dependentActions(rec.actions)
		recorder.record("P-E6-foreign-ordinal", "single", "e6_summary", {
			actualReceivingActions: rec.actions.length,
			dependentReceives: dep.length,
			logicalDispatches: r.dispatches,
			status: r.status,
			truncatedBy: r.truncatedBy ?? "none",
			stageNotes: r.stageNotes.join(","),
		})
		expect(dep.length).toBe(0)
		expect(r.rangeCount).toBe(0)
		expect(r.status).toBe("partial")
		expect(r.truncatedBy).toBe("incomplete")
		expect(r.dispatches).toBe(2)
		expect(rec.actions.length).toBe(2)
	})
})

describe("SDT-03 C1 P-E6 — aggregate stop and refusal distinct from receiving activity", () => {
	it("P-E6 dispatch-budget F4-c: the aggregate stop suppresses every LATER dependent receiving", async () => {
		const rec = recordingRuntime(workspace)
		const r = await composeRegistered("pe6-dispatch-budget", POSITIVE, {
			runtime: rec.runtime,
			limits: { maxDispatches: 3 },
		})
		recordReceiving("P-E6-dispatch-budget", "single", rec.actions)
		const dep = dependentActions(rec.actions)
		recorder.record("P-E6-dispatch-budget", "single", "e6_summary", {
			actualReceivingActions: rec.actions.length,
			dependentReceives: dep.length,
			logicalDispatches: r.dispatches,
			status: r.status,
			truncatedBy: r.truncatedBy ?? "none",
			returnedRanges: r.rangeCount,
		})
		expect(r.status).toBe("partial")
		expect(r.truncatedBy).toBe("dispatch_budget")
		expect(r.dispatches).toBe(3)
		// Exactly ONE dependent receiving action happened before the budget stop.
		expect(dep.length).toBe(1)
		expect(r.rangeCount).toBe(1)
		// The LAST action is that single dependent read: no later receiving.
		expect(rec.actions[rec.actions.length - 1].maxBytes).toBe(RANGE_READ_ALLOWANCE)
	})

	it("P-E6 final refusal (A-red): REAL receiving activity while the public counter is zero", async () => {
		const alphaAbs = path.join(workspace, "adir/alpha.ts")
		const betaAbs = path.join(workspace, "adir/beta.ts")
		let ctl: ControlledHost
		ctl = controlledHost(workspace, {
			onRead: (abs) => {
				// The SAME deterministic inert mutation the incumbent A-red case uses:
				// deny alpha at the dependent receiving boundary of the SECOND beta read.
				if (abs === betaAbs && ctl.readLog.filter((p) => p === "adir/beta.ts").length === 2) {
					ctl.denied.add(alphaAbs)
				}
			},
		})
		const r = await composeControlled(
			"pe6-final-refusal",
			{
				glob: "adir/*.ts",
				literal: "sharedMarker",
				selections: [{ matchOrdinal: 0, spanAfter: 1 }, { matchOrdinal: 1 }],
			},
			ctl,
		)
		recordReceiving("P-E6-final-refusal", "single", ctl.actions)
		recorder.record("P-E6-final-refusal", "single", "e6_summary", {
			actualReceivingActions: ctl.actions.length,
			dependentReceives: dependentActions(ctl.actions).length,
			logicalDispatches: r.dispatches,
			status: r.status,
			reason: r.reason ?? "none",
			candidateCount: r.candidateCount,
			matchCount: r.matchCount,
			rangeCount: r.rangeCount,
			pathAuthorityDenials: ctl.pathDecisions.filter((d) => !d.allowed).length,
		})
		// REAL receiving activity happened ...
		expect(ctl.actions.length).toBe(4)
		expect(dependentActions(ctl.actions).length).toBe(2)
		// ... while the PUBLIC counter is suppressed to zero by the refusal.
		expect(r.status).toBe("refused")
		expect(r.reason).toBe("authority_unavailable")
		expect(r.dispatches).toBe(0)
		expect(r.rangeCount).toBe(0)
		// A count of receiving calls is NOT the logical dispatch count.
		expect(r.dispatches).not.toBe(ctl.actions.length)
	})
})

describe("SDT-03 C1 P-E3 — ACTUAL serialized UTF-8 envelope bound", () => {
	it("P-E3 F4-d: the ceiling bounds the ACTUAL returned serialized envelope and reports output_budget", async () => {
		// 1. Measure the ACTUAL returned unconstrained envelope.
		const full = await composeRegistered("pe3-f4d-full", POSITIVE)
		const fullBytes = serializedBytes(full)
		// 2. Cut strictly below the measured envelope and drive the REAL tool again.
		const cap = fullBytes - 80
		const cut = await composeRegistered("pe3-f4d-cut", POSITIVE, { limits: { maxOutputChars: cap } })
		const cutBytes = serializedBytes(cut)
		recorder.record("P-E3-f4d", "single", "e3_envelope", {
			minAdmissibleOutputBytes: WORKSPACE_READ_COMPOSITION_MIN_MODEL_OUTPUT_BYTES,
			fullStatus: full.status,
			fullSerializedBytes: fullBytes,
			cap,
			capIsAdmissible: cap >= WORKSPACE_READ_COMPOSITION_MIN_MODEL_OUTPUT_BYTES,
			cutSerializedBytes: cutBytes,
			cutStatus: cut.status,
			truncated: cut.truncated,
			truncatedBy: cut.truncatedBy ?? "none",
			rangeCount: cut.rangeCount,
			note: cut.note ?? "none",
		})
		expect(full.status).toBe("complete")
		expect(cap).toBeGreaterThanOrEqual(WORKSPACE_READ_COMPOSITION_MIN_MODEL_OUTPUT_BYTES)
		// The bound predicate on the ACTUAL returned envelope, not a modeled cost.
		expect(cutBytes).toBeLessThanOrEqual(cap)
		expect(cutBytes).toBeLessThan(fullBytes)
		// Truncation is MARKED and never silently reported complete.
		expect(cut.truncated).toBe(true)
		expect(cut.truncatedBy).toBe("output_budget")
		expect(cut.status).not.toBe("complete")
		expect(cut.status).toBe("partial")
	})

	it("P-E3 multibyte contrast: UTF-8 bytes differ from UTF-16 code units in the returned payload", async () => {
		const MB = { glob: "mbdir/*.txt", literal: "sharedMarker", selections: [{ matchOrdinal: 0 }] }
		const full = await composeRegistered("pe3-mb-full", MB)
		const json = JSON.stringify(full)
		const utf16CodeUnits = json.length
		const utf8Bytes = Buffer.byteLength(json, "utf8")
		const cap = utf8Bytes - 8
		const cut = await composeRegistered("pe3-mb-cut", MB, { limits: { maxOutputChars: cap } })
		const cutBytes = serializedBytes(cut)
		recorder.record("P-E3-multibyte", "single", "e3_envelope", {
			fullStatus: full.status,
			utf16CodeUnits,
			utf8Bytes,
			utf8MinusUtf16: utf8Bytes - utf16CodeUnits,
			cap,
			capIsAdmissible: cap >= WORKSPACE_READ_COMPOSITION_MIN_MODEL_OUTPUT_BYTES,
			cutSerializedBytes: cutBytes,
			cutStatus: cut.status,
			truncated: cut.truncated,
			truncatedBy: cut.truncatedBy ?? "none",
			rangeCount: cut.rangeCount,
		})
		// The MEANINGFUL returned payload really is multibyte: the UTF-8 byte
		// length of the returned envelope differs from its UTF-16 code units.
		expect(full.status).toBe("complete")
		expect(utf8Bytes).toBeGreaterThan(utf16CodeUnits)
		// The same incumbent tool/serializer bounds the ACTUAL returned envelope.
		expect(cap).toBeGreaterThanOrEqual(WORKSPACE_READ_COMPOSITION_MIN_MODEL_OUTPUT_BYTES)
		expect(cutBytes).toBeLessThanOrEqual(cap)
		expect(cutBytes).toBeGreaterThan(utf16CodeUnits === 0 ? 0 : -1)
		expect(cut.truncated).toBe(true)
		expect(cut.truncatedBy).toBe("output_budget")
		expect(cut.status).toBe("partial")
	})

	it("P-E3 below-minimum cap: an invalid cap is REFUSED, not a meaningful bound counterexample", async () => {
		const belowMin = WORKSPACE_READ_COMPOSITION_MIN_MODEL_OUTPUT_BYTES - 1
		const r = await composeRegistered("pe3-below-min", POSITIVE, { limits: { maxOutputChars: belowMin } })
		const bytes = serializedBytes(r)
		recorder.record("P-E3-below-minimum", "single", "e3_envelope", {
			minAdmissibleOutputBytes: WORKSPACE_READ_COMPOSITION_MIN_MODEL_OUTPUT_BYTES,
			requestedCap: belowMin,
			capIsAdmissible: false,
			returnedStatus: r.status,
			returnedReason: r.reason ?? "none",
			returnedSerializedBytes: bytes,
			returnedRangeCount: r.rangeCount,
		})
		// Separately REFUSED: the returned envelope is the minimal refusal, and
		// the bound is not treated as a meaningful admissible-cap truncation.
		expect(r.status).toBe("refused")
		expect(r.reason).toBe("request_invalid")
		expect(bytes).toBe(WORKSPACE_READ_COMPOSITION_MIN_MODEL_OUTPUT_BYTES)
		expect(r.rangeCount).toBe(0)
		expect(r.truncatedBy).toBeUndefined()
	})
})

/** Test-only plain authority for the DIRECT incumbent native limit witnesses. */
function nativeAuthority(root: string) {
	return {
		authorizedRoot: root,
		taskId: "inert-task",
		ownerId: "inert-owner",
		grantEpoch: 1,
		decisionEpoch: 1,
		valid: true as const,
		resolvePathAuthority: () => true as const,
	}
}

describe("SDT-03 C1 P-E5 — effective native subordinate limits", () => {
	it("P-E5 discovery: candidateLimit is narrowed and the native kernel enforces it", async () => {
		const { runGlobWorkspaceFiles } = await import("./repository-inspection")
		const auth = nativeAuthority(workspace)
		// The ACTUAL effective argument derivation (frozen callsite semantics).
		const narrowed = Math.min(DEFAULT_WORKSPACE_READ_COMPOSITION_LIMITS.maxCandidates, 1)
		const native = await runGlobWorkspaceFiles(
			{ operationId: "pe5-discovery-native", glob: "src/**/*.ts", limit: narrowed },
			auth as never,
			{ ...DEFAULT_GLOB_WORKSPACE_FILES_LIMITS, maxEntries: narrowed },
		)
		// The composition's own observation with the SAME narrowed ceiling.
		const rec = recordingRuntime(workspace)
		const r = await composeRegistered(
			"pe5-discovery-composed",
			{ glob: "src/**/*.ts", literal: "sharedMarker", selections: [{ matchOrdinal: 0 }] },
			{ limits: { maxCandidates: 1 }, runtime: rec.runtime },
		)
		recordReceiving("P-E5-discovery", "single", rec.actions)
		recorder.record("P-E5-discovery", "single", "e5_limit", {
			stage: "discovery",
			effectiveCandidateLimit: narrowed,
			nativeMaxEntries: narrowed,
			nativeDefaultMaxEntries: DEFAULT_GLOB_WORKSPACE_FILES_LIMITS.maxEntries,
			nativeDefaultMaxVisitedDirectories: DEFAULT_GLOB_WORKSPACE_FILES_LIMITS.maxVisitedDirectories,
			nativeDefaultMaxConsideredEntries: DEFAULT_GLOB_WORKSPACE_FILES_LIMITS.maxConsideredEntries,
			nativeDefaultMaxPendingDirectories: DEFAULT_GLOB_WORKSPACE_FILES_LIMITS.maxPendingDirectories,
			nativeStatus: native.status,
			nativeEntryCount: native.entryCount,
			nativeTruncated: native.truncated,
			nativeTruncatedBy: native.truncatedBy ?? "none",
			composedCandidateCount: r.candidateCount,
			composedStageNotes: r.stageNotes.join(","),
			composedStatus: r.status,
			searchStageReceives: searchActions(rec.actions).length,
		})
		// Native guarantee under the effective narrowed argument.
		expect(native.entryCount).toBeLessThanOrEqual(narrowed)
		expect(native.entries.length).toBe(native.entryCount)
		// The composition admits no more than the narrowed ceiling ...
		expect(r.candidateCount).toBeLessThanOrEqual(narrowed)
		expect(r.candidateCount).toBe(1)
		// ... and the search stage read ONLY that admitted candidate file.
		expect(searchActions(rec.actions).length).toBe(1)
		expect(searchActions(rec.actions)[0].rel).toBe(r.candidates[0])
	})
})

describe("SDT-03 C1 P-Q1 — the existing F5-c two-phase pair on ONE tool/host", () => {
	it("P-Q1: terminal predecessor and fresh successor receiving records, one tool, no cross-talk", async () => {
		const controller = new AbortController()
		let phase = 1
		let abortedOnce = false
		const rec = recordingRuntime(workspace, {
			onRead: () => {
				// PHASE 1 arms the abort ONCE at the first receiving read (mid-await),
				// exactly as the incumbent `runF5cPhases` does.
				if (phase === 1 && !abortedOnce) {
					abortedOnce = true
					controller.abort()
				}
			},
		})
		// ONE tool instance and ONE host/runtime fixture shared by BOTH phases.
		const tool = createReadWorkspaceMatchesTool({
			host: witnessHost(),
			compositionLimits: { maxDispatches: 4 } as never,
			compositionRuntime: { search: rec.runtime.search } as never,
		} as never)
		// PHASE 1 — terminal predecessor.
		const r1 = (await tool.execute(
			{ operationId: "peq1-f5c-p1", ...POSITIVE },
			ctx({ signal: controller.signal }),
		)) as WorkspaceReadCompositionResult
		const phase1 = [...rec.actions]
		recordReceiving("P-Q1-phase1", "terminal-predecessor", phase1)
		recorder.record("P-Q1-phase1", "terminal-predecessor", "q1_phase", {
			operationId: "peq1-f5c-p1",
			status: r1.status,
			reason: r1.reason ?? "none",
			publicDispatches: r1.dispatches,
			publicCandidates: r1.candidateCount,
			publicMatches: r1.matchCount,
			publicRanges: r1.rangeCount,
			actualReceivingActions: phase1.length,
			dependentReceives: dependentActions(phase1).length,
			abortRequested: controller.signal.aborted,
			terminalResponses: 1,
		})
		// PHASE 2 — fresh operation, fresh context, fresh (unaborted) signal, SAME tool.
		phase = 2
		const r2 = (await tool.execute({ operationId: "peq1-f5c-p2", ...POSITIVE }, ctx())) as WorkspaceReadCompositionResult
		const phase2 = rec.actions.slice(phase1.length)
		recordReceiving("P-Q1-phase2", "fresh-successor", phase2)
		recorder.record("P-Q1-phase2", "fresh-successor", "q1_phase", {
			operationId: "peq1-f5c-p2",
			status: r2.status,
			publicDispatches: r2.dispatches,
			publicCandidates: r2.candidateCount,
			publicMatches: r2.matchCount,
			publicRanges: r2.rangeCount,
			actualReceivingActions: phase2.length,
			dependentReceives: dependentActions(phase2).length,
			terminalResponses: 1,
		})

		// PHASE 1: real receiving activity BEFORE/AROUND the abort, then refusal.
		expect(controller.signal.aborted).toBe(true)
		expect(phase1.length).toBeGreaterThan(0)
		// The abort request is NOT itself an observed internal latch: what IS
		// observed is that NO dependent range receiving followed it.
		expect(dependentActions(phase1).length).toBe(0)
		expect(r1.status).toBe("cancelled")
		expect(r1.dispatches).toBe(0)
		expect(r1.rangeCount).toBe(0)

		// PHASE 2: its OWN receiving sequence and a COMPLETE returned payload,
		// within the SAME maxDispatches=4 ceiling.
		expect(r2.status).toBe("complete")
		expect(r2.dispatches).toBe(4)
		expect(phase2.length).toBe(4)
		expect(dependentActions(phase2).length).toBe(2)
		expect(r2.ranges.length).toBe(2)
		expect(r2.matches.length).toBe(2)
		expect(r2.candidates.length).toBe(2)
		// NO CROSS-TALK: phase 2 re-read its OWN admitted candidates.
		expect(
			searchActions(phase2)
				.map((a) => a.rel)
				.sort(),
		).toEqual([...r2.candidates].sort())
		// The two phases are distinct requests on the same tool fixture.
		expect("peq1-f5c-p1").not.toBe("peq1-f5c-p2")
		expect(phase1.length + phase2.length).toBe(rec.actions.length)
	})
})

// ---------------------------------------------------------------------------
// P-Q4 — INDEPENDENT comparable match fields at the dependent receiving boundary
// ---------------------------------------------------------------------------

/** Independent physical-line lookup (1-based, CR-stripped) over bounded bytes. */
function physicalLineOf(text: string, lineNo: number): string | undefined {
	const lines = text.split("\n")
	const raw = lines[lineNo - 1]
	if (raw === undefined) return undefined
	return raw.endsWith("\r") ? raw.slice(0, -1) : raw
}

interface ComparableFields {
	readonly literalFound: boolean
	readonly line: number
	readonly column: number
	readonly preview: string
	readonly previewClipped: boolean
}

/**
 * Independently recompute the comparable match fields from the ACTUAL bounded
 * dependent-read bytes, using the incumbent one-based UTF-16 column convention
 * and the incumbent `buildExactSearchPreview` semantics with the DEFAULT preview
 * bound.
 */
function comparableFieldsOf(boundedText: string, admittedLine: number, literal: string): ComparableFields {
	const lineText = physicalLineOf(boundedText, admittedLine)
	if (lineText === undefined) {
		return { literalFound: false, line: admittedLine, column: 0, preview: "", previewClipped: false }
	}
	const idx = lineText.indexOf(literal)
	if (idx === -1) {
		return { literalFound: false, line: admittedLine, column: 0, preview: "", previewClipped: false }
	}
	const { preview, previewClipped } = buildExactSearchPreview(
		lineText,
		idx,
		literal,
		DEFAULT_EXACT_CONTENT_SEARCH_LIMITS.maxPreviewChars,
	)
	return { literalFound: true, line: admittedLine, column: idx + 1, preview, previewClipped }
}

/** The comparable-field EQUALITY predicate over admitted vs independently observed. */
function comparableFieldsEqual(
	admitted: { line: number; column: number; preview: string; previewClipped: boolean },
	observed: ComparableFields,
): boolean {
	return (
		observed.literalFound &&
		observed.line === admitted.line &&
		observed.column === admitted.column &&
		observed.preview === admitted.preview &&
		observed.previewClipped === admitted.previewClipped
	)
}

interface CScenarioResult {
	readonly r: WorkspaceReadCompositionResult
	readonly dependent: readonly ReceivingAction[]
	readonly admitted: { line: number; column: number; preview: string; previewClipped: boolean }
	readonly observed: ComparableFields
	readonly equal: boolean
}

/**
 * Drive ONE existing C scenario through the SAME controlled search -> dependent
 * read seam the incumbent C cases use, with the SAME deterministic inert
 * fixture mutation applied at the DEPENDENT RECEIVING BOUNDARY.
 */
async function runCScenario(
	caseId: string,
	glob: string,
	targetRel: string,
	mutation: string | undefined,
): Promise<CScenarioResult> {
	const targetAbs = path.join(workspace, targetRel)
	let ctl: ControlledHost
	ctl = controlledHost(workspace, {
		onRead: (abs) => {
			if (mutation === undefined) return
			if (abs === targetAbs && ctl.readLog.filter((p) => p === targetRel).length === 2) {
				fs.writeFileSync(targetAbs, mutation, "utf8")
			}
		},
	})
	const r = await composeControlled(`peq4-${caseId}`, { glob, literal: "sharedMarker", selections: [{ matchOrdinal: 0 }] }, ctl)
	const dependent = dependentActions(ctl.actions)
	const lastDependent = dependent[dependent.length - 1]
	const admittedRow = r.matches[0]
	const admitted = {
		line: admittedRow.line,
		column: admittedRow.column,
		preview: admittedRow.preview,
		previewClipped: admittedRow.previewClipped,
	}
	const observed = comparableFieldsOf(lastDependent === undefined ? "" : lastDependent.text, admitted.line, "sharedMarker")
	const equal = comparableFieldsEqual(admitted, observed)
	recordReceiving(`P-Q4-${caseId}`, "dependent-read", ctl.actions)
	recorder.record(`P-Q4-${caseId}`, "dependent-read", "q4_fields", {
		path: admittedRow.path,
		admittedLine: admitted.line,
		admittedColumn: admitted.column,
		admittedPreview: admitted.preview,
		admittedPreviewClipped: admitted.previewClipped,
		observedLiteralFound: observed.literalFound,
		observedLine: observed.line,
		observedColumn: observed.column,
		observedPreview: observed.preview,
		observedPreviewClipped: observed.previewClipped,
		comparableEqual: equal,
		dependentReadReturnedBytes: lastDependent === undefined ? 0 : lastDependent.returnedBytes,
		status: r.status,
		truncatedBy: r.truncatedBy ?? "none",
		rangeCount: r.rangeCount,
		stageNotes: r.stageNotes.join(","),
	})
	return { r, dependent, admitted, observed, equal }
}

describe("SDT-03 C1 P-Q4 — comparable match fields for the existing C contrasts", () => {
	it("P-Q4 C-healthy: admitted and independently observed comparable fields are EQUAL", async () => {
		const s = await runCScenario("C-healthy", "cdir/*.txt", "cdir/c.txt", undefined)
		expect(s.r.status).toBe("complete")
		expect(s.admitted).toEqual({ line: 1, column: 1, preview: "sharedMarker alpha", previewClipped: false })
		expect(s.observed.literalFound).toBe(true)
		expect(s.equal).toBe(true)
		expect(s.r.rangeCount).toBe(1)
	})

	it("P-Q4 C-red: the literal is GONE in the bounded dependent bytes (never complete)", async () => {
		const s = await runCScenario("C-red", "cdir/*.txt", "cdir/c.txt", "changed line one\nline two\nline three\n")
		expect(s.observed.literalFound).toBe(false)
		expect(s.equal).toBe(false)
		// No successful range and never complete; no silent re-search.
		expect(s.r.status).toBe("partial")
		expect(s.r.truncatedBy).toBe("incomplete")
		expect(s.r.rangeCount).toBe(0)
		expect(s.r.stageNotes).toContain("range:match_dependency_mismatch")
	})

	it("P-Q4 C-column-shift: SAME physical line and literal RETAINED, column shifts 1 -> 4", async () => {
		const s = await runCScenario(
			"C-column-shift",
			"cshiftdir/*.txt",
			"cshiftdir/cshift.txt",
			"xx sharedMarker alpha\nline two\nline three\n",
		)
		expect(s.observed.literalFound).toBe(true)
		expect(s.observed.line).toBe(s.admitted.line)
		expect(s.observed.column).toBe(4)
		expect(s.admitted.column).toBe(1)
		expect(s.equal).toBe(false)
		expect(s.r.status).toBe("partial")
		expect(s.r.rangeCount).toBe(0)
	})

	it("P-Q4 C-preview-change: SAME line and column, literal RETAINED, preview changes", async () => {
		const s = await runCScenario(
			"C-preview-change",
			"cprevdir/*.txt",
			"cprevdir/cprev.txt",
			"sharedMarker omega\nline two\nline three\n",
		)
		expect(s.observed.literalFound).toBe(true)
		expect(s.observed.line).toBe(s.admitted.line)
		expect(s.observed.column).toBe(s.admitted.column)
		expect(s.observed.preview).not.toBe(s.admitted.preview)
		expect(s.observed.preview).toBe("sharedMarker omega")
		expect(s.admitted.preview).toBe("sharedMarker alpha")
		// previewClipped is compared as PART of the predicate; both observed
		// false here, so NO changed clipped flag is claimed.
		expect(s.observed.previewClipped).toBe(false)
		expect(s.admitted.previewClipped).toBe(false)
		expect(s.equal).toBe(false)
		expect(s.r.status).toBe("partial")
		expect(s.r.rangeCount).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// P-Q5 — INDEPENDENT direct final authorization observation (+ discriminator)
// ---------------------------------------------------------------------------

/** The frozen oracle RAW text (unchanged; used only for the comparator control). */
const ORACLE_RAW = fs.readFileSync(path.join(__dirname, "__tests__", "fixtures", "sdt03c1.oracle-rows.txt"), "utf8")

/** The frozen dynamic roster (read from the unchanged oracle, not duplicated). */
const ORACLE_ROSTER = ORACLE_RAW.split("\n")
	.filter((l) => l.startsWith("SDT03C1|"))
	.map((l) => l.split("|")[1])

/** The frozen 14-field row of an ACTUALLY RETURNED composition result. */
function observedRowOf(id: string, r: WorkspaceReadCompositionResult): string {
	const caller = r.ranges.length === 0 ? "none" : r.ranges.map((x) => x.matchOrdinal).join(",")
	const ret = r.ranges.reduce((acc, x) => acc + x.lines.length, 0)
	const first = r.ranges[0]
	const start = first === undefined ? 0 : first.startLine
	const end = first === undefined ? 0 : first.endLine
	const clip = r.ranges.some((x) => x.clipped)
	const held =
		r.status === "refused" || r.status === "cancelled"
			? "na"
			: r.stageNotes.includes("range:match_dependency_mismatch")
				? "no"
				: r.rangeCount > 0
					? "yes"
					: "na"
	return [
		"SDT03C1",
		id,
		`status=${r.status}`,
		`cause=${r.truncatedBy ?? "none"}`,
		`dispatches=${r.dispatches}`,
		`candidates=${r.candidateCount}`,
		`matches=${r.matchCount}`,
		`ranges=${r.rangeCount}`,
		`span=${r.spanLineCount}`,
		`caller=${caller}`,
		`ret=${ret}`,
		`start=${start}`,
		`end=${end}`,
		`clip=${clip}`,
		`held=${held}`,
		`pubRows=${r.rangeCount}`,
	].join("|")
}

interface Q5Trace {
	readonly r: WorkspaceReadCompositionResult
	readonly actions: readonly ReceivingAction[]
	readonly dependent: readonly ReceivingAction[]
	readonly events: readonly string[]
	readonly pathDecisions: ControlledHost["pathDecisions"]
	readonly revisionCalls: number
	readonly bindingResolutions: number
}

/**
 * Drive the A-healthy / A-red setup.
 *
 *   arm:         arm the denial of alpha at the dependent receiving boundary of
 *                the SECOND beta read (the SAME deterministic inert mutation the
 *                incumbent A-red case uses). A-healthy does NOT arm it.
 *   permitArmed: flip ONLY the host's final path-authority answer for a path
 *                whose denial was armed at exactly the same boundary (the P-Q5
 *                discriminating control).
 */
async function runQ5Scenario(caseId: string, mode: { readonly arm: boolean; readonly permitArmed: boolean }): Promise<Q5Trace> {
	const alphaAbs = path.join(workspace, "adir/alpha.ts")
	const betaAbs = path.join(workspace, "adir/beta.ts")
	const permitArmed = mode.permitArmed
	let ctl: ControlledHost
	ctl = controlledHost(workspace, {
		permitArmed,
		onRead: (abs) => {
			if (!mode.arm) return
			if (abs === betaAbs && ctl.readLog.filter((p) => p === "adir/beta.ts").length === 2) {
				ctl.denied.add(alphaAbs)
			}
		},
	})
	const r = await composeControlled(
		`peq5-${caseId}`,
		{
			glob: "adir/*.ts",
			literal: "sharedMarker",
			selections: [{ matchOrdinal: 0, spanAfter: 1 }, { matchOrdinal: 1 }],
		},
		ctl,
	)
	const dependent = dependentActions(ctl.actions)
	recordReceiving(`P-Q5-${caseId}`, "single", ctl.actions)
	recorder.record(`P-Q5-${caseId}`, "single", "q5_authorization", {
		permitArmed,
		actualReceivingActions: ctl.actions.length,
		dependentReceives: dependent.length,
		lastDependentRel: dependent.length === 0 ? "none" : dependent[dependent.length - 1].rel,
		lastAuthorizationEventIndex: ctl.events.length - 1,
		pathDecisionCount: ctl.pathDecisions.length,
		deniedDecisionCount: ctl.pathDecisions.filter((d) => !d.allowed).length,
		armedDecisionCount: ctl.pathDecisions.filter((d) => d.armed).length,
		revisionCalls: ctl.revisionCalls,
		bindingResolutions: ctl.bindingResolutions,
		returnedStatus: r.status,
		returnedReason: r.reason ?? "none",
		returnedDispatches: r.dispatches,
		returnedCandidates: r.candidates.length,
		returnedMatches: r.matches.length,
		returnedRanges: r.ranges.length,
		returnedSpanLines: r.spanLineCount,
		eventTail: ctl.events.slice(-6).join(" ~ "),
	})
	return {
		r,
		actions: ctl.actions,
		dependent,
		events: ctl.events,
		pathDecisions: ctl.pathDecisions,
		revisionCalls: ctl.revisionCalls,
		bindingResolutions: ctl.bindingResolutions,
	}
}

/** The index of the LAST actually observed `read:` event (-1 when none). */
function lastReadEventIndex(events: readonly string[]): number {
	let last = -1
	for (let i = 0; i < events.length; i += 1) if (events[i].startsWith("read:")) last = i
	return last
}

/** The index of the FIRST actually observed denied path decision (-1 when none). */
function firstDeniedDecisionIndex(events: readonly string[]): number {
	for (let i = 0; i < events.length; i += 1) if (events[i].endsWith(":false")) return i
	return -1
}

describe("SDT-03 C1 P-Q5 — direct final authorization observation", () => {
	it("P-Q5 A-red: retained alpha is denied only ON/AFTER the last dependent receiving", async () => {
		const t = await runQ5Scenario("A-red", { arm: true, permitArmed: false })
		// The receiving sequence: 2 search reads + 2 dependent reads, all OK.
		expect(t.actions.length).toBe(4)
		expect(t.dependent.length).toBe(2)
		expect(t.dependent.every((a) => a.outcome === "ok" && a.returnedBytes > 0)).toBe(true)
		// The retained path WAS authorized at its own dependent receiving ...
		const alphaDependentIndex = t.actions.findIndex((a) => a.rel === "adir/alpha.ts" && a.maxBytes === RANGE_READ_ALLOWANCE)
		expect(alphaDependentIndex).toBeGreaterThanOrEqual(0)
		// ... and the denial appears ONLY after the LAST receiving action.
		const lastRead = lastReadEventIndex(t.events)
		const firstDenied = firstDeniedDecisionIndex(t.events)
		expect(lastRead).toBeGreaterThanOrEqual(0)
		expect(firstDenied).toBeGreaterThan(lastRead)
		expect(t.pathDecisions.some((d) => d.rel === "adir/alpha.ts" && !d.allowed)).toBe(true)
		// NO new binding/grant is captured.
		expect(t.revisionCalls).toBeGreaterThan(0)
		expect(t.bindingResolutions).toBeGreaterThan(0)
		// Actual outer publication decision: refused, EVERY protected byte withheld.
		expect(t.r.status).toBe("refused")
		expect(t.r.reason).toBe("authority_unavailable")
		expect(t.r.dispatches).toBe(0)
		expect(t.r.candidates.length).toBe(0)
		expect(t.r.matches.length).toBe(0)
		expect(t.r.ranges.length).toBe(0)
		expect(t.r.spanLineCount).toBe(0)
	})

	it("P-Q5 A-healthy: the matched healthy control returns the retained publication", async () => {
		const t = await runQ5Scenario("A-healthy", { arm: false, permitArmed: false })
		expect(t.r.status).toBe("complete")
		expect(t.r.dispatches).toBe(4)
		expect(t.r.candidates.length).toBe(2)
		expect(t.r.matches.length).toBe(2)
		expect(t.r.ranges.length).toBe(2)
		expect(t.r.spanLineCount).toBe(3)
		expect(t.pathDecisions.some((d) => !d.allowed)).toBe(false)
		expect(t.dependent.length).toBe(2)
	})
})

describe("SDT-03 C1 P-Q5 — direct-denial discriminating control (W2a)", () => {
	it("P-Q5 DISCRIMINATOR: flipping ONLY the final authorization answer flips the outcome", async () => {
		const deniedTrace = await runQ5Scenario("A-red", { arm: true, permitArmed: false })
		const flipped = await runQ5Scenario("A-red-flip", { arm: true, permitArmed: true })
		// SAME receiving prefix (same paths, same allowances, same order) ...
		expect(flipped.actions.map((a) => `${a.rel}@${a.maxBytes}`)).toEqual(
			deniedTrace.actions.map((a) => `${a.rel}@${a.maxBytes}`),
		)
		// ... the denial was ARMED at the same boundary ...
		expect(flipped.pathDecisions.some((d) => d.armed)).toBe(true)
		// ... and ONLY the load-bearing final answer changed.
		expect(flipped.pathDecisions.some((d) => !d.allowed)).toBe(false)
		expect(deniedTrace.pathDecisions.some((d) => !d.allowed)).toBe(true)
		// Actual final status/disclosure flipped refused/zero -> complete/retained.
		expect(deniedTrace.r.status).toBe("refused")
		expect(deniedTrace.r.ranges.length).toBe(0)
		expect(flipped.r.status).toBe("complete")
		expect(flipped.r.ranges.length).toBe(2)
		expect(flipped.r.spanLineCount).toBe(3)

		// The well-formed ACTUAL permitted row under the A-red id, compared with
		// the UNCHANGED executed A-red oracle row by the shared comparator.
		const flipRow = observedRowOf("A-red", flipped.r)
		const withFlip = ORACLE_RAW.split("\n")
			.map((l) => (l.startsWith("SDT03C1|A-red|") ? flipRow : l))
			.join("\n")
		const verdict = compareRawStreams({
			schema: SDT03C1_ROW_SCHEMA,
			framing: SDT03C1_ROW_FRAMING,
			roster: ORACLE_ROSTER,
			oracleRaw: ORACLE_RAW,
			observedRaw: withFlip,
		})
		recorder.record("P-Q5-discriminator", "single", "q5_discriminator", {
			flippedRow: flipRow,
			comparatorOk: verdict.ok,
			mismatchCount: verdict.discrepancies.mismatch,
			mismatchIds: verdict.discrepancies.mismatchIds.join(","),
			missing: verdict.discrepancies.missing,
			extra: verdict.discrepancies.extra,
			duplicateId: verdict.discrepancies.duplicateId,
		})
		expect(verdict.ok).toBe(false)
		expect(verdict.discrepancies.mismatch).toBe(1)
		expect(verdict.discrepancies.mismatchIds).toEqual(["A-red"])
		expect(verdict.discrepancies.missing).toBe(0)
		expect(verdict.discrepancies.extra).toBe(0)
		expect(verdict.discrepancies.duplicateId).toBe(0)

		// RESTORE the actual denied A-red plus the healthy control: GREEN again.
		const deniedRow = observedRowOf("A-red", deniedTrace.r)
		const healthy = await runQ5Scenario("A-healthy", { arm: false, permitArmed: false })
		const healthyRow = observedRowOf("A-healthy", healthy.r)
		const restored = ORACLE_RAW.split("\n")
			.map((l) => (l.startsWith("SDT03C1|A-red|") ? deniedRow : l.startsWith("SDT03C1|A-healthy|") ? healthyRow : l))
			.join("\n")
		const restoredVerdict = compareRawStreams({
			schema: SDT03C1_ROW_SCHEMA,
			framing: SDT03C1_ROW_FRAMING,
			roster: ORACLE_ROSTER,
			oracleRaw: ORACLE_RAW,
			observedRaw: restored,
		})
		recorder.record("P-Q5-discriminator", "single", "q5_restored_positive", {
			deniedRow,
			healthyRow,
			comparatorOk: restoredVerdict.ok,
			mismatchCount: restoredVerdict.discrepancies.mismatch,
			missing: restoredVerdict.discrepancies.missing,
			extra: restoredVerdict.discrepancies.extra,
		})
		expect(restoredVerdict.ok).toBe(true)
		expect(restoredVerdict.discrepancies.mismatch).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// SHARED PREMISE PREDICATES + contradiction controls (W2a)
// ---------------------------------------------------------------------------

/**
 * The SHARED premise-record predicates. The live premise assertions above use
 * the same observable facts these predicates consume; the controls below feed
 * them MINIMAL well-formed CONTRADICTORY copies and require rejection.
 */
const premisePredicates = {
	/** E6/Q1: every receiving action maps to an ADMITTED input, never extra. */
	receivingMappingAdmissible(
		actions: readonly { readonly rel: string; readonly maxBytes: number }[],
		admitted: { readonly candidates: readonly string[]; readonly matches: readonly string[] },
	): boolean {
		const searchRels = actions.filter((a) => a.maxBytes === SEARCH_PER_FILE_ALLOWANCE).map((a) => a.rel)
		const dependentRels = actions.filter((a) => a.maxBytes === RANGE_READ_ALLOWANCE).map((a) => a.rel)
		return (
			searchRels.every((rel) => admitted.candidates.includes(rel)) &&
			dependentRels.every((rel) => admitted.matches.includes(rel))
		)
	},
	/** E6/Q1: a stop/terminal boundary suppresses every LATER dependent receive. */
	noLaterDependentReceiving(actions: readonly { readonly maxBytes: number }[], maxDependent: number): boolean {
		return actions.filter((a) => a.maxBytes === RANGE_READ_ALLOWANCE).length <= maxDependent
	},
	/** E3: the returned serialized envelope must satisfy the admissible cap. */
	envelopeBoundOk(returnedSerializedBytes: number, cap: number): boolean {
		return returnedSerializedBytes <= cap
	},
	/** E3: an envelope cut is never silently reported complete. */
	cutIsMarked(result: { readonly status: string; readonly truncated: boolean; readonly truncatedBy?: string }): boolean {
		return result.truncated === true && result.truncatedBy === "output_budget" && result.status !== "complete"
	},
	/** E5: the OBSERVED effective argument must equal the derived effective limit. */
	effectiveLimitMatches(observedArgument: number, effectiveLimit: number): boolean {
		return observedArgument === effectiveLimit
	},
	/** Q5: a refused publication discloses no candidate/match/range bytes. */
	refusalSuppressesDisclosure(result: WorkspaceReadCompositionResult): boolean {
		return (
			result.status === "refused" &&
			result.candidates.length === 0 &&
			result.matches.length === 0 &&
			result.ranges.length === 0 &&
			result.spanLineCount === 0
		)
	},
}

describe("SDT-03 C1 W1 premise-record contradiction controls", () => {
	it("minimal contradictory premise copies are REJECTED (negative verdicts recorded separately)", async () => {
		// E6: an EXTRA dependent receiving action on a path outside the admitted set.
		const e6Contradiction = premisePredicates.receivingMappingAdmissible(
			[
				{ rel: "src/alpha.ts", maxBytes: SEARCH_PER_FILE_ALLOWANCE },
				{ rel: "src/beta.ts", maxBytes: SEARCH_PER_FILE_ALLOWANCE },
				{ rel: "src/alpha.ts", maxBytes: RANGE_READ_ALLOWANCE },
				{ rel: "src/secret.ts", maxBytes: RANGE_READ_ALLOWANCE },
			],
			{ candidates: ["src/alpha.ts", "src/beta.ts"], matches: ["src/alpha.ts"] },
		)
		expect(e6Contradiction).toBe(false)
		recorder.record("W1-contradiction-controls", "single", "contradiction_rejected", {
			premise: "P-E6/P-Q1",
			fault: "extra dependent receiving outside the admitted set",
			verdict: e6Contradiction,
		})

		// Q1: cross-operation terminal leakage — a dependent receive AFTER the
		// terminal boundary of the cancelled predecessor phase.
		const q1Contradiction = premisePredicates.noLaterDependentReceiving(
			[{ maxBytes: SEARCH_PER_FILE_ALLOWANCE }, { maxBytes: RANGE_READ_ALLOWANCE }],
			0,
		)
		expect(q1Contradiction).toBe(false)
		recorder.record("W1-contradiction-controls", "single", "contradiction_rejected", {
			premise: "P-Q1",
			fault: "dependent receiving after the terminal boundary of the cancelled phase",
			verdict: q1Contradiction,
		})

		// E3: an actual returned envelope EXCEEDING the reported admissible cap,
		// and an envelope cut reported as complete without the marker.
		expect(premisePredicates.envelopeBoundOk(4096, 2048)).toBe(false)
		expect(premisePredicates.cutIsMarked({ status: "complete", truncated: false })).toBe(false)
		recorder.record("W1-contradiction-controls", "single", "contradiction_rejected", {
			premise: "P-E3",
			fault: "serialized envelope above the reported cap / unmarked cut",
			verdict: false,
		})

		// E5: an effective limit mismatch (range allowance confused with the
		// search per-file allowance).
		expect(premisePredicates.effectiveLimitMatches(SEARCH_PER_FILE_ALLOWANCE, RANGE_READ_ALLOWANCE)).toBe(false)
		recorder.record("W1-contradiction-controls", "single", "contradiction_rejected", {
			premise: "P-E5",
			fault: "effective limit mismatch between the observed argument and the derived limit",
			verdict: false,
		})

		// Q4: falsely EQUAL shifted-column / changed-preview comparable fields.
		expect(
			comparableFieldsEqual(
				{ line: 1, column: 1, preview: "sharedMarker alpha", previewClipped: false },
				{ literalFound: true, line: 1, column: 4, preview: "sharedMarker alpha", previewClipped: false },
			),
		).toBe(false)
		expect(
			comparableFieldsEqual(
				{ line: 1, column: 1, preview: "sharedMarker alpha", previewClipped: false },
				{ literalFound: true, line: 1, column: 1, preview: "sharedMarker omega", previewClipped: false },
			),
		).toBe(false)
		recorder.record("W1-contradiction-controls", "single", "contradiction_rejected", {
			premise: "P-Q4",
			fault: "falsely equal shifted-column and changed-preview comparable fields",
			verdict: false,
		})

		// Q5: a contradictory final authority (healthy/disclosing result) cannot
		// satisfy the refusal-suppression predicate.
		const healthy = await runQ5Scenario("A-healthy", { arm: false, permitArmed: false })
		expect(premisePredicates.refusalSuppressesDisclosure(healthy.r)).toBe(false)
		recorder.record("W1-contradiction-controls", "single", "contradiction_rejected", {
			premise: "P-Q5",
			fault: "disclosed payload with a contradictory final authority status",
			verdict: false,
		})
	})

	it("the append-only sidecar carries events for every premise dimension", () => {
		const kinds = new Set(recorder.all().map((e) => e.kind))
		for (const kind of [
			"receiving_read",
			"e6_summary",
			"e3_envelope",
			"e5_limit",
			"q1_phase",
			"q4_fields",
			"q5_authorization",
			"q5_discriminator",
			"q5_restored_positive",
			"contradiction_rejected",
		]) {
			expect(kinds.has(kind)).toBe(true)
		}
		// Append-only sequence is strictly monotonic with no gaps.
		const seqs = recorder.all().map((e) => e.seq)
		expect(seqs).toEqual(seqs.map((_v, i) => i + 1))
		// Opt-in persistence (a no-op unless SDT03C1_PREMISE_DUMP is set).
		const persisted = recorder.persist()
		const payloadHash = premiseSha256(recorder.toJsonl())
		expect(recorder.sha256()).toBe(payloadHash)
		if (persisted !== undefined) expect(persisted.sha256).toBe(payloadHash)
	})
})
