// ACT-CLINEMM-VTK-09-EPOCH-PUBLICATION-FENCING-01
//
// PRODUCTION-SIDE exhaustive differential driver. It imports the ACTUAL
// production kernel `PublishedTaskStateStore` (no overlay, no handwriting) and
// enumerates exactly the same finite Cartesian domain as the Dafny harness
// `Main` in vtk09.publication-fence.dfy, printing the IDENTICAL
// `cur|r|decision` line format so the two streams compare byte-for-byte.
//
// The store starts EMPTY, so `capture(cur)` establishes the record (always
// accepted) and `capture(r)` is the decision under test — exactly the modelled
// `Accept(cur, r)`.
//
// Run: bun tools/formal-verification/verification/vtk09.differential.ts
import { PublishedTaskStateStore } from "../../../apps/vscode/src/sdk/published-task-state"

const IDENTS = ["sA", "sB", "sC"]
const TASKS = ["tA", "tB", "tC"]
const EPOCHS = [3, 4, 5]
const VERSIONS = [99, 100, 101]

function rec(sessionId: string, taskId: string, epoch: number, stateVersion: number) {
	return {
		sessionId,
		taskId,
		epoch,
		stateVersion,
		projection: { phase: "streaming" as const, source: "shadow" as const, seq: 1 },
	}
}

const lines: string[] = ["#VTK09"]
for (let ci = 0; ci < 3; ci++)
	for (let cj = 0; cj < 3; cj++)
		for (let ce = 0; ce < 3; ce++)
			for (let cv = 0; cv < 3; cv++) {
				const cur = rec(IDENTS[ci], TASKS[ci], EPOCHS[ce], VERSIONS[cv])
				for (let ri = 0; ri < 3; ri++)
					for (let rj = 0; rj < 3; rj++)
						for (let re = 0; re < 3; re++)
							for (let rv = 0; rv < 3; rv++) {
								const r = rec(IDENTS[ri], TASKS[rj], EPOCHS[re], VERSIONS[rv])
								const store = new PublishedTaskStateStore()
								store.capture(cur) // establish the current record (empty store)
								const accepted = store.capture(r)
								lines.push(
									`${cur.sessionId}:${cur.taskId}:${cur.epoch}:${cur.stateVersion}|` +
										`${r.sessionId}:${r.taskId}:${r.epoch}:${r.stateVersion}|` +
										`${accepted ? "accept" : "reject"}`,
								)
							}
			}

process.stdout.write(`${lines.join("\n")}\n`)
