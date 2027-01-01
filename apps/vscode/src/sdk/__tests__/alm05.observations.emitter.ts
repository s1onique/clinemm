/**
 * ALM-05 C8 W3b — WITNESS OBSERVATION EMITTER.
 *
 * ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01
 *
 * The real receiving / conservation witnesses already COMPUTE the decisive facts
 * they assert. This emitter records those ACTUAL observed facts (never the
 * manifest's expected values) as JSONL when `ALM05_OBSERVATIONS_OUT` is set, so
 * the joined D/E/R/V/T correspondence run can consume genuine observations.
 *
 * Inert by default: with the variable unset it writes nothing.
 */
import { appendFileSync } from "node:fs"

export interface Alm05WitnessObservation {
	readonly arm: "R" | "T"
	readonly key: string
	readonly facts: Readonly<Record<string, string>>
	readonly metadata?: Readonly<Record<string, unknown>>
}

/** Canonical token for an absent optional fact (never ""). */
export function alm05AbsentToken(value: unknown): string {
	return value === undefined || value === null ? "absent" : String(value)
}

export function emitAlm05Observation(observation: Alm05WitnessObservation): void {
	const out = process.env.ALM05_OBSERVATIONS_OUT
	if (out === undefined || out.length === 0) return
	appendFileSync(out, `${JSON.stringify(observation)}\n`, "utf8")
}
