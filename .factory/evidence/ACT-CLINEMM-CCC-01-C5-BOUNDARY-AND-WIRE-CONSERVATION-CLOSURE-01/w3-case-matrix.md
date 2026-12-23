# ACT-CLINEMM-CCC-01-C5 — W3 REMAINING G4/G6 AND WIRE VARIANT MATRIX

All rows use C4's real disk/LocalRuntimeHost/SessionRuntime/AgentRuntime/SdkSessionHistoryLoader/gateway/openai-compatible adapter path. Only deterministic injected transport and summarizer body are doubles.

## Accepted C4 scope retained (re-run unchanged)
C4 G1 corrected successor dispatch, G1-SENSITIVITY, G1-WIRE association, G2 two-cycle conservation, G3 recompaction, G4 negative/refusal controls, CMP06 G5/G6 composition remain accepted. C4 witness re-run PASS 6/6 (`gates/c4-witness.log`); CMP06 re-run PASS 6/6 (`gates/cmp06-composition.log`). New C5 rows add ONLY outstanding cases.

## G4 positive volatile regeneration + same-envelope canonical refusal
Witness: `ccc01c5.g4-positive-regeneration.witness.test.ts` (real FileSessionService codec -> fresh host/loader; real persistence re-write).
| case | persisted mutation | dispatches | summary occ | prefix replayed | sidecar bytes unchanged | boundary | result |
|---|---|---|---|---|---|---|---|
| regenerate | strip volatile id/ts from every persisted message; restore through real codec | 1 | 1 | false | true | 25 | ADOPTED; fresh id/ts minted (id string, ts number, new id vs original); canonical prefix views equal; prefix hash == sidecar source_prefix_hash; exact typed projection; no replay |
| same-envelope-content | keep id/ts, mutate canonical content of prefix message 0 | 1 | 0 | true | true | 25 | REFUSED; no summary leak; prefix hash differs |
| same-envelope-metadata | keep id/ts, add durable metadata field on prefix message 1 | 1 | 0 | true | true | 25 | REFUSED; no summary leak; prefix hash differs |

## G4 equal-value distinct-occurrence nuance
Witness: `ccc01c5.g4-equal-values.witness.test.ts` (two ordered equal canonical user messages in committed prefix; real codec/admission; large-budget fresh successor).
| case | mutation | dispatches | summary occ | prefix replayed | equal prefix occ | equal tail occ | sidecar unchanged | result |
|---|---|---|---|---|---|---|---|---|
| swap-equal | swap two equal-value prefix messages | 1 | 1 | false | 2 | 0 | true | ACCEPTED; canonical key equal; order/cardinality conserved; swapping indistinguishable equal canonical values not falsely claimed to change semantic hash |
| reorder-unequal | swap adjacent unequal prefix messages | 1 | 0 | true | 2 | 0 | true | REFUSED; canonical key differs |
| remove-one | delete one equal prefix occurrence | 1 | 0 | true | 1 | 0 | true | REFUSED; cardinality change detected |
| equal-tail | append two ordered equal-value user messages to visible tail | 1 | 1 | false | 2 | 2 | true | ADOPTED; both equal tail occurrences projected in order, count 2; durable prefix conserved |

## G6 cancellation AFTER durable acknowledgement
Witness: `ccc01c5.g6-durable-ack.witness.test.ts` (composes CMP06 durable-commit authority with actual active Cancel->Resume).
- Real `persistSessionCompactionState` wrapper observed durable ack after atomic write and disk parse: ack `sha256=06dad771f3e860f4281a812a4eca080ecb678625cbf69675ccfc3a0f66f017d9`; requested boundary == disk boundary == 25; ack observed at first dispatch `ackAtFirstDispatch=1`.
- Timeline: durable_ack index 1 < cancel-requested 5 < cancel-settled 6 < successor dispatch 7. Active cancel via production `host.abort` while transport hung; signal aborted; outcome finishReason not `completed`; abort did not throw.
- Fresh FileSessionService read sidecar bytes equal ack bytes and dispatch-time bytes; final sidecar sha equals ack sha (no rollback/re-summarization). Fresh host/loader restored regenerated `<id>/<ts>`, conserved canonical prefix, exact typed projection (summary once, tail once, instruction once), fresh summarizer calls 0, successor dispatches 1, persisted tail 4, boundary 25.
- CMP06 composition 6/6 retained; this witness proves ordering on selected shape, not a normal round-trip.

## Visible-tail split tool-result wire variants on adopted state
Witness: `ccc01c5.wire-variants.witness.test.ts`; valid ordered split results in VISIBLE TAIL of adopted state (not compaction-disabled control).
| case | durable prepopulated names | tool_call_ids (wire order) | wire tool names | result marker occurrences (1,2) | summary occ | dispatches | durable prefix conserved | sidecar unchanged | disk before -> after |
|---|---|---|---|---|---|---|---|---|---|
| mixed-name | result1 name present, result2 absent | [wv_call_mixed-name_1, wv_call_mixed-name_2] | [null, null] | [1, 1] | 1 | 1 | true | true | 32 -> 35 |
| both-name | both names present | [wv_call_both-name_1, wv_call_both-name_2] | [null, null] | [1, 1] | 1 | 1 | true | true | 32 -> 35 |
| no-name | both absent | [wv_call_no-name_1, wv_call_no-name_2] | [null, null] | [1, 1] | 1 | 1 | true | true | 32 -> 35 |
All rows: assistant tool_calls order/name exact `run_commands` x2; each tool message carries own payload exactly once, no foreign payload; order call -> tool1 -> tool2 -> after-tools -> final instruction; durable name semantics preserved (durableName1/2 match prepopulated presence); durable prefix conservation through fresh readback; sidecar bytes/key conserved; adopted summary once; no prefix replay. Provider-only omission of name is accepted because the actual openai-compatible route serializes role:tool with tool_call_id and does not project name; durable association/value/order exact. No cross-provider claim.

## Genuine pairing defects at sanitizer -> real adapter
Witness: `ccc01c5.pairing-defects.witness.test.ts`; real SdkSessionHistoryLoader sanitizer -> real adapter, compaction enabled, high budget.
| defect | provider request | contract result | tool_call_ids (wire order) | wire contents / marker counts |
|---|---|---|---|---|
| missing result for second parallel call | 1 dispatch | REPAIRED_VALID_WIRE | [defect_m1, defect_m2] | own result once; missing id gets production migration placeholder `[migration] Tool result missing in legacy conversation history.`; own marker count 1; no misassociation |
| duplicate result for first call | 1 dispatch | REPAIRED_VALID_WIRE | [defect_d1, defect_d2] | first retained once; duplicate marker count 0; second call own payload once |
| out-of-order results | 1 dispatch | REPAIRED_VALID_WIRE | [defect_o1, defect_o2] | reordered to call order; each own payload once (counts [1,1]) |
No valid result silently dropped or misassociated; no owner check weakened; invalid shapes not asserted to pass raw. No rejection contract triggered on this sanitizer path for these shapes. A raw-unsanitized direct-host probe was environment-blocked (EPERM logs/hooks.jsonl) and is NOT claimed as production rejection evidence; rejection-on-invalid at another boundary remains unestablished/omitted rather than fabricated.

## Evidence composition and omissions
- C4 proves accepted G1-G4/CMP06; C5 adds exact G7, strengthened G1 canonical/append, G4 regeneration/equal-value, G6 post-ack cancel, visible-tail wire, pairing repair. Composition interface: same FileSessionService/message codec + LocalRuntimeHost prepare-turn install + SdkSessionHistoryLoader + openai-compatible adapter path; shared C5 harness records decision identities and exact typed wire.
- Omissions: UI event ingress; LIVE provider/live qualification (operator-owned, LIVE_QUALIFICATION=NOT_EXECUTED); generic cross-provider audit; rejection-on-invalid route not established on this path.

