# ACT-CLINEMM-MODEL-CONVERGENCE-01 — W2: evidence qualification

**Short ID:** MC-01 (W2)
**Inputs:** the two live arms (W1) and the retained MC-01A live export.
**Predecessor:** MC-01A — `CONVERGENCE_EVIDENCE_SOURCE_QUALIFIED_LIVE_PENDING`

Each fact below is classified **OBSERVED** (read from a named artifact) or
**UNAVAILABLE** (not observable on this substrate). No unavailable fact is
written as zero. No causal claim below rests on ordinal or timestamp
adjacency: where the arms' own stream carries no stamped identity, the fact
is reported as unavailable rather than inferred.

---

## W2.0 — The honest framing of "live export" on this substrate

MC-01A qualified the corrected export projection at the **source** level; its
disposition was `CONVERGENCE_EVIDENCE_SOURCE_QUALIFIED_LIVE_PENDING`. The
pending part is the first **post-correction live export**.

Two facts constrain what that can mean here, both observed:

1. The GUI extension host cannot start on this machine (Electron/VS Code
   SIGSEGV 139, W0 §W0.5), so the export surface that only the extension host
   drives (`prepareAutomaticIncidentExport` → `writeAutomaticIncidentZip`) was
   never reached by a live session **in this experiment**.
2. The arms ran on the **SDK core** substrate (W1 §W1.1). That substrate does
   **not** install the extension host's `modelBehaviorTraceSink`, so the
   arms' own executions minted **no** model-behavior-trace records and
   **no** archive exists for them. Observed: the arms' data directories contain
   no trace artifact (only `sessions/`, `settings/`, `logs/hooks.jsonl`).

Therefore the arms' own executions have **no host-captured live archive**.
What this ACT can and does qualify is:

* the **corrected export projection against live-derived facts**, driven
  through the REAL production seam
  (`recordModelBehaviorTrace` → `collectEvidenceInventory` →
  `projectMbtRecord`), and
* the **retained MC-01A live export** (the archive a real extension-host
  session produced), whose archive integrity and artifact binding are verified
  here.

The MC-01A archive is **pre-correction** (it is the evidence of the defect),
so it is qualified as a **regression witness for the corrected projection**,
not as a post-correction live export.

## W2.1 — The retained MC-01A live export, qualified

| Fact | Value | Verdict | Source |
| --- | --- | --- | --- |
| Archive path | `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01A/evidence/incident-bundle.zip` | OBSERVED | file |
| Archive SHA-256 | `6374b82664d0011d382aa0e8d0b209e64a03c8cfe141993f33b17d7436cd2b68` | OBSERVED | `shasum -a 256`; matches `w4-qualification.json → bundleArtifact.sha256` |
| Member `evidence-model-behavior-trace.jsonl` SHA-256 | `6b5e08c1f8dcf874e09f84d4bbe511c303ce5cd7a3f2c26fb8fc2a2add20d347` | OBSERVED | recomputed from the retained member; matches `w3-export-boundary-diagnostic.json → historicalExportedMember.memberSha256` |
| Archive member set | 23 members, including `manifest.json`, `evidence-index.json`, `evidence-model-behavior-trace.jsonl` | OBSERVED | `unzip -l` |
| Archive integrity | readable, all members decompress, member hash equals the recorded hash | OBSERVED | `unzip -l` + recomputed SHA-256 |
| Artifact binding | `manifest.json` carries `incidentId`, `incidentIdentity` (session/task/epoch/coordinator/host), `identityResolution.kind = live`, `sourceCommit` | OBSERVED | `incident-bundle-manifest.json` |
| Model / provider identity in the member | **absent**: 0 of 992 records carry a top-level `modelRequestId`, `providerId` or `modelId`; the top-level key sets are `{event, evidenceBoundary, payload, runId?, seq, sessionId, timestamp}` | OBSERVED | parse of the retained member |
| Payload fact classes in the member | **5 distinct keys** only: `thinkingEnabled`, `maxOutputTokens`, `toolCount`, `attempt`, `wireOutputTokenLimit` | OBSERVED | parse of the retained member |
| Tool-call identity in the member | **absent**: 0 of 284 tool records carry a `toolCallId` | OBSERVED | parse of the retained member |
| Verdict on that archive | it is the **defect evidence** (the loss boundary), i.e. PRE-correction | OBSERVED | the two rows above |

## W2.2 — The corrected export projection, driven over live-derived facts

The control is `evidence/mc01-w2-export-qualification.ts` (experiment-only; it
changes nothing in production). It re-emits each arm's **live observations**
into the REAL producer API and then runs the REAL canonical collector, whose
member is written by the **corrected** projection.

| Fact | Arm A | Arm B | Verdict |
| --- | --- | --- | --- |
| Provider identity retained (top level, of 40/60 request records) | 40 | 60 | OBSERVED |
| Model identity retained (top level) | 40 | 60 | OBSERVED |
| Request identity (`modelRequestId`) retained | 40 | 60 | OBSERVED |
| Tool-call identity (`toolCallId`) retained (of 88/122 tool records) | 88 | 122 | OBSERVED |
| Tool NAME leaked into the payload | **0** | **0** | OBSERVED |
| Provider-reported reasoning tokens retained (where the provider reported one) | 33 | 57 | OBSERVED |
| Requests where the provider reported NO reasoning tokens — stayed ABSENT, not zero | 7 | 3 | OBSERVED |
| Exported member SHA-256 | `2945464b310b1cb0b3d2ff422ea0532fb48dcb55dc3d6abc5effae8bc60399c9` | `adaa78e824187665ce2ed416409529afd1693423963fa44cd307332920de9e3c` | OBSERVED |

Artifacts: `evidence/arms/arm-a.export-member.jsonl`,
`evidence/arms/arm-b.export-member.jsonl`,
`evidence/arms/arm-a.export-qualification.json`,
`evidence/arms/arm-b.export-qualification.json`,
`evidence/arms/export-qualification.json`.

**Provenance of the control (stated, not hidden):** these are a **re-emission**
of the arms' live observations, not a host-captured archive. It therefore
qualifies *the corrected projection's retention behaviour*; it does **not**
create a live export for the arms, and no claim about the arms is drawn from
it.

## W2.3 — The W2 checklist, fact by fact

| # | W2 fact | Arm A | Arm B | Classification and why |
| --- | --- | --- | --- | --- |
| 1 | Model and provider identities | `deepseek` / `deepseek-flash` | `minimax` / `MiniMax-M3.1-Flash` | **OBSERVED** — `evidence/arms/arm-*.session.json` (the runtime's own manifest) |
| 2 | Request identity conservation | 40 logical requests, each with its own request record | 60 logical requests, each with its own request record | **OBSERVED** for the request↔record count; **UNAVAILABLE** for the arms' *runtime-minted* `modelRequestId`, because the SDK substrate minted none and the arms' stream carries no request identity |
| 3 | Request→tool causal correlation **where stamped** | — | — | **UNAVAILABLE** for the arms: no request identity is stamped on their tool events, so a request→tool join could only be made by ordinal/timestamp adjacency, which this ACT forbids. The projection's *capability* to carry the correlation is OBSERVED in the control (identity retained on both request and tool records) |
| 4 | Start / finish / error / abort accounting | 40 request-finish, 0 error, 0 abort, 1 terminal `done` | 60 request-finish, **1 non-recoverable error at iteration 60**, 0 abort, 0 `done` | **OBSERVED** from the arms' event streams |
| 5 | Wire attempt identities and counts | unavailable | unavailable | **UNAVAILABLE** — the arms' stream exposes one `usage` event per logical request and no per-attempt wire identity; `attempt` is not observable on this substrate |
| 6 | Provider usage conservation | Σ = session-reported (input 2 098 311, cached 2 060 032, output 6 043, cost $0.017824146) | Σ = session-reported (input 3 724 514, cached 3 650 944, output 5 508, cost $0.085323060) | **OBSERVED** — the sum over the arms' per-request usage equals the runtime's own session totals exactly, in both arms |
| 7 | Reasoning effort and reported token counts | effort: native `low` (requested); provider-reported reasoning tokens present on 33/40 requests, absent on 7 | effort: native `low` (requested); present on 57/60, absent on 3 | **OBSERVED** for the requested native setting and the reported/absent coverage; **UNAVAILABLE** for the provider's *echoed* effort (neither provider reports the effort it applied) |
| 8 | Edit failure classifications | 0 edit failures — Arm A made 2 `editor` calls, both successful | 0 edit failures — Arm B never opened `editor` | **OBSERVED** (zero failures occurred); the *failure-category vocabulary* is **UNAVAILABLE** because no failure was produced to classify |
| 9 | Compaction observations | none observed | none observed | **UNAVAILABLE** as a positive fact: neither arm's stream carries a compaction event, and the arms' keyword hits are agent prose, not telemetry. No compaction is claimed |
| 10 | Archive integrity and artifact binding | MC-01A archive: hash, member set, manifest identity binding all verified | same archive | **OBSERVED** (§W2.1) — but it is the PRE-correction archive; the arms have **no** archive (W2.0) |
| 11 | The corrected projection's retention behaviour | OBSERVED (all control rows of §W2.2) | OBSERVED | **OBSERVED** |

### Facts that remain unavailable for the whole experiment

* The arms' runtime-minted `modelRequestId` and any per-request wire attempt
  identity.
* The provider's echoed reasoning effort.
* A host-captured post-correction live archive for either arm.
* The edit-failure category vocabulary and any compaction telemetry, because
  neither event occurred.

## W2.4 — W2 terminal status

W2 is **complete**: every fact is classified OBSERVED or UNAVAILABLE with the
artifact it was read from; the corrected export projection is qualified over
live-derived facts through the real production seam; the retained MC-01A live
export is qualified for archive integrity and artifact binding; and no causal
claim rests on ordinal or timestamp adjacency (the one place where adjacency
would have been the only available join — request→tool correlation — is
reported as unavailable instead).
