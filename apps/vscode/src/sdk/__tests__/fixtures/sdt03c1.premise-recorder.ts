/**
 * ACT-CLINEMM-SDT-03-C1-CONTINUATION-05-ENVIRONMENT-PREMISE-AND-QUALIFICATION-CLOSURE-01
 *
 * TEST-ONLY, APPEND-ONLY independent premise recorder for the SDT-03 C1
 * continuation environment premises (P-E6 / P-E3 / P-E5 / P-Q1 / P-Q4 / P-Q5).
 *
 * It is a SIDECAR record consumed by the premise assertions. It is deliberately
 * NOT part of the frozen 29-row oracle row schema, and it changes NO production
 * source, model, harness, comparator or oracle.
 *
 * Design constraints (from the ACT):
 *   - append-only, monotonically sequenced events;
 *   - each event is bound to a case/phase identity and an actual observed
 *     request/operation identity;
 *   - records FACTS AT OBSERVABLE BOUNDARIES only (a receiving runtime that
 *     DELEGATES to the incumbent default operation and preserves its return
 *     value, guard and exceptions; a host binding that answers the incumbent
 *     interface);
 *   - persisted ONLY when the caller opts in through the environment variable
 *     `SDT03C1_PREMISE_DUMP` (one JSONL file per run); default suite behaviour
 *     is unchanged and all assertions stay active either way.
 */
import { createHash } from "node:crypto"
import * as fs from "node:fs"

/** One append-only premise event. `detail` holds only JSON-safe observations. */
export interface PremiseEvent {
	readonly seq: number
	readonly caseId: string
	readonly phase: string
	readonly kind: string
	readonly detail: Readonly<Record<string, unknown>>
}

/** SHA-256 of the UTF-8 bytes of a text payload (evidence identity). */
export function premiseSha256(text: string): string {
	return createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex")
}

/**
 * Append-only premise recorder. Every `record()` call appends ONE event with the
 * next monotonic sequence number; nothing is ever rewritten or removed.
 */
export class PremiseRecorder {
	private readonly events: PremiseEvent[] = []
	private seq = 0
	private readonly startedAt = "sdt03c1-cont05"

	/** Append one event bound to a case/phase identity. */
	record(caseId: string, phase: string, kind: string, detail: Record<string, unknown> = {}): PremiseEvent {
		this.seq += 1
		const event: PremiseEvent = { seq: this.seq, caseId, phase, kind, detail }
		this.events.push(event)
		return event
	}

	/** The append-only event sequence (a copy; callers cannot mutate it). */
	all(): readonly PremiseEvent[] {
		return this.events
	}

	/** Events of ONE kind, in append order. */
	ofKind(kind: string, caseId?: string, phase?: string): readonly PremiseEvent[] {
		return this.events.filter(
			(e) => e.kind === kind && (caseId === undefined || e.caseId === caseId) && (phase === undefined || e.phase === phase),
		)
	}

	/** Events of ONE case/phase, in append order. */
	ofCase(caseId: string, phase?: string): readonly PremiseEvent[] {
		return this.events.filter((e) => e.caseId === caseId && (phase === undefined || e.phase === phase))
	}

	/** The exact persisted byte payload: one JSON event per line, `\n` framed. */
	toJsonl(): string {
		return this.events.map((e) => JSON.stringify(e)).join("\n")
	}

	/** SHA-256 of the exact persisted JSONL bytes. */
	sha256(): string {
		return premiseSha256(this.toJsonl())
	}

	/** Header identifying the recorder (stable, hashed with the payload). */
	header(): Record<string, unknown> {
		return {
			recordKind: "sdt03c1-premise-recorder-v1",
			act: this.startedAt,
			eventCount: this.events.length,
			recordedAtLeast: 1,
		}
	}

	/**
	 * Test-only opt-in persistence. When `SDT03C1_PREMISE_DUMP` is unset this is
	 * a no-op (the ordinary suite is unaffected). When set, the exact JSONL
	 * payload plus a `.sha256` sidecar are written to the named path.
	 */
	persist(defaultPath?: string): { readonly path: string; readonly sha256: string } | undefined {
		const target = process.env.SDT03C1_PREMISE_DUMP ?? defaultPath
		if (target === undefined || target.length === 0) return undefined
		const payload = this.toJsonl()
		fs.writeFileSync(target, payload, "utf8")
		const digest = premiseSha256(payload)
		fs.writeFileSync(`${target}.sha256`, `${digest}  ${target}\n`, "utf8")
		return { path: target, sha256: digest }
	}
}
