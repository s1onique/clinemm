/**
 * ACT-CLINEMM-OPD-02-C7 W1b — FRESH INDEPENDENT DISJOINT REPLAY.
 *
 * Runs the REAL qualifying invocation TWICE. Each run derives its own owned
 * scratch directory, builds and executes BOTH oracles, acquires its own
 * observed collector result, and mints its own branded capability. The replay
 * then compares:
 *   - the committed subject identity and the derived input closure,
 *   - the observed SEMANTIC ROWS, with volatile run identities normalized,
 * rather than a stdout aggregate or a historical digest.
 *
 * A mismatch is a FAILURE: two invocations of the same committed subject must
 * produce the same semantic row set.
 */
const ti = await import("./opd02c7.trusted-invocation.ts")

const failures: string[] = []
const line = (...p: unknown[]): void => console.log(p.map((x) => String(x)).join(" "))

/** Normalize VOLATILE identities only: per-run occurrence tokens. */
const normalize = (s: string): string => s.replace(/occ_opd02c7_[A-Za-z0-9_]+/g, "occ")

const first = await ti.runC7QualifyingInvocation()
const second = await ti.runC7QualifyingInvocation()

for (const [label, o] of [["first", first], ["second", second]] as const) {
	line(
		`replay_${label} verdict=${o.capability.verdict} qualifying=${o.qualifying} branded=${ti.assertCapability(o.capability)} observed_raw_sha=${o.capability.observedRawSha256.slice(0, 12)} rows=${o.capability.observedRows.length}`,
	)
	if (!o.qualifying) failures.push(`REPLAY_${label.toUpperCase()}_NOT_QUALIFYING`)
	if (o.capability.verdict !== "ADMITTED_GREEN") failures.push(`REPLAY_${label.toUpperCase()}_VERDICT:${o.capability.verdict}`)
	if (!ti.assertCapability(o.capability)) failures.push(`REPLAY_${label.toUpperCase()}_UNBRANDED`)
	if (o.capability.compareDispatches !== 1) failures.push(`REPLAY_${label.toUpperCase()}_DISPATCHES:${o.capability.compareDispatches}`)
	if (o.capability.observedAcquisitions !== 1) failures.push(`REPLAY_${label.toUpperCase()}_ACQUISITIONS:${o.capability.observedAcquisitions}`)
}

const a = first.capability
const b = second.capability
if (a.subjectHead !== b.subjectHead) failures.push(`REPLAY_SUBJECT_HEAD:${a.subjectHead}!=${b.subjectHead}`)
if (a.subjectTree !== b.subjectTree) failures.push(`REPLAY_SUBJECT_TREE:${a.subjectTree}!=${b.subjectTree}`)

// The derived closure must be identical member-for-member.
if (a.closure.length !== b.closure.length) failures.push(`REPLAY_CLOSURE_LEN:${a.closure.length}!=${b.closure.length}`)
for (let i = 0; i < Math.min(a.closure.length, b.closure.length); i += 1) {
	const x = a.closure[i]
	const y = b.closure[i]
	if (x === undefined || y === undefined) continue
	if (x.path !== y.path || x.sha256 !== y.sha256) failures.push(`REPLAY_CLOSURE:${x.path}`)
}

// The family records must agree exactly.
if (a.families.length !== b.families.length) failures.push("REPLAY_FAMILY_LEN")
for (let i = 0; i < Math.min(a.families.length, b.families.length); i += 1) {
	const x = a.families[i]
	const y = b.families[i]
	if (x === undefined || y === undefined) continue
	if (JSON.stringify(x) !== JSON.stringify(y)) failures.push(`REPLAY_FAMILY:${x.family}`)
}

// THE SEMANTIC ROW COMPARISON, with volatile identities normalized.
if (a.observedRows.length !== b.observedRows.length) {
	failures.push(`REPLAY_ROW_COUNT:${a.observedRows.length}!=${b.observedRows.length}`)
}
const n = Math.min(a.observedRows.length, b.observedRows.length)
let identical = 0
for (let i = 0; i < n; i += 1) {
	const x = a.observedRows[i]
	const y = b.observedRows[i]
	if (x === undefined || y === undefined) continue
	const same =
		x.id === y.id && normalize(x.expected) === normalize(y.expected) && normalize(x.observed) === normalize(y.observed)
	if (same) identical += 1
	else failures.push(`REPLAY_ROW:${x.id}:first=${JSON.stringify(x.expected)}/${JSON.stringify(x.observed)}:second=${JSON.stringify(y.expected)}/${JSON.stringify(y.observed)}`)
}
line(
	`replay_rows_compared=${n} identical=${identical} mismatches=${n - identical} subject_head=${a.subjectHead} subject_tree=${a.subjectTree} observed_raw_equal=${a.observedRawSha256 === b.observedRawSha256}`,
)

for (const f of failures) console.error(`REPLAY_FAILURE ${f}`)
line(`REPLAY_FAILURES=${failures.length}`)
line(`REPLAY_ALL_PASS=${failures.length === 0}`)
if (failures.length > 0) process.exit(1)
