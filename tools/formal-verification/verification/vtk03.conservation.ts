// VTK-03 W6 — EXECUTABLE CONSERVATION WITNESS.
//
// Compares the FROZEN production oracle (mechanically extracted from ENTRY
// source) against the ACTUAL new production entry points over a deterministic
// numeric edge corpus. It exercises the real production implementation, never a
// reconstruction of its intended behaviour.
import {
	classifyRenewalProgress,
	decideTwlRenewal,
	type ProgressSensitiveRenewalPolicy,
	type TWLRenewalPolicyInput,
} from "../../../apps/vscode/src/sdk/task-work-ledger/renewal-policy"
import { classifyRenewalProgressOracle, decideTwlRenewalOracle } from "./vtk03.oracle"

const NUM = [
	-2, -1, -0, 0, 0.5, 1, 1.5, 2, 3,
	Number.NaN, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY,
	Number.MAX_SAFE_INTEGER - 1, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER + 1,
]

const POLICIES: ProgressSensitiveRenewalPolicy[] = [
	{ enabled: false, graceRenewalsWithoutProgress: 1, strategyRecoveryAttempts: 1 },
	{ enabled: true, graceRenewalsWithoutProgress: 1, strategyRecoveryAttempts: 1 },
	{ enabled: true, graceRenewalsWithoutProgress: 0, strategyRecoveryAttempts: 0 },
	{ enabled: true, graceRenewalsWithoutProgress: 2.5, strategyRecoveryAttempts: 1.5 },
	{ enabled: true, graceRenewalsWithoutProgress: -1, strategyRecoveryAttempts: Number.NaN },
]

let cases = 0
let classifications = 0
let mismatches = 0
const firstMismatches: string[] = []

function record(policy: ProgressSensitiveRenewalPolicy, input: TWLRenewalPolicyInput): void {
	cases += 1
	const left = JSON.stringify(decideTwlRenewalOracle(input, policy))
	const right = JSON.stringify(decideTwlRenewal(input, policy))
	if (left === right) return
	mismatches += 1
	if (firstMismatches.length < 8) {
		firstMismatches.push(
			`DECIDE credits=${String(input.receiptCredits)} committed=${String(input.committedRenewals)} coverage=${input.coverage} owned=${String(input.ownedWait)} blocker=${String(input.externalBlocker)} policy=${JSON.stringify(policy)} oracle=${left} production=${right}`,
		)
	}
}

for (const policy of POLICIES) {
	for (const credits of NUM) {
		for (const committed of NUM) {
			for (const ownedWait of [false, true]) {
				for (const externalBlocker of [false, true]) {
					for (const coverage of ["covered", "unknown"] as const) {
						const input: TWLRenewalPolicyInput = {
							committedRenewals: committed,
							receiptCredits: credits,
							coverage,
							ownedWait,
							externalBlocker,
						}
						classifications += 1
						const ca = classifyRenewalProgressOracle(input)
						const cb = classifyRenewalProgress(input)
						if (ca !== cb) {
							mismatches += 1
							if (firstMismatches.length < 8) {
								firstMismatches.push(`CLASSIFY credits=${String(credits)} coverage=${coverage} oracle=${ca} production=${cb}`)
							}
						}
						record(policy, input)
					}
				}
			}
		}
	}
}

// NORM01 — a positive FRACTIONAL credit classifies as recorded observation even
// though its floored budget contribution is zero.
const norm01: TWLRenewalPolicyInput = { committedRenewals: 0, receiptCredits: 0.5, coverage: "covered", ownedWait: false, externalBlocker: false }
console.log(`NORM01 classification=${classifyRenewalProgress(norm01)} floored_credit=${Math.floor(0.5)}`)

// NORM08 — NaN committed renewals must keep the incumbent branch selection.
const nanInput: TWLRenewalPolicyInput = { committedRenewals: Number.NaN, receiptCredits: 0, coverage: "covered", ownedWait: false, externalBlocker: false }
const nanPolicy: ProgressSensitiveRenewalPolicy = { enabled: true, graceRenewalsWithoutProgress: 1, strategyRecoveryAttempts: 1 }
console.log(`NORM08 nan_exhaustion=${JSON.stringify(decideTwlRenewal(nanInput, nanPolicy))}`)

// NORM05 — exact exhaustion boundary.
const boundary: TWLRenewalPolicyInput = { committedRenewals: 2, receiptCredits: 0, coverage: "covered", ownedWait: false, externalBlocker: false }
console.log(`NORM05 exact_boundary=${JSON.stringify(decideTwlRenewal(boundary, nanPolicy))}`)

for (const m of firstMismatches) console.log(`MISMATCH ${m}`)
console.log(`CONSERVATION cases=${cases} classifications=${classifications} mismatches=${mismatches}`)
process.exit(mismatches === 0 ? 0 : 1)
