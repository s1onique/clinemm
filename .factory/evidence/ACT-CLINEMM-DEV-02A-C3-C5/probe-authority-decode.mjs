#!/usr/bin/env node
/**
 * ACT-CLINEMM-DEV-02A-C3-C5 — authority-bearing decoder probe.
 *
 * Drives the ACTUAL compiled Elm kernel through the ACTUAL port boundary
 * (`Elm.Main.init`, same sandboxing as `elm-bridge.ts:loadTaskWorkLedgerKernel`)
 * and reports what assurance representation the kernel COMMITS for each input
 * representation it is handed.
 *
 * Usage:
 *   node probe-authority-decode.mjs <kernel.js> <label>
 *
 * It never mutates repository state: every post is an in-memory Elm port
 * message. Output is one JSON document on stdout.
 */

import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"

const kernelPath = process.argv[2]
const label = process.argv[3] ?? "unlabelled"

function loadKernel(p) {
	const code = fs.readFileSync(p, "utf8")
	const evaluator = new Function("scope", `${code}; return this;`)
	const scoped = {}
	evaluator.call(scoped, scoped)
	return scoped.Elm.Main.init({}).ports
}

function sha256(p) {
	return crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex")
}

/** Post one operation; resolve with the first non-`ready` outbound message. */
function post(ports, operation, timeoutMs = 4000) {
	return new Promise((resolve, reject) => {
		const timer = setTimeout(() => reject(new Error(`no answer for ${operation.tag}`)), timeoutMs)
		const handler = (value) => {
			const message = value ?? {}
			if (message.kind === "ready") return
			clearTimeout(timer)
			resolve(message)
		}
		ports.outbound.subscribe(handler)
		ports.inbound.send(operation)
	})
}

/**
 * Elm's decode failure text embeds the WHOLE offending value, which makes a
 * machine-readable evidence file enormous. Only the trailing diagnostic line
 * is the classified failure reason.
 */
function classify(response) {
	if (response.kind !== "decode_error") return "accepted"
	const text = String(response.error ?? "")
	const lines = text
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.length > 0)
	return `decode_error: ${lines[lines.length - 1]}`
}

/** The benign transition used to round-trip a snapshot through the kernel. */
function benignPost(ports, snapshot, opId) {
	return post(ports, {
		tag: "checkpoint_item",
		opId,
		expectRevision: snapshot.revision,
		itemId: "b",
		checkpointId: `probe-${opId}`,
		summary: "probe",
		snapshot,
	})
}

const ports = loadKernel(kernelPath)

const BASE = {
	sessionId: "s-probe",
	taskId: "t-probe",
	objective: "probe objective",
	completionCondition: null,
	completionPolicy: "semantic_attestation_authorized",
	rootAssurance: "semantic_attestation",
	qualificationRequirement: "executable_qualification_required",
	items: [
		{ itemId: "a", title: "item A", assuranceRequirement: "executable_verification" },
		{ itemId: "b", title: "item B", assuranceRequirement: "host_verification" },
		{ itemId: "c", title: "item C", assuranceRequirement: "semantic_attestation" },
	],
}

const init = await post(ports, { tag: "initialize", ...BASE, opId: "init" })

const observed = {
	label,
	kernelPath,
	kernelSha256: sha256(kernelPath),
	initialsation: {
		kind: init.kind,
		error: init.error ?? null,
		committed: (init.model?.items ?? []).map((i) => ({
			itemId: i.itemId,
			assuranceRequirement: i.assuranceRequirement,
		})),
		completionPolicy: init.model?.completionPolicy ?? null,
		qualificationRequirement: init.model?.qualificationRequirement ?? null,
	},
	// K03 — encode/decode round trip for EVERY supported assurance value.
	roundTrip: [],
	// K04/K05 — explicitly present but unsupported/malformed representations.
	presentButInvalid: [],
}

if (init.kind === "state") {
	const baseSnapshot = init.model
	// A round-trip witness: hand the committed snapshot back as the base of a
	// benign transition and read back the assurance the kernel commits.
	for (const itemId of ["a", "b", "c"]) {
		const res = await benignPost(ports, baseSnapshot, `rt-${itemId}`)
		const item = (res.model?.items ?? []).find((i) => i.itemId === itemId)
		observed.roundTrip.push({
			inputRepresentation: baseSnapshot.items.find((i) => i.itemId === itemId).assuranceRequirement,
			decodeOutcome: classify(res),
			committedAuthorityRepresentation: item?.assuranceRequirement ?? null,
		})
	}

	// Now mutate the assurance field of one item in the snapshot to a
	// deliberately invalid representation and observe what the kernel commits.
	const invalidRepresentations = [
		["unknown_string", "super_attestation"],
		["null", null],
		["number", 42],
		["boolean", true],
		["array", ["executable_verification"]],
		["object", { kind: "executable_verification" }],
		["empty_string", ""],
	]
	for (const [kind, value] of invalidRepresentations) {
		const mutated = JSON.parse(JSON.stringify(baseSnapshot))
		const target = mutated.items.find((i) => i.itemId === "a")
		target.assuranceRequirement = value
		const res = await benignPost(ports, mutated, `inv-${kind}`)
		const item = (res.model?.items ?? []).find((i) => i.itemId === "a")
		observed.presentButInvalid.push({
			malformedKind: kind,
			inputRepresentation: value,
			decodeOutcome: classify(res),
			committedAuthorityRepresentation: item?.assuranceRequirement ?? null,
		})
	}
}

// K06 — genuine missing-field compatibility: remove the field entirely.
if (init.kind === "state") {
	const mutated = JSON.parse(JSON.stringify(init.model))
	const target = mutated.items.find((i) => i.itemId === "a")
	delete target.assuranceRequirement
	const res = await benignPost(ports, mutated, "absent-assurance")
	const item = (res.model?.items ?? []).find((i) => i.itemId === "a")
	observed.absentField = {
		decodeOutcome: classify(res),
		committedAuthorityRepresentation: item?.assuranceRequirement ?? null,
	}
}

process.stdout.write(`${JSON.stringify(observed, null, 2)}\n`)
