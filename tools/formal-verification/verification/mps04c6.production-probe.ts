// ACT-CLINEMM-MPS-04-C6 (W2/R02) — PRODUCTION PRODUCER PROBE (qualification-only).
//
// Emits the REAL production observation rows for the registered roster. It
// REUSES the incumbent correspondence runner's production seam
// (`productionRow`, which drives the real production accumulator / coverage
// authority / host cut) — it is NOT a duplicate implementation.
//
// Exit 0 = the production producer ran to completion. A nonzero exit (or a
// missing boundary trace) is a controlled fault the admission gate must
// REJECT, never silently accept on row match.
//
//   bun mps04c6.production-probe.ts
import { REGISTERED_CASES, productionRow } from "./mps04c3.correspondence.ts"

for (const key of REGISTERED_CASES) {
	process.stdout.write(`${productionRow(key)}\n`)
}
