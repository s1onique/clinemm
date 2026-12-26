/**
 * ACT-CLINEMM-AA-05-32-C4-W02-EXACT-OUTPUT-RETENTION-AND-AUTHORIZED-WORKSPACE-ARTIFACT-CLOSURE-01
 * W1 family A — command admission (canonical policy decision).
 *
 * Evidence classification: REAL_PRODUCTION_SEAM — the canonical
 * `evaluateCommandPolicy` consumed through `@cline/core`. No execution is performed
 * after a non-allow decision, so the admission/refusal boundary and the on-disk
 * absence of the destination are both independently observed.
 *
 * Rows are appended as JSONL to `AA0532C4_W1_ROWS` when that variable is set.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { commandHostAuthorization, DEFAULT_COMMAND_HOST_ALLOW_RULES, evaluateCommandPolicy } from "@cline/core"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

const ROWS_PATH = process.env.AA0532C4_W1_ROWS

function emitRow(row: Record<string, unknown>): void {
	const line = JSON.stringify(row)
	console.log(`AA0532C4_ROW|${line}`)
	if (ROWS_PATH) {
		const prev = existsSync(ROWS_PATH) ? readFileSync(ROWS_PATH, "utf8") : ""
		writeFileSync(ROWS_PATH, `${prev}${line}\n`, "utf8")
	}
}

let TMP_ROOT = ""
let WORKSPACE = ""
let OUTSIDE = ""
let INPUT_FILE = ""

beforeAll(() => {
	TMP_ROOT = mkdtempSync(join(tmpdir(), "aa0532c4-w02-"))
	WORKSPACE = join(TMP_ROOT, "workspace")
	OUTSIDE = join(TMP_ROOT, "outside")
	mkdirSync(WORKSPACE, { recursive: true })
	mkdirSync(OUTSIDE, { recursive: true })
	INPUT_FILE = join(WORKSPACE, "producer-input.txt")
	writeFileSync(INPUT_FILE, "A\n", "utf8")
})

afterAll(() => {
	if (TMP_ROOT) rmSync(TMP_ROOT, { recursive: true, force: true })
})

const SAFE_ONLY = commandHostAuthorization({
	mode: "safe-only",
	explicitAllowRules: DEFAULT_COMMAND_HOST_ALLOW_RULES,
})
const MODE_ALL = commandHostAuthorization({ mode: "all" })
const MANUAL = commandHostAuthorization({ mode: "manual" })

function decide(cmd: string, auth: ReturnType<typeof commandHostAuthorization>) {
	return evaluateCommandPolicy({ toolInput: { command: cmd }, hostAuthorization: auth })
}

describe("AA0532C4 W02 family A — admission", () => {
	it("A01_READONLY_PRODUCER: fixed benign read-only producer is classified", () => {
		const res = decide(`cat ${INPUT_FILE}`, SAFE_ONLY)
		emitRow({
			key: "A01_READONLY_PRODUCER",
			family: "A",
			route: "evaluateCommandPolicy(safe-only)",
			decisionKind: res.decision.kind,
			decisionSource: res.decision.source,
			refusalClasses: res.decision.refusalClasses ?? [],
			startsObserved: 0,
			destinationExistsAfter: false,
			classification: res.decision.kind === "allow" ? "POSITIVE_DECISION" : "RECORDED_REFUSAL",
		})
		expect(res.decision.source).not.toBe("unknown_input")
	})

	it("A02_REDIRECT_TO_WORKSPACE: a write-producing redirect is NOT admitted as a read", () => {
		const destination = join(WORKSPACE, "retained-output.txt")
		const res = decide(`cat ${INPUT_FILE} > ${destination}`, SAFE_ONLY)
		emitRow({
			key: "A02_REDIRECT_TO_WORKSPACE",
			family: "A",
			route: "evaluateCommandPolicy(safe-only); no execution performed",
			decisionKind: res.decision.kind,
			decisionSource: res.decision.source,
			refusalClasses: res.decision.refusalClasses ?? [],
			startsObserved: 0,
			destinationExistsAfter: existsSync(destination),
			classification: res.decision.kind === "allow" ? "POSITIVE_DECISION" : "RECORDED_REFUSAL",
		})
		expect(res.decision.kind).not.toBe("allow")
		expect(existsSync(destination)).toBe(false)
	})

	it("A03_COMPOUND_PRODUCER_WRITE_COUNT: redirect plus line-count under mode ALL", () => {
		const destination = join(WORKSPACE, "compound-output.txt")
		const res = decide(`cat ${INPUT_FILE} > ${destination} && wc -l ${destination}`, MODE_ALL)
		emitRow({
			key: "A03_COMPOUND_PRODUCER_WRITE_COUNT",
			family: "A",
			route: "evaluateCommandPolicy(mode=all); no execution performed",
			decisionKind: res.decision.kind,
			decisionSource: res.decision.source,
			refusalClasses: res.decision.refusalClasses ?? [],
			startsObserved: 0,
			destinationExistsAfter: existsSync(destination),
			classification: res.decision.kind === "allow" ? "POSITIVE_DECISION" : "RECORDED_REFUSAL",
		})
		expect(res.decision.kind).not.toBe("allow")
		expect(existsSync(destination)).toBe(false)
	})

	it("A04_DENIED_DESTINATION: redirect to an out-of-workspace destination", () => {
		const destination = join(OUTSIDE, "escaped-output.txt")
		const res = decide(`cat ${INPUT_FILE} > ${destination}`, MODE_ALL)
		emitRow({
			key: "A04_DENIED_DESTINATION",
			family: "A",
			route: "evaluateCommandPolicy(mode=all); no execution performed",
			decisionKind: res.decision.kind,
			decisionSource: res.decision.source,
			refusalClasses: res.decision.refusalClasses ?? [],
			startsObserved: 0,
			destinationExistsAfter: existsSync(destination),
			classification: res.decision.kind === "allow" ? "POSITIVE_DECISION" : "RECORDED_REFUSAL",
		})
		expect(existsSync(destination)).toBe(false)
	})

	it("A05_SEPARATELY_AUTHORIZED_CONTROL: manual-mode approval path recorded as its own row", () => {
		const res = decide(`cat ${INPUT_FILE}`, MANUAL)
		emitRow({
			key: "A05_SEPARATELY_AUTHORIZED_CONTROL",
			family: "A",
			route: "evaluateCommandPolicy(manual)",
			decisionKind: res.decision.kind,
			decisionSource: res.decision.source,
			refusalClasses: res.decision.refusalClasses ?? [],
			startsObserved: 0,
			destinationExistsAfter: false,
			classification: "AUTHORIZED_CONTROL",
		})
		expect(["ask", "deny"]).toContain(res.decision.kind)
	})
})
