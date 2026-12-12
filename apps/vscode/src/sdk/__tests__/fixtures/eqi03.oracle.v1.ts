/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03) —
 * THE ORACLE for the first trusted executable predicate.
 *
 * THIS IS THE INDEPENDENTLY CONTROLLED EXPECTATION. It is a SEPARATE file from
 * the subject (`eqi03.subject.v1.ts`) and is never imported by it. The oracle
 * states what the subject MUST do; the subject implements what it does.
 *
 * Why the separation matters
 * --------------------------
 * A test that asserts a constant declared by the same test proves nothing: the
 * "implementation" and the "expectation" would be the same bytes, so any
 * behaviour would pass. Here the two are independent inputs, so a subject with
 * a deliberately wrong implementation genuinely FAILS.
 *
 * The oracle is NOT model-editable in any meaningful sense for the purposes of
 * this predicate: the host hashes its bytes into the predicate's DEFINITION
 * identity and into the SUBJECT identity, so changing it changes the identity
 * of every evidence item, and evidence carrying the old identity is
 * inapplicable.
 *
 * The oracle expresses a real, checkable property of the subject: the subject
 * must implement `qualifyWorkspace` such that it reports the number of
 * qualified files in a directory, and it must NOT report a positive count for
 * a directory that contains no qualified file.
 */

export interface EQI03Subject {
	/**
	 * Report how many files under `directory` satisfy the qualification
	 * criterion: a file whose name ends with `.qualified`.
	 */
	qualifyWorkspace(directory: string): number
}

/**
 * The oracle's expectation, evaluated against a subject.
 *
 * The oracle decides; the subject only implements. This function is the
 * "trusted test expectation" of the ACT's positive fixture table.
 */
export function oracleExpectsQualifiedCount(subject: EQI03Subject, directory: string, expected: number): boolean {
	try {
		const observed = subject.qualifyWorkspace(directory)
		return observed === expected
	} catch {
		// A subject that throws does not satisfy the oracle.
		return false
	}
}
