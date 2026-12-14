/**
 * ACT-CLINEMM-DEV-02A-C4 (W3, F42) — GENUINE HISTORICAL OWNERLESS AUTHORIZATION
 * AND THE SINGULAR/PLURAL PATHNAME COLLISION.
 *
 * F42 is not a hypothetical input. `TWLProductExecutableObligationAuthorization`
 * declares `recordSessionId` OPTIONAL precisely so "every record written before
 * this ACT — a genuine legacy record — stays readable and keeps the incumbent
 * name-based ownership". A genuine historical record is therefore exactly
 * `{itemId, oracleDigest, contractDigest}` with NO owner field.
 *
 * The collision is derivable from the incumbent naming mechanism:
 * `ownsExecutableObligationRecordScope` admits BOTH the bare session id (the
 * conserved legacy singular record) and `${sessionId}.o<16 hex>` (one record per
 * authorized obligation). A session identity shaped like `${base}.o<16 hex>` makes
 * ONE pathname simultaneously the base session's plural record and the second
 * session's singular record — with no owner field to disambiguate it.
 *
 * REQUIRED CONTRACT asserted here:
 *   - ownerless record at an UNAMBIGUOUS scope still restores (legacy preserved);
 *   - ownerless record at the AMBIGUOUS colliding scope must NOT be adopted by the
 *     second session: name-based ownership cannot decide which session it is;
 *   - a MALFORMED owner value must be unusable, never silently normalized into
 *     "genuine legacy absence" (which would inherit name-based ownership).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — exported production writer, reader and
 * decision function; no fixture re-implements the naming or the decision.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { resolveBunExecutable } from "../task-work-ledger/local-qualification-selection"
import { admitProductExecutableObligation } from "../task-work-ledger/product-executable-obligation"
import {
	decideProductExecutableObligationRestoration,
	productExecutableObligationContractDigest,
	readProductExecutableObligationAuthorizationState,
	recordProductExecutableObligationAuthorization,
} from "../task-work-ledger/product-executable-obligation-selection"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const ADMISSION_SWITCH = "CLINEMM_TWL_WORK_PLANE_ADMISSION"
const SAVED = {
	ledger: process.env[LEDGER_SWITCH],
	sandbox: process.env.CLINEMM_EXPERIMENTAL_SANDBOX,
	admission: process.env[ADMISSION_SWITCH],
}

const O1 = "c4-legacy-ownerless-one"
const RECORD_SUFFIX = ".executable-obligation-authorization.json"

const tempRoots: string[] = []

beforeEach(() => {
	process.env[LEDGER_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	process.env[ADMISSION_SWITCH] = "1"
})

afterEach(() => {
	while (tempRoots.length > 0) {
		const dir = tempRoots.pop() as string
		try {
			fs.chmodSync(dir, 0o755)
		} catch {
			// already writable or already gone
		}
		fs.rmSync(dir, { recursive: true, force: true })
	}
	for (const [key, value] of [
		[LEDGER_SWITCH, SAVED.ledger],
		["CLINEMM_EXPERIMENTAL_SANDBOX", SAVED.sandbox],
		[ADMISSION_SWITCH, SAVED.admission],
	] as const) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
})

function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

/** The exact record scope the incumbent naming mechanism derives for one obligation. */
function recordScope(sessionId: string, itemId: string): string {
	const digest = createHash("sha256").update(itemId).digest("hex").slice(0, 16)
	return `${sessionId}.o${digest}`
}

function recordPath(dir: string, scope: string): string {
	return path.join(dir, `${scope}${RECORD_SUFFIX}`)
}

/** A committed working copy plus one real admission, exactly as production admits it. */
function admitFixture() {
	const workspace = tempDir("dev02a-c4-w3-workspace-")
	execFileSync("git", ["init", "-q"], { cwd: workspace })
	execFileSync("git", ["config", "user.email", "c4@example.invalid"], { cwd: workspace })
	execFileSync("git", ["config", "user.name", "C4"], { cwd: workspace })
	execFileSync("git", ["config", "commit.gpgsign", "false"], { cwd: workspace })
	fs.writeFileSync(path.join(workspace, "impl.js"), "exports.total = (v) => v.reduce((a, b) => a + b, 0)\n")
	fs.writeFileSync(
		path.join(workspace, "oracle.js"),
		'const { total } = require("./impl.js")\nprocess.exit(total([1, 2, 3]) === 6 ? 0 : 1)\n',
	)
	execFileSync("git", ["add", "-A"], { cwd: workspace })
	execFileSync("git", ["commit", "-qm", "fixture"], { cwd: workspace })
	const spec = {
		itemId: O1,
		title: `The implementation satisfies ${O1}`,
		verificationCondition: `the authorized oracle for ${O1} passes on the committed implementation`,
		executable: resolveBunExecutable() ?? process.execPath,
		argv: ["oracle.js"],
		executionDeadlineMs: 30_000,
		relevantPaths: ["oracle.js", "impl.js"],
		oracleRelativePath: "oracle.js",
	}
	return admitProductExecutableObligation({ spec, workspaceRoot: workspace })
}

describe("W3/F42 — genuine historical ownerless authorization records", () => {
	test("GENUINE_LEGACY_RECORD_RESTORATION: an ownerless record at an UNAMBIGUOUS scope still restores", () => {
		const admitted = admitFixture()
		expect(admitted).not.toBeNull()
		if (admitted === null) return
		const BASE_SESSION_ID = "c4-ownerless-base"
		const dir = tempDir("dev02a-c4-w3-restore-")
		// The REAL legacy shape: no recordSessionId at all.
		recordProductExecutableObligationAuthorization(dir, BASE_SESSION_ID, {
			itemId: admitted.itemId,
			oracleDigest: admitted.oracleDigest,
			contractDigest: productExecutableObligationContractDigest(admitted),
		})
		const state = readProductExecutableObligationAuthorizationState(dir, BASE_SESSION_ID)
		console.log(`[W3/GENUINE] state=${JSON.stringify(state)}`)
		expect(state.kind).toBe("recorded")
		if (state.kind !== "recorded") return
		// The record genuinely carries no owner: legacy ABSENCE OF THE FIELD, not a
		// replaced or stripped modern record.
		expect(state.authorization.recordSessionId).toBeUndefined()
		expect(
			decideProductExecutableObligationRestoration({
				state,
				admitted,
				restored: true,
				expectedSessionId: BASE_SESSION_ID,
			}),
		).toBeNull()
	})

	test("AMBIGUOUS_LEGACY_OWNERSHIP_REFUSAL: an ownerless record at the COLLIDING scope is not adopted by the second session", () => {
		const admitted = admitFixture()
		expect(admitted).not.toBeNull()
		if (admitted === null) return
		const BASE_SESSION_ID = "c4-ownerless-collision-base"
		const dir = tempDir("dev02a-c4-w3-collision-")
		// DERIVED, not invented: the second session identity IS the base session's
		// per-obligation record scope, so both resolve to ONE pathname.
		const scope = recordScope(BASE_SESSION_ID, admitted.itemId)
		const SECOND_SESSION_ID = scope
		expect(recordPath(dir, scope)).toBe(recordPath(dir, SECOND_SESSION_ID))
		// A GENUINE pre-ACT record written at that colliding path: ownerless.
		recordProductExecutableObligationAuthorization(dir, scope, {
			itemId: admitted.itemId,
			oracleDigest: admitted.oracleDigest,
			contractDigest: productExecutableObligationContractDigest(admitted),
		})
		const state = readProductExecutableObligationAuthorizationState(dir, SECOND_SESSION_ID)
		console.log(`[W3/AMBIGUOUS] state=${JSON.stringify(state)}`)
		expect(state.kind).toBe("recorded")
		if (state.kind !== "recorded") return
		expect(state.authorization.recordSessionId).toBeUndefined()
		// ACT-CLINEMM-DEV-02A-C4-C2 (W5.2) — THE REVERSE AMBIGUITY: the BASE session
		// (the plural boundary) must ALSO NOT adopt it. The very same ownerless
		// pathname is equally a DIFFERENT session's bare singular record (a session
		// whose id IS this per-obligation scope), so ownership cannot be
		// reconstructed from the pathname alone. The predecessor still allowed the
		// base session to adopt it; that is the reverse gap this ACT closes.
		expect(
			decideProductExecutableObligationRestoration({
				state,
				admitted,
				restored: true,
				expectedSessionId: BASE_SESSION_ID,
			}),
		).not.toBeNull()
		// The second session must NOT: the pathname is also the base session's plural
		// record, and an ownerless record cannot settle which session it is.
		const secondSessionDecision = decideProductExecutableObligationRestoration({
			state,
			admitted,
			restored: true,
			expectedSessionId: SECOND_SESSION_ID,
		})
		console.log(`[W3/AMBIGUOUS] second-session decision=${JSON.stringify(secondSessionDecision)}`)
		expect(secondSessionDecision).not.toBeNull()
	})

	test("MALFORMED_OWNER_FIELD_REFUSAL: a malformed owner never degrades into genuine legacy absence", () => {
		const admitted = admitFixture()
		expect(admitted).not.toBeNull()
		if (admitted === null) return
		const SESSION_ID = "c4-malformed-owner"
		const dir = tempDir("dev02a-c4-w3-malformed-")
		const base = {
			itemId: admitted.itemId,
			oracleDigest: admitted.oracleDigest,
			contractDigest: productExecutableObligationContractDigest(admitted),
		}
		const cases: readonly { readonly name: string; readonly record: Record<string, unknown> }[] = [
			{ name: "EMPTY_STRING", record: { ...base, sessionId: "" } },
			{ name: "NON_STRING", record: { ...base, sessionId: 12345 } },
			{ name: "WHITESPACE", record: { ...base, sessionId: "   " } },
		]
		for (const item of cases) {
			fs.writeFileSync(recordPath(dir, SESSION_ID), JSON.stringify(item.record), "utf8")
			const state = readProductExecutableObligationAuthorizationState(dir, SESSION_ID)
			console.log(`[W3/MALFORMED] ${item.name} state=${JSON.stringify(state)}`)
			// A present-but-malformed owner must be UNUSABLE. Reporting it as a
			// readable ownerless record would grant the incumbent name-based
			// ownership that the malformed value never earned.
			expect(state.kind).toBe("invalid")
			if (state.kind !== "invalid") continue
			expect(
				decideProductExecutableObligationRestoration({
					state,
					admitted,
					restored: true,
					expectedSessionId: SESSION_ID,
				}),
			).not.toBeNull()
		}
	})

	test("NAMED_OWNER_RESTORATION: an independently-owned per-obligation record still restores at the colliding-shaped scope", () => {
		// W5.3 — where incumbent durable evidence INDEPENDENTLY establishes ownership
		// (the record NAMES its owner), legitimate restoration is preserved even at a
		// per-obligation-shaped scope. Only AMBIGUOUS ownerless records are refused.
		const admitted = admitFixture()
		expect(admitted).not.toBeNull()
		if (admitted === null) return
		const BASE_SESSION_ID = "c4-named-owner-base"
		const dir = tempDir("dev02a-c4c2-w52-named-")
		const scope = recordScope(BASE_SESSION_ID, admitted.itemId)
		fs.writeFileSync(
			recordPath(dir, scope),
			JSON.stringify({
				itemId: admitted.itemId,
				oracleDigest: admitted.oracleDigest,
				contractDigest: productExecutableObligationContractDigest(admitted),
				// Independently established ownership: the record names its owner.
				sessionId: BASE_SESSION_ID,
			}),
			"utf8",
		)
		const state = readProductExecutableObligationAuthorizationState(dir, scope)
		expect(state.kind).toBe("recorded")
		if (state.kind !== "recorded") return
		expect(state.authorization.recordSessionId).toBe(BASE_SESSION_ID)
		expect(
			decideProductExecutableObligationRestoration({
				state,
				admitted,
				restored: true,
				expectedSessionId: BASE_SESSION_ID,
			}),
		).toBeNull()
	})
})
