/**
 * ACT-CLINEMM-OPD-01-C5 — CANONICAL FORMAL GATE INTEGRATION (versioned successor
 * of the C9 correspondence driver's prefix-based SEAM mapping).
 *
 * WHY THIS FILE EXISTS. The C9 driver mapped the production-seam witnesses onto
 * obligations with a TITLE PREFIX table (`SEAM_MAP`) and accepted the corpus on
 * `assertions.length >= 33 && failed === 0`. That is insufficient for a formal
 * gate: a substituted witness with the same total count, a skipped/pending test,
 * a duplicate result or an unmapped passing case could ride on an unrelated
 * green case. This module freezes the EXACT 33-witness expected roster (stable
 * case ID + exact file + exact `it` title + one explicit obligation mapping) and
 * exposes ONE validator the native stage and its control tests share. The
 * validator requires the EXACT set with multiplicity 1 and status `passed`.
 *
 * The roster is the authority: an observed result NOT in this roster is rejected
 * (never silently counted) and a skipped/todo/pending/failed result is rejected.
 */

export interface OpdWitnessSpec {
	/** Stable case identity used in receipts and controls. */
	readonly id: string
	/** Repository-relative test file that owns the witness. */
	readonly file: string
	/** EXACT Vitest `it` title (file + title is the unambiguous witness identity). */
	readonly title: string
	/** One explicit theorem/behavior/control mapping. */
	readonly obligation: string
}

const C5 = "apps/vscode/src/sdk/__tests__/opd01c3c5.controller-ui-authority.test.ts"
const C7 = "apps/vscode/src/sdk/__tests__/opd01c3c7.owner-adoption-terminal-admission.test.ts"
const C8 = "apps/vscode/src/sdk/__tests__/opd01c3c8.terminal-admission-atomicity.test.ts"
const C9 = "apps/vscode/src/sdk/__tests__/opd01c3c9.frozen-subject-correspondence.test.ts"

export const OPD_EXPECTED_WITNESSES: readonly OpdWitnessSpec[] = [
	// ---- C3-C5 (8): F-C selected publication / non-interference ----
	{
		id: "C1",
		file: C5,
		title: "C1: the REAL producer's applied stagnation stop reaches the published controller state with the exact valid detail",
		obligation: "F-C / QF9 selected publication (real SdkController)",
	},
	{
		id: "C2",
		file: C5,
		title: "C2: a late A terminal event cannot stop or mislabel current B streaming in the same session",
		obligation: "F-C owner-switch non-interference",
	},
	{
		id: "R2",
		file: C5,
		title: "R2: independent identity binds B's runId; stale A is rejected; B's own terminal completes with B's cause and occurrence",
		obligation: "F-A1/R2 current-owner conservation",
	},
	{
		id: "C3",
		file: C5,
		title: "C3: a deferred marker commits no phase; the policy release commits the known reason; an obsolete marker cannot claim the current reason",
		obligation: "F-A2 deferred admission/marker release",
	},
	{
		id: "C3-obsolete",
		file: C5,
		title: "C3 obsolete marker: a newer epoch discards the deferred marker — it cannot claim the current reason or alter the phase",
		obligation: "F-A2 obsolete marker discard",
	},
	{
		id: "C4",
		file: C5,
		title: "C4: controller.cancelTask() commits operator_interruption and replaces a prior stagnation reason",
		obligation: "F-C legitimate operator cancel publication",
	},
	{
		id: "C4-negative",
		file: C5,
		title: "C4 negative: a FOREIGN session event cannot manufacture a diagnosis or change the active phase",
		obligation: "F-C foreign-session non-interference",
	},
	{
		id: "C4-unknown",
		file: C5,
		title: "C4 unknown interruption: an interrupted done with no retained applied evidence degrades to unavailable",
		obligation: "F-C unknown interruption degrades to unavailable",
	},
	// ---- C3-C7 (12): F-A3 owner adoption / F-A1 terminal admission ----
	{
		id: "O2",
		file: C7,
		title: "O2: A accepted, B supersedes into pending-start; delayed A start + A terminal cannot acquire B's authority; authentic B succeeds",
		obligation: "F-A3 displaced predecessor rejected",
	},
	{
		id: "O3",
		file: C7,
		title: "O3: B genuinely bound; delayed A start then A terminal cannot rebind/publish B as A; the legitimate B terminal wins",
		obligation: "F-A3 bound successor cannot be rebound",
	},
	{
		id: "T1a",
		file: C7,
		title: "T1a: a stale identified INTERRUPTED terminal is rejected against a bound successor",
		obligation: "F-A1 stale interrupted terminal rejected (bound)",
	},
	{
		id: "T1b",
		file: C7,
		title: "T1b: a stale identified INTERRUPTED terminal is rejected during the pre-bind interval",
		obligation: "F-A1 stale interrupted terminal rejected (pre-bind)",
	},
	{
		id: "T1c",
		file: C7,
		title: "T1c: a stale identified ORDINARY terminal is rejected against a bound successor",
		obligation: "F-A1 stale ordinary terminal rejected (bound)",
	},
	{
		id: "T1d",
		file: C7,
		title: "T1d: a stale identified ORDINARY terminal is rejected during the pre-bind interval",
		obligation: "F-A1 stale ordinary terminal rejected (pre-bind)",
	},
	{
		id: "T2a",
		file: C7,
		title: "T2a: an identified current terminal with no own applicable diagnostic evidence completes the lifecycle with unavailable diagnosis",
		obligation: "F-A1 admitted terminal progresses without evidence",
	},
	{
		id: "T2b",
		file: C7,
		title: "T2b: an UNIDENTIFIED terminal is NOT admitted against a bound successor (missing provenance is not lifecycle authority)",
		obligation: "F-A1 unidentified terminal rejected against bound successor",
	},
	{
		id: "T2c",
		file: C7,
		title: "T2c: legacy/unbound compatibility — an unidentified terminal with no accepted owner (idle) still degrades to unavailable",
		obligation: "F-A1 legacy/unbound compatibility",
	},
	{
		id: "O4a",
		file: C7,
		title: "O4a: a legitimate repeated iteration_start for the SAME current run stays valid; its terminal applies",
		obligation: "F-A3 repeated current iteration valid",
	},
	{
		id: "O4b",
		file: C7,
		title: "O4b: a genuine next activation (via pending_prompt supersession) acquires and closes its own lifecycle",
		obligation: "F-A3 genuine next activation via supersession",
	},
	{
		id: "T3",
		file: C7,
		title: "T3: a superseded deferred A marker cannot mutate current B; a current B marker still releases",
		obligation: "F-A2 obsolete marker release preserves current state",
	},
	// ---- C3-C8 (10): A1/A2/A3 admission atomicity ----
	{
		id: "A1a",
		file: C8,
		title: "A1a: stale identified aborted + ordinary + unidentified terminals leave a BOUND successor's translator/running/phase/seq/writer/publication untouched; duplicate delivery cannot alter that; genuine B completes with its own occurrence",
		obligation: "F-A1 admission before current-owner mutation",
	},
	{
		id: "A1b",
		file: C8,
		title: "A1b positive control: a valid identified current terminal without own diagnostic evidence still completes with `unavailable`",
		obligation: "F-A1 positive control admitted terminal completes",
	},
	{
		id: "A2a",
		file: C8,
		title: "A2a: a stale A terminal delivered while the Q5 deferral condition holds around a BOUND B must NOT deposit/replace a marker or publish interruption state on release",
		obligation: "F-A2 rejected terminal deposits nothing",
	},
	{
		id: "A2b",
		file: C8,
		title: "A2b positive control: a legitimate B marker deposited under B's admitted generation survives a stale A terminal and releases B's own outcome",
		obligation: "F-A2 positive control admitted deposit binds accepted generation",
	},
	{
		id: "A2c",
		file: C8,
		title: "A2c: during a pending-start interval (no accepted occurrence) a terminal under the deferral condition deposits no marker that could later adopt that generation; release stays a no-op",
		obligation: "F-A2 pending-start deposits no marker",
	},
	{
		id: "A2d",
		file: C8,
		title: "A2d carried-forward C7 T3: an obsolete pre-existing A marker is discarded on release after B supersedes; B stays streaming",
		obligation: "F-A2 obsolete marker discard on release",
	},
	{
		id: "A3a",
		file: C8,
		title: "A3a genuine-order control: A→B→pending C — the displaced immediate predecessor B cannot acquire C's pending authority; authentic C start binds and completes with C's own outcome",
		obligation: "F-A3 displaced predecessor rejected (genuine order)",
	},
	{
		id: "A3b",
		file: C8,
		title: "A3b genuine-order control: two successive supersessions before ANY start binds — authentic C start binds and completes",
		obligation: "F-A3 admissible arrival binds authentic successor",
	},
	{
		id: "A3-excl",
		file: C8,
		title: "A3-excl executed control at the genuine producer boundary: a real runtime emits an occurrence's iteration_start ONLY while that occurrence is its current run; a successor's turn-started is emitted only after the predecessor's run finished; the event snapshot identity equals the producer's live snapshot identity",
		obligation: "F-A3 producer transport exclusion of older start",
	},
	{
		id: "A3c",
		file: C8,
		title: "A3c positive control: a legitimate repeated iteration_start for the SAME bound run stays valid; its terminal applies",
		obligation: "F-A3 positive control repeated current iteration valid",
	},
	// ---- C3-C9 (3): E1 transport premise / E2 isolated necessity ----
	{
		id: "E1",
		file: C9,
		title: "E1: a single real runtime driven A→B→C through the REAL subscribe→adapter→ingress path: activation (pending_prompt_submitted) supersedes BEFORE the authentic start binds, the accepted owner tracks the producer's live run identity, and the producer never emits an occurrence's start after it finished",
		obligation: "F-A3 source-mapped producer/activation transport premise (E1)",
	},
	{
		id: "E2-a",
		file: C9,
		title: "E2-a isolated pending-start discriminator: fresh Controller with no accepted occurrence; a terminal during pending-start under the Q5 deferral condition deposits NO marker, mutates NO current-owner state, and release stays a no-op",
		obligation: "F-A2 isolated pending-start necessity discriminator (negative)",
	},
	{
		id: "E2-b",
		file: C9,
		title: "E2-b paired positive control: a legitimate B marker (admitted generation, B occurrence) deposited under the Q5 deferral condition survives a stale A terminal and releases B's own reason/occurrence",
		obligation: "F-A2 paired positive control (isolated)",
	},
]

/** The historical expected cardinality (33) — a cross-check, NEVER the acceptance criterion. */
export const OPD_EXPECTED_WITNESS_COUNT = OPD_EXPECTED_WITNESSES.length

export interface WitnessObservation {
	/** Repository-relative test file. */
	readonly file: string
	/** Exact `it` title. */
	readonly title: string
	/** Raw Vitest status: `passed` | `failed` | `pending` | `skipped` | `todo` ... */
	readonly status: string
}

export interface WitnessSetVerdict {
	readonly ok: boolean
	readonly expectedCount: number
	readonly observedCount: number
	readonly matchedIds: readonly string[]
	readonly missingIds: readonly string[]
	readonly duplicateIds: readonly string[]
	readonly unexpected: readonly string[]
	readonly nonPassed: readonly string[]
	readonly malformed: readonly string[]
	readonly reasons: readonly string[]
}

/** A malformed Vitest JSON report (fail-closed — no silent fallback). */
export class WitnessReportSchemaError extends Error {}

function normalizeFile(file: string): string {
	// Vitest reports absolute paths; normalize to a repo-relative POSIX path.
	const norm = file.replace(/\\/g, "/")
	const marker = "/apps/vscode/"
	const idx = norm.indexOf(marker)
	if (idx >= 0) return `apps/vscode/${norm.slice(idx + marker.length)}`
	return norm
}

function identity(file: string, title: string): string {
	return `${normalizeFile(file)}\u0000${title}`
}

/**
 * The ONE exact-witness-set validator shared by the native OPD stage and its
 * integration controls. It refuses:
 *   - a missing expected witness (ANY missing id);
 *   - a duplicate observed identity OR a duplicate expected id;
 *   - an unexpected/unknown observed witness (never silently counted);
 *   - any expected witness whose observed status is not exactly `passed`;
 *   - a malformed observation (empty file/title/status).
 * Total count is reported for information; the verdict is decided by the EXACT
 * set/multiplicity and per-witness status, never by a count threshold.
 */
export function validateWitnessSet(
	expected: readonly OpdWitnessSpec[],
	observed: readonly WitnessObservation[],
): WitnessSetVerdict {
	const reasons: string[] = []
	const malformed: string[] = []

	const expectedByIdentity = new Map<string, OpdWitnessSpec>()
	const duplicateExpected: string[] = []
	for (const spec of expected) {
		const key = identity(spec.file, spec.title)
		if (expectedByIdentity.has(key)) duplicateExpected.push(spec.id)
		else expectedByIdentity.set(key, spec)
	}
	if (duplicateExpected.length > 0) {
		reasons.push(`duplicate expected witness identities: ${duplicateExpected.join(", ")}`)
	}

	const seenIds = new Set<string>()
	const dupIds: string[] = []
	for (const spec of expected) {
		if (seenIds.has(spec.id)) dupIds.push(spec.id)
		else seenIds.add(spec.id)
	}
	if (dupIds.length > 0) reasons.push(`duplicate expected witness ids: ${dupIds.join(", ")}`)

	const observedKeys = new Map<string, number>()
	const observedStatus = new Map<string, string>()
	for (const o of observed) {
		if (
			!o ||
			typeof o.file !== "string" ||
			typeof o.title !== "string" ||
			typeof o.status !== "string" ||
			o.file.length === 0 ||
			o.title.length === 0 ||
			o.status.length === 0
		) {
			malformed.push(JSON.stringify(o))
			continue
		}
		const key = identity(o.file, o.title)
		observedKeys.set(key, (observedKeys.get(key) ?? 0) + 1)
		observedStatus.set(key, o.status)
	}
	if (malformed.length > 0) reasons.push(`malformed witness observation(s): ${malformed.join(", ")}`)

	const matchedIds: string[] = []
	const missingIds: string[] = []
	const duplicateIds: string[] = []
	const nonPassed: string[] = []
	const unexpected: string[] = []

	for (const spec of expected) {
		const key = identity(spec.file, spec.title)
		const count = observedKeys.get(key) ?? 0
		if (count === 0) missingIds.push(spec.id)
		else if (count > 1) duplicateIds.push(spec.id)
		else matchedIds.push(spec.id)
		const status = observedStatus.get(key)
		if (count > 0 && status !== "passed") nonPassed.push(`${spec.id}=${status ?? "?"}`)
	}

	for (const key of observedKeys.keys()) {
		if (!expectedByIdentity.has(key)) {
			const [file, title] = key.split("\u0000")
			unexpected.push(`${file}::${(title ?? "").slice(0, 80)}`)
		}
	}

	if (missingIds.length > 0) reasons.push(`missing expected witnesses: ${missingIds.join(", ")}`)
	if (duplicateIds.length > 0) reasons.push(`duplicate observed witnesses: ${duplicateIds.join(", ")}`)
	if (unexpected.length > 0) reasons.push(`unexpected/unknown witnesses: ${unexpected.join(", ")}`)
	if (nonPassed.length > 0) reasons.push(`non-passed witnesses: ${nonPassed.join(", ")}`)

	return {
		ok: reasons.length === 0,
		expectedCount: expected.length,
		observedCount: observed.length,
		matchedIds,
		missingIds,
		duplicateIds,
		unexpected,
		nonPassed,
		malformed,
		reasons,
	}
}

/**
 * Parse a Vitest JSON report into witness observations. FAIL-CLOSED: a report
 * that is not the expected `{ testResults: [{ name, assertionResults: [...] }] }`
 * shape throws `WitnessReportSchemaError` — it is never read as "zero tests, so
 * nothing failed".
 */
export function parseVitestWitnessReport(text: string): WitnessObservation[] {
	let parsed: unknown
	try {
		parsed = JSON.parse(text)
	} catch (error) {
		throw new WitnessReportSchemaError(
			`vitest report is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
		)
	}
	const root = parsed as { testResults?: unknown }
	if (!root || !Array.isArray(root.testResults)) {
		throw new WitnessReportSchemaError("vitest report lacks a testResults array")
	}
	if (root.testResults.length === 0) {
		throw new WitnessReportSchemaError(
			"vitest report carries zero test files (a default suite that excludes the dedicated fixtures is not qualification)",
		)
	}
	const observations: WitnessObservation[] = []
	for (const fileResult of root.testResults as unknown[]) {
		const fr = fileResult as { name?: unknown; assertionResults?: unknown }
		if (!fr || typeof fr.name !== "string" || !Array.isArray(fr.assertionResults)) {
			throw new WitnessReportSchemaError("vitest report file entry lacks name/assertionResults")
		}
		for (const assertion of fr.assertionResults as unknown[]) {
			const a = assertion as { title?: unknown; status?: unknown }
			if (!a || typeof a.title !== "string" || typeof a.status !== "string") {
				throw new WitnessReportSchemaError("vitest report assertion entry lacks title/status")
			}
			observations.push({ file: fr.name, title: a.title, status: a.status })
		}
	}
	return observations
}