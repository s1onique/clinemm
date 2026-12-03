// ACT-CLINEMM-HEP-FOUNDATION-01 — CUE policy, workload C (TWL scheduling).
//
// An item is eligible when not completed, not blocked and prerequisites met.
// The FIRST eligible item in input order is recommended. The policy performs
// no ledger transition; it only recommends.
//
// CUE has no `if` expression, so eligibility is a comprehension and the
// recommendation is the first element of the eligible list ("" when empty).
package hep

import "list"

eligible: [for i in input.items if !i.completed && !i.blocked && i.prerequisitesMet {i.id}]

// `padded` guarantees a non-empty list, so indexing is always safe. The
// trailing "" is only used when nothing is eligible.
padded: list.Concat([eligible, [""]])

output: {
	if len(eligible) > 0 {
		status: "RECOMMEND"
		id:     padded[0]
	}
	if len(eligible) == 0 {
		status: "ABSTAIN"
	}
}
