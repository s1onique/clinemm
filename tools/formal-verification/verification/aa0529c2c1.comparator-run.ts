/**
 * ACT-CLINEMM-AA-05-29-C2-C1-CONTINUATION-01 (W3) — COMPARATOR DRIVER +
 * NEGATIVE PERTURBATION CONTROLS.
 *
 * Reads the COMPILED ORACLE (MODEL) rows and the LITERAL ACTUAL OBSERVATION
 * (OBS) rows, runs the strict comparison, then runs a set of NEGATIVE CONTROLS:
 * each perturbs ONE side and MUST be rejected at the intended discriminator.
 * The baseline is reported SEPARATELY from the negative-control count.
 */
import { readFileSync } from "node:fs"
import { compare } from "./aa0529c2c1.comparator"

const modelPath = process.argv[2]
const obsPath = process.argv[3]
if (modelPath === undefined || obsPath === undefined) {
	console.error("usage: comparator-run <model-rows> <obs-rows>")
	process.exit(2)
}

const model = readFileSync(modelPath, "utf8")
const obs = readFileSync(obsPath, "utf8")

const baseline = compare(model, obs)
console.log(
	`BASELINE ok=${baseline.ok} modelRows=${baseline.modelRows} observedRows=${baseline.observedRows} directMatched=${baseline.directMatched}/${baseline.directRequired} modelOnly=${baseline.modelOnly}`,
)
if (!baseline.ok) console.log(`BASELINE failures=${baseline.failures.join(",")}`)

/** Rewrite the value of ONE field on ONE OBS row. */
const flipObs = (text: string, key: string, field: string, to: string): string =>
	text
		.split("\n")
		.map((line) => {
			if (!line.startsWith(`AA0529C2C1_OBS|${key}|`)) return line
			return line
				.split("|")
				.map((seg) => (seg.startsWith(`${field}=`) ? `${field}=${to}` : seg))
				.join("|")
		})
		.join("\n")

/** Remove ONE whole OBS row. */
const dropObs = (text: string, key: string): string =>
	text
		.split("\n")
		.filter((line) => !line.startsWith(`AA0529C2C1_OBS|${key}|`))
		.join("\n")

/** Rewrite the value of ONE field on ONE MODEL row. */
const flipModel = (text: string, key: string, field: string, to: string): string =>
	text
		.split("\n")
		.map((line) => {
			if (!line.startsWith(`AA0529C2C1_MODEL|${key}|`)) return line
			return line
				.split("|")
				.map((seg) => (seg.startsWith(`${field}=`) ? `${field}=${to}` : seg))
				.join("|")
		})
		.join("\n")

interface Control {
	readonly name: string
	readonly model?: string
	readonly obs?: string
}

const controls: Control[] = [
	// --- structural / shape ---
	{ name: "missing_obs_row", obs: dropObs(obs, "r6-oversize-post-commit-readback-refused") },
	{
		name: "extra_unknown_obs_row",
		obs: `${obs}AA0529C2C1_OBS|invented-case|status=published|reason=none\n`,
	},
	{
		name: "duplicate_obs_row",
		obs: `${obs}AA0529C2C1_OBS|r6-oversize-post-commit-readback-refused|containmentPremise=fixture-injected|status=failed|reason=readback_mismatch|published=false|readbackOpens=1|readBytes=0|readBudget=8193|faultSourceBytes=8256|residualArtifacts=1|residualBytes=1323|duplicateSuccess=false\n`,
	},
	{ name: "malformed_obs_row", obs: `${obs}AA0529C2C1_OBS|r1-incomplete-scan-at-cap-refuses|notafieldpair\n` },
	{
		name: "unknown_model_key",
		model: `${model}AA0529C2C1_MODEL|invented-key|status=published|reason=none|published=true|duplicate=false|createdCount=1|createdBytes=1323|phase=created-leaf|phaseConsistent=true\n`,
	},
	// --- missing / extra / wrong-type field ---
	{ name: "obs_missing_field", obs: flipObs(obs, "r6-oversize-post-commit-readback-refused", "residualBytes", "") },
	{
		name: "model_wrong_type_nat",
		model: flipModel(model, "r6-oversize-post-commit-readback-refused", "createdCount", "one"),
	},
	{
		name: "model_wrong_type_bool",
		model: flipModel(model, "r6-oversize-post-commit-readback-refused", "published", "maybe"),
	},
	{
		name: "model_extra_field",
		model: model
			.split("\n")
			.map((l) =>
				l.startsWith("AA0529C2C1_MODEL|r6-oversize-post-commit-readback-refused|") ? `${l}|bogus=1` : l,
			)
			.join("\n"),
	},
	// --- composed-effect discriminator: R6 residual ---
	{
		name: "r6_residual_count_only_changed",
		obs: flipObs(obs, "r6-oversize-post-commit-readback-refused", "residualArtifacts", "0"),
	},
	{
		name: "r6_residual_bytes_only_changed",
		obs: flipObs(obs, "r6-oversize-post-commit-readback-refused", "residualBytes", "1324"),
	},
	{
		name: "r6_false_published_success",
		obs: flipObs(obs, "r6-oversize-post-commit-readback-refused", "published", "true"),
	},
	{
		name: "r6_false_duplicate_success",
		obs: flipObs(obs, "r6-oversize-post-commit-readback-refused", "duplicateSuccess", "true"),
	},
	{
		name: "r6_readback_over_budget",
		obs: flipObs(obs, "r6-oversize-post-commit-readback-refused", "readBytes", "9000"),
	},
	{
		name: "r6_model_residual_erased_in_model",
		model: flipModel(model, "r6-oversize-post-commit-readback-refused", "createdCount", "0"),
	},
	// --- false EOF / incomplete scan as complete ---
	{
		name: "false_eof_incomplete_accepted",
		obs: flipObs(obs, "r1-incomplete-scan-at-cap-refuses", "eofObservedInBudget", "true"),
	},
	{
		name: "incomplete_scan_model_admits",
		model: flipModel(model, "r1-incomplete-scan-at-cap-refuses", "status", "published"),
	},
	// --- authority / grant / containment / ordinary route ---
	{
		name: "r7_ordinary_route_allows_write",
		obs: flipObs(obs, "r7-ordinary-host-withholds-write-and-replay", "writeStatus", "published"),
	},
	{
		name: "false_ordinary_route_grant",
		obs: flipObs(obs, "r7-ordinary-host-withholds-write-and-replay", "ordinaryGrantRevisionPresent", "true"),
	},
	// --- model-only promotion / invented observation ---
	{
		name: "model_only_promoted_to_observation",
		obs: `${obs}AA0529C2C1_OBS|comp-write-failed-pre-mutation|status=failed|reason=write_failed\n`,
	},
	// --- oracle side wrong reason / status ---
	{
		name: "oracle_wrong_reason",
		model: flipModel(model, "r6-oversize-post-commit-readback-refused", "reason", "none"),
	},
	{
		name: "oracle_wrong_status",
		model: flipModel(model, "r4a-exact-boundary-at-cap-refuses", "status", "failed"),
	},
]

let rejected = 0
const unrejected: string[] = []
for (const control of controls) {
	const result = compare(control.model ?? model, control.obs ?? obs)
	if (result.ok) unrejected.push(control.name)
	else rejected += 1
	console.log(`CONTROL ${control.name} rejected=${!result.ok} failures=${result.failures.slice(0, 3).join(",")}`)
}

const allRejected = unrejected.length === 0
console.log(`NEGATIVE_CONTROLS total=${controls.length} rejected=${rejected} allRejected=${allRejected}`)
if (!allRejected) console.log(`UNREJECTED=${unrejected.join(",")}`)
const restored = compare(model, obs)
console.log(`BASE_RESTORED_GREEN=${restored.ok}`)
process.exit(baseline.ok && allRejected && restored.ok ? 0 : 1)
