/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03) —
 * THE SUBJECT under evaluation for the first trusted executable predicate.
 *
 * This is the IMPLEMENTATION the oracle judges. It is a separate file from the
 * oracle (`eqi03.oracle.v1.ts`), and the oracle never imports it.
 *
 * The implementation is deliberately small and real: it counts the files under a
 * directory whose names end with `.qualified`. That is a genuine behavioural
 * property — the wrong implementation below produces a DIFFERENT count for the
 * same inputs, so the oracle genuinely discriminates.
 *
 * THE NEGATIVE CONTROL
 * --------------------
 * `deliberatelyWrongSubject` implements the same interface incorrectly (it
 * counts EVERY file, not just the qualified ones). Running the SAME oracle
 * against it MUST fail. That is the discriminator that proves the predicate
 * observes behaviour rather than a constant.
 *
 * The host hashes this file's bytes into the subject identity, so a later
 * mutation of the subject invalidates any evidence produced against it.
 */

import { readdirSync } from "node:fs"

import type { EQI03Subject } from "./eqi03.oracle.v1"

/** The CORRECT implementation under evaluation. */
export const subject: EQI03Subject = {
	qualifyWorkspace(directory: string): number {
		return readdirSync(directory).filter((name) => name.endsWith(".qualified")).length
	},
}

/**
 * The DELIBERATELY INCORRECT implementation: the negative control.
 *
 * It counts every entry, so it disagrees with the oracle on any directory that
 * contains a non-qualified file. The same authorized oracle must fail against
 * it.
 */
export const deliberatelyWrongSubject: EQI03Subject = {
	qualifyWorkspace(directory: string): number {
		return readdirSync(directory).length
	},
}
