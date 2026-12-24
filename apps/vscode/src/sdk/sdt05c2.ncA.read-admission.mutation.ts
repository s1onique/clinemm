/**
 * ACT-CLINEMM-SDT-05-C2 — ISOLATED NEGATIVE CONTROL A (receiving-side read
 * admission, C2-FA).
 *
 * NOT part of the default GREEN suite (`*.mutation.ts`). It creates a
 * DISPOSABLE mutant copy of the production kernel in which the receiving-side
 * recheck immediately BEFORE each chunk `handle.read` dispatch is OMITTED. It
 * then drives the ACTUAL default `readFileBounded` (mutated) over the
 * `fa-a4-short-chunk-then-loss` scenario (short first chunk, authority revoked
 * after read ordinal 1) and compares the observed FA row with the executed
 * oracle row.
 *
 * PREDICTED MISMATCH: the mutant dispatches a SECOND native read after the
 * observed authority loss, so it reports reads=2 / returned=7 instead of the
 * oracle reads=1 / returned=3 (charged=3). The production source is NEVER
 * modified.
 * EXPECTED EXIT: 1 (CORRESPONDENCE_MISMATCH_DETECTED). If the row matched the
 * oracle it would print NEGATIVE_CONTROL_NOT_DISCRIMINATING and exit 0.
 */
import * as fs from "node:fs"
import * as path from "node:path"
import type { ExactContentSearchResult } from "./exact-content-search"
import {
	c2OracleRow,
	interceptDefaultReader,
	makeTempWorkspace,
	observedFaRow,
	withMutableModule,
} from "./sdt05c2.correspondence-harness"

const ID = "fa-a4-short-chunk-then-loss"

const OMIT_PRECHUNK_RECHECK: readonly [string, string] = [
	"\t\t\t\t\t// C2-FA: re-consume the guard immediately before EACH chunk read\n" +
		"\t\t\t\t\t// (first and every subsequent). A read already in flight is not a\n" +
		"\t\t\t\t\t// violation; a NEW dispatch after a stop observation is.\n" +
		'\t\t\t\t\tif (!admit()) return { kind: "error", chargedBytes: offset }',
	"\t\t\t\t\t// NC-A: pre-chunk receiving recheck OMITTED (disposable mutant).",
]

async function main(): Promise<void> {
	const workspace = makeTempWorkspace()
	fs.writeFileSync(path.join(workspace, "a.txt"), "target\n")
	const control = { live: true }
	const authority = {
		authorizedRoot: workspace,
		taskId: "c2-nc-a-task",
		ownerId: "c2-nc-a-owner",
		grantEpoch: 1,
		decisionEpoch: 1,
		valid: true,
		resolvePathAuthority: () => control.live,
		revalidateAuthority: () => control.live,
	}
	const { obs, restore } = interceptDefaultReader({
		shortFirstRead: 3,
		onReadResolved: (_abs, ordinal, o) => {
			if (ordinal === 1) {
				control.live = false
				o.revoked = true
			}
		},
	})
	try {
		const result = (await withMutableModule("exact-content-search.ts", "ncA", [OMIT_PRECHUNK_RECHECK], (mod) =>
			mod.runExactContentSearch({ operationId: "c2-negative-control", literal: "target" }, authority),
		)) as ExactContentSearchResult
		const observed = observedFaRow(ID, obs, result)
		const oracle = c2OracleRow(ID)
		if (observed === oracle) {
			process.stdout.write("NEGATIVE_CONTROL_NOT_DISCRIMINATING\n")
			process.exit(0)
		}
		process.stderr.write(`CORRESPONDENCE_MISMATCH_DETECTED NC-A oracle=${oracle} mutant=${observed}\n`)
		process.exit(1)
	} finally {
		restore()
	}
}

void main()
