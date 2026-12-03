// ACT-CLINEMM-HEP-FOUNDATION-01 — CUE policy, workload B (knowledge retrieval).
//
// A record qualifies when relevant AND verified AND applicable. Duplicate
// identities are preserved; the policy does not deduplicate. The comprehension
// preserves input order.
package hep

output: {
	identities: [for r in input.records if r.relevant && r.verified && r.applicable {r.id}]
}
