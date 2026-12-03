// ACT-CLINEMM-HEP-FOUNDATION-01 — CUE policy, workload A (scalar decision).
//
// CUE has no `if` expression and no ternary, so the decision is expressed as
// a list of mutually exclusive cases; exactly one case matches.
//
// Semantics (identical to the CEL and Dhall policies):
//   - no measurement available            -> USE_DEFAULT
//   - measurement available, no pressure   -> USE_DEFAULT
//   - pressure high, no experiment         -> COMPACT
//   - pressure high, experiment, boundary   -> COMPACT
//   - pressure high, experiment, mid-work  -> DEFER
package hep

cases: [
	{
		cond:  input.measurementAvailable && input.pressureHigh && (!input.experimentActive || input.atWorkBoundary)
		value: "COMPACT"
	},
	{
		cond:  input.measurementAvailable && input.pressureHigh && input.experimentActive && !input.atWorkBoundary
		value: "DEFER"
	},
	{
		cond:  !(input.measurementAvailable && input.pressureHigh)
		value: "USE_DEFAULT"
	},
]

output: ([for c in cases if c.cond {c.value}])[0]
