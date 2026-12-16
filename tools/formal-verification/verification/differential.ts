// VTK-02 W3 — PRODUCTION-SIDE differential driver.
//
// Imports the ACTUAL production `renewalBudget` (no handwriting, no overlay):
// the module imported here is the incumbent source file. It enumerates the
// SAME finite subset as `harness_sweep.dfy` and prints the SAME line format so
// the two result streams can be compared byte-for-byte.
//
// Run with: bun tools/formal-verification/verification/differential.ts
import { renewalBudget } from "../../../apps/vscode/src/sdk/task-work-ledger/renewal-policy"

const enables: boolean[] = [false, true]
const graces: number[] = [-2, -1, 0, 1, 2, 3]
const recoveries: number[] = [-2, -1, 0, 1, 2, 3]
const credits: number[] = [-2, -1, 0, 1, 2, 3, 4]

const lines: string[] = []
for (const enabled of enables) {
	for (const grace of graces) {
		for (const recovery of recoveries) {
			for (const credit of credits) {
				const policy = {
					enabled,
					graceRenewalsWithoutProgress: grace,
					strategyRecoveryAttempts: recovery,
				}
				const result = renewalBudget(policy, credit)
				lines.push(`${enabled},${grace},${recovery},${credit},${result}`)
			}
		}
	}
}
process.stdout.write(`${lines.join("\n")}\n`)
