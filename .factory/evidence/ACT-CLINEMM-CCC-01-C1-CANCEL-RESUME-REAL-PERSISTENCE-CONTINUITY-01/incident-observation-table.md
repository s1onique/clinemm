# FROZEN INCIDENT OBSERVATION TABLE — 2026-12-22 (operator-provided; NOT newly executed)

Provenance: REAL (operator-provided frozen facts from the incident bundle; no new provider run, no mutated incident session).
Build identity: version `4.1.26-2767b0f37`, source HEAD `2767b0f3797b2278df961dd3edd9eeefcbe8f62c`, source tree `1709f3ccda1f3d06c13c1dfe2dce2ecab3a4b71a`, on-disk bundle SHA-256 `0d42c8f0e80aef5d59567e8d9f787037a52c5baa827327e5131fcef777163643`.
Manual incident: `manual-incident-mxypy1d7-1-zo0pfh`; session `1797940764905_638h9`; model deepseek-v4.1-flash via openai-compatible.
Evidence source: `evidence-model-behavior-trace.jsonl` (lines 168–173, 240–250, 460–470, 516–526, 539–549, 949–959, 1246–1251); `evidence-provider-request-captures.jsonl` (lines 32, 56, 62, 64, 108); `build-identity.json`, `summary(4).json` (1,252 records evicted by incident snapshot bound; partial-identity task-scoped trace, not incident-exact).

| Abort timestamp | Abort seq | Previous provider input | Next compaction decision seq | Request estimate | Outcome |
| --- | --- | --- | --- | --- | --- |
| 13:00:14.061 | 20104 | 49,612 | 20109 | 767,823 | completed 20112 |
| 13:01:35.963 | 20356 | 41,240 | 20361 | 805,978 | completed 20364 |
| 13:02:33.178 | 20423 | 24,655 | 20428 | 817,664 | completed 20431 |
| 13:03:14.567 | 20454 | 14,011 | 20459 | 817,213 | completed 20462 |
| 13:05:16.434 | 20920 | 87,405 | 20925 | 918,865 | completed 20928 |
| 13:07:21.825 | 21255 | 89,971 | 21260 | 1,025,479 | final decision; completion not retained |

Earlier normal compaction: seq 20021→20023 at 12:57:41.765→12:57:48.597, 414,819→51,686 estimated tokens, 160→13 messages; following provider request reported 37,037 input tokens.
After the five completed successor compactions the measured reduced estimates were 17,244 / 17,212 / 15,772 / 18,543 / 17,858; their diagnostic intervals total 56.824 seconds. All six subsequent decisions show iteration 1 and threshold 414,720 (effective budget 460,800, nominal context 512,000). The final 89,971 provider-reported input explains the screenshot's 90.0k Prv; the prospective estimate was 1,025,479 (247.27% of the trigger).

What is established: repeated resume-associated context expansion and compaction, followed by small provider prompts; the original problem is not solely UI.
What is NOT established from the trace: the precise persistence/adoption failure, validity of the sidecar at the successor boundary, or its on-disk commit/readback. `compaction_completed` is a summarization observation, not a durable-install acknowledgement. No exact sidecar rejection receipt was retained.
