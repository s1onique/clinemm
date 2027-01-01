/**
 * ALM-05 C8 W3b — WITNESS OBSERVATION EMITTER.
 *
 * ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01
 * ACT-CLINEMM-ALM-05-C9-... (R1: producer provenance binding)
 *
 * The real receiving / conservation witnesses already COMPUTE the decisive facts
 * they assert. This emitter records those ACTUAL observed facts (never the
 * manifest's expected values) as JSONL when `ALM05_OBSERVATIONS_OUT` is set, so
 * the joined D/E/R/V/T correspondence run can consume genuine observations.
 *
 * Inert by default: with the variable unset it writes nothing.
 *
 * C9/R1: every emitted observation carries the PRODUCER PROVENANCE the wrapper
 * actually observed (the frozen subject digest, the invocation/run identity, the
 * witness identity and the occurrence). The binding is installed by the real
 * witness runner BEFORE the producer runs — an unbound emission refuses loudly
 * rather than writing a row whose provenance is invented.
 */
import { appendFileSync } from "node:fs"

export interface Alm05WitnessObservation {
	readonly arm: "R" | "T"
	readonly key: string
	readonly facts: Readonly<Record<string, string>>
	readonly metadata?: Readonly<Record<string, unknown>>
	/** Explicit occurrence identity; defaults to the stable case identity. */
	readonly occurrence?: string
}

/** The producer-side binding installed by the witness runner. */
export interface Alm05ObservationBinding {
	readonly sourceDigest: string
	readonly runId: string
	readonly witnessId: string
}

const DIGEST_PATTERN = /^[0-9a-f]{64}$/

let binding: Alm05ObservationBinding | undefined

/** Install the observed producer binding (frozen digest + run + witness). */
export function bindAlm05ObservationContext(next: Alm05ObservationBinding): void {
	if (typeof next.sourceDigest !== "string" || !DIGEST_PATTERN.test(next.sourceDigest)) {
		throw new Error(`alm05_observation_binding_invalid_digest:${String(next.sourceDigest)}`)
	}
	if (typeof next.runId !== "string" || next.runId.length === 0) {
		throw new Error("alm05_observation_binding_invalid_run")
	}
	if (typeof next.witnessId !== "string" || next.witnessId.length === 0) {
		throw new Error("alm05_observation_binding_invalid_witness")
	}
	binding = { ...next }
}

/** Drop the binding (test hygiene: no cross-run leakage). */
export function clearAlm05ObservationContext(): void {
	binding = undefined
}

/** The currently installed binding, if any. */
export function readAlm05ObservationContext(): Alm05ObservationBinding | undefined {
	return binding
}

/** Canonical token for an absent optional fact (never ""). */
export function alm05AbsentToken(value: unknown): string {
	return value === undefined || value === null ? "absent" : String(value)
}

export function emitAlm05Observation(observation: Alm05WitnessObservation): void {
	const out = process.env.ALM05_OBSERVATIONS_OUT
	if (out === undefined || out.length === 0) return
	const installed = binding
	if (installed === undefined) {
		throw new Error(
			`alm05_observation_unbound:${observation.arm}:${observation.key} — the producer binding was not installed`,
		)
	}
	const occurrence =
		observation.occurrence !== undefined && observation.occurrence.length > 0
			? observation.occurrence
			: `${observation.arm}:${observation.key}`
	appendFileSync(
		out,
		`${JSON.stringify({
			arm: observation.arm,
			key: observation.key,
			facts: observation.facts,
			...(observation.metadata !== undefined ? { metadata: observation.metadata } : {}),
			provenance: {
				sourceDigest: installed.sourceDigest,
				runId: installed.runId,
				witnessId: installed.witnessId,
				occurrence,
			},
		})}\n`,
		"utf8",
	)
}
