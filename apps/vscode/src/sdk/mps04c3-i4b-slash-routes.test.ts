// ACT-CLINEMM-MPS-04-C3 (I4B) — the remaining slash-route executable witness.
//
// The seam exercised is the REAL production expansion function the extension's
// SdkController.resolveSlashCommands calls for every user prompt. It proves the
// three remaining route obligations:
//
//   - a TRUSTED USER-ONLY skill records ONE attempt (origin user, route
//     user-expansion) and ONE load of the exact substituted material;
//   - an ORDINARY (model-addressable) skill PASSES THROUGH with zero
//     observations, so the eventual `skills` tool call is never double counted;
//   - a workflow or a builtin is a different route and records nothing;
//   - observer absent / throwing leaves the expanded text byte-identical.

import { type SkillInvocationObserver, sha256HexUtf8 } from "@cline/core"
import { describe, expect, it } from "vitest"
import { expandSlashCommands } from "./slash-command-expansion"

const BODY_USER_ONLY = "MPS04C3_I4B_USER_ONLY_BODY"
const BODY_ORDINARY = "MPS04C3_I4B_ORDINARY_BODY"
const BODY_WORKFLOW = "MPS04C3_I4B_WORKFLOW_BODY"

function command(overrides: Record<string, unknown>) {
	return {
		id: "cmd-id",
		name: "cmd",
		instructions: "BODY",
		kind: "skill",
		...overrides,
	} as never
}

function recordingObserver(): {
	observer: SkillInvocationObserver
	attempts: Record<string, unknown>[]
	loads: Record<string, unknown>[]
} {
	const attempts: Record<string, unknown>[] = []
	const loads: Record<string, unknown>[] = []
	return {
		attempts,
		loads,
		observer: {
			observedAttempt: (input) => attempts.push(input as unknown as Record<string, unknown>),
			observedLoad: (input) => loads.push(input as unknown as Record<string, unknown>),
		},
	}
}

describe("MPS-04-C3 I4B — trusted user-only slash expansion", () => {
	it("records ONE attempt and ONE load of the exact substituted material", () => {
		const commands = [
			command({
				id: "factory-retro",
				name: "factory-retro",
				instructions: BODY_USER_ONLY,
				kind: "skill",
				invocationMode: "user-only",
			}),
		]
		const { observer, attempts, loads } = recordingObserver()

		const expanded = expandSlashCommands("/factory-retro do it", commands, {
			skillInvocationObserver: observer,
		})

		// The incumbent expansion is unchanged.
		expect(expanded).toBe(`${BODY_USER_ONLY} do it`)

		expect(attempts).toHaveLength(1)
		expect(attempts[0]!.origin).toBe("user")
		expect(attempts[0]!.route).toBe("user-expansion")
		expect(attempts[0]!.outcome).toBe("selected")
		expect((attempts[0]!.version as { id: string }).id).toBe("factory-retro")
		expect((attempts[0]!.version as { digest: string }).digest).toBe(sha256HexUtf8(BODY_USER_ONLY))

		expect(loads).toHaveLength(1)
		expect(loads[0]!.materialDigest).toBe(sha256HexUtf8(BODY_USER_ONLY))
	})
})

describe("MPS-04-C3 I4B — ordinary slash pass-through is never double counted", () => {
	it("returns the text UNCHANGED and records NOTHING for a model-addressable skill", () => {
		const commands = [
			command({
				id: "alpha",
				name: "alpha",
				instructions: BODY_ORDINARY,
				kind: "skill",
			}),
		]
		const { observer, attempts, loads } = recordingObserver()

		const expanded = expandSlashCommands("/alpha go", commands, {
			skillInvocationObserver: observer,
		})

		// The SDK's skills tool delivers the material later; the user prompt
		// keeps the typed command.
		expect(expanded).toBe("/alpha go")
		expect(attempts).toHaveLength(0)
		expect(loads).toHaveLength(0)
	})

	it("records NOTHING for a workflow or a builtin skill", () => {
		const commands = [
			command({
				id: "release",
				name: "release",
				instructions: BODY_WORKFLOW,
				kind: "workflow",
			}),
			command({
				id: "builtin:deep-planning",
				name: "deep-planning",
				instructions: BODY_WORKFLOW,
				kind: "skill",
			}),
		]
		const { observer, attempts, loads } = recordingObserver()

		const workflow = expandSlashCommands("/release now", commands, {
			skillInvocationObserver: observer,
		})
		const builtin = expandSlashCommands("/deep-planning now", commands, {
			skillInvocationObserver: observer,
		})

		expect(workflow).toBe(`${BODY_WORKFLOW} now`)
		expect(builtin).toBe(`${BODY_WORKFLOW} now`)
		expect(attempts).toHaveLength(0)
		expect(loads).toHaveLength(0)
	})
})

describe("MPS-04-C3 I4B — observation can never change the expanded text", () => {
	const commands = [
		command({
			id: "factory-retro",
			name: "factory-retro",
			instructions: BODY_USER_ONLY,
			kind: "skill",
			invocationMode: "user-only",
		}),
	]

	it("is identical with the observer absent and with a throwing observer", () => {
		const absent = expandSlashCommands("/factory-retro x", commands)
		const throwing = expandSlashCommands("/factory-retro x", commands, {
			skillInvocationObserver: {
				observedAttempt: () => {
					throw new Error("attempt exploded")
				},
				observedLoad: () => {
					throw new Error("load exploded")
				},
			},
		})
		const observed = expandSlashCommands("/factory-retro x", commands, {
			skillInvocationObserver: recordingObserver().observer,
		})

		expect(absent).toBe(`${BODY_USER_ONLY} x`)
		expect(throwing).toBe(absent)
		expect(observed).toBe(absent)
	})
})
