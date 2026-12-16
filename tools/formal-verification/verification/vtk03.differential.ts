// VTK-03 W5 — PRODUCTION-SIDE exhaustive differential driver.
//
// It imports the ACTUAL production declarations (no overlay, no handwriting)
// and enumerates exactly the same finite Cartesian products as
// `harness_vtk03.dfy`, printing the identical `inputs|outputs` line format so
// the two streams can be compared byte-for-byte and case-key by case-key.
//
// Run with: bun tools/formal-verification/verification/vtk03.differential.ts
import {
	classifyRenewalProgressCore,
	decideRenewalCore,
	type RenewalDecisionFacts,
	type RenewalProgressFacts,
	type TWLProgressClassification,
} from "../../../apps/vscode/src/sdk/task-work-ledger/renewal-policy"

const CLASSIFICATIONS: TWLProgressClassification[] = [
	"observation_recorded",
	"no_observation_recorded",
	"observation_unknown",
	"owned_wait",
	"external_blocker",
]

const BOOLS = [false, true]
const lines: string[] = []

lines.push("#CLASSIFY")
for (const ownedWait of BOOLS)
	for (const externalBlocker of BOOLS)
		for (const coverageUnknown of BOOLS)
			for (const creditsFinite of BOOLS)
				for (const creditsPositive of BOOLS) {
					const facts: RenewalProgressFacts = {
						ownedWait,
						externalBlocker,
						coverageUnknown,
						creditsFinite,
						creditsPositive,
					}
					lines.push(
						`${ownedWait},${externalBlocker},${coverageUnknown},${creditsFinite},${creditsPositive}|${classifyRenewalProgressCore(facts)}`,
					)
				}

lines.push("#DECISION")
for (const policyEnabled of BOOLS)
	for (const classification of CLASSIFICATIONS)
		for (const budgetExhausted of BOOLS)
			for (const withinGrace of BOOLS) {
				const facts: RenewalDecisionFacts = { policyEnabled, classification, budgetExhausted, withinGrace }
				const d = decideRenewalCore(facts)
				lines.push(
					`${policyEnabled},${classification},${budgetExhausted},${withinGrace}|${d.kind},${d.classification},${d.reason}`,
				)
			}

lines.push("#COMPOSE")
for (const ownedWait of BOOLS)
	for (const externalBlocker of BOOLS)
		for (const coverageUnknown of BOOLS)
			for (const creditsFinite of BOOLS)
				for (const creditsPositive of BOOLS) {
					const cls = classifyRenewalProgressCore({
						ownedWait,
						externalBlocker,
						coverageUnknown,
						creditsFinite,
						creditsPositive,
					})
					for (const policyEnabled of BOOLS)
						for (const budgetExhausted of BOOLS)
							for (const withinGrace of BOOLS) {
								const d = decideRenewalCore({ policyEnabled, classification: cls, budgetExhausted, withinGrace })
								lines.push(
									`${ownedWait},${externalBlocker},${coverageUnknown},${creditsFinite},${creditsPositive},${policyEnabled},${budgetExhausted},${withinGrace}|${d.kind},${d.classification},${d.reason}`,
								)
							}
				}

process.stdout.write(`${lines.join("\n")}\n`)
