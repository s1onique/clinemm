/**
 * ACT-CLINEMM-SDT-05-C2-NATIVE-READ-ADMISSION-AND-FINAL-PUBLICATION-BOUNDARY-CLOSURE-01
 *
 * W2 — PRODUCTION ↔ VERIFIED-SUCCESSOR-MODEL CORRESPONDENCE GATE.
 *
 * Oracle rows are READ FROM THE EXECUTED FILE
 * (`__tests__/fixtures/sdt05c2.oracle-rows.txt`) emitted by
 *   dafny run --target:py tools/formal-verification/verification/sdt05c2.correspondence-harness.dfy
 * Observed rows are produced INDEPENDENTLY by driving the REAL seams:
 *   FA — the ACTUAL default `readFileBounded` over a real temp file with
 *        tightly scoped `fs.promises` interception restored in `finally`;
 *   FB — the REAL registered tool
 *        (`createSearchWorkspaceTextTool` -> `runSearchWorkspaceTextToolRequest`
 *        -> kernel -> single finalizer) with the deterministic microtask barrier.
 *
 * No extension host, no editor, no provider, no GUI.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	armKernelEgressRevocation,
	c2OracleRow,
	interceptDefaultReader,
	loadC2OracleRows,
	makeHost,
	makeHostControl,
	type NativeHooks,
	observedFaRow,
	observedFbRow,
	runC2Tool,
} from "./sdt05c2.correspondence-harness"

const VECTOR_IDS = [
	"fa-valid-control",
	"fa-a1-loss-after-lstat",
	"fa-a2-loss-after-descriptor-stat",
	"fa-a3-cancel-after-descriptor-stat",
	"fa-a4-short-chunk-then-loss",
	"fb-valid-control",
	"fb-revoked-post-kernel",
	"fb-changed-binding",
	"fb-path-denied-same-epoch",
	"fb-partial-candidate-revoked",
] as const
type VectorId = (typeof VECTOR_IDS)[number]

let workspace: string
beforeEach(() => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sdt05c2-corr-")))
})
afterEach(() => {
	fs.rmSync(workspace, { recursive: true, force: true })
})

// --- FA vectors: actual default reader + controlled authority/cancellation ---
async function runFa(id: VectorId): Promise<string> {
	fs.writeFileSync(path.join(workspace, "a.txt"), "target\n")
	const control = makeHostControl(workspace)
	const controller = new AbortController()
	const hooks: NativeHooks = {}
	if (id === "fa-a1-loss-after-lstat") {
		hooks.onLstatResolved = (abs, o) => {
			if (abs.endsWith("a.txt")) {
				control.live = false
				o.revoked = true
			}
		}
	} else if (id === "fa-a2-loss-after-descriptor-stat") {
		hooks.onDescriptorStatResolved = (abs, ordinal, o) => {
			if (ordinal === 1 && abs.endsWith("a.txt")) {
				control.live = false
				o.revoked = true
			}
		}
	} else if (id === "fa-a3-cancel-after-descriptor-stat") {
		hooks.onDescriptorStatResolved = (abs, ordinal, o) => {
			if (ordinal === 1 && abs.endsWith("a.txt")) {
				controller.abort()
				o.revoked = true
			}
		}
	} else if (id === "fa-a4-short-chunk-then-loss") {
		hooks.shortFirstRead = 3
		hooks.onReadResolved = (_abs, ordinal, o) => {
			if (ordinal === 1) {
				control.live = false
				o.revoked = true
			}
		}
	}
	const { obs, restore } = interceptDefaultReader(hooks)
	try {
		const r = await runC2Tool({
			input: { literal: "target" },
			host: makeHost(control),
			...(id === "fa-a3-cancel-after-descriptor-stat" ? { signal: controller.signal } : {}),
		})
		return observedFaRow(id, obs, r)
	} finally {
		restore()
	}
}

// --- FB vectors: actual registered tool + deterministic egress barrier ------
async function runFb(id: VectorId): Promise<string> {
	if (id === "fb-valid-control") {
		fs.writeFileSync(path.join(workspace, "a.txt"), "target\n")
		const control = makeHostControl(workspace)
		const r = await runC2Tool({ input: { literal: "target" }, host: makeHost(control) })
		return observedFbRow(id, r)
	}
	if (id === "fb-revoked-post-kernel") {
		fs.writeFileSync(path.join(workspace, "a.txt"), "target\n")
		const control = makeHostControl(workspace)
		const arm = armKernelEgressRevocation(control, "a.txt", () => {
			control.live = false
		})
		const r = await runC2Tool({ input: { literal: "target" }, host: makeHost(control) })
		expect(arm.scheduled()).toBe(true)
		return observedFbRow(id, r)
	}
	if (id === "fb-changed-binding") {
		fs.writeFileSync(path.join(workspace, "a.txt"), "target\n")
		const control = makeHostControl(workspace)
		const arm = armKernelEgressRevocation(control, "a.txt", () => {
			control.ownerId = "changed-owner"
		})
		const r = await runC2Tool({ input: { literal: "target" }, host: makeHost(control) })
		expect(arm.scheduled()).toBe(true)
		return observedFbRow(id, r)
	}
	if (id === "fb-path-denied-same-epoch") {
		fs.writeFileSync(path.join(workspace, "a.txt"), "target\n")
		let deny = false
		const control = makeHostControl(workspace, {
			pathAuthority: (abs) => !(deny && abs.endsWith("a.txt")),
		})
		const arm = armKernelEgressRevocation(control, "a.txt", () => {
			deny = true
		})
		const r = await runC2Tool({ input: { literal: "target" }, host: makeHost(control) })
		expect(arm.scheduled()).toBe(true)
		return observedFbRow(id, r)
	}
	// fb-partial-candidate-revoked: an internally truncated candidate (match
	// limit reached) whose publication is then revoked at the egress barrier.
	fs.writeFileSync(path.join(workspace, "a.txt"), "target\ntarget\n")
	const control = makeHostControl(workspace)
	const arm = armKernelEgressRevocation(control, "a.txt", () => {
		control.live = false
	})
	const r = await runC2Tool({ input: { literal: "target", limit: 1 }, host: makeHost(control) })
	expect(arm.scheduled()).toBe(true)
	return observedFbRow(id, r)
}

async function runVector(id: VectorId): Promise<string> {
	return id.startsWith("fa-") ? runFa(id) : runFb(id)
}

describe("SDT-05 C2 production ↔ verified-successor-model correspondence", () => {
	const oracle = loadC2OracleRows()
	let observed: Map<string, string> | undefined

	const observedRows = async (): Promise<Map<string, string>> => {
		if (observed !== undefined) return observed
		const rows = new Map<string, string>()
		for (const id of VECTOR_IDS) rows.set(id, await runVector(id))
		observed = rows
		return rows
	}

	it("executed oracle file has 10 rows, one per frozen vector id", () => {
		expect(oracle.size).toBe(10)
		expect(VECTOR_IDS.length).toBe(10)
		for (const id of VECTOR_IDS) expect(oracle.has(id)).toBe(true)
	})

	for (const id of VECTOR_IDS) {
		it(`production row equals the verified model row: ${id}`, async () => {
			const rows = await observedRows()
			expect(rows.get(id)).toBe(oracle.get(id))
			expect(rows.get(id)).toBe(c2OracleRow(id))
		})
	}

	it("denominator: missing / duplicate / extra / mismatch are all zero", async () => {
		const rows = await observedRows()
		const names = [...VECTOR_IDS] as string[]
		const unique = new Set(names)
		const duplicates = names.length - unique.size
		const missing = [...unique].filter((n) => !rows.has(n) || !oracle.has(n)).length
		const extra = [...oracle.keys()].filter((n) => !unique.has(n)).length
		let mismatches = 0
		for (const n of unique) if (rows.get(n) !== oracle.get(n)) mismatches += 1
		expect(duplicates).toBe(0)
		expect(missing).toBe(0)
		expect(extra).toBe(0)
		expect(mismatches).toBe(0)
		expect(unique.size).toBe(10)
	})

	it("covers both C2 theorem families and every stop/status discriminator", () => {
		const rows = [...oracle.values()]
		const families = new Set(rows.map((r) => r.split("|")[0]))
		expect(families).toEqual(new Set(["SDT05C2_FA", "SDT05C2_FB"]))
		const stopLabels = new Set(rows.filter((r) => r.startsWith("SDT05C2_FA")).map((r) => /stop=([a-z]+)/.exec(r)?.[1]))
		expect(stopLabels).toEqual(new Set(["none", "authority", "cancel"]))
		const statuses = new Set(rows.filter((r) => r.startsWith("SDT05C2_FB")).map((r) => /status=([a-z_]+)/.exec(r)?.[1]))
		expect(statuses).toEqual(new Set(["complete", "refused"]))
	})

	// Comparator self-tests: the comparator DETECTS missing/duplicate/extra/
	// mismatch rather than silently passing.
	it("comparator self-test: detects a MISMATCH row", async () => {
		const rows = await observedRows()
		const target = "fa-a2-loss-after-descriptor-stat"
		const mutated = new Map(rows)
		mutated.set(target, `${rows.get(target)}|tampered`)
		let mismatches = 0
		for (const n of VECTOR_IDS) if (mutated.get(n) !== oracle.get(n)) mismatches += 1
		expect(mismatches).toBe(1)
	})

	it("comparator self-test: detects a MISSING row", () => {
		const names = [...VECTOR_IDS] as string[]
		const mutated = new Map(oracle)
		mutated.delete("fb-valid-control")
		const missing = names.filter((n) => !mutated.has(n)).length
		expect(missing).toBe(1)
	})

	it("comparator self-test: detects an EXTRA oracle row", () => {
		const names = new Set<string>([...VECTOR_IDS])
		const oraclePlus = new Map(oracle)
		oraclePlus.set("phantom-row", "SDT05C2_FA|phantom-row|stop=none|opens=0|reads=0|returned=0|charged=0|closed=0")
		const extra = [...oraclePlus.keys()].filter((n) => !names.has(n)).length
		expect(extra).toBe(1)
	})

	it("comparator self-test: detects a DUPLICATE vector name", () => {
		const names = [...VECTOR_IDS, "fa-a4-short-chunk-then-loss"]
		const duplicates = names.length - new Set(names).size
		expect(duplicates).toBe(1)
	})
})
