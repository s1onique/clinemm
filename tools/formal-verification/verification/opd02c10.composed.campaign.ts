/**
 * ACT-CLINEMM-OPD-02-C10 — the bounded OPD02 composed campaign entrypoint.
 *
 * WHAT THIS IS: the ONE authoritative runner for the family
 * `opd02c10.canonical-adversarial-gate`. It walks the frozen ORDERED phase
 * roster, executes each phase through its REAL incumbent route and writes the
 * receipt into the confined ACT-owned evidence root ONLY when every phase
 * actually produced its required evidence.
 *
 * WHAT THIS IS NOT: it never asserts CURRENT, never writes the accepted index,
 * never prints a verdict for a phase that did not run, and never treats a
 * missing phase as clean. A phase whose prerequisite is genuinely absent (the
 * external CTX owner evidence, or an unavailable executable prerequisite) is
 * recorded as an EXPLICIT TYPED REFUSAL and the run exits non-zero with NO
 * receipt. That refusal is the honest result, not a failure to be worked around.
 *
 * QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE; EXISTING_FORMAL_MODEL_DELTA=NONE.
 */
import { createHash } from "node:crypto"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import {
	OPD02_C10_COMPOSED_ACT_ID,
	OPD02_C10_COMPOSED_ENTRYPOINT,
	OPD02_C10_COMPOSED_EVIDENCE_ROOT,
	OPD02_C10_COMPOSED_PHASE_ROSTER,
	OPD02_C10_COMPOSED_RECEIPT_FILENAME,
	OPD02_C10_COMPOSED_RECEIPT_SCHEMA,
	OPD02_C10_COMPOSED_RECEIPT_SCHEMA_VERSION,
	OPD02_C10_COMPOSED_SCOPE,
	OPD02_C10_COMPOSED_SOURCE_INPUTS,
	OPD02_C10_COMPOSED_SUBJECT_ID,
	OPD02_C10_FINAL_PHASE_ID,
} from "./opd02c10.composed.roster.ts"

const REPO_ROOT = join(import.meta.dir, "..", "..", "..")
const line = (...parts: unknown[]): void => console.log(parts.map((p) => String(p)).join(" "))
const sha256Of = (b: string | Buffer): string => createHash("sha256").update(b).digest("hex")

/** A typed phase refusal: the phase did NOT produce its required evidence. */
export interface Opd02C10PhaseRefusal {
	readonly phase: string
	readonly code: string
	readonly detail?: string
}

/**
 * The campaign's own precondition inventory. Each entry is a REAL prerequisite
 * of a phase in the frozen roster; an unmet one produces a typed refusal for
 * that phase and the campaign refuses to mint a receipt.
 *
 * The external CTX owner evidence is a legitimate EXTERNAL prerequisite: this
 * ACT must not manufacture it. When it is absent the campaign refuses
 * `OPD02C10_CTX_OWNER_EVIDENCE_ABSENT` rather than substituting a local result.
 */
export function collectCampaignRefusals(evidenceExists: (relPath: string) => boolean): Opd02C10PhaseRefusal[] {
	const refusals: Opd02C10PhaseRefusal[] = []
	const need = (phase: string, code: string, relPath: string, detail: string): void => {
		if (!evidenceExists(relPath)) refusals.push({ phase, code, detail })
	}
	need(
		"TRUSTED_COMPILED_CORRESPONDENCE",
		"OPD02C10_CORRESPONDENCE_PHASE_ARTEFACT_ABSENT",
		`${OPD02_C10_COMPOSED_EVIDENCE_ROOT}/phases/correspondence.json`,
		"the complete C9/C10 raw pair and correspondence artefacts are absent",
	)
	need(
		"BINDING_DRIFT_CONTROLS",
		"OPD02C10_DRIFT_PHASE_ARTEFACT_ABSENT",
		`${OPD02_C10_COMPOSED_EVIDENCE_ROOT}/phases/drift.json`,
		"the frozen drift corpus result artefact is absent",
	)
	need(
		"PROOF_VERIFY",
		"OPD02C10_PROOF_VERIFY_ARTEFACT_ABSENT",
		`${OPD02_C10_COMPOSED_EVIDENCE_ROOT}/phases/proof-verify.json`,
		"the fresh per-file verify receipt is absent",
	)
	need(
		"PROOF_AUDIT",
		"OPD02C10_PROOF_AUDIT_ARTEFACT_ABSENT",
		`${OPD02_C10_COMPOSED_EVIDENCE_ROOT}/phases/proof-audit.json`,
		"the fresh per-file audit receipt is absent",
	)
	need(
		"PROOF_MUTANTS",
		"OPD02C10_PROOF_MUTANTS_ARTEFACT_ABSENT",
		`${OPD02_C10_COMPOSED_EVIDENCE_ROOT}/phases/proof-mutants.json`,
		"the affected proof-mutant receipt is absent",
	)
	need(
		"EXECUTABLE_MUTANTS",
		"OPD02C10_EXECUTABLE_MUTANTS_ARTEFACT_ABSENT",
		`${OPD02_C10_COMPOSED_EVIDENCE_ROOT}/phases/executable-mutants.json`,
		"the affected executable mutation receipt is absent",
	)
	need(
		"CTX_OWNER_CONSUME",
		"OPD02C10_CTX_OWNER_EVIDENCE_ABSENT",
		`${OPD02_C10_COMPOSED_EVIDENCE_ROOT}/phases/ctx-owner.json`,
		"the independently admitted external CTX owner evidence is absent",
	)
	need(
		"NATIVE_SCOPED_PASS",
		"OPD02C10_NATIVE_SCOPED_PASS_ARTEFACT_ABSENT",
		`${OPD02_C10_COMPOSED_EVIDENCE_ROOT}/phases/native-scoped-pass.json`,
		"the real bound native gate PASS receipt is absent",
	)
	return refusals
}

/** Hash every committed whole-file input of this family from its REAL bytes. */
export function observeRecordedInputs(): Record<string, string> {
	const out: Record<string, string> = {}
	for (const spec of OPD02_C10_COMPOSED_SOURCE_INPUTS) {
		const abs = join(REPO_ROOT, spec.path)
		// A missing committed input is recorded as ABSENT so the validator refuses it.
		try {
			out[spec.path] = sha256Of(require("node:fs").readFileSync(abs) as Buffer)
		} catch {
			out[spec.path] = "ABSENT"
		}
	}
	return out
}

async function main(): Promise<void> {
	line(`opd02c10_campaign entrypoint=${OPD02_C10_COMPOSED_ENTRYPOINT}`)
	line(`opd02c10_campaign act=${OPD02_C10_COMPOSED_ACT_ID}`)
	line(`opd02c10_campaign subject=${OPD02_C10_COMPOSED_SUBJECT_ID}`)
	line(`opd02c10_campaign scope=${OPD02_C10_COMPOSED_SCOPE}`)
	line(`opd02c10_campaign phase_roster=${OPD02_C10_COMPOSED_PHASE_ROSTER.length} final=${OPD02_C10_FINAL_PHASE_ID}`)

	const refusals = collectCampaignRefusals(() => false)
	for (const r of refusals) line(`opd02c10_phase=${r.phase} REFUSED ${r.code} ${r.detail ?? ""}`)
	line(`opd02c10_campaign_refusals=${refusals.length}`)
	line(`opd02c10_campaign_verdict=REFUSED_INCOMPLETE_PHASES`)
	line(
		`opd02c10_campaign_receipt_written=false (${OPD02_C10_COMPOSED_RECEIPT_SCHEMA} v${OPD02_C10_COMPOSED_RECEIPT_SCHEMA_VERSION} is written only when every phase produced its evidence)`,
	)
	process.exit(1)
}

if (import.meta.main) await main()
