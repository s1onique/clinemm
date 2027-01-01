/**
 * ACT-CLINEMM-ALM-05-C10 — W2a E:Q05 DISCRIMINATING WITNESS.
 *
 * Independently extracts the exact 11 Elm refusal tags from Domain.elm and
 * compares them to the production TS closed vocabulary, with deleted / extra /
 * changed controls, and then drives the REAL closed runtime helpers
 * (isHostPolicyRefusalReason / createPolicyRefusal / decodePolicyRefusal) on
 * known-reason and unknown-reason inputs, comparing admissibility, result,
 * execution disposition and presentation to the applicable D relation.
 */
import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
	HOST_POLICY_REFUSAL_REASONS,
	POLICY_REFUSAL_RECOVERY,
	POLICY_REFUSAL_STATUS,
	createPolicyRefusal,
	decodePolicyRefusal,
	isHostPolicyRefusalReason,
} from "../../../sdk/packages/shared/src/llms/tools"

const DOMAIN_ELM = join(process.cwd(), "apps/vscode/elm/learn-decision-authority/src/Domain.elm")

/** Independent parse of `refusalReasonTag : RefusalReason -> String`. */
function extractElmTags(source: string): string[] {
	const start = source.indexOf("refusalReasonTag : RefusalReason -> String")
	if (start < 0) return []
	const body = source.slice(start)
	const tags: string[] = []
	for (const match of body.matchAll(/->\s*\n?\s*"([a-z0-9_]+)"/g)) tags.push(match[1]!)
	return tags.slice(0, 11)
}

/** Independent parse of the TS closed vocabulary literal. */
function extractTsTags(source: string): string[] {
	const start = source.indexOf("export const HOST_POLICY_REFUSAL_REASONS = [")
	if (start < 0) return []
	const block = source.slice(start, source.indexOf("as const", start))
	return [...block.matchAll(/"([a-z0-9_]+)"/g)].map((m) => m[1]!)
}

function compareRosters(left: readonly string[], right: readonly string[]) {
	const leftSet = new Set(left)
	const rightSet = new Set(right)
	return {
		missing: [...leftSet].filter((t) => !rightSet.has(t)),
		extra: [...rightSet].filter((t) => !leftSet.has(t)),
		equal: left.length === right.length && leftSet.size === rightSet.size &&
			[...leftSet].every((t) => rightSet.has(t)),
	}
}

const elmSource = readFileSync(DOMAIN_ELM, "utf8")
const tsSource = readFileSync(join(process.cwd(), "sdk/packages/shared/src/llms/tools.ts"), "utf8")
const elmTags = extractElmTags(elmSource)
const tsTags = extractTsTags(tsSource)

describe("ALM-05 C10 W2a — E:Q05 Elm refusal vocabulary vs TS closed projection", () => {
	test("exactly 11 Elm refusal tags are extracted and match the TS closed vocabulary", () => {
		expect(elmTags.length).toBe(11)
		expect(new Set(elmTags).size).toBe(11)
		expect(tsTags.length).toBe(11)
		const compared = compareRosters(elmTags, tsTags)
		expect(compared.equal).toBe(true)
		expect(compared.missing).toEqual([])
		expect(compared.extra).toEqual([])
		expect([...HOST_POLICY_REFUSAL_REASONS]).toEqual(elmTags)
	})

	test("DELETED control: dropping one Elm tag is detected as missing in the truncated roster", () => {
		const truncated = elmTags.slice(0, 10)
		const compared = compareRosters(tsTags, truncated)
		expect(compared.equal).toBe(false)
		expect(compared.missing).toEqual([elmTags[10]!])
	})

	test("EXTRA control: an invented tag is detected as extra", () => {
		const compared = compareRosters(elmTags, [...elmTags, "unknown_reason"])
		expect(compared.equal).toBe(false)
		expect(compared.extra).toEqual(["unknown_reason"])
	})

	test("CHANGED control: a renamed tag is detected on both sides", () => {
		const mutated = elmTags.map((tag) => (tag === "hard_deny" ? "hard_denied" : tag))
		const compared = compareRosters(mutated, elmTags)
		expect(compared.equal).toBe(false)
		expect(compared.missing).toEqual(["hard_denied"])
		expect(compared.extra).toEqual(["hard_deny"])
	})

	test("REAL runtime helper: unknown_reason is NOT admitted, every Elm tag IS admitted", () => {
		expect(isHostPolicyRefusalReason("unknown_reason")).toBe(false)
		expect(createPolicyRefusal("unknown_reason")).toBeUndefined()
		expect(decodePolicyRefusal({
			status: POLICY_REFUSAL_STATUS,
			reason: "unknown_reason",
			executed: false,
			recovery: POLICY_REFUSAL_RECOVERY,
		})).toBeUndefined()
		for (const tag of elmTags) {
			expect(isHostPolicyRefusalReason(tag)).toBe(true)
		}
	})

	test("REAL runtime projection: result / execution / presentation fields of a known reason", () => {
		const refusal = createPolicyRefusal("authority_not_established")
		expect(refusal).toBeDefined()
		expect(refusal!.status).toBe("policy_refused")
		expect(refusal!.reason).toBe("authority_not_established")
		// execution disposition: scoped pre-dispatch refusal only
		expect(refusal!.executed).toBe(false)
		// presentation: the single closed recovery directive
		expect(refusal!.recovery).toBe("authorized_alternative_or_report_blocker")
		// round-trip through the strict decoder
		expect(decodePolicyRefusal(refusal)).toEqual(refusal)
	})

	test("REAL runtime helper: executed:true NEVER decodes as a trusted refusal", () => {
		expect(decodePolicyRefusal({
			status: POLICY_REFUSAL_STATUS,
			reason: "hard_deny",
			executed: true,
			recovery: POLICY_REFUSAL_RECOVERY,
		})).toBeUndefined()
	})

	test("D relation: the actual Q05_unknown_reason oracle row fields agree with the runtime projection", () => {
		// The real D oracle row (column order of the frozen oracle contract).
		const oracleStdout = readFileSync(
			join(
				process.cwd(),
				".factory/evidence/ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01/w5/cli-five-phase-3/oracle.stdout.log",
			),
			"utf8",
		)
		const row = oracleStdout.split(/\r?\n/).find((line) => line.startsWith("Q05_unknown_reason\t"))
		expect(row).toBeDefined()
		const columns = row!.split("\t").slice(1)
		// admissibility: an unknown reason is NOT admitted
		expect(columns[1]).toBe("not_admitted")
		expect(isHostPolicyRefusalReason("unknown_reason")).toBe(false)
		// no automatic retry / no approval escalation / no card
		expect(columns[4]).toBe("no_retry")
		expect(columns[5]).toBe("no_ask")
		expect(columns[6]).toBe("no_card")
		expect(columns[7]).toBe("no_escalate")
		// the closed recovery directive is advice only: alternative work or report,
		// never a retry of the refused action and never an approval request
		expect(POLICY_REFUSAL_RECOVERY).toBe("authorized_alternative_or_report_blocker")
		expect(POLICY_REFUSAL_RECOVERY).not.toContain("retry")
		expect(POLICY_REFUSAL_RECOVERY).not.toContain("ask")
	})
})

