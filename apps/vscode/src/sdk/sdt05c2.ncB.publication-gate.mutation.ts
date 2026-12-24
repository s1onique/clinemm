/**
 * ACT-CLINEMM-SDT-05-C2 — ISOLATED NEGATIVE CONTROL B (final publication
 * boundary, C2-FB).
 *
 * NOT part of the default GREEN suite (`*.mutation.ts`). It creates a
 * DISPOSABLE mutant copy of the registered tool in which the post-await final
 * publication authority gate (`publicationAuthorized`) is OMITTED, so the
 * mutated tool always finalizes the kernel candidate. It drives the REAL
 * registered entry point from the mutant over the `fb-revoked-post-kernel`
 * scenario (authority revoked at the deterministic egress barrier) and compares
 * the observed FB row with the executed oracle row.
 *
 * PREDICTED MISMATCH: the mutant DISCLOSES the stale candidate (status=complete,
 * disclosed=1) where the oracle requires refused/disclosed=0. The production
 * source is NEVER modified.
 * EXPECTED EXIT: 1 (CORRESPONDENCE_MISMATCH_DETECTED). If the row matched the
 * oracle it would print NEGATIVE_CONTROL_NOT_DISCRIMINATING and exit 0.
 */
import * as fs from "node:fs"
import * as path from "node:path"
import type { AgentToolContext } from "@cline/shared"
import {
	armKernelEgressRevocation,
	c2OracleRow,
	makeHost,
	makeHostControl,
	makeTempWorkspace,
	observedFbRow,
	withMutableModule,
} from "./sdt05c2.correspondence-harness"

const ID = "fb-revoked-post-kernel"

// The publication gate is formatted multi-line in the production tool now, so
// the anchor is the current source text of the SAME gate. The mutation still
// omits `publicationAuthorized` (→ `if (false)`): the intended semantics and
// predicted mismatch are UNCHANGED.
const OMIT_PUBLICATION_GATE: readonly [string, string] = [
	"\tif (\n\t\t!publicationAuthorized(\n\t\t\tboundAuthority,\n\t\t\trequest,\n\t\t\tcandidate.matches.map((match) => match.path),\n\t\t)\n\t) {",
	"\tif (false) {",
]

async function main(): Promise<void> {
	const workspace = makeTempWorkspace()
	fs.writeFileSync(path.join(workspace, "a.txt"), "target\n")
	const control = makeHostControl(workspace)
	const arm = armKernelEgressRevocation(control, "a.txt", () => {
		control.live = false
	})
	const context = { agentId: "c2-nc-b", iteration: 1 } as unknown as AgentToolContext
	const result = await withMutableModule("repository-inspection-tool.ts", "ncB", [OMIT_PUBLICATION_GATE], async (mod) => {
		const tool = mod.createSearchWorkspaceTextTool({ host: makeHost(control) })
		return await tool.execute({ operationId: "c2-negative-control", literal: "target" }, context)
	})
	if (!arm.scheduled()) {
		process.stderr.write("BARRIER_NOT_SCHEDULED\n")
		process.exit(2)
	}
	const observed = observedFbRow(ID, result)
	const oracle = c2OracleRow(ID)
	if (observed === oracle) {
		process.stdout.write("NEGATIVE_CONTROL_NOT_DISCRIMINATING\n")
		process.exit(0)
	}
	process.stderr.write(`CORRESPONDENCE_MISMATCH_DETECTED NC-B oracle=${oracle} mutant=${observed}\n`)
	process.exit(1)
}

void main()
