/**
 * ACT-CLINEMM-TWL-HEADER-PROGRESS-01 — the CANONICAL TWL progress wire type.
 *
 * ONE type, shared by the extension host and the webview. The host derives
 * it (see `src/sdk/task-work-ledger/progress-projection.ts`) and publishes it
 * on the existing state boundary; the webview renders it. Because both
 * sides speak the same type, the renderer can consume the projection
 * WITHOUT reconstructing any domain semantics — it cannot re-interpret what
 * "settled" or "outstanding" means, because it is handed the answer.
 *
 * The value is EPHEMERAL derived data: it is never persisted, never
 * independently synchronized, and never the source of an engineering
 * decision. Deleting the renderer leaves TWL execution semantics unchanged.
 */

/** The lifecycle phase a ledger is in, as the kernel reports it. */
export type TwlProgressPhase = "active" | "suspended" | "terminal"

/**
 * A MEASUREMENT — either a value the ledger actually published, or an
 * EXPLICIT statement that the value could not be measured.
 *
 * WHY THIS IS A UNION AND NOT A NUMBER. A plain `number` cannot distinguish
 * "zero obligations" from "the count could not be read". Collapsing the two
 * is how a presentation projection ends up FABRICATING a determinate
 * progress bar: a missing count silently becomes `0`, and `0` renders as a
 * real, honest-looking measurement. The union makes the unavailable case a
 * first-class value that must be handled explicitly — by the publisher,
 * which must not publish a determinate ratio over it, and by the renderer,
 * which must not draw a determinate fill over it.
 *
 * `reason` is a stable anomaly identifier (never free prose), so a consumer
 * can distinguish "the kernel did not publish this count" from "the count was
 * published but is invalid".
 */
export type TwlMeasurement =
	| { readonly status: "known"; readonly value: number }
	| { readonly status: "unavailable"; readonly reason: string }

/** A measurement the ledger published. */
export function twlKnown(value: number): TwlMeasurement {
	return { status: "known", value }
}

/** A measurement that could NOT be taken, with the reason why. */
export function twlUnavailable(reason: string): TwlMeasurement {
	return { status: "unavailable", reason }
}

/** The numeric value of a measurement, or `null` when it is unavailable. */
export function twlMeasurementValue(measurement: TwlMeasurement): number | null {
	return measurement.status === "known" ? measurement.value : null
}

/**
 * Whether the TASK WORK LEDGER authority could be read for this task.
 *
 * `disabled` is NOT a member: TWL being disabled for a task is represented
 * by the ABSENCE of the progress value on the state payload (no ledger is
 * bound to that session). `unavailable` means a ledger IS bound but its
 * committed model could not be read, so no measurement may be published.
 * The two are deliberately distinguishable: "this task does not use the
 * ledger" and "the ledger exists but cannot be read" are different facts.
 */
export type TwlProgressAuthority = "available" | "unavailable"

/**
 * How the ledger's obligations are accounted for. The buckets PARTITION the
 * ledger's items, so their sum is the total obligation count.
 */
export interface TwlProgressObligations {
	/** Every obligation in the ledger, whatever its state. */
	readonly total: TwlMeasurement
	/** Successfully disposed obligations: host-verified plus model-attested. */
	readonly settled: TwlMeasurement
	/** Dispositions established by a correlated HOST observation. */
	readonly verified: TwlMeasurement
	/** Dispositions established by an evidence-backed MODEL attestation. */
	readonly attested: TwlMeasurement
	/** Explicitly withdrawn scope: terminal, but never a settlement. */
	readonly withdrawn: TwlMeasurement
	/** Still-mandatory work (anything not dispositioned). */
	readonly outstanding: TwlMeasurement
	/** Outstanding work whose state is `blocked`. */
	readonly blocked: TwlMeasurement
	/** Outstanding obligations that were DECOMPOSED into children. */
	readonly decomposed: TwlMeasurement
}

/**
 * The execution quantum — SCHEDULING accounting, reported separately from
 * engineering progress.
 */
export interface TwlProgressQuantum {
	readonly roundsUsed: TwlMeasurement
	readonly roundLimit: TwlMeasurement
	/** Rounds still available, or `null` when it cannot be computed. */
	readonly roundsRemaining: number | null
}

/**
 * The SETTLEMENT measurement — the determinate ratio, or an explicit refusal
 * to publish one.
 *
 * A `known` settlement is published ONLY when the ledger's counts are
 * readable, non-negative and CONSERVING. Anything else yields `unavailable`
 * with a reason: invalid accounting is never clamped into an apparently
 * valid percentage (a `150%` bar is a fabrication, not a rounding).
 */
export type TwlSettlement =
	| { readonly status: "known"; readonly ratio: number; readonly percent: number }
	| { readonly status: "unavailable"; readonly reason: string }

/**
 * The immutable progress value. Every field is `readonly` and every nested
 * collection is frozen, so a consumer cannot mutate the shared view.
 */
export interface TwlProgress {
	/** The session this ledger belongs to (task isolation). */
	readonly sessionId: string
	/** The task this ledger belongs to (task isolation). */
	readonly taskId: string
	/** The committed model revision this view was derived from. */
	readonly revision: number
	/** The snapshot schema version of the derived model. */
	readonly schemaVersion: number
	/**
	 * Whether the ledger's committed model could be read at all. When it is
	 * `unavailable`, no determinate measurement may be published — the
	 * renderer must not draw a fill.
	 */
	readonly authority: TwlProgressAuthority
	readonly phase: TwlProgressPhase
	readonly obligations: TwlProgressObligations
	/**
	 * The determinate settlement ratio, or an EXPLICIT refusal to publish
	 * one. There is no `0`-for-unknown shortcut: an unavailable settlement is
	 * never rendered as a determinate percentage.
	 */
	readonly settlement: TwlSettlement
	readonly quantum: TwlProgressQuantum
	/** The title of the item that currently owns the quantum, if any. */
	readonly currentItem: string | null
	/** The checkpoint summary of the first outstanding item, if any. */
	readonly currentCheckpoint: string | null
	/** The ledger's terminal disposition, when it is terminal. */
	readonly terminal: string | null
	/**
	 * The identities of the still-mandatory obligations, as the kernel
	 * published them. This is the EFFECTIVE SCOPE — the kernel's own
	 * `mandatoryOutstanding`, never a scope re-derived here.
	 */
	readonly mandatoryOutstanding: readonly string[]
	/**
	 * Accounting defects detected in the projection, sorted and bounded.
	 * An empty list means the counts conserve.
	 */
	readonly anomalies: readonly string[]
}
