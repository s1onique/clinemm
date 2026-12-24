/**
 * ACT-CLINEMM-SDT-05-C1 — ISOLATED NEGATIVE CONTROL B (physical read budget).
 *
 * NOT part of the default GREEN suite (`*.mutation.ts`). It creates a
 * DISPOSABLE mutant copy of the production kernel in which the aggregate
 * remaining allowance is ignored at the read dispatch (`allowance` is the
 * per-file cap only). The real kernel is run over the `f2-aggregate-binds`
 * vector and the observed row compared with the executed oracle row.
 *
 * PREDICTED MISMATCH: the mutant requests 1048576 bytes where the oracle
 * requires requested=1 (aggregate cap binds) and reports a different
 * truncatedBy/readBytes outcome.
 * EXPECTED EXIT: 1.
 */
import { DEFAULT_EXACT_CONTENT_SEARCH_LIMITS } from "./exact-content-search"
import {
	buildRuntime,
	LITERAL,
	makeTempWorkspace,
	observedRow,
	oracleRow,
	withMutableKernel,
} from "./sdt05c1.correspondence-harness"

const ID = "f2-aggregate-binds"

async function main(): Promise<void> {
	const workspace = makeTempWorkspace()
	const { runtime, stats } = buildRuntime(workspace, {
		dirs: { ".": [{ name: "a.txt", kind: "file" }] },
		files: { "a.txt": `${LITERAL}\n` },
	})
	const limits = { ...DEFAULT_EXACT_CONTENT_SEARCH_LIMITS, maxTotalReadBytes: 1 }
	const result = await withMutableKernel(
		"ncB",
		[
			[
				"\tconst allowance = Math.max(0, Math.min(limits.maxFileBytes, remainingAggregate))",
				"\tconst allowance = Math.max(0, limits.maxFileBytes)",
			],
		],
		(kernel) =>
			kernel.runExactContentSearch(
				{ operationId: "c1-negative-control", literal: LITERAL },
				{
					authorizedRoot: workspace,
					taskId: "c1-nc-task",
					ownerId: "c1-nc-owner",
					grantEpoch: 1,
					decisionEpoch: 1,
					valid: true,
					resolvePathAuthority: () => true,
					revalidateAuthority: () => true,
				},
				limits,
				undefined,
				runtime,
			),
	)
	const observed = observedRow(ID, result, stats)
	const oracle = oracleRow(ID)
	if (observed === oracle) {
		process.stdout.write("NEGATIVE_CONTROL_NOT_DISCRIMINATING\n")
		process.exit(0)
	}
	process.stderr.write(`CORRESPONDENCE_MISMATCH_DETECTED NC-B oracle=${oracle} mutant=${observed}\n`)
	process.exit(1)
}

void main()
