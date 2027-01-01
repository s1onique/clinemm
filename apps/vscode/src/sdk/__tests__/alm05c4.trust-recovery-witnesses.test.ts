/**
 * ACT-CLINEMM-ALM-05-C4 (W3b) — trust/recovery qualification witnesses.
 *
 * PART 1 (independent Elm refusal vocabulary): the closed refusal vocabulary
 * is EXTRACTED from the authoritative Elm source
 * (`apps/vscode/elm/learn-decision-authority/src/Domain.elm`), NOT from the TS
 * projection. The TS projection (`HOST_POLICY_REFUSAL_REASONS`) is then
 * COMPARED against that independently extracted roster in both directions
 * (missing / extra / duplicated / changed), and the compiled authority asset
 * is checked to carry the same tag set. A comparator with real controls
 * proves the comparison itself rejects a changed, deleted or extra tag.
 *
 * PART 2 (untrusted outer result envelope): the production strict decoder
 * (`decodePolicyRefusal`) is driven with forged outer-envelope metadata. A
 * shape-valid but untrusted payload MUST NOT be promoted to a trusted typed
 * refusal; only a genuinely admitted refusal decodes.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { decodePolicyRefusal, HOST_POLICY_REFUSAL_REASONS } from "@cline/shared"
import { describe, expect, it } from "vitest"
import { emitAlm05Observation } from "./alm05.observations.emitter"

const ELM_DOMAIN = join(process.cwd(), "elm/learn-decision-authority/src/Domain.elm")
const ELM_ASSET = join(process.cwd(), "elm/learn-decision-authority/vendor/learn-decision-authority.js")

/** Extract constructor -> tag pairs from the Elm `refusalReasonTag` body. */
function extractElmRefusalTags(source: string): Array<{ ctor: string; tag: string }> {
	const start = source.indexOf("refusalReasonTag : RefusalReason -> String")
	if (start < 0) throw new Error("refusalReasonTag declaration not found in Domain.elm")
	const body = source.slice(start)
	const end = body.indexOf("{-|")
	const region = end > 0 ? body.slice(0, end) : body
	return [...region.matchAll(/([A-Z][A-Za-z0-9_]*)\s*->\s*"([a-z0-9_]+)"/g)].map((m) => ({
		ctor: m[1],
		tag: m[2],
	}))
}

/** Extract the closed `type RefusalReason` constructors from the Elm source. */
function extractElmRefusalConstructors(source: string): string[] {
	const start = source.indexOf("type RefusalReason")
	if (start < 0) throw new Error("type RefusalReason not found in Domain.elm")
	const region = source.slice(start).split(/\n\n/)[0] ?? ""
	return [...region.matchAll(/^\s*=\s*([A-Z][A-Za-z0-9_]*)|\|\s*([A-Z][A-Za-z0-9_]*)/gm)].map((m) => m[1] ?? m[2])
}

/** Bidirectional comparator. Returns the exact disagreements (empty = equal). */
function compareRosters(authority: readonly string[], projection: readonly string[]) {
	const a = new Set(authority)
	const p = new Set(projection)
	const dupes = projection.filter((t, i) => projection.indexOf(t) !== i)
	const missing = [...a].filter((t) => !p.has(t)).sort()
	const extra = [...p].filter((t) => !a.has(t)).sort()
	const malformed = projection.filter((t) => !/^[a-z][a-z0-9_]{2,63}$/.test(t))
	return { missing, extra, dupes, malformed, equal: !missing.length && !extra.length && !dupes.length && !malformed.length }
}

const elmSource = readFileSync(ELM_DOMAIN, "utf8")
const pairs = extractElmRefusalTags(elmSource)
const authorityTags = pairs.map((p) => p.tag)
const ctors = extractElmRefusalConstructors(elmSource)

describe("ACT-CLINEMM-ALM-05-C4 / independent Elm refusal taxonomy", () => {
	it("extracts exactly the eleven authoritative tags from Domain.elm (uniquely)", () => {
		expect(authorityTags).toHaveLength(11)
		expect(new Set(authorityTags).size).toBe(11)
		expect(ctors).toHaveLength(11)
		// One-to-one: every constructor in `type RefusalReason` maps to one tag.
		expect(pairs.map((p) => p.ctor).sort()).toEqual([...ctors].sort())
	})

	it("TS projection agrees with the Elm authority in BOTH directions", () => {
		const cmp = compareRosters(authorityTags, HOST_POLICY_REFUSAL_REASONS as unknown as string[])
		expect(cmp.missing).toEqual([])
		expect(cmp.extra).toEqual([])
		expect(cmp.dupes).toEqual([])
		expect(cmp.malformed).toEqual([])
		expect(cmp.equal).toBe(true)
	})

	it("comparator controls: changed / deleted / extra tag is rejected", () => {
		const changed = HOST_POLICY_REFUSAL_REASONS.map((t) => (t === "stale_owner" ? "stale_owners" : t)) as unknown as string[]
		expect(compareRosters(authorityTags, changed).missing).toEqual(["stale_owner"])
		expect(compareRosters(authorityTags, changed).extra).toEqual(["stale_owners"])

		const deleted = (HOST_POLICY_REFUSAL_REASONS as unknown as string[]).filter((t) => t !== "hard_deny")
		expect(compareRosters(authorityTags, deleted).equal).toBe(false)
		expect(compareRosters(authorityTags, deleted).missing).toEqual(["hard_deny"])

		const extra = [...(HOST_POLICY_REFUSAL_REASONS as unknown as string[]), "unknown_reason"]
		expect(compareRosters(authorityTags, extra).equal).toBe(false)
		expect(compareRosters(authorityTags, extra).extra).toEqual(["unknown_reason"])
	})

	it("the compiled authority asset carries every authoritative tag and no other tag shape", () => {
		const asset = readFileSync(ELM_ASSET, "utf8")
		// The compiled Elm kernel emits the tag table with single-quoted JS
		// string literals (`return 'stale_owner';`), so accept either quote
		// shape rather than assuming the source's double quotes.
		const quoted = (tag: string) => asset.includes(`'${tag}'`) || asset.includes(`"${tag}"`)
		for (const tag of authorityTags) {
			expect(quoted(tag)).toBe(true)
		}
		// The asset must not carry a tag that the authority does not declare.
		for (const bogus of ["unknown_reason", "invented_reason", "stale_owners"]) {
			expect(quoted(bogus)).toBe(false)
		}
	})
})

describe("ACT-CLINEMM-ALM-05-C4 / untrusted outer result envelope is not promoted", () => {
	const VALID_REFUSAL = {
		status: "policy_refused",
		reason: "authority_not_established",
		executed: false,
		recovery: "authorized_alternative_or_report_blocker",
	}

	it("a genuinely admitted typed refusal decodes (adjacent positive)", () => {
		expect(decodePolicyRefusal(VALID_REFUSAL)).toEqual(VALID_REFUSAL)
	})

	it("forged outer-envelope metadata is NOT promoted to a trusted refusal", () => {
		// Shape-valid but untrusted variants the outer envelope may carry.
		expect(decodePolicyRefusal({ ...VALID_REFUSAL, status: "policy_refused " })).toBeUndefined()
		expect(decodePolicyRefusal({ ...VALID_REFUSAL, recovery: "ask_user" })).toBeUndefined()
		expect(decodePolicyRefusal({ ...VALID_REFUSAL, executed: true })).toBeUndefined()
		expect(decodePolicyRefusal({ ...VALID_REFUSAL, executed: "false" })).toBeUndefined()
		expect(decodePolicyRefusal({ ...VALID_REFUSAL, reason: "unknown_reason" })).toBeUndefined()
		expect(decodePolicyRefusal({ ...VALID_REFUSAL, reason: "invented_reason" })).toBeUndefined()
		expect(decodePolicyRefusal({ ...VALID_REFUSAL, reason: "user_rejected" })).toBeUndefined()

		// ACTUAL observed strict-decoder outcome for an UNKNOWN reason token: the
		// closed decoder admits nothing, so no trusted refusal carrier exists.
		const unknownReasonDecoded = decodePolicyRefusal({ ...VALID_REFUSAL, reason: "unknown_reason" })
		emitAlm05Observation({
			arm: "R",
			key: "Q05",
			facts: {
				policyRefused: unknownReasonDecoded === undefined ? "absent" : "true",
				reasonAccepted: unknownReasonDecoded === undefined ? "false" : "true",
			},
			metadata: { witness: "alm05c4.trust-recovery-witnesses.test.ts" },
		})
		// Non-object / array / bare string / nested text carriers.
		expect(decodePolicyRefusal("policy_refused: authority_not_established")).toBeUndefined()
		expect(decodePolicyRefusal([VALID_REFUSAL])).toBeUndefined()
		expect(decodePolicyRefusal(null)).toBeUndefined()
		expect(decodePolicyRefusal(undefined)).toBeUndefined()
	})

	it("a genuine operator-rejection reason token cannot become a policy refusal", () => {
		// A host 'user rejected / declined' reason is never a policy refusal.
		for (const tag of ["user_rejected", "operator_declined", "rejected"]) {
			expect(decodePolicyRefusal({ ...VALID_REFUSAL, reason: tag })).toBeUndefined()
		}
	})
})
