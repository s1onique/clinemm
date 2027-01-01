// ACT-CLINEMM-OPD-02-C7 W4 — VERSIONED C7 SUCCESSOR SOURCE ADMISSION (A02).
//
// WHY THIS FILE EXISTS
// --------------------
// The incumbent OPD A02 authority (`opd01c5.source-admission.ts`) binds the
// FROZEN C5-C5 manifest. On the current committed subject that admission is
// RED (observed: 9 subject hash mismatches — see
// `.factory/evidence/ACT-CLINEMM-OPD-02-C7-.../w4/a02-mismatch-map.md`), and
// those nine subjects are the ALREADY-COMMITTED integrated OPD-02 / OPD-03
// production deltas, not a defect to repair here.
//
// This module is a THIN ADDITIVE SUCCESSOR. It does NOT touch the incumbent
// authority map (`OPD_SUBJECT_PATHS`) or the frozen C5-C5 manifest, both of
// which stay byte-exact: it EXTENDS the map for the successor target only, and
// reuses the incumbent validator itself rather than restating its logic.
//
// The extension binds the C7 qualification artifacts that the native route must
// actually consume — above all the SHARED W1b trusted dispatcher
// (`opd02c7.trusted-invocation.ts`), so a native run cannot silently execute a
// different or older route.
import { OPD_SUBJECT_PATHS, validateOpdSourceManifest, type OpdManifestVerdict } from "./opd01c5.source-admission.ts"

const C7_HERE = "tools/formal-verification/verification"

/** The C7 qualification artifacts the native successor route must bind. */
export const OPD_C7_SUBJECT_PATHS: Readonly<Record<string, string>> = {
	...OPD_SUBJECT_PATHS,
	"c7:dispatcher": `${C7_HERE}/opd02c7.trusted-invocation.ts`,
	"c7:semantic-oracle": `${C7_HERE}/opd02c7.semantic-oracle.ts`,
	"c7:conserved-roster": `${C7_HERE}/opd02c7.conserved-roster.ts`,
	"c7:wrapper-witness": `${C7_HERE}/opd02c7.wrapper-witness.ts`,
	"c7:ctx-identified-delivery": `${C7_HERE}/ctx01c7.identified-delivery.dfy`,
	"c7:ctx-residual-facts": `${C7_HERE}/ctx01c7.residual-facts.dfy`,
	"c7:ctx-residual-binding": `${C7_HERE}/ctx01c7.residual-binding.ts`,
}

/** Required keys of the successor authority map (sorted, as the incumbent does). */
export const OPD_C7_REQUIRED_SUBJECT_KEYS: readonly string[] = Object.keys(OPD_C7_SUBJECT_PATHS).sort()

/**
 * REAL successor source admission. Reuses the incumbent validator verbatim and
 * only supplies the extended authority map, so the successor inherits every
 * duplicate/missing/extra/malformed/mismatch rejection the incumbent performs.
 */
export function validateOpdC7SourceManifest(
	manifestText: string,
	repoRoot: string,
): OpdManifestVerdict {
	return validateOpdSourceManifest(manifestText, repoRoot, OPD_C7_SUBJECT_PATHS)
}
