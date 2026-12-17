// ACT-CLINEMM-VTK-BWA-02-C3 — focused runner for the canonical BWA correspondence
// target. It invokes ONLY the gate's exported checkFormalCorrespondence for the
// BWA_CORRESPONDENCE spec (all 19 containment controls, 7 proof mutants,
// model verify, reference compile+execute, production differential, population
// comparison). It does NOT broaden or replace the canonical gate.
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { BWA_CORRESPONDENCE } from "../gate/kernels"
import { checkFormalCorrespondence } from "../gate/vtk-qualify"

const work = mkdtempSync(join(tmpdir(), "bwa-correspondence-focus-"))
try {
	const summary = checkFormalCorrespondence(work, BWA_CORRESPONDENCE)
	console.log("BWA_CORRESPONDENCE_SUMMARY=" + JSON.stringify({
		id: summary.id,
		cases: summary.cases,
		keys: summary.keys,
		outputsSha: summary.outputsSha,
		controls: Object.keys(summary.controls).length,
		decisionControls: summary.decisionControls.map((c) => `${c.id}:${c.disposition}`),
		modelSha256: summary.modelSha256,
		referenceSha256: summary.referenceSha256,
		productionSources: summary.productionSources,
		dafny: summary.dafny,
	}, null, 2))
	console.log("BWA_CORRESPONDENCE_EXIT=0")
} catch (error) {
	console.error("BWA_CORRESPONDENCE_FAILED: " + (error instanceof Error ? error.message : String(error)))
	console.log("BWA_CORRESPONDENCE_EXIT=1")
	process.exitCode = 1
} finally {
	rmSync(work, { recursive: true, force: true })
}
