# CCC-C1 DURABLE COMPACTION CONTINUITY — ABSTRACTION, TCB AND CORRESPONDENCE

## Model / production correspondence table

| Dafny (kernel) | Production (TypeScript) | Relation |
| --- | --- | --- |
| `SessionId` | stable task/session id (sidecar path `<sessionsDir>/<sessionId>/<sessionId>.compaction.json`) | ownership is the stable session; never the transient conversation id |
| `Activation(run, conversation)` | successor run/agent id + conversation id | NOT an input of `Adopt`/`Resume` — adoption independence is proved (F2) and exercised by the witness with distinct ids |
| `Message.id` | canonical occurrence identity covered by the boundary hash (role/content/metadata via `sourceMessageHashInput`) | transport `id`/`ts` are explicitly excluded by production |
| `PrefixIdentity(H, b)` | `sourcePrefixHash(canonicalSourceMessages(H), b)` | model uses exact ordered identity; sha256 collision-freedom is a TCB assumption |
| `Candidate(owner, boundary, prefix, summary, prior)` | `createSessionCompactionState({sourceMessages: H[..b], compactedMessages: summary})` | `source_message_count` = b, `source_prefix_hash` = prefix, revision incremented |
| `ValidFor(H, S, owner)` | `projectSessionCompactionState(state, H) !== undefined` + session-scoped sidecar read | refusals: truncated boundary, changed prefix, missing state; foreign owner maps to session-scoped storage |
| `Adopt(H, S, owner)` | `projectSessionCompactionState` result (summary + `sourceMessages.slice(b)`) | `Some(Projection(summary, tail))` ↔ defined array |
| `Install(candidate, prior, authorized, valid, outcome)` | `persistActiveSessionCompactionState` acknowledged write result (CMP-06 durable commit authority) | only an acknowledged, authorised install advances the committed state |
| `ShouldCompact(estimate, trigger)` | `requestInputTokens >= requestTriggerTokens` in `compaction.ts` prepare-turn | structural mapping, NOT an executed pure comparison (local in the prepare-turn) |
| `sanitizeInitialMessagesForSessionStart` prefix conservation | `apps/vscode/src/sdk/initial-message-sanitizer.ts` | the repaired resume-route step; correspondence executed |

## Trust boundary (TCB)

- `ccc01c1.resume-compaction-continuity.dfy`, `ccc01c1.execution-harness.dfy`
- pinned Dafny 4.11.0 (Boogie + solver)
- `ccc01c1.correspondence.ts` (runner + frozen expected rows)
- production pure functions as they exist at SUBJECT_HEAD

## Explicit assumptions / non-goals

1. sha256 collision-freedom / canonicalisation of `source_prefix_hash` (NOT proved here).
2. Semantic-neutral codec round trip (`CodecRoundTrip` is identity in the model; the real codec is an explicit obligation).
3. Acknowledged storage semantics only; filesystem crash consistency beyond the acknowledged result is a non-goal.
4. Deterministic monotone estimator model (`Estimate` = payload weight); no claim about provider tokenizer equality, estimate accuracy, manual compaction or overflow recovery.
5. Summary prose is opaque; no semantic equivalence claim of LLM text.
6. The TypeScript implementation is NOT proved; the correspondence is a hand-authored kernel + bounded differential + real-path witness.
7. Not registered in the canonical formal gate roster; ACT-local qualification only.
