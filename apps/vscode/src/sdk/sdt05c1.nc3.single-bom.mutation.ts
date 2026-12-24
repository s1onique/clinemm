/**
 * ACT-CLINEMM-SDT-05-C1 — ISOLATED NEGATIVE CONTROL C (exact content).
 *
 * NOT part of the default GREEN suite (`*.mutation.ts`). It creates a
 * DISPOSABLE mutant copy of the production kernel in which the declared
 * decoder policy removes BOTH leading UTF-8 BOM code units (the pre-repair
 * double-strip). The real kernel runs the `f3-double-bom` vector and the
 * observed row is compared with the executed oracle row.
 *
 * PREDICTED MISMATCH: the mutant reports column=1 / previewUnits=6 where the
 * oracle requires column=2 / previewUnits=7 (the second U+FEFF is CONTENT).
 * EXPECTED EXIT: 1.
 */
import { DEFAULT_EXACT_CONTENT_SEARCH_LIMITS } from "./exact-content-search"
import {
	BOM,
	buildRuntime,
	LITERAL,
	makeTempWorkspace,
	observedRow,
	oracleRow,
	withMutableKernel,
} from "./sdt05c1.correspondence-harness"

const ID = "f3-double-bom"

async function main(): Promise<void> {
	const workspace = makeTempWorkspace()
	const { runtime, stats } = buildRuntime(workspace, {
		dirs: { ".": [{ name: "x.txt", kind: "file" }] },
		files: { "x.txt": `${BOM}${BOM}${LITERAL}\n` },
	})
	const result = await withMutableKernel(
		"ncC",
		[
			[
				`\t\ttext = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes)`,
				`\t\ttext = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes)\n\t\twhile (text.charCodeAt(0) === 0xfeff) text = text.slice(1)`,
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
				DEFAULT_EXACT_CONTENT_SEARCH_LIMITS,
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
	process.stderr.write(`CORRESPONDENCE_MISMATCH_DETECTED NC-C oracle=${oracle} mutant=${observed}\n`)
	process.exit(1)
}

void main()
