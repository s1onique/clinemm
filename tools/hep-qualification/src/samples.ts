/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — sample inputs.
 *
 * A sample input of the right SHAPE is required to compile a CUE policy
 * (CUE is a unification language: the policy only type-checks against a
 * concrete input) and to type-check a Dhall policy (Dhall records need
 * concrete field types).
 *
 * The samples are intentionally NOT taken from the fixture set so that a
 * compile-time check cannot accidentally be satisfied by a fixture value.
 */

export const SAMPLE_INPUTS: Record<string, unknown> = {
	"A.compaction": {
		measurementAvailable: true,
		pressureHigh: false,
		experimentActive: false,
		atWorkBoundary: false,
	},
	"B.knowledge": {
		records: [{ id: "sample", relevant: true, verified: true, applicable: true, notes: [] }],
	},
	"C.scheduling": {
		items: [{ id: "sample", completed: false, blocked: false, prerequisitesMet: true }],
	},
}

/**
 * Dhall cannot infer the type of an empty list, so the marshaller needs a
 * type hint per collection field. The value is the FULL Dhall type of the
 * list, e.g. "List Text".
 */
export const DHALL_TYPE_HINTS: Record<string, string> = {
	notes: "List Text",
	records: "List { id : Text, relevant : Bool, verified : Bool, applicable : Bool, notes : List Text }",
	items: "List { id : Text, completed : Bool, blocked : Bool, prerequisitesMet : Bool }",
}
