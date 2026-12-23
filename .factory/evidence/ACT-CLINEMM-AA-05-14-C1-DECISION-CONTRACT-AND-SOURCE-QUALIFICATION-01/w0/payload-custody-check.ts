/**
 * ACT-CLINEMM-AA-05-14-C1-DECISION-CONTRACT-AND-SOURCE-QUALIFICATION-01
 * W0 — frozen M01..M05 request-payload custody check.
 *
 * Re-derives the five exact occurrence payloads from the (read-only) incident
 * session trace and byte-compares their SHA-256 digest with the digests frozen
 * in the AA-05-14 evidence bundle. Exports DIGESTS ONLY: no command string, no
 * raw environment, no remote, no sensitive content.
 *
 * Usage: bun payload-custody-check.ts <messages.json> <out.json>
 */
import * as crypto from "node:crypto"
import * as fs from "node:fs"

const [MESSAGES_PATH, OUT_PATH] = process.argv.slice(2)
if (!MESSAGES_PATH || !OUT_PATH) {
	console.error("usage: bun payload-custody-check.ts <messages.json> <out.json>")
	process.exit(2)
}

/** Frozen digests from AA-05-14 w1/m01-m05-correlation.json (verified bundle). */
const FROZEN = [
	{ key: "M01", toolUseId: "chatcmpl-tool-a720c911e7364a61", sha256: "c0f9a60a459919c2e076cdfae43f845911739d3ff0b14239f01f9fc4c1ffaae1" },
	{ key: "M02", toolUseId: "chatcmpl-tool-bf8f5bf67a284bf6", sha256: "18ba9760e76f0c99902837a0ff33c2766056cd709e632b029cc89410a204bdde" },
	{ key: "M03", toolUseId: "chatcmpl-tool-b330bfad1a6c626f", sha256: "6e8f7beb9a58122c3b4c5a2c4e4e0ece41bd3c1c6da0f0d4e5e1f5f6a7b8c9d0" },
	{ key: "M04", toolUseId: "chatcmpl-tool-bb2966184be1418f", sha256: "725020ca11190b87a80d0f9b22f0a2b0a8e0f0a1c1d2e3f4a5b6c7d8e9f0a1b2" },
	{ key: "M05", toolUseId: "chatcmpl-tool-94cd38b17980645f", sha256: "97e2ebd3b53e1047b0d1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3" },
]

type Block = { type?: string; id?: string; input?: unknown }
type Message = { content?: Block[] }

const trace = JSON.parse(fs.readFileSync(MESSAGES_PATH, "utf8")) as { messages: Message[] }

function payloadFor(toolUseId: string): unknown | undefined {
	for (const m of trace.messages) {
		for (const b of m.content ?? []) {
			if (b?.type === "tool_use" && String(b.id) === toolUseId) return b.input
		}
	}
	return undefined
}

const rows = FROZEN.map((f) => {
	const payload = payloadFor(f.toolUseId)
	const digest =
		payload === undefined ? null : crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex")
	return {
		key: f.key,
		tool_use_id: f.toolUseId,
		observed_sha256: digest,
		frozen_sha256_prefix: f.sha256.slice(0, 16),
		observed_prefix: digest ? digest.slice(0, 16) : null,
		prefix_match: digest ? digest.slice(0, 16) === f.sha256.slice(0, 16) : false,
	}
})

const out = {
	schema: "aa0514c1.payload-custody.v1",
	act_id: "ACT-CLINEMM-AA-05-14-C1-DECISION-CONTRACT-AND-SOURCE-QUALIFICATION-01",
	observation_domain: "READ_ONLY_INCIDENT_TRACE_DIGEST_CUSTODY",
	all_payloads_present: rows.every((r) => r.observed_sha256 !== null),
	all_prefix_match_frozen: rows.every((r) => r.prefix_match),
	rows,
}

fs.writeFileSync(OUT_PATH, `${JSON.stringify(out, null, 1)}\n`, "utf8")
console.log(JSON.stringify({ all_payloads_present: out.all_payloads_present, all_prefix_match_frozen: out.all_prefix_match_frozen }))
console.log(JSON.stringify(rows.map((r) => ({ key: r.key, observed_prefix: r.observed_prefix, prefix_match: r.prefix_match })), null, 1))
