/**
 * ACT-CLINEMM-ALM-05-C5 (W3b) — authority refusal vocabulary correspondence.
 *
 * The closed refusal vocabulary is extracted from the AUTHORITATIVE Elm source
 * (`apps/vscode/elm/learn-decision-authority/src/Domain.elm`) — both the
 * `type RefusalReason` constructors and the `refusalReasonTag` mapping — and
 * compared one-to-one with the TS projection (`HOST_POLICY_REFUSAL_REASONS`).
 * The comparison is exercised with malformed / missing / extra / substituted /
 * duplicated rosters (rejected in BOTH directions) and a VALID NEIGHBOUR
 * (accepted), so the comparator itself is shown to discriminate.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { HOST_POLICY_REFUSAL_REASONS } from "@cline/shared"
import { describe, expect, it } from "vitest"

const ELM_DOMAIN = join(process.cwd(), "elm/learn-decision-authority/src/Domain.elm")
const source = readFileSync(ELM_DOMAIN, "utf8")

/** Constructors of the closed `type RefusalReason`. */
function elmConstructors(): string[] {
	const start = source.indexOf("type RefusalReason")
	if (start < 0) throw new Error("type RefusalReason not found")
	const region = source.slice(start).split(/\n\n/)[0] ?? ""
	return [...region.matchAll(/^\s*=\s*([A-Z][A-Za-z0-9_]*)|(?:\n|^)\s*\|\s*([A-Z][A-Za-z0-9_]*)/gm)].map((m) => m[1] ?? m[2])
}

/** Constructor -> tag pairs from the `refusalReasonTag` body. */
function elmTagPairs(): Array<{ ctor: string; tag: string }> {
	const start = source.indexOf("refusalReasonTag : RefusalReason -> String")
	if (start < 0) throw new Error("refusalReasonTag not found")
	const rest = source.slice(start)
	const stop = rest.indexOf("{-|")
	const region = stop > 0 ? rest.slice(0, stop) : rest
	return [...region.matchAll(/([A-Z][A-Za-z0-9_]*)\s*->\s*"([a-z0-9_]+)"/g)].map((m) => ({
		ctor: m[1],
		tag: m[2],
	}))
}

/** Bidirectional comparison; empty disagreements == equal. */
function compare(authority: readonly string[], candidate: readonly string[]) {
	const a = new Set(authority)
	const c = new Set(candidate)
	return {
		missing: [...a].filter((t) => !c.has(t)).sort(),
		extra: [...c].filter((t) => !a.has(t)).sort(),
		dupes: candidate.filter((t, i) => candidate.indexOf(t) !== i),
		malformed: candidate.filter((t) => !/^[a-z][a-z0-9_]{2,63}$/.test(t)),
	}
}

const authorityTags = elmTagPairs().map((p) => p.tag)
const authorityCtors = elmConstructors()
const tsRoster = HOST_POLICY_REFUSAL_REASONS as unknown as string[]

describe("ACT-CLINEMM-ALM-05-C5 (W3b) / authority refusal vocabulary", () => {
	it("extracts eleven unique authority tags and a one-to-one constructor mapping", () => {
		expect(authorityTags).toHaveLength(11)
		expect(new Set(authorityTags).size).toBe(11)
		expect(authorityCtors).toHaveLength(11)
		expect(
			elmTagPairs()
				.map((p) => p.ctor)
				.sort(),
		).toEqual([...authorityCtors].sort())
		expect(authorityTags.sort()).toEqual([
			"authority_not_established",
			"backend_unavailable",
			"envelope_unbound",
			"evidence_not_reserved",
			"explicit_prohibition",
			"hard_deny",
			"invalid_plan",
			"invalid_request",
			"revoked_consent",
			"stale_owner",
			"unsupported_route",
		])
	})

	it("accepts the VALID NEIGHBOUR: the real TS projection equals the Elm authority", () => {
		const cmp = compare(authorityTags, tsRoster)
		expect(cmp.missing).toEqual([])
		expect(cmp.extra).toEqual([])
		expect(cmp.dupes).toEqual([])
		expect(cmp.malformed).toEqual([])
	})

	it("rejects missing, extra, substituted, duplicated and malformed rosters", () => {
		const missing = tsRoster.filter((t) => t !== "hard_deny")
		expect(compare(authorityTags, missing).missing).toEqual(["hard_deny"])

		const extra = [...tsRoster, "not_a_real_reason"]
		expect(compare(authorityTags, extra).extra).toEqual(["not_a_real_reason"])

		const substituted = tsRoster.map((t) => (t === "stale_owner" ? "stale_owners" : t))
		expect(compare(authorityTags, substituted).missing).toEqual(["stale_owner"])
		expect(compare(authorityTags, substituted).extra).toEqual(["stale_owners"])

		const duplicated = [...tsRoster, "stale_owner"]
		expect(compare(authorityTags, duplicated).dupes).toEqual(["stale_owner"])

		const malformed = [...tsRoster.slice(0, 10), "Bad Tag!"]
		expect(compare(authorityTags, malformed).malformed).toEqual(["Bad Tag!"])
	})
})
