/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R02) — GREEN + NEGATIVES for the accepted-answer
 * occurrence reference at the REAL resolver predicate.
 *
 * `answer-occurrence:<id>` is a THIRD disjoint reference kind beside
 * `command-job:<jobId>` and a filesystem artifact. It resolves ONLY against the
 * host's accepted-answer authority, and only for an ACCEPTED, NONEMPTY, CURRENT
 * observation owned by the requesting session.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
	isAnswerOccurrenceEvidenceReference,
	parseAnswerOccurrenceEvidenceReference,
	resolveAnswerOccurrenceReference,
	type TWLAnswerOccurrenceAuthority,
	type TWLAnswerOccurrenceObservation,
} from "../task-work-ledger/answer-occurrence-evidence"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"

const SESSION = "session-owner"

function observation(overrides: Partial<TWLAnswerOccurrenceObservation> = {}): TWLAnswerOccurrenceObservation {
	return {
		occurrenceId: "occ-1",
		accepted: true,
		nonempty: true,
		current: true,
		ownerSessionId: SESSION,
		...overrides,
	}
}

function authorityFor(obs: TWLAnswerOccurrenceObservation | null): TWLAnswerOccurrenceAuthority {
	return {
		observeAcceptedAnswer: (occurrenceId) => (obs !== null && obs.occurrenceId === occurrenceId ? obs : null),
	}
}

let root = ""

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-c4-r02-green-"))
})

afterEach(() => {
	rmSync(root, { recursive: true, force: true })
})

describe("R02 GREEN — an accepted nonempty CURRENT answer resolves", () => {
	it("resolves for the exact occurrence and owning session", () => {
		const deps = defaultVerificationDeps([root], undefined, undefined, SESSION, authorityFor(observation()))
		expect(deps.resolveEvidenceRef("answer-occurrence:occ-1")).toBe(true)
	})

	it("resolves through the reference resolver directly", () => {
		const resolved = resolveAnswerOccurrenceReference("answer-occurrence:occ-1", authorityFor(observation()), SESSION)
		expect(resolved).not.toBeNull()
		expect(resolved?.occurrenceId).toBe("occ-1")
	})
})

describe("R02 NEGATIVES — unaccepted/incomplete/stale/foreign candidates are refused", () => {
	const cases: Array<[string, TWLAnswerOccurrenceObservation | null, string]> = [
		["no authority supplied", null, "absent"],
		["unknown occurrence", observation({ occurrenceId: "occ-other" }), "unknown"],
		["unaccepted candidate", observation({ accepted: false }), "unaccepted"],
		["empty accepted answer", observation({ nonempty: false }), "empty"],
		["superseded (not current)", observation({ current: false }), "stale"],
		["foreign owner session", observation({ ownerSessionId: "session-other" }), "foreign"],
		["owner undefined", observation({ ownerSessionId: undefined }), "ownerless"],
	]

	for (const [label, obs, tag] of cases) {
		it(`refuses: ${label} (${tag})`, () => {
			const auth = obs === null ? undefined : authorityFor(obs)
			const deps = defaultVerificationDeps([root], undefined, undefined, SESSION, auth)
			expect(deps.resolveEvidenceRef("answer-occurrence:occ-1")).toBe(false)
		})
	}

	it("refuses when the requesting session is unidentified", () => {
		const deps = defaultVerificationDeps([root], undefined, undefined, undefined, authorityFor(observation()))
		expect(deps.resolveEvidenceRef("answer-occurrence:occ-1")).toBe(false)
	})

	it("refuses malformed answer references", () => {
		const deps = defaultVerificationDeps([root], undefined, undefined, SESSION, authorityFor(observation()))
		for (const bad of ["answer-occurrence:", "answer-occurrence:occ-1 answer-occurrence:occ-1", "answer-occurrence:occ 1"]) {
			expect(isAnswerOccurrenceEvidenceReference(bad)).toBe(true)
			expect(parseAnswerOccurrenceEvidenceReference(bad)).toBeNull()
			expect(deps.resolveEvidenceRef(bad)).toBe(false)
		}
	})

	it("a throwing authority grants nothing", () => {
		const throwing: TWLAnswerOccurrenceAuthority = {
			observeAcceptedAnswer: () => {
				throw new Error("authority failure")
			},
		}
		const deps = defaultVerificationDeps([root], undefined, undefined, SESSION, throwing)
		expect(deps.resolveEvidenceRef("answer-occurrence:occ-1")).toBe(false)
	})
})

describe("R02 DISJOINTNESS — answer refs never masquerade as a path or command job", () => {
	it("an answer reference is never resolved as a filesystem artifact", () => {
		// A file literally named like the reference must NOT make it resolve.
		writeFileSync(join(root, "answer-occurrence:occ-1"), "x")
		const deps = defaultVerificationDeps([root], undefined, undefined, SESSION, undefined)
		expect(deps.resolveEvidenceRef("answer-occurrence:occ-1")).toBe(false)
	})

	it("an answer reference is never resolved as a command job, and vice versa", () => {
		const deps = defaultVerificationDeps([root], undefined, undefined, SESSION, authorityFor(observation()))
		expect(deps.resolveEvidenceRef("command-job:occ-1")).toBe(false)
		expect(isAnswerOccurrenceEvidenceReference("command-job:job-1")).toBe(false)
		expect(isAnswerOccurrenceEvidenceReference(join(root, "file.txt"))).toBe(false)
	})
})

describe("R02 CONSERVATION — the incumbent file and command-job kinds still behave", () => {
	it("a real artifact inside the authorized root still resolves", () => {
		writeFileSync(join(root, "evidence.txt"), "ok")
		const deps = defaultVerificationDeps([root], undefined, undefined, SESSION, authorityFor(observation()))
		expect(deps.resolveEvidenceRef(join(root, "evidence.txt"))).toBe(true)
		expect(deps.resolveEvidenceRef(join(root, "missing.txt"))).toBe(false)
	})

	it("no answer authority disturbs the ordinary no-authority behaviour", () => {
		const deps = defaultVerificationDeps([root])
		expect(deps.resolveEvidenceRef("command-job:any")).toBe(false)
		expect(deps.resolveEvidenceRef("answer-occurrence:any")).toBe(false)
	})
})
