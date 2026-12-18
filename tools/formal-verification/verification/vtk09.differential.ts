// ACT-CLINEMM-VTK-09-C1-PUBLICATION-FENCING-CANONICAL-QUALIFICATION-01
//
// PRODUCTION-SIDE exhaustive differential driver. It imports the ACTUAL
// production authority `PublishedTaskStateStore` and its real read fence
// `projectControlSeamTaskState`, and enumerates exactly the same finite
// subcampaigns as the Dafny harness `Main` in vtk09.publication-fence.dfy,
// printing the IDENTICAL row format so the two streams compare byte-for-byte.
//
// C01 correction: the current-task axis now uses `TASKS[cj]` (was `TASKS[ci]`),
// so the parent #CARTESIAN population is 81*81 = 6561 DISTINCT ordered pairs
// (was 2187 pairs each repeated 3x).
//
// C02: each row prints the REAL post-state (record identity/epoch/stateVersion/
// projection seq) and the REAL read-fence projection, not just accept/reject.
//
// Run: bun tools/formal-verification/verification/vtk09.differential.ts
import { projectControlSeamTaskState } from "../../../apps/vscode/src/sdk/control-seam/control-seam-authority"
import { MessageIdMinter } from "../../../apps/vscode/src/sdk/message-id-minter"
import { PublishedTaskStateStore } from "../../../apps/vscode/src/sdk/published-task-state"

const IDENTS = ["sA", "sB", "sC"]
const TASKS = ["tA", "tB", "tC"]
const EPOCHS = [3, 4, 5]
const VERSIONS = [99, 100, 101]

type Rec = {
	sessionId: string
	taskId: string
	epoch: number
	stateVersion: number
	projection: { phase: "streaming"; source: "shadow"; seq: number }
}

function rec(sessionId: string, taskId: string, epoch: number, stateVersion: number, seq: number): Rec {
	return { sessionId, taskId, epoch, stateVersion, projection: { phase: "streaming", source: "shadow", seq } }
}

function key(r: { sessionId: string; taskId: string; epoch: number; stateVersion: number }): string {
	return `${r.sessionId}:${r.taskId}:${r.epoch}:${r.stateVersion}`
}

function full(r: Rec): string {
	return `${key(r)}:${r.projection.seq}`
}

function projStr(
	store: PublishedTaskStateStore,
	sid: string,
	tid: string,
	ep: number,
): string {
	const p = projectControlSeamTaskState(store.read(), sid, tid, ep)
	if (p === undefined) return "absent"
	const r = store.read()!
	return `present:${r.sessionId}:${r.taskId}:${r.epoch}:${r.stateVersion}:${p.seq}`
}

const lines: string[] = []

// ---- #CARTESIAN : 81 cur x 81 r = 6561 distinct pairs ----
lines.push("#CARTESIAN")
for (let ci = 0; ci < 3; ci++)
	for (let cj = 0; cj < 3; cj++)
		for (let ce = 0; ce < 3; ce++)
			for (let cv = 0; cv < 3; cv++) {
				const cur = rec(IDENTS[ci]!, TASKS[cj]!, EPOCHS[ce]!, VERSIONS[cv]!, 1)
				for (let ri = 0; ri < 3; ri++)
					for (let rj = 0; rj < 3; rj++)
						for (let re = 0; re < 3; re++)
							for (let rv = 0; rv < 3; rv++) {
								const r = rec(IDENTS[ri]!, TASKS[rj]!, EPOCHS[re]!, VERSIONS[rv]!, 2)
								const store = new PublishedTaskStateStore()
								store.capture(cur)
								const accepted = store.capture(r)
								const post = store.read()!
								lines.push(
									`${key(cur)}|${key(r)}|${accepted ? "accept" : "reject"}|${full(post)}|` +
										projStr(store, post.sessionId, post.taskId, post.epoch),
								)
							}
			}

// ---- #EMPTY_INIT : 81 initial-empty-store publications ----
lines.push("#EMPTY_INIT")
for (let ri = 0; ri < 3; ri++)
	for (let rj = 0; rj < 3; rj++)
		for (let re = 0; re < 3; re++)
			for (let rv = 0; rv < 3; rv++) {
				const r = rec(IDENTS[ri]!, TASKS[rj]!, EPOCHS[re]!, VERSIONS[rv]!, 2)
				const store = new PublishedTaskStateStore()
				const accepted = store.capture(r)
				const post = store.read()!
				lines.push(`EMPTY|${full(r)}|${accepted ? "accept" : "reject"}|${full(post)}|${projStr(store, post.sessionId, post.taskId, post.epoch)}`)
			}

// ---- #INVALIDATE_SEED : 81 cur x 81 r, capture cur -> invalidate -> capture r ----
lines.push("#INVALIDATE_SEED")
for (let ci = 0; ci < 3; ci++)
	for (let cj = 0; cj < 3; cj++)
		for (let ce = 0; ce < 3; ce++)
			for (let cv = 0; cv < 3; cv++) {
				const cur = rec(IDENTS[ci]!, TASKS[cj]!, EPOCHS[ce]!, VERSIONS[cv]!, 1)
				for (let ri = 0; ri < 3; ri++)
					for (let rj = 0; rj < 3; rj++)
						for (let re = 0; re < 3; re++)
							for (let rv = 0; rv < 3; rv++) {
								const r = rec(IDENTS[ri]!, TASKS[rj]!, EPOCHS[re]!, VERSIONS[rv]!, 2)
								const store = new PublishedTaskStateStore()
								store.capture(cur)
								store.invalidate()
								const empty = projectControlSeamTaskState(store.read(), cur.sessionId, cur.taskId, cur.epoch) === undefined
								const reseed = store.capture(r)
								const post = store.read()!
								lines.push(
									`INV:${key(cur)}|${key(r)}|${empty ? "empty" : "nonempty"}|${reseed ? "accept" : "reject"}|${full(post)}|` +
										projStr(store, post.sessionId, post.taskId, post.epoch),
								)
							}
			}

// ---- #READ_FENCE : 81 records x 27 queries = 2187 ----
lines.push("#READ_FENCE")
for (let ri = 0; ri < 3; ri++)
	for (let rj = 0; rj < 3; rj++)
		for (let re = 0; re < 3; re++)
			for (let rv = 0; rv < 3; rv++) {
				const r = rec(IDENTS[ri]!, TASKS[rj]!, EPOCHS[re]!, VERSIONS[rv]!, 1)
				for (let qi = 0; qi < 3; qi++)
					for (let qj = 0; qj < 3; qj++)
						for (let qe = 0; qe < 3; qe++) {
							const store = new PublishedTaskStateStore()
							store.capture(r)
							const qsid = IDENTS[qi]!
							const qtid = TASKS[qj]!
							const qep = EPOCHS[qe]!
							lines.push(`${key(r)}|${qsid}:${qtid}:${qep}|${projStr(store, qsid, qtid, qep)}`)
						}
			}

// ---- #TRACE : bounded traces (length 0..2) over {A=cap sA, B=cap sB, U=bump} ----
// Initial authority: empty store, current epoch 4 (bumped 4 times from 0).
const EV_REC = [
	rec("sA", "tA", 3, 99, 1),
	rec("sB", "tB", 4, 100, 2),
]
function traceRow(code: string, events: number[]): void {
	const store = new PublishedTaskStateStore()
	const minter = new MessageIdMinter()
	for (let i = 0; i < 4; i++) minter.bumpEpoch()
	for (const d of events) {
		if (d === 2) {
			minter.bumpEpoch()
			store.invalidate()
		} else {
			store.capture(EV_REC[d]!)
		}
	}
	const stored = store.read()
	const storedStr = stored === undefined ? "none" : full(stored as Rec)
	lines.push(
		`TRACE:${code}|epoch=${minter.epoch}|stored=${storedStr}|projA=${projStr(store, "sA", "tA", minter.epoch)}|projB=${projStr(
			store,
			"sB",
			"tB",
			minter.epoch,
		)}`,
	)
}
const TD = ["A", "B", "U"]
lines.push("#TRACE")
traceRow("", [])
for (let d1 = 0; d1 < 3; d1++) {
	traceRow(TD[d1]!, [d1])
	for (let d2 = 0; d2 < 3; d2++) {
		traceRow(TD[d1]! + TD[d2]!, [d1, d2])
	}
}

// ---- #LIFECYCLE : ACT-CLINEMM-VTK-09-C2 focused lifecycle subcampaign ----
//
// Same declared alphabet / initial state as the model harness:
//   0 capture A@5 v100 | 1 capture B@5 v101 (foreign, same epoch) | 2 capture B@5 v103
//   3 ownership change -> B (bump+invalidate) | 4 ownership change -> A (reactivation)
//   5 epoch advance (bump only) | 6 invalidate (clear only)
// Trace length 0..3 over 7 events: 1 + 7 + 49 + 343 = 400 distinct traces.
type LifeEvent =
	| { kind: "capture"; rec: Rec }
	| { kind: "ownership"; sessionId: string; taskId: string }
	| { kind: "epochAdvance" }
	| { kind: "invalidate" }

const LIFECYCLE_EVENTS: readonly LifeEvent[] = [
	{ kind: "capture", rec: rec("sA", "tA", 5, 100, 1) },
	{ kind: "capture", rec: rec("sB", "tB", 5, 101, 2) },
	{ kind: "capture", rec: rec("sB", "tB", 5, 103, 4) },
	{ kind: "ownership", sessionId: "sB", taskId: "tB" },
	{ kind: "ownership", sessionId: "sA", taskId: "tA" },
	{ kind: "epochAdvance" },
	{ kind: "invalidate" },
]

function lifeRow(code: string, digits: number[]): void {
	const store = new PublishedTaskStateStore()
	const minter = new MessageIdMinter()
	for (let i = 0; i < 5; i++) minter.bumpEpoch() // live epoch 5
	let owner = { sessionId: "sA", taskId: "tA" }
	for (const d of digits) {
		const ev = LIFECYCLE_EVENTS[d]!
		if (ev.kind === "capture") {
			store.capture(ev.rec)
		} else if (ev.kind === "ownership") {
			// production resetMessageTranslatorAndFence: bumpEpoch() + invalidate()
			minter.bumpEpoch()
			store.invalidate()
			owner = { sessionId: ev.sessionId, taskId: ev.taskId }
		} else if (ev.kind === "epochAdvance") {
			// production raiseCancelFence: bumpEpoch() without invalidate
			minter.bumpEpoch()
		} else {
			// production clearTask / dispose: invalidate() without bump
			store.invalidate()
		}
	}
	const stored = store.read()
	const storedStr = stored === undefined ? "none" : full(stored as Rec)
	lines.push(
		`LIFE:${code}|epoch=${minter.epoch}|owner=${owner.sessionId}:${owner.taskId}|stored=${storedStr}|live=${projStr(
			store,
			owner.sessionId,
			owner.taskId,
			minter.epoch,
		)}`,
	)
}
lines.push("#LIFECYCLE")
lifeRow("", [])
for (let d1 = 0; d1 < 7; d1++) {
	lifeRow(String(d1), [d1])
	for (let d2 = 0; d2 < 7; d2++) {
		lifeRow(`${d1}${d2}`, [d1, d2])
		for (let d3 = 0; d3 < 7; d3++) {
			lifeRow(`${d1}${d2}${d3}`, [d1, d2, d3])
		}
	}
}

process.stdout.write(`${lines.join("\n")}\n`)
