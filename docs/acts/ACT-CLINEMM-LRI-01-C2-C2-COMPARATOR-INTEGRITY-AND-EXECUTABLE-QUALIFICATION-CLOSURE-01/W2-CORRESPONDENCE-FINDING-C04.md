# W2 — C04 correspondence finding (production vs frozen expectation)

ACT: ACT-CLINEMM-LRI-01-C2-C2-COMPARATOR-INTEGRITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
Mode: qualification only. `PRODUCTION_DELTA=NONE` · `FORMAL_MODEL_DELTA=NONE` · `TWL_DELTA=NONE`.

This note records an ACTUAL correspondence finding on two frozen C04 keys. Nothing was
weakened to fit: the frozen roster, the frozen model, the normalizers and the comparator
refusal rules are unchanged. Neither key was turned into a PASS.

## 1. `C04.differentConnection.refused`

Frozen expectation (`CORRESPONDENCE.md`, F04, discriminator M09):

| field | frozen scenario | frozen expectation |
| --- | --- | --- |
| `C04.differentConnection.refused` | identity handshake and read on different connections | `failureKind=Refused` |

### What production actually does

The production control seam has **no cross-connection identity binding**. Searching
`apps/vscode/src/sdk/control-seam/` for `connectionId`, `connection-handshake` and
`differentConnection` returns nothing; a read is authorised per connection by the read
bearer, and the production fleet probe itself states the opposite discipline — it performs
its handshake and its read on **the same** connection
(`control-seam-fleet-client.ts`: “AUTHENTICATED IDENTITY HANDSHAKE on this exact connection”
followed by “2. The requested read, on the SAME connection”).

### Minimal reproducer (measured, exit 0)

A real `startControlSeamFleetEndpoint` incarnation, then a **fresh** AF_UNIX connection to its
published socket with **no** identity handshake, then the real production client:

```
ControlSeamClient.request("clinemm_get_run", "sess-lri01c2c2")
```

Observed:

```json
{"ok":true,"errorCode":null,
 "resultKeys":["sessionId","running","queuedPromptCount","taskId","runtimeStatus","runId","model"]}
```

Production **admits** the read. There is no production code path that produces the modelled
`Refused` outcome for this scenario, so the frozen expectation cannot be satisfied by the
current production seam — and the qualification adapter may not manufacture it.

## 2. `C04.stalePayload.refused`

Frozen expectation (F04, M09): scenario “payload provenance = another identity”, expectation
`failureKind=IdentityMismatch`.

Searching the control-seam production source for `stalePayload`, `payloadProvenance` and
`payload … provenance` finds **no provenance-identity guard** on a read payload. The seam has
no such check to observe, so the key is `NOT_EXECUTED` for cause, not for lack of effort.

## 3. Status of the two keys

Both are recorded as **NOT_EXECUTED** with the exact cause above. Per the ACT, a demonstrated
production/model contradiction is captured and the qualification is not completed by
repairing production or weakening the model — that adjudication belongs to the operator.

## 4. Everything else measured in W2 (actual execution)

`bun tools/formal-verification/verification/lri01c2c2.observed-side-check.ts`

```
EXPECTED-SIDE: frozen=49 accepted=49 refused=0
OBSERVED-SIDE: collected=27 of 49 frozen keys
COMPARE: expected=49 observed=27 agreed=27 discrepancies=22 pass=false
```

All 22 remaining discrepancies are `missing observed row` (genuinely unexecuted keys):
C04 ×2 (this note) · C05 ×9 · C06 ×6 · C07 ×5.

Per-family real observations: C01=6 · C02=7 (complete) · C03=3 · C03-authority=4 · C04=7.

## 5. Controls conserved after every change

| Suite | Result |
| --- | --- |
| `lri01c2c2.comparator-witness-controls.ts` | `witnesses=8 satisfied=8 failed=0` |
| `lri01c2.comparator-adverse-controls.ts` | `controls=33 refused=33` |
| `lri01c2c2.oracle-decoder-probe.ts` | ALL CHECKS PASSED |

## 6. Declared normalization added in this ACT (N2, qualification code only)

`OPAQUE_INCARNATION_OUTCOME_FIELDS = [selectedIdentity, echoedIdentity]` and
`OPAQUE_INCARNATION_EVIDENCE_KEYS = [provenance]`, applied as a **bijective per-row
renaming** at comparison time only (`canonicalizeOpaqueIncarnations`). It preserves equality
**and** inequality (`#id1`, `#id2`, … distinct tokens stay distinct; `null` never renamed),
which is exactly what N2 permits “only where declared”. It closed the two
`echoedIdentity` discrepancies (model synthetic label `4711-aaaa` vs the real opaque random
incarnation id) without weakening any refusal — the 33/33 adverse controls are unchanged.
