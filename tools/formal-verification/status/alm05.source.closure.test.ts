// ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01
//
// W4/R3 — CANONICAL SOURCE-INPUT CLOSURE CONTROLS.
//
// Verifies the ONE canonical closure both ALM-05 rosters derive from, the exact
// delta against the C8 rosters, and that EVERY previously omitted load-bearing
// input is independently drift-discriminating: substituting the bytes of one
// omitted input leaves the OLD C8 binding unchanged (the reproduced defect) and
// changes the canonical closure fingerprint (the repair). No production file is
// modified — the "substitution" is an isolated in-memory copy of real bytes.
import { describe, expect, it } from "bun:test"
import { existsSync, readFileSync } from "node:fs"
import {
	ALM05_C8_COMPOSED_ROSTER_PATHS,
	ALM05_C8_CORRESPONDENCE_ROSTER_PATHS,
	ALM05_SOURCE_CLOSURE,
	ALM05_SOURCE_CLOSURE_PATHS,
	alm05AddedSinceC8ComposedRoster,
	alm05AddedSinceC8CorrespondenceRoster,
	alm05ClosureFingerprint,
	sha256Hex,
} from "../verification/alm05.source.closure.ts"
import { ALM05_COMPOSED_SOURCE_INPUTS } from "../verification/alm05.composed.campaign.ts"
import { ALM05_CORRESPONDENCE_INPUT_ROSTER } from "../verification/alm05.correspondence.manifest.ts"

const BUN = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm"

function readRepo(path: string): string {
	return readFileSync(`${BUN}/${path}`, "utf8")
}

/** Digest map for an ARBITRARY roster (used to compute the OLD C8 bindings). */
function digestsFor(paths: readonly string[], override?: { path: string; text: string }): Record<string, string> {
	const members: Record<string, string> = {}
	for (const path of paths) {
		const text = override !== undefined && override.path === path ? override.text : readRepo(path)
		members[path] = sha256Hex(text)
	}
	return members
}

/** The C8-style fingerprint: sha256 over `path:digest` lines of THAT roster. */
function c8Fingerprint(paths: readonly string[], members: Record<string, string>): string {
	return sha256Hex(paths.map((path) => `${path}:${members[path]}`).join("\n"))
}

/** The load-bearing inputs the C8 rosters omitted (VERIFIED to exist). */
const PREVIOUSLY_OMITTED = [
	"apps/vscode/src/sdk/SdkController.ts",
	"apps/vscode/src/sdk/session-auto-approval.ts",
	"sdk/packages/agents/src/agent-runtime.ts",
	"sdk/packages/shared/src/llms/tools.ts",
	"apps/vscode/webview-ui/src/components/chat/ChatRow.tsx",
	"tools/formal-verification/status/alm05.correspondence.joined-run.ts",
	"tools/formal-verification/status/alm05.correspondence.validator.ts",
	"tools/formal-verification/status/alm05.correspondence.conservation.ts",
	"tools/formal-verification/verification/alm05.correspondence.manifest.ts",
	"tools/formal-verification/verification/alm05.correspondence.collectors.ts",
	"apps/vscode/src/sdk/__tests__/alm05c8.q-remaining-receiving.test.ts",
	"apps/vscode/src/sdk/__tests__/alm05.observations.emitter.ts",
] as const

/** C10/R1 — the load-bearing inputs the C9 closure still omitted (VERIFIED to exist). */
const C10_ADDED = [
	"tools/formal-verification/verification/alm05.composed.driver.ts",
	"tools/formal-verification/verification/alm05.mutation.roster.ts",
	"tools/formal-verification/verification/alm05.oracle.runner.ts",
	"tools/formal-verification/verification/alm05.adverse.controls.ts",
	"tools/formal-verification/verification/alm05.model.summary.ts",
	"tools/formal-verification/verification/alm05.correspondence.witness.ts",
	"tools/formal-verification/status/alm05.composed.content.ts",
	"tools/formal-verification/verification/alm05.composed.driver.test.ts",
	"tools/formal-verification/status/alm05.composed.content.test.ts",
	"tools/formal-verification/status/alm05.source.closure.test.ts",
	"apps/vscode/src/sdk/__tests__/alm05c9.q08-replay-lifecycle.test.ts",
	"apps/vscode/webview-ui/src/components/chat/__tests__/alm05c3.policy-refused-presentation.test.tsx",
	"apps/vscode/webview-ui/src/components/chat/__tests__/alm05c4.renderer-expansion-conservation.test.tsx",
	"apps/vscode/webview-ui/src/components/chat/__tests__/alm05c5.command-row-policy-refusal.test.tsx",
	"apps/vscode/webview-ui/src/components/chat/__tests__/alm05c6.genuine-host-decision-renderer.test.tsx",
	"apps/vscode/webview-ui/src/components/chat/__tests__/alm05c5.translated-refused-command-row.json",
	"apps/vscode/webview-ui/src/components/chat/__tests__/alm05c6.genuine-host-decision-refused-row.json",
	"sdk/packages/agents/src/alm05.policy-refusal.test.ts",
	"apps/vscode/src/sdk/__tests__/alm05c4.trust-recovery-witnesses.test.ts",
	"apps/vscode/src/sdk/__tests__/alm05c4.q15-command-route.red-witness.ts",
	"apps/vscode/src/sdk/__tests__/alm05c6.q08-q09-replay.probe.ts",
] as const

describe("ALM-05 C9 W4/R3 — canonical closure and roster consistency", () => {
	it("both rosters derive from the ONE canonical closure (no inconsistent digests)", () => {
		expect(ALM05_COMPOSED_SOURCE_INPUTS.map((entry) => entry.path)).toEqual([...ALM05_SOURCE_CLOSURE_PATHS])
		expect([...ALM05_CORRESPONDENCE_INPUT_ROSTER]).toEqual([...ALM05_SOURCE_CLOSURE_PATHS])
		expect(new Set(ALM05_SOURCE_CLOSURE_PATHS).size).toBe(ALM05_SOURCE_CLOSURE_PATHS.length)
	})

	it("every closure path exists and is readable (baseline acceptance)", () => {
		const missing = ALM05_SOURCE_CLOSURE_PATHS.filter((path) => !existsSync(`${BUN}/${path}`))
		expect(missing).toEqual([])
		for (const path of ALM05_SOURCE_CLOSURE_PATHS) {
			expect(readRepo(path).length).toBeGreaterThan(0)
		}
	})

	it("every role is a non-empty stable token and the roster sizes/deltas are recorded", () => {
		for (const entry of ALM05_SOURCE_CLOSURE) {
			expect(entry.role.length).toBeGreaterThan(0)
		}
		// C10/R1: the closure now spans the ACTUAL campaign execution children
		// (driver, mutation roster, oracle runner, adverse controls, model
		// summary, correspondence witness, content validator) and the remaining
		// registered ALM-05 receiving/renderer witnesses — 21 further load-bearing
		// paths beyond the C9 closure of 55.
		expect(ALM05_SOURCE_CLOSURE_PATHS.length).toBe(76)
		expect(ALM05_C8_COMPOSED_ROSTER_PATHS.length).toBe(35)
		expect(ALM05_C8_CORRESPONDENCE_ROSTER_PATHS.length).toBe(6)
		expect(alm05AddedSinceC8ComposedRoster().length).toBe(41)
		expect(alm05AddedSinceC8CorrespondenceRoster().length).toBe(70)
	})

	it("every C10-added load-bearing input is present exactly once", () => {
		const closure = ALM05_SOURCE_CLOSURE_PATHS
		for (const path of C10_ADDED) {
			expect(closure.filter((p) => p === path).length).toBe(1)
		}
	})

	it("no C8 roster path was dropped (superset, not a relabelled subset)", () => {
		const closure = new Set(ALM05_SOURCE_CLOSURE_PATHS)
		for (const path of [...ALM05_C8_COMPOSED_ROSTER_PATHS, ...ALM05_C8_CORRESPONDENCE_ROSTER_PATHS]) {
			expect(closure.has(path)).toBe(true)
		}
	})

	it("every previously omitted load-bearing input is now in the closure", () => {
		const closure = new Set(ALM05_SOURCE_CLOSURE_PATHS)
		for (const path of PREVIOUSLY_OMITTED) {
			expect(closure.has(path)).toBe(true)
		}
	})
})

describe("ALM-05 C9 W4/R3 — omitted-input drift discrimination (per-path, independent)", () => {
	for (const omitted of PREVIOUSLY_OMITTED) {
		it(`drift on formerly omitted ${omitted} rejects the canonical closure and leaves the OLD C8 binding blind`, () => {
			const baseline = digestsFor(ALM05_SOURCE_CLOSURE_PATHS)
			const baselineFingerprint = alm05ClosureFingerprint(baseline)

			// ISOLATED substituted bytes for exactly ONE formerly omitted input
			const driftedText = `${readRepo(omitted)}\n/* c9-drift-control */\n`
			const drifted = digestsFor(ALM05_SOURCE_CLOSURE_PATHS, { path: omitted, text: driftedText })
			const driftedFingerprint = alm05ClosureFingerprint(drifted)

			// the canonical closure MUST reject the drift, for this path only
			expect(driftedFingerprint).not.toBe(baselineFingerprint)
			const changed = ALM05_SOURCE_CLOSURE_PATHS.filter((path) => drifted[path] !== baseline[path])
			expect(changed).toEqual([omitted])

			// the OLD C8 composed roster is BLIND to this path (the reproduced defect)
			const c8Baseline = c8Fingerprint(ALM05_C8_COMPOSED_ROSTER_PATHS, baseline)
			const c8Drifted = c8Fingerprint(ALM05_C8_COMPOSED_ROSTER_PATHS, drifted)
			expect(c8Drifted).toBe(c8Baseline)

			// restore accepts identically
			const restored = digestsFor(ALM05_SOURCE_CLOSURE_PATHS, { path: omitted, text: readRepo(omitted) })
			expect(alm05ClosureFingerprint(restored)).toBe(baselineFingerprint)
		})
	}

	it("a missing closure member is refused by the fingerprint (never silently skipped)", () => {
		const baseline = digestsFor(ALM05_SOURCE_CLOSURE_PATHS)
		const partial = { ...baseline }
		delete partial["apps/vscode/src/sdk/SdkController.ts"]
		expect(alm05ClosureFingerprint(partial)).toBe(
			"MISSING_CLOSURE_MEMBER:apps/vscode/src/sdk/SdkController.ts",
		)
	})

	it("the fingerprint is order-canonical, not caller-order dependent", () => {
		const baseline = digestsFor(ALM05_SOURCE_CLOSURE_PATHS)
		const shuffled: Record<string, string> = {}
		for (const path of [...ALM05_SOURCE_CLOSURE_PATHS].reverse()) shuffled[path] = baseline[path]!
		expect(alm05ClosureFingerprint(shuffled)).toBe(alm05ClosureFingerprint(baseline))
	})
})

describe("ALM-05 C10 W1c — C10-added load-bearing input drift discrimination", () => {
	for (const added of C10_ADDED) {
		it(`drift on C10-added ${added} rejects the canonical closure, restore accepts`, () => {
			const baseline = digestsFor(ALM05_SOURCE_CLOSURE_PATHS)
			const baselineFingerprint = alm05ClosureFingerprint(baseline)
			const drifted = digestsFor(ALM05_SOURCE_CLOSURE_PATHS, {
				path: added,
				text: `${readRepo(added)}\n/* c10-drift-control */\n`,
			})
			expect(alm05ClosureFingerprint(drifted)).not.toBe(baselineFingerprint)
			const changed = ALM05_SOURCE_CLOSURE_PATHS.filter((p) => drifted[p] !== baseline[p])
			expect(changed).toEqual([added])
			const restored = digestsFor(ALM05_SOURCE_CLOSURE_PATHS, {
				path: added,
				text: readRepo(added),
			})
			expect(alm05ClosureFingerprint(restored)).toBe(baselineFingerprint)
		})
	}

	it("a MISSING C10-added load-bearing file is refused by the fingerprint", () => {
		const baseline = digestsFor(ALM05_SOURCE_CLOSURE_PATHS)
		for (const added of C10_ADDED) {
			const partial = { ...baseline }
			delete partial[added]
			expect(alm05ClosureFingerprint(partial)).toBe(`MISSING_CLOSURE_MEMBER:${added}`)
		}
	})
})
