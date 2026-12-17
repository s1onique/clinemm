/**
 * ACT-CLINEMM-VTK-TOCA-01-C4 — C06 OBSERVATION-CAPACITY PRESSURE BELOW/AT/ABOVE
 * THRESHOLD; PROTECTED AND ORDINARY RESERVATIONS; LEGITIMATE RELEASE.
 *
 * Two independent executables produce the SAME ordered rows for the SAME
 * declared stimulus trace:
 *   - FORMAL_MODEL_VERIFIED: the byte-conserved model
 *     (vtk_toca.terminal-authority.dfy, sha256
 *     fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f) compiled
 *     with `dafny build --target:js` from a generated driver that `include`s the
 *     unchanged model and prints a canonical row after each cumulative step.
 *   - REAL_PRODUCTION_SEAM (scripted inputs — NOT live): the D08
 *     `BackgroundNotifyCoordinator` observation-capacity admission contract
 *     (`tryReserveObservationCapacity`, `attachReservationToJob`,
 *     `recordNonNotifyTerminalObservation({permitId})`, `releaseReservation`,
 *     the settlement path `consumeNonNotifyTerminalObservation`, the real
 *     `computeObservationUsed` occupancy and the real
 *     `diagnosticObservationCapacitySnapshot` attached/unattached counts) is
 *     driven through the SAME ordered microsteps. The production threshold is
 *     the REAL constructor option `maxObservationCapacity` set to 2.
 *
 * DECLARED ABSTRACT-EVENT -> PRODUCTION-MICROSTEP MAPPING:
 *   Reserve(owner,id,isProtected)
 *       <-> `tryReserveObservationCapacity({owner, permitId})` -> `reserved`.
 *           isProtected=true additionally ATTACHES the permit to a job and
 *           registers its observation (`attachReservationToJob` +
 *           `recordNonNotifyTerminalObservation({permitId})`): the
 *           obligation-backed reservation is PROTECTED. isProtected=false is
 *           an UNATTACHED permit (ORDINARY reservation).
 *   [no model event]  <-> an admission request at/above the production
 *           threshold -> `at_capacity` (refusal). The model's reservation
 *           store has NO capacity bound (no threshold field exists in the
 *           model state), so a production capacity refusal is declared
 *           STATE-IDENTITY: it is asserted as the production outcome
 *           (`at_capacity`, capacity `{used,total}`) and leaves both the
 *           production reservation state and the model state unchanged.
 *   PressureEvict(id)
 *       <-> a pressure admission attempt at the threshold, refused, with the
 *           protected reservation surviving (`at_capacity` + obligation still
 *           held). The model's `PressureEvict` on a PROTECTED reservation is
 *           state-identity; declared observation gap: production has NO
 *           producer that evicts an ordinary (unattached) permit under
 *           pressure — its only ordinary-reservation discharge is a
 *           legitimate release — so the scenario exercises `PressureEvict`
 *           ONLY on the protected reservation.
 *   ReleaseAuthorized(actor,id)
 *       <-> the legitimate release: for the ordinary reservation
 *           `releaseReservation(permitId)` -> `released` (credit freed,
 *           capacity progress revision advances); for the protected
 *           reservation the authoritative settlement
 *           `consumeNonNotifyTerminalObservation(jobId)` which releases the
 *           obligation AND its attached permit
 *           (`releaseSettledObligationRepresentations`).
 *
 * DECLARED ROW: `step|reservations=<n>|protected=<n>|used=<n>` where
 *   reservations = model `|reservations|` / production attached + unattached
 *                  pending permits (the real snapshot counts);
 *   protected    = model count of `isProtected` reservations / production
 *                  ATTACHED (obligation-backed) permits;
 *   used         = model `|reservations|` (the model charges one slot per
 *                  reservation) / production `computeObservationUsed()`
 *                  (distinct outstanding logical obligation identities).
 * DECLARED OWNER TOKEN: (SESSION_ID, TASK_ID) -> 1.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { BackgroundNotifyCoordinator } from "@/sdk/background-notify-coordinator"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, "..", "..", "..", "..", "..")
const MODEL = join(REPO, "tools/formal-verification/verification/vtk_toca.terminal-authority.dfy")
const MODEL_SHA256 = "fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f"
const NODE_MODULES = join(REPO, "tools/formal-verification/node_modules")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const RUN_ENV: NodeJS.ProcessEnv = {
	...process.env,
	NODE_PATH: process.env.NODE_PATH ? `${NODE_MODULES}:${process.env.NODE_PATH}` : NODE_MODULES,
}
const SCENARIO_PRESSURE = "SCN_C06_PRESSURE_RESERVATIONS"
const STEPS = ["s0", "s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"] as const

interface PressureRow {
	readonly step: string
	readonly reservations: number
	readonly protected: number
	readonly used: number
}

const hexOf = (buf: Buffer | string): string => createHash("sha256").update(buf).digest("hex")
const canonicalRow = (r: PressureRow): string =>
	`${r.step}|reservations=${r.reservations}|protected=${r.protected}|used=${r.used}`

function modelDriverSource(): string {
	return [
		`include "vtk_toca.terminal-authority.dfy"`,
		`function Protected(r: map<nat, Reservation>): nat {`,
		`  |set x | x in r && r[x].isProtected :: x|`,
		`}`,
		`method G(sc: string, id: string, st: State) {`,
		`  print sc, "|", id, "|reservations=", |st.reservations.Keys|, "|protected=", Protected(st.reservations), "|used=", |st.reservations.Keys|, "\\n";`,
		`}`,
		`method Main() {`,
		`  var e1 := [Reserve(1, 10, true)];`,
		`  var e2 := e1 + [Reserve(1, 11, false)];`,
		`  var e3 := e2;`,
		`  var e4 := e3 + [PressureEvict(10)];`,
		`  var e5 := e4 + [ReleaseAuthorized(1, 11)];`,
		`  var e6 := e5 + [Reserve(1, 12, false)];`,
		`  var e7 := e6 + [ReleaseAuthorized(1, 10)];`,
		`  var e8 := e7 + [Reserve(1, 13, true)];`,
		`  G("${SCENARIO_PRESSURE}", "s0", Init());`,
		`  G("${SCENARIO_PRESSURE}", "s1", Run(Init(), e1));`,
		`  G("${SCENARIO_PRESSURE}", "s2", Run(Init(), e2));`,
		`  G("${SCENARIO_PRESSURE}", "s3", Run(Init(), e3));`,
		`  G("${SCENARIO_PRESSURE}", "s4", Run(Init(), e4));`,
		`  G("${SCENARIO_PRESSURE}", "s5", Run(Init(), e5));`,
		`  G("${SCENARIO_PRESSURE}", "s6", Run(Init(), e6));`,
		`  G("${SCENARIO_PRESSURE}", "s7", Run(Init(), e7));`,
		`  G("${SCENARIO_PRESSURE}", "s8", Run(Init(), e8));`,
		`}`,
		``,
	].join("\n")
}

let cachedModelRows: PressureRow[] | null = null

function runModelDriver(): PressureRow[] {
	if (cachedModelRows !== null) return cachedModelRows
	const actualModelSha = hexOf(readFileSync(MODEL))
	expect(actualModelSha).toBe(MODEL_SHA256)
	const work = mkdtempSync(join(tmpdir(), "toca-c4-c06-model-"))
	try {
		copyFileSync(MODEL, join(work, "vtk_toca.terminal-authority.dfy"))
		expect(readFileSync(join(work, "vtk_toca.terminal-authority.dfy"))).toEqual(readFileSync(MODEL))
		writeFileSync(join(work, "toca-c4-c06-driver.dfy"), modelDriverSource())
		const build = spawnSync(DAFNY, ["build", "--target:js", "toca-c4-c06-driver.dfy", "-o", "tocac4c06"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (build.status !== 0) {
			throw new Error(`model driver build failed: ${build.stdout ?? ""}${build.stderr ?? ""}`)
		}
		const exec = spawnSync(process.execPath, ["tocac4c06.js"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (exec.status !== 0) {
			throw new Error(`model driver execution failed: ${exec.stdout ?? ""}${exec.stderr ?? ""}`)
		}
		// STRICT row parse: unknown/malformed/out-of-order rows are REJECTED.
		const rows: PressureRow[] = []
		for (const rawLine of (exec.stdout ?? "").split(/\r?\n/)) {
			const line = rawLine.trim()
			if (line === "") continue
			const parts = line.split("|")
			if (parts.length !== 5) throw new Error(`model row malformed: ${line}`)
			const [scenario, step, resPart, protPart, usedPart] = parts as [string, string, string, string, string]
			if (scenario !== SCENARIO_PRESSURE) throw new Error(`model row has unknown scenario: ${line}`)
			const r = /^reservations=(\d+)$/.exec(resPart)
			const p = /^protected=(\d+)$/.exec(protPart)
			const u = /^used=(\d+)$/.exec(usedPart)
			if (!r || !p || !u) throw new Error(`model row malformed: ${line}`)
			if (step !== STEPS[rows.length]) throw new Error(`model row step out of declared order: ${line}`)
			rows.push({ step, reservations: Number(r[1]), protected: Number(p[1]), used: Number(u[1]) })
		}
		if (rows.length !== STEPS.length) {
			throw new Error(`model driver produced ${rows.length} rows, expected ${STEPS.length}`)
		}
		cachedModelRows = rows
		return rows
	} finally {
		rmSync(work, { recursive: true, force: true })
	}
}

const CAPACITY_LIMIT = 2
const SESSION_ID = "sess-toca-c4-c06-owner"
const TASK_ID = "task-toca-c4-c06"
const OWNER = { sessionId: SESSION_ID, taskId: TASK_ID }
const JOB_ID_10 = "cmd_toca_c4_c06_j10"
const JOB_ID_13 = "cmd_toca_c4_c06_j13"

function makeCoordinator(): BackgroundNotifyCoordinator {
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => OWNER,
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		recordNotifyDecision: () => {},
		now: () => Date.now(),
		maxObservationCapacity: CAPACITY_LIMIT,
	})
}

describe("ACT-CLINEMM-VTK-TOCA-01-C4 C06 — observation capacity pressure and reservations", () => {
	it("SCN_C06_PRESSURE_RESERVATIONS — below/at/above threshold, protected survives pressure, legitimate release frees credit", () => {
		const model = runModelDriver()
		const notify = makeCoordinator()
		const rows: PressureRow[] = []
		const outcomes: Array<{ step: string; outcome: string }> = []
		let attachedSeen = 0
		let lastOutcome = "init"

		const snapshot = () => notify.diagnosticObservationCapacitySnapshot()

		const push = (step: string): void => {
			const snap = snapshot()
			attachedSeen = snap.reservations.attached
			rows.push({
				step,
				reservations: snap.reservations.attached + snap.reservations.unattached,
				protected: snap.reservations.attached,
				used: notify.computeObservationUsed(),
			})
			outcomes.push({ step, outcome: lastOutcome })
		}

		// s0 — Init: empty reservation state, REAL threshold = maxObservationCapacity.
		expect(snapshot().capacity.limit).toBe(CAPACITY_LIMIT)
		expect(notify.computeObservationUsed()).toBe(0)
		lastOutcome = `capacity_limit=${snapshot().capacity.limit};used=0`
		push("s0")

		// s1 — Reserve(1,10,true): PROTECTED (obligation-backed) reservation, 1/2 used.
		{
			const r = notify.tryReserveObservationCapacity({ owner: OWNER, permitId: "p10" })
			expect(r.kind).toBe("reserved")
			if (r.kind === "reserved") expect(r.capacity).toEqual({ used: 1, total: CAPACITY_LIMIT })
			lastOutcome = `${r.kind}:${r.kind === "reserved" ? `${r.capacity.used}/${r.capacity.total}` : "n/a"}`
			expect(notify.attachReservationToJob({ permitId: "p10", jobId: JOB_ID_10, owner: OWNER }).kind).toBe("attached")
			expect(
				notify.recordNonNotifyTerminalObservation({
					jobId: JOB_ID_10,
					sessionId: SESSION_ID,
					taskId: TASK_ID,
					permitId: "p10",
				}).kind,
			).toBe("recorded")
		}
		push("s1")
		expect(attachedSeen).toBe(1)

		// s2 — Reserve(1,11,false): ORDINARY (unattached) permit, threshold reached 2/2.
		{
			const r = notify.tryReserveObservationCapacity({ owner: OWNER, permitId: "p11" })
			expect(r.kind).toBe("reserved")
			if (r.kind === "reserved") expect(r.capacity).toEqual({ used: 2, total: CAPACITY_LIMIT })
			lastOutcome = `${r.kind}:${r.kind === "reserved" ? `${r.capacity.used}/${r.capacity.total}` : "n/a"}`
		}
		push("s2")

		// s3 — above-threshold admission attempt -> `at_capacity` (model: state-identity).
		{
			const r = notify.tryReserveObservationCapacity({ owner: OWNER, permitId: "p12" })
			expect(r.kind).toBe("at_capacity")
			if (r.kind === "at_capacity") expect(r.capacity).toEqual({ used: 2, total: CAPACITY_LIMIT })
			lastOutcome = `${r.kind}:${r.kind === "at_capacity" ? `${r.capacity.used}/${r.capacity.total}` : "n/a"}`
		}
		push("s3")

		// s4 — PressureEvict(10) on the PROTECTED reservation: the pressure attempt is
		// refused at the threshold and the protected obligation survives held.
		{
			const r = notify.tryReserveObservationCapacity({ owner: OWNER, permitId: "p13" })
			expect(r.kind).toBe("at_capacity")
			lastOutcome = `${r.kind}:protected_survives_held=${notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)}`
			expect(notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
		}
		push("s4")

		// s5 — ReleaseAuthorized(1,11): LEGITIMATE release of the ordinary permit frees
		// a credit and advances the capacity progress revision.
		{
			const revisionBefore = notify.observationCapacityProgressRevision
			const rel = notify.releaseReservation("p11")
			expect(rel.kind).toBe("released")
			expect(notify.observationCapacityProgressRevision).toBe(revisionBefore + 1)
			lastOutcome = `${rel.kind};revision=${notify.observationCapacityProgressRevision}`
		}
		push("s5")

		// s6 — Reserve(1,12,false): admitted again BELOW the threshold after the release.
		{
			const r = notify.tryReserveObservationCapacity({ owner: OWNER, permitId: "p12" })
			expect(r.kind).toBe("reserved")
			if (r.kind === "reserved") expect(r.capacity).toEqual({ used: 2, total: CAPACITY_LIMIT })
			lastOutcome = `${r.kind}:${r.kind === "reserved" ? `${r.capacity.used}/${r.capacity.total}` : "n/a"}`
		}
		push("s6")

		// s7 — ReleaseAuthorized(1,10): LEGITIMATE release of the protected reservation
		// through authoritative settlement (releases obligation AND attached permit).
		notify.consumeNonNotifyTerminalObservation({ jobId: JOB_ID_10, sessionId: SESSION_ID, taskId: TASK_ID })
		expect(notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		lastOutcome = `settled;held=${notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)}`
		push("s7")
		expect(attachedSeen).toBe(0)

		// s8 — Reserve(1,13,true): a new PROTECTED reservation is admitted below threshold.
		{
			const r = notify.tryReserveObservationCapacity({ owner: OWNER, permitId: "p13" })
			expect(r.kind).toBe("reserved")
			if (r.kind === "reserved") expect(r.capacity).toEqual({ used: 2, total: CAPACITY_LIMIT })
			lastOutcome = `${r.kind}:${r.kind === "reserved" ? `${r.capacity.used}/${r.capacity.total}` : "n/a"}`
			expect(notify.attachReservationToJob({ permitId: "p13", jobId: JOB_ID_13, owner: OWNER }).kind).toBe("attached")
			expect(
				notify.recordNonNotifyTerminalObservation({
					jobId: JOB_ID_13,
					sessionId: SESSION_ID,
					taskId: TASK_ID,
					permitId: "p13",
				}).kind,
			).toBe("recorded")
		}
		push("s8")
		expect(attachedSeen).toBe(1)

		expect(rows.map(canonicalRow)).toEqual(model.map(canonicalRow))

		// eslint-disable-next-line no-console
		console.log(
			`TOCA_C4_C06_RESULT ${JSON.stringify({
				scenario: SCENARIO_PRESSURE,
				model: model.map(canonicalRow),
				prod: rows.map(canonicalRow),
				outcomes,
				evidenceClass: "REAL_PRODUCTION_SEAM",
				modelSha256: hexOf(readFileSync(MODEL)),
				bridgeSha256: hexOf(readFileSync(fileURLToPath(import.meta.url))),
			})}`,
		)
	})
})
