// discriminator.mjs — C01 older-reader compatibility discriminator.
//
// Loads a compiled TWL worker (old = pre-B, new = current), sends the
// relative-shaped v3 snapshot through the ACTUAL `restore_snapshot` path
// (Codec.modelDecoder), and prints the semantic readback of one item.
//
// Usage: bun discriminator.mjs <reader.js> <snapshot.json>
import fs from "node:fs"

const readerPath = process.argv[2]
const snapshotPath = process.argv[3]

const code = fs.readFileSync(readerPath, "utf8")
const snapshot = JSON.parse(fs.readFileSync(snapshotPath, "utf8"))

// Sandboxed namespace (never globalThis) — same convention as smoke-test.mjs.
const namespace = {}
const evaluator = new Function("scope", code + "; return this;")
evaluator.call(namespace, namespace)
const Elm = namespace.Elm

const ports = Elm.Main.init({}).ports

const result = {
	reader: readerPath,
	snapshotSchemaVersion: snapshot.schemaVersion,
}

ports.outbound.subscribe((v) => {
	if (v.kind === "ready") {
		ports.inbound.send({ tag: "restore_snapshot", snapshot, opId: "c01#1" })
		return
	}
	if (v.kind === "decode_error") {
		result.outcome = "DECODE_ERROR"
		result.decodeError = v.error
		console.log(JSON.stringify(result, null, 2))
		process.exit(0)
	}
	if (v.kind === "state") {
		result.outcome = v.refused ? "REFUSED" : "ACCEPTED"
		if (v.refused) result.refused = v.refused
		const item = v.model.items.find((x) => x.itemId === "i1")
		if (item) {
			const receipt = item.receipts[0] || null
			result.readbackItemCriterion = item.criterion === undefined ? "<ABSENT>" : item.criterion
			result.readbackReceipt = receipt
				? {
						receiptId: receipt.receiptId,
						source: receipt.source,
						verdict: receipt.verdict,
						criterion: receipt.criterion === undefined ? "<ABSENT>" : receipt.criterion,
						relativeResult: receipt.relativeResult === undefined ? "<ABSENT>" : receipt.relativeResult,
						relativeBinding: receipt.relativeBinding === undefined ? "<ABSENT>" : receipt.relativeBinding,
					}
				: null
		}
		result.modelItemCount = v.model.items.length
		console.log(JSON.stringify(result, null, 2))
		process.exit(0)
	}
})
