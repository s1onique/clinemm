/**
 * ACT-CLINEMM-SDT-05-C1 — ISOLATED NEGATIVE CONTROL A (publication authority).
 *
 * NOT part of the default GREEN suite (`*.mutation.ts`). It creates a
 * DISPOSABLE mutant copy of the production kernel in which the post-await and
 * final current-authority gate is omitted (`authorityIsCurrent` → constant
 * true), runs the real kernel over the `f1-revoked-during-read` vector and
 * compares the observed row with the executed oracle row.
 *
 * PREDICTED MISMATCH: the mutant discloses a stale match (status=complete,
 * disclosed=1) where the oracle requires refused/disclosed=0.
 * EXPECTED EXIT: 1.
 */
import {
	buildRuntime,
	LITERAL,
	makeTempWorkspace,
	observedRow,
	oracleRow,
	withMutableKernel,
} from "./sdt05c1.correspondence-harness"

const ID = "f1-revoked-during-read"

async function main(): Promise<void> {
	const workspace = makeTempWorkspace()
	const control = { live: true }
	const { runtime, stats } = buildRuntime(
		workspace,
		{ dirs: { ".": [{ name: "a.txt", kind: "file" }] }, files: { "a.txt": `${LITERAL}\n` } },
		{
			beforeReadFile: () => {
				control.live = false
			},
		},
	)
	const result = await withMutableKernel(
		"ncA",
		[
			// The bare `authorityIsCurrent` literal is no longer unique in the
			// kernel (a second gate lives in the exported
			// `searchDisclosurePermitted` helper), so each anchor is qualified by
			// its own unique surrounding context. The SAME two gates are
			// neutralised (`authorityIsCurrent` → constant true): the control's
			// intended semantics and predicted mismatch are UNCHANGED.
			[
				`\tlet authorityLostInFlight = false\n\tconst authorityIsCurrent = (): boolean => {\n\t\ttry {\n\t\t\treturn authority.revalidateAuthority() === true\n\t\t} catch {\n\t\t\treturn false\n\t\t}\n\t}`,
				"\tlet authorityLostInFlight = false\n\tconst authorityIsCurrent = (): boolean => true",
			],
			[
				`): boolean {\n\tconst authorityIsCurrent = (): boolean => {\n\t\ttry {\n\t\t\treturn authority.revalidateAuthority() === true\n\t\t} catch {\n\t\t\treturn false\n\t\t}\n\t}`,
				"): boolean {\n\tconst authorityIsCurrent = (): boolean => true",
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
					revalidateAuthority: () => control.live,
				},
				undefined,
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
	process.stderr.write(`CORRESPONDENCE_MISMATCH_DETECTED NC-A oracle=${oracle} mutant=${observed}\n`)
	process.exit(1)
}

void main()
