// smoke-test.mjs — load the compiled TWL kernel and drive a bounded event
// sequence to verify the JS interop shape, the inbound decoder, the outbound
// effect emission and the closed-tag enforcement.
//
// Diagnostic only. The authoritative invariants live in
// tests/TaskWorkLedgerTest.elm (elm-test) and in the TypeScript integration
// suite that drives this kernel through the production host bridge.

import fs from "node:fs"

const kernelPath = process.argv[2] || "vendor/task-work-ledger.js"
const code = fs.readFileSync(kernelPath, "utf8")

// Sandboxed namespace: never globalThis (that is where the completion-authority
// kernel lives; two Kernel scripts in one `Elm` global would crash Elm).
const namespace = {}
const evaluator = new Function("scope", code + "; return this;")
evaluator.call(namespace, namespace)
const Elm = namespace.Elm

if (!Elm?.Main || typeof Elm.Main.init !== "function") {
	console.error("FAIL: Elm.Main.init not exported")
	process.exit(2)
}

const ports = Elm.Main.init({}).ports
if (!ports.inbound || !ports.outbound) {
	console.error("FAIL: ports.inbound or ports.outbound missing")
	process.exit(2)
}

const received = []
const send = (value) => ports.inbound.send(value)
ports.outbound.subscribe((v) => {
	received.push(v)
	if (v.kind !== "ready") return
	// Drive a bounded sequence: initialize, select, checkpoint, quantum yield,
	// then a completion evaluation that MUST be held (work is unfinished).
	send({
		tag: "initialize",
		sessionId: "session-1",
		taskId: "task-1",
		objective: "produce a falsification report",
		roundLimit: 8,
		items: [{ itemId: "item-a", title: "gather evidence" }],
	})
	send({ tag: "select_item", expectRevision: 1, itemId: "item-a" })
	send({ tag: "observe_progress", expectRevision: 2, itemId: "item-a", evidenceRefs: ["grep:10-rows"], evidenceBearing: true })
	send({ tag: "observe_progress", expectRevision: 3, itemId: "item-a", evidenceRefs: ["grep:10-rows"], evidenceBearing: true })
	send({ tag: "checkpoint_item", expectRevision: 3, itemId: "item-a", checkpointId: "cp-1", summary: "matrix assembled", evidenceRefs: ["grep:10-rows"], nextAction: "verify matrix" })
	send({ tag: "yield_quantum", expectRevision: 4, itemId: "item-a", disposition: "yield" })
	send({ tag: "evaluate_completion" })
	send({ tag: "not_a_real_tag" })
})

setTimeout(() => {
	const states = received.filter((v) => v.kind === "state")
	const init = states[0]
	const noEffectIndex = states.findIndex((v) => v.effect?.kind === "no_effect")
	const duplicateEvidence = states[noEffectIndex]
	const beforeNoEffect = states[noEffectIndex - 1]
	const yieldState = states.find((v) => v.effect?.kind === "yield_to_parent")
	const completion = states.find((v) => v.effect?.kind === "hold_parent_completion")
	const decodeError = received.find((v) => v.kind === "decode_error")

	const checks = {
		ready: received.some((v) => v.kind === "ready"),
		initializedRevision1: init?.model?.revision === 1,
		duplicateEvidenceIsNoEffect: duplicateEvidence?.effect?.kind === "no_effect",
		duplicateEvidenceDidNotBumpRevision: duplicateEvidence?.model?.revision === beforeNoEffect?.model?.revision,
		yieldKeepsItemUnfinished: yieldState ? yieldState.model.items.find((i) => i.itemId === "item-a").state === "in_progress" : false,
		yieldPreservesCheckpoint: yieldState
			? yieldState.model.items.find((i) => i.itemId === "item-a").checkpoint?.checkpointId === "cp-1"
			: false,
		completionHeldWhileUnfinished: Boolean(completion),
		completionNotAuthorized: !states.some((v) => v.effect?.kind === "authorize_parent_completion"),
		unknownTagFailsClosed: Boolean(decodeError),
	}

	let failed = 0
	for (const [name, ok] of Object.entries(checks)) {
		console.log(`${ok ? "PASS" : "FAIL"} ${name}`)
		if (!ok) failed += 1
	}
	console.log(`effects: ${states.map((v) => v.effect?.kind).join(" -> ")}`)
	process.exit(failed === 0 ? 0 : 1)
}, 80)
