# ACT-CLINEMM-HAA-04-03-C7 — ADAPTER SPY vs OBSERVATION COMPARISON

The ADAPTER SPY (`requests` — an independent array pushed inside the offline
`model.stream(request)`) is the invocation and FINAL-request witness. The
trace-sink delegation spy (`submissions`) records what the REAL runtime emitted
to the REAL `TDP03_DISPATCH_ATTRIBUTION_SINK`. The two are compared, never
conflated. EVIDENCE CLASS: SYNTHETIC_REAL (offline deterministic transport, no
network, no paid inference, no credentials).

| Row (test) | adapter spy | runtime emissions | retained records | archive readback |
| --- | --- | --- | --- | --- |
| ROW1 admitted submission | 1 request | 1 submission, `preparationRequestId` + `modelRequestId` present, payload has `finalProjectionFingerprint` (string), `finalProjectionRepresentation`, `finalProjectionRepresentationVersion` (number), `finalProjectionFingerprintProducer` | 1 record: `submitted=true`, `predecessor=none`, `classification=first-observation`, `finalRepresentationRelation=unknown` (no submitted predecessor), `stageExact=true`, `preparationRequestId` equals the emitted identity | 1 JSONL row with those facts; `dispatch.status=joined`, 1 attempt, `usageStatus=known`, `inputTokens=120`; NO 64-hex digest and NO raw content in the attribution/summary members |
| ROW2 evaluated-then-stopped | 0 requests for the stopped run, 1 for the later real run | none for the stopped run | stopped record: `submitted=false`, `classification=unknown`, `predecessor=unknown`, `stageExact=true`; later record: `submitted=true`, `predecessor=none`, `classification=first-observation` | — |
| ROW3 physical ceiling (`maxPhysicalAttempts=2`) | 2 requests (the ceiling still binds the REAL invocations) | 2 submissions, distinct `modelRequestId`, 2 distinct preparation ids (this route re-prepares per attempt), the two FINAL fingerprints DIFFER | 3 records: 2 `submitted=true`, 1 DENIED-attempt preparation `submitted=false` / `classification=unknown` | DENIED row: `dispatch.status=unjoined` (no attempt invented); each submitted row: `joined`, exactly 1 attempt, `usageStatus=unknown` (never invented); certified attempt total = 2 = actual invocations |
| ROW4 later beforeModel transform | run A: no late marker; run B: request messages contain `LATE-TRANSFORM-ONLY-IN-FINAL-REQUEST` (the preparation observation was already taken from the message-builder output) | `finalProjectionFingerprint` differs between A and B | second record: `submitted=true`, `predecessor=observed`, `identity=distinct`, `finalRepresentationRelation=differs`, `surface=unknown`, `classification=unknown` | — |
| ROW5 direct core ingress (labelled DIRECT) | n/a (no runtime dispatch) | n/a | absent/foreign/conflicting identity → no join; duplicate attempt → idempotent; distinct retry attempt → conserved, no second E2 row; equal FINAL fingerprint → relation `equal`, surface `equal`, classification still `unknown` (scope unknown); differing fingerprint → `differs`/`unknown`; evicted pending (known history gap) → no join, no invented first-observation | — |
| ROW6 observer OFF / FAULT | 1 request, status `completed` in both | — | 0 records when capture is OFF (public profile) | — |

Exit-code / assertion receipts from the last executed run are stored in the
evidence root as `haa0403c7-witness-tests.log` and `haa0403c7-agents-tests.log`.
