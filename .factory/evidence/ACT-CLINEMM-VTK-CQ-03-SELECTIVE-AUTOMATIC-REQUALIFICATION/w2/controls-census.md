# W2/W3 — Frozen control census (C01–C12)

Expected outcomes frozen before running. C01–C03 live in the incumbent status
suite (`freshness-status.test.ts`, cases `CQ03-C01`…`CQ03-C03`); C04–C12 live in
`selective-requalify.test.ts`. Raw executed output:
`../w1/controls-status-observed.txt` (40 pass / 0 fail) and
`controls-selective-observed.txt` (9 pass / 0 fail).

| ID | Required witness | Frozen expected | Case | Result |
| --- | --- | --- | --- | --- |
| C01 | Exact registered scope set | Complete set accepted; missing / duplicate / unregistered refused | `CQ03-C01` | PASS |
| C02 | Execution-subject provenance | Resolved commit/tree + required-input identities agree; mismatch or missing provenance refuses | `CQ03-C02` | PASS |
| C03 | Requested/declared scope correspondence | Mismatch refused; scoped composition exclusion does not enlarge claims | `CQ03-C03` | PASS |
| C04 | CURRENT control | Deterministic REUSE; zero runner calls; unchanged receipt/index | `CQ03-C04` | PASS |
| C05 | Registered STALE and ready | Exactly one correct supported invocation in requested mode | `CQ03-C05` | PASS |
| C06 | Dry run / unsupported / not-ready route | Zero runner calls; explicit reasons; no evidence mutation | `CQ03-C06` | PASS |
| C07 | Missing / ambiguous dependency or policy mismatch | Explained refusal; no execution / publication | `CQ03-C07` | PASS |
| C08 | Runner failure / incomplete verdict | No new accepted receipt; prior evidence conserved | `CQ03-C08` | PASS |
| C09 | Input / environment / subject drift or cancellation | No new accepted receipt; typed failure or interrupted outcome | `CQ03-C09` | PASS |
| C10 | Accepted successor publication | Evidence and index coherent; exact digest and scope; previous receipt untouched | `CQ03-C10` | PASS |
| C11 | Repeated run after CURRENT | REUSE; no new run, index entry or duplicate receipt | `CQ03-C11` | PASS |
| C12 | Unrelated committed input change | No freshness invalidation when all required inputs agree | `CQ03-C12` | PASS |

Expected / Executed / Pass / Fail / NOT_EXECUTED: **12 / 12 / 12 / 0 / 0**.

Honest classification: C04–C12 are bounded deterministic fixture observations
over injected runner/clock/drift seams — they are SYNTHETIC orchestration
controls, not live gate receipts. C05 exercises the registered-STALE selection
path, but no genuine STALE subject exists on the committed subject (all STALE are
unsupported `GATE_TARGET`), so **no live real-gate witness was executed**; see
`../w4/witness-binding.md`.
