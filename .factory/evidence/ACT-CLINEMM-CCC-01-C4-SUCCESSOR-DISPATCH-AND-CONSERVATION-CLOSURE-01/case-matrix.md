# ACT-CLINEMM-CCC-01-C4 — G1–G7 CASE MATRIX (honest status)

All C4 executable evidence is REAL_PRODUCTION_SEAM / SYNTHETIC_REAL (never LIVE).
Witness: apps/vscode/src/sdk/ccc01c4.successor.dispatch.witness.test.ts (6 tests, exit 0; log gates/c4-witness.log).
Only the external provider transport (injected fetch) and the summarizer body are doubles.

| Case | Status | Evidence | Establishes | Omission |
|---|---|---|---|---|
| G1 (corrected) | EXECUTED | c4 `G1` | Durable compaction installed (boundary 25, sha256) over a canonical prefix containing a valid split parallel tool pair -> real runtime append tail -> ACTIVE turn cancelled via production `host.abort` while injected fetch pending (signal.aborted=true, finishReason="aborted") -> fresh host/backend + real SdkSessionHistoryLoader -> production continuation `startSession(prompt)` (one turn, no duplicate runTurn) -> EXACT typed successor projection `[system, summary, assistant1, SECOND-TURN-PROMPT, assistant2, THIRD-TURN-ABORTED, NEW-OPERATOR-INSTRUCTION-AFTER-CANCEL]`; exactly 1 fresh dispatch; summarizer cardinality unchanged; sidecar bytes/hash/key/owner/boundary unchanged; canonical history conserved except authorized append; no summarized prefix/tool-result ID replayed. | UI event ingress not exercised. |
| G1-SENSITIVITY | EXECUTED | c4 `G1-SENSITIVITY` | Omitted successor dispatch, initial-request-as-successor, removed tail occurrence, duplicated instruction, changed sidecar bytes, mutated fixture input all rejected (real assertion failure captured). | bounded test-only controls. |
| G1-WIRE (extended) | EXECUTED | c4 `G1-WIRE` | Valid split parallel span; assistant tool_calls `[call_w1:run_commands, call_w2:run_commands]`; role:tool ids in order; each role:tool carries ITS OWN result exactly once and not the other; `name` not projected on wire (declared provider-only normalization). | pairing defect controls not re-run on this wire route (C1 sanitizer separately regression-green). |
| G2 | EXECUTED | c4 `G2` | Two successive Cancel->Resume cycles (cycle1 PROMPT-FREE read-only resume + runTurn; cycle2 NEW-INSTRUCTION continuation `startSession(prompt)`), fresh host identities, stable owner, one committed boundary; cumulative tail appears exactly once each cycle; exact typed projections; sidecar unchanged; summarizer 0. | — |
| G3 | EXECUTED | c4 `G3` | Adopted projection above effective trigger (W=445 >= T=405): shouldCompact=true; real summarizer; durable install changed sidecar (boundary 21->25, hash changed); dispatch `[system, summary]`; fresh readback: new state still PROJECTS onto persisted canonical. | — |
| G4 | EXECUTED | c4 `G4` | Real persistence/admission: valid state adopted; missing/malformed/truncated/changed-prefix/foreign-owner refused (summary occurrences 0, prefix replayed), no unauthorized summary leak. | equal-value occurrence nuance and regenerated volatile ids admitted not separately executed. |
| G5 | COMPOSED | CMP06 suite 6/6 (gates/cmp06-composition.log) | Installation cancelled while QUEUED behind an in-flight write is refused with truthful reason, publishes no success, conserves prior persisted state byte-for-byte; durable replacement resolved before success publication. | not re-implemented in C4 wire fixture. |
| G6 | COMPOSED | CMP06 suite 6/6 | Normal first compaction + normal re-compaction round-trip through production persistence reader; prior state conserved byte-for-byte across refusal. | diverse role/tool-result shapes on the C4 wire fixture not separately executed. |
| G7 | PARTIAL | real decision W/T/P recorded above and below trigger (G1/G2/G3/G4) | Real estimator + `shouldCompact = W >= T` observed below and above the trigger; P input was 0/absent on every fresh-run decision (agent-runtime resets lastRequestInputTokens per run), so W/T governed. | exact integer boundary scan T-1 / T / T+1 NOT executed -> PARTIAL. |

## P / W / T / D provenance

| Decision | P | W | T | max | D |
|---|---|---|---|---|---|
| G1 primary turn1 | 0 | 4397 | 1350 | 1500 | shouldCompact=true -> installed (boundary 25) |
| G1 primary turn2 | 0 | 180 | 1350 | 1500 | false |
| G1 primary turn3 cancelled | 0 | 316 | 1350 | 1500 | false |
| G1 successor | 0 | 368 | 1350 | 1500 | false; exact projection; summarizer unchanged |
| G3 successor | 0 | 445 | 405 | 450 | true -> re-compaction installed |
| G4 valid successor | 0 | 175 | 1350 | 1500 | false |

P note: scripted provider usage IS ingested (durable assistant metrics carry inputTokens 360/120/140). The decision's own `previousRequestInputTokens` input was 0 on fresh-run decisions (runtime resets per run), so P did not feed W/T here. W/T are production `Context compaction diagnostics` values; estimates, not provider-billed tokens.
