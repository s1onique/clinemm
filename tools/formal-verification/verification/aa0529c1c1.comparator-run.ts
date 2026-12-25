/**
 * ACT-CLINEMM-AA-05-29-C1 — COMPARATOR DRIVER + NEGATIVE CONTROLS.
 *
 * Reads the REAL production rows and the COMPILED ORACLE rows, runs the
 * independent comparison, then runs a set of NEGATIVE CONTROLS: each one
 * perturbs the input and MUST be rejected. The baseline is reported SEPARATELY
 * from the negative-control count.
 */
import { readFileSync } from "node:fs"
import { compare } from "./aa0529c1c1.comparator"

const prodPath = process.argv[2]
const modelPath = process.argv[3]
if (prodPath === undefined || modelPath === undefined) {
	console.error("usage: comparator-run <production-rows> <model-rows>")
	process.exit(2)
}

const production = readFileSync(prodPath, "utf8")
const model = readFileSync(modelPath, "utf8")

const baseline = compare(production, model)
console.log(`BASELINE ok=${baseline.ok} matchedCorrespondence=${baseline.matchedCorrespondence}`)
if (!baseline.ok) console.log(`BASELINE failures=${baseline.failures.join(",")}`)

interface Control {
	readonly name: string
	readonly production?: string
	readonly model?: string
}

const flip = (text: string, key: string, from: string, to: string): string =>
	text
		.split("\n")
		.map((line) => (line.startsWith(`AA0529C1_OBS|${key}|`) ? line.replace(from, to) : line))
		.join("\n")

const controls: Control[] = [
	// structural
	{
		name: "missing_direct_row",
		production: production
			.split("\n")
			.filter((l) => !l.startsWith("AA0529C1_OBS|positive-clean|"))
			.join("\n"),
	},
	{ name: "extra_row", production: `${production}AA0529C1_OBS|invented-case|published=true|artifactsCreated=1\n` },
	{ name: "duplicate_row", production: `${production}AA0529C1_OBS|positive-clean|published=true|artifactsCreated=1\n` },
	{ name: "malformed_row", production: `${production}AA0529C1_OBS|broken|notafieldpair\n` },
	// value / authority
	{
		name: "value_mismatch_published",
		production: flip(production, "entry-green", "published=true", "published=false"),
	},
	{
		name: "false_grant_reason",
		production: flip(production, "authority-wrong-principal", "reason=publication_principal_mismatch", "reason=none"),
	},
	{
		name: "wrong_owner",
		production: flip(production, "receipt-semantics", "sessionBound=true", "sessionBound=false"),
	},
	{
		name: "wrong_subject",
		production: flip(production, "receipt-semantics", "observedHeadBound=true", "observedHeadBound=false"),
	},
	// side-effect honesty
	{
		name: "false_published_success_no_artifact",
		production: flip(production, "entry-ablation", "refused=true", "published=true"),
	},
	{
		name: "false_clean_or_current",
		production: flip(production, "receipt-historical-clean", "currentStateDirty=true", "currentStateDirty=false"),
	},
	{
		name: "false_authoritative_receipt",
		production: flip(production, "receipt-semantics", "nonAuthoritativeAssurance=true", "nonAuthoritativeAssurance=false"),
	},
	{
		name: "collision_accepted",
		production: flip(production, "lifecycle-collision-regular", "refused=true", "refused=false"),
	},
	{
		name: "failed_publication_as_success",
		production: flip(production, "lifecycle-readback-mismatch", "failed=true", "failed=false"),
	},
	{
		name: "cancelled_publication_as_success",
		production: flip(production, "authority-cancelled", "cancelled=true", "cancelled=false"),
	},
	// model promotion / invented coverage
	{
		name: "modelled_only_promoted_to_observation",
		production: `${production}AA0529C1_OBS|model-invalid-subject|published=true|artifactsCreated=1\n`,
	},
	{ name: "invented_source_coverage", production: `${production}AA0529C1_OBS|U01|delivered=true\n` },
	// oracle side
	{
		name: "oracle_reason_mismatch",
		model: model
			.split("\n")
			.map((l) => (l.startsWith("AA0529C1_MODEL|entry-ablation|") ? l.replace("publication_authority_unavailable", "none") : l))
			.join("\n"),
	},
	{
		name: "oracle_malformed",
		model: `${model}AA0529C1_MODEL|broken|published=maybe\n`,
	},
]

let rejected = 0
const unrejected: string[] = []
for (const control of controls) {
	const result = compare(control.production ?? production, control.model ?? model)
	if (result.ok) unrejected.push(control.name)
	else rejected += 1
	console.log(`CONTROL ${control.name} rejected=${!result.ok} failures=${result.failures.slice(0, 3).join(",")}`)
}

const allRejected = unrejected.length === 0
console.log(`NEGATIVE_CONTROLS total=${controls.length} rejected=${rejected} allRejected=${allRejected}`)
console.log(
	`BASELINE_RESTORED_GREEN=${compare(production, model).ok}`,
)
process.exit(baseline.ok && allRejected ? 0 : 1)
