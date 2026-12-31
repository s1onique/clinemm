import * as mod from "./preimage-context-accounting-report.ts"

const K = { state: "single", attemptCount: 1, value: 90 } as const

const rec = mod.recordContextAccountingObservation
const cut = mod.cutHostContextAccountingReportForSession
const peek = mod.resolveContextAccountingReportForSession
const render = mod.renderContextAccountingSection

function show(label: string, report: any) {
	const s = report?.snapshot
	console.log(
		label,
		JSON.stringify({
			coverage: report?.coverage,
			logicalRequests: s?.logicalRequests,
			inclusiveTotal: s?.reportedInput?.inclusiveTotal,
			occupancyCoverage: s?.occupancy?.coverage,
			lastValue: s?.occupancy?.lastValue,
			peakValue: s?.occupancy?.peakValue,
			knownObservations: s?.occupancy?.knownObservations,
			unknownObservations: s?.occupancy?.unknownObservations,
			overflow: s?.overflow,
			compactions: s?.compactions,
		}),
	)
}

// R01 known-then-absent
rec("r01-subject", { occurrenceKey: "req-1", reportedInputTotal: 100, requestOccupancy: K as any, effectiveCapacity: 500 })
rec("r01-subject", { occurrenceKey: "req-2", reportedInputTotal: 200 })
show("R01", cut("r01-subject"))

// R02 cut-then-late-then-recut
rec("r02-subject", { occurrenceKey: "req-1", reportedInputTotal: 100 })
const first = cut("r02-subject")
show("R02-first", first)
rec("r02-subject", { occurrenceKey: "req-2", reportedInputTotal: 999 })
const second = cut("r02-subject")
show("R02-second", second)

// R03 resolve-then-add
rec("r03-subject", { occurrenceKey: "req-1", reportedInputTotal: 100 })
peek("r03-subject")
rec("r03-subject", { occurrenceKey: "req-2", reportedInputTotal: 999 })
show("R03", cut("r03-subject"))

// R04 stage enrichment
rec("r04-subject", { occurrenceKey: "req-X", reportedInputTotal: 100 })
rec("r04-subject", { occurrenceKey: "req-X", reportedInputTotal: 100, requestOccupancy: K as any, effectiveCapacity: 500 })
show("R04", cut("r04-subject"))

// R05 unobserved scope
const r05 = cut("r05-never-observed")
show("R05", r05)
console.log(
	"R05-render-lines",
	JSON.stringify(render(r05.snapshot).split("\n").filter((l) => /logical requests|compaction/i.test(l))),
)

// R06 overflow
for (let i = 0; i < 4097; i += 1) {
	rec("r06-subject", {
		occurrenceKey: `occ-${i}`,
		reportedInputTotal: 1,
		requestOccupancy: K as any,
		effectiveCapacity: 500,
	})
}
show("R06", cut("r06-subject"))
