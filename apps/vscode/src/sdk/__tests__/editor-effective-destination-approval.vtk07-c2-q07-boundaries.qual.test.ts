/**
 * ACT-CLINEMM-VTK-07-C2-EXECUTABLE-COMPOSITION-QUALIFICATION-01 — Q07
 * REACHABLE BOUNDARY FIXTURES for the composition seam.
 *
 * These are REACHABLE request-level boundaries of the REAL production route
 * (`extractEditTargets` -> `classifyEditTarget` -> `aggregateClassifications` ->
 * `evaluateEditAutoApproval`), not TypeScript type assertions and not direct
 * JavaScript misuse. Every fixture asserts FAIL-CLOSED behaviour
 * (`unavailable` aggregate + the exact fail-closed ASK reason) or ENFORCED
 * EXCLUSION (the population admitted is empty).
 *
 * OUT OF ADMITTED DOMAIN (not exercised here, deliberately): direct JavaScript
 * misuse such as passing a classification outside the closed union, a
 * non-array to `aggregateClassifications`, or a classifier returning a bogus
 * value. Those are NOT reachable through the production request entry — the
 * classification union is produced only by `classifyEditTarget` (3 literals)
 * and the population only by `extractEditTargets` (a string array). No runtime
 * validation requirement is claimed for them.
 */
import { lstatSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { extractEditTargets } from "../editor-auto-approval-policy"
import { evaluateEditAutoApprovalForRequest } from "../editor-path-authority"

const ASK_UNAVAILABLE = "editor: target classification unavailable (fail closed)"
const SETTINGS = { editFiles: true, editFilesExternally: true }

let workspaceRoot: string
let danglingLink: string
let missingRoot: string

beforeAll(() => {
	workspaceRoot = realpathSync(mkdtempSync(join(tmpdir(), "vtk07-c2-q07-ws-")))
	danglingLink = join(workspaceRoot, "q07-dangling.txt")
	symlinkSync(join(workspaceRoot, "q07-missing-target.txt"), danglingLink)
	missingRoot = join(tmpdir(), "vtk07-c2-q07-missing-root-zzz")
	expect(lstatSync(danglingLink).isSymbolicLink()).toBe(true)
	expect(() => realpathSync(danglingLink)).toThrow()
})

afterAll(() => {
	try {
		rmSync(workspaceRoot, { recursive: true, force: true })
	} catch {
		// best effort
	}
})

/** Assert the request-level entry FAILS CLOSED for this malformed/empty request. */
async function expectFailClosed(toolName: string, input: unknown): Promise<void> {
	const ev = await evaluateEditAutoApprovalForRequest(toolName, input, workspaceRoot, SETTINGS)
	expect(ev.decision).toEqual({ kind: "ask", reason: ASK_UNAVAILABLE })
	expect(ev.classification).toBe("unavailable")
}

describe("ACT-CLINEMM-VTK-07-C2 Q07 — reachable malformed/missing/unknown/sparse/exception/empty boundaries", () => {
	it("EMPTY population: editor with no/blank/invalid `path` fails closed", async () => {
		for (const input of [{}, { path: "" }, { path: null }, { path: 42 }, { path: ["a.txt"] }, { path: { a: 1 } }]) {
			expect(extractEditTargets("editor", input)).toEqual([])
			await expectFailClosed("editor", input)
		}
	})

	it("MALFORMED request shape: non-object / primitive inputs are rejected (empty population)", async () => {
		for (const input of [null, undefined, 42, true, "not-an-object"] as unknown[]) {
			expect(extractEditTargets("editor", input)).toEqual([])
			await expectFailClosed("editor", input)
		}
	})

	it("EMPTY / MALFORMED apply_patch text: no admitted targets => fail closed", async () => {
		const inputs: unknown[] = [
			null,
			"",
			"*** Begin Patch\n*** End Patch",
			"*** Begin Patch\n*** Update File: \n*** End Patch",
			"*** Begin Patch\n*** Update File: \n*** Move to: \n*** End Patch",
			"*** Begin Patch\n*** Add File: \n*** End Patch",
			"*** Begin Patch\n*** Delete File: \n*** End Patch",
			{ input: 42 },
		]
		for (const input of inputs) {
			expect(extractEditTargets("apply_patch", input)).toEqual([])
			await expectFailClosed("apply_patch", input)
		}
	})

	it("UNKNOWN tool name / legacy edit-tool names are excluded from the admitted surface", async () => {
		for (const tool of ["read_file", "", "EDITOR", "Apply_Patch", "replace_in_file", "write_to_file", "delete_file"]) {
			expect(extractEditTargets(tool, { path: "x.txt" })).toEqual([])
			await expectFailClosed(tool, { path: "x.txt" })
		}
	})

	it("EXCEPTION boundary: uncanonicalizable workspace root => classifier unavailable => fail closed", async () => {
		const ev = await evaluateEditAutoApprovalForRequest("editor", { path: "x.txt" }, missingRoot, SETTINGS)
		expect(ev.targets).toHaveLength(1)
		expect(ev.targets[0]!.classification).toBe("unavailable")
		expect(ev.decision).toEqual({ kind: "ask", reason: ASK_UNAVAILABLE })
	})

	it("UNAVAILABLE producer boundary: real dangling symlink => unavailable => fail closed", async () => {
		const ev = await evaluateEditAutoApprovalForRequest("editor", { path: danglingLink }, workspaceRoot, SETTINGS)
		expect(ev.targets).toEqual([{ path: danglingLink, classification: "unavailable" }])
		expect(ev.decision).toEqual({ kind: "ask", reason: ASK_UNAVAILABLE })
	})

	it("SPARSE apply_patch: a single admitted target among malformed markers still classifies it", async () => {
		const text = [
			"*** Begin Patch",
			"*** Update File: ",
			"*** Update File: " + danglingLink,
			"@@",
			"-old",
			"+new",
			"*** End Patch",
		].join("\n")
		expect(extractEditTargets("apply_patch", text)).toEqual([danglingLink])
		const ev = await evaluateEditAutoApprovalForRequest("apply_patch", text, workspaceRoot, SETTINGS)
		expect(ev.targets).toEqual([{ path: danglingLink, classification: "unavailable" }])
		expect(ev.decision).toEqual({ kind: "ask", reason: ASK_UNAVAILABLE })
	})

	it("object-shaped apply_patch input: the `input` string field is the admitted carrier", async () => {
		const text = "*** Begin Patch\n*** Add File: " + join(workspaceRoot, "q07-new.txt") + "\n+added\n*** End Patch"
		const ev = await evaluateEditAutoApprovalForRequest("apply_patch", { input: text }, workspaceRoot, {
			editFiles: true,
			editFilesExternally: false,
		})
		expect(ev.targets).toHaveLength(1)
		expect(ev.classification).toBe("inside")
		expect(ev.decision).toEqual({ kind: "allow" })
	})
})
