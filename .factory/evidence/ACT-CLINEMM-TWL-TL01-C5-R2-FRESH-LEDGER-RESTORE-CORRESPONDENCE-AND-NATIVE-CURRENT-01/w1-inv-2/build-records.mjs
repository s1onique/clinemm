import fs from "node:fs"

const EV = process.argv[2]
const WITNESS_LOG = process.argv[3] ?? "witness.rerun3.log"
const DISPATCH_LOG = process.argv[4] ?? "dispatch.coldgate.log"
const witness = fs.readFileSync(`${EV}/${WITNESS_LOG}`, "utf8").split("\n")
const disp = fs.readFileSync(`${EV}/${DISPATCH_LOG}`, "utf8").split("\n")

function parse(line, prefix) {
	const i = line.indexOf(prefix)
	if (i < 0) return null
	const body = line.slice(i + prefix.length)
	const o = {}
	for (const kv of body.split(";")) {
		const j = kv.indexOf("=")
		if (j < 0) continue
		o[kv.slice(0, j)] = kv.slice(j + 1)
	}
	return o
}
const keyOf = (o) => `req=${o.req};exec=${o.exec};ws=${o.ws};demo=${o.demo};local=true;occ=restore`
const w = {}
for (const l of witness) {
	const o = parse(l, "TL01C5R2|")
	if (o && o.case === "key") w[keyOf(o)] = o
}
const d = {}
for (const l of disp) {
	const o = parse(l, "TL01C5R2D|")
	if (o && o.case === "key-dispatch") d[keyOf(o)] = o
}

const keys = [...new Set([...Object.keys(w), ...Object.keys(d)])].sort()
const records = keys.map((k) => {
	const a = w[k] || {}
	const b = d[k] || {}
	return {
		key: k,
		requested: { exec: a.reqExec === "true", ws: a.reqWs === "true" },
		effective: { exec: a.effExec === "true", ws: a.effWs === "true" },
		firstAdmitted: a.firstAdmitted === "true",
		firstRoute: a.firstRoute === "true",
		afterDisposeRoute: a.afterDisposeRoute === "true",
		afterDisposeExec: a.afterDisposeExec === "true",
		afterDisposeWs: a.afterDisposeWs === "true",
		restoredAttached: a.restoredAttached === "true",
		route: a.route === "true",
		refusal: a.refusal || "",
		dispatch: {
			execBefore: Number(b.execBeforeGate || 0),
			execAfter: Number(b.execAfterGate || 0),
			dispatched: b.dispatched === "true",
			consumedOutcome: b.consumedOutcome || "unobserved",
			gatePermitted: b.gatePermitted === undefined ? null : b.gatePermitted === "true",
		},
	}
})

const out = {
	act: "ACT-CLINEMM-TWL-TL01-C5-R2-FRESH-LEDGER-RESTORE-CORRESPONDENCE-AND-NATIVE-CURRENT-01",
	phase: "W1",
	witnessLog: "witness.rerun2.log",
	dispatchLog: "dispatch.coldgate.log",
	records,
}
fs.writeFileSync(`${EV}/twelve-key-receiving-records.json`, JSON.stringify(out, null, 1))
console.log(`records=${records.length}`)
for (const r of records) {
	console.log(
		`${r.key} firstRoute=${r.firstRoute} route=${r.route} eff=${JSON.stringify(r.effective)} dispatched=${r.dispatch.dispatched} outcome=${r.dispatch.consumedOutcome}`,
	)
}
