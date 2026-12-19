# ACT-CLINEMM-VTK-CFP-05 — Bounded Fact Selection Contract (frozen before observation)

Date: 2026-12-20
ENTRY_HEAD: `c9a64fac267a670267c0751d99fabc0d38c0bf10`
ENTRY_TREE: `fab759acb494e8fb94f757d5114cea2a84c8ff20`
Domain: `EvidenceAndVerification` verified-tool-outcome records only.
Evidence class: SYNTHETIC_REAL_PRODUCTION_SEAM (connected local seams, deterministic
summarizer double, disposable store). NOT LIVE.

## 1. Symbols

| Symbol | Meaning |
| --- | --- |
| A | Registered authoritative facts; semantic changes only by authorized events. |
| T | Canonical persisted source (canonical transcript), incl. record identity/status/provenance where present. |
| B | Actual committed sidecar/prefix boundary and revision (`source_message_count`, `source_prefix_hash`, `conversation_id`, `updated_at`). |
| E | Ordered legitimate authority/source events (canonical appends, compactions). |
| N | Untrusted narrative (`compaction_summary` prose); not an authority or selection oracle. |
| Eligible(T,B) | Ordered source-derived records admissible for the carried section at that boundary, per the actual eligibility+dependency contract (below). |
| C | Bounded carried projection with publication-local aliases and exact supported fields. |
| Tail(T,B) | Actual canonical uncompressed suffix `canonical.slice(B.source_message_count)`, separate from C. |
| Required(T,consumer) | Source-supported required facts for the declared consumer, **if defined** — see §6 (UNDEFINED in current source). |
| O | Eligible records omitted from C due to capacity (not ineligible/superseded). Recorded by canonical source ID in test evidence; not a production overflow field. |

## 2. Source anchors (verified at ENTRY_HEAD)

- Cap: `MAX_CARRIED_OUTCOMES = 12` — `sdk/packages/core/src/extensions/context/evidence-continuity.ts:201`.
  Also `MAX_CARRIED_OUTCOME_CHARS = 240` (line 211), `MAX_CARRIED_SUBJECTS = 4` (line 939).
- Eligibility/extraction/selection: `extractVerifiedToolOutcomes` (line 1736).
- Rendering (aliases/fields): `renderEvidenceSection` (line 2186); `applyEvidenceToSummary` (line 2507).
- Application to compacted messages: `applyVerifiedEvidenceToCompactedMessages` (line 2751).
- Canonical/prefix/projection: `session-compaction.ts` — `canonicalSourceMessages` (54),
  `createSessionCompactionState` (201), `projectSessionCompactionState` (229).
- Compaction seam: `compaction.ts` — `applyVerifiedEvidenceToCompactedMessages` calls at
  `prepareTurn` (3061, 3389) and restoration (3267); decline branch (1600).
- Local host guards: `local-runtime-host.ts` — `isIncomingCompactionStateStale` (300),
  `persistActiveSessionCompactionState` (3392), `enqueueCompactionStateWrite` (3509),
  `updateSessionCompactionState` (3260).

## 3. Cap K and where it applies (frozen)

- **K = 12** (`MAX_CARRIED_OUTCOMES`).
- The cap applies to the **extracted, eligible verified-tool-outcome list** inside
  `extractVerifiedToolOutcomes`: after gathering eligible outcomes it sorts by
  `sourceIndex` (the canonical index of the tool CALL) ascending and, if `length > K`,
  `splice(0, length - K)` — keeps the **last K (most recent by call source index)** and
  drops the oldest. Order stays ascending.
- It does **not** apply to canonical T, to ineligible records, or to the file-fact budget
  (`MAX_CARRIED_FILE_FACTS = 12`, separate section, default-OFF:
  `SOURCE_FILE_FACT_CARRY_FORWARD_ENABLED = false`).
- The cap is applied per extraction; every publication re-extracts from the canonical prefix.
- **Consequence observed in W3 (B01c/B02/B04):** because the cap is applied INSIDE
  `extractVerifiedToolOutcomes`, the extractor itself returns at most K records
  (13 eligible → 12 returned; the earliest eligible record by call `sourceIndex`
  is dropped before rendering). The publication-local alias table (`ev-0..ev-11`)
  is then assigned over the already-capped list, so omission is NOT visible as a
  missing alias and renumbering each render does not make aliases durable identities.

## 4. Eligibility (frozen, from `extractVerifiedToolOutcomes` + `classifyToolResultStatus`)

An outcome is carried only when ALL hold:
1. A canonical `tool_use` block exists for the result's `tool_use_id` (else `unmatched_result`).
2. The id is claimed by exactly one call (else `ambiguous_call_id`).
3. The id is answered by exactly one result (else `ambiguous_result_id`).
4. If the result declares a `name`, it equals the matched call's declared name (else `tool_name_mismatch`).
5. The result's canonical index is not before the call's (`result_precedes_call`).
6. Result status is `succeeded`: result block `is_error !== true`; every operation payload has
   `success === true` (and no `success === false`/`isError === true`); a payload with neither
   signal makes status `unknown` (failed ⇒ `payload_failure`; unknown ⇒ `no_success_signal`) —
   both rejected, not carried.
- **Supersession/expiry:** none for verified outcomes (no source-supported expiry/invalidation
  of a succeeded outcome). **Deduplication:** none beyond fail-closed duplicate-id rejection;
  a carried list therefore has unique `toolUseId`.
- Outcome record fields: `toolUseId` (canonical), `toolName` (call's), `status` (`succeeded`),
  `sourceIndex` (call index), `evidence.subjects` (allowlist classifications from the call
  input, ≤4), `evidence.commandCount` (number of signal payloads in the result).

## 5. Ordering, ties, aliases, supported fields (frozen)

- **Order:** ascending `sourceIndex` (call index). Sort is stable `(l,r)=>l.sourceIndex-r.sourceIndex`;
  a **tie** (two calls in the SAME canonical message ⇒ equal `sourceIndex`) keeps the order
  the results were enumerated in canonical result blocks (stable-sort stability).
- **Per-publication aliases:** `renderEvidenceSection` builds the alias table *per render*
  over the kept `ledger.outcomes` in order: first kept outcome → `ev-0`, next → `ev-1`, …
  Aliases are **publication-local** and may renumber between publications; they are NOT
  durable identities. Canonical `toolUseId` is NOT published in the carried line.
- **Carried line (supported fields):**
  `- <publishedToolLabel> (<ev-N>): succeeded[ — <details>]`
  where `details` = [`"<commandCount> commands"` iff commandCount > 1] then escaped subjects
  joined by `"; "`. `publishedToolLabel = resolvePublishedToolLabel(toolName)` (trusted
  vocabulary name or neutral `"tool"`). Line truncated to 240 chars + `"..."`.
- **Repeated compaction source:** `applyVerifiedEvidenceToCompactedMessages` derives the
  section from the **canonical prefix** `canonicalSourceMessages(messages).slice(0, boundaryCount)`
  (boundaryCount = sidecar `source_message_count`, or full canonical length on a new
  compaction). A prior carried section is stripped/replaced (idempotent); prior carry-forward
  TEXT is never read as an authority.
- **Boundary projection:** `projectSessionCompactionState` returns
  `[...sidecar.messages, ...canonical.slice(source_message_count)]` provided the prefix hash
  (or legacy last-message key) matches and `source_message_count <= |canonical|`.

## 6. Consumer, overflow representation, required availability (frozen)

- **Declared deterministic consumer:** `projectSessionCompactionState` (the production
  projector that builds the provider-visible continuation: sidecar messages + canonical tail),
  re-evaluated in the restoration path of `prepareTurn`. Model cognition / arbitrary provider
  payload semantics are NOT claimed.
- **Overflow representation:** the rendered evidence section contains **no field or marker**
  identifying eligible-but-omitted facts (no count, no "omitted", no canonical id). The
  `RejectedVerifiedOutcome[]` ledger covers *ineligible* results only and is not rendered.
  ⇒ **OVERFLOW_REPRESENTATION = STRUCTURAL_ABSENCE** (confirmed by B04).
- **Required(T,consumer):** **UNDEFINED** in current source — no priority/required-set
  distinction exists for verified outcomes. Therefore required-availability (FP-10's third
  property) is a **contract gap**, not a fabricated RED.
- **Fallback:** the only source-supported fallback is the decline/no-compaction branch
  (`compaction.ts:1600` returns undefined when auto and not needed ⇒ history stays canonical)
  and the canonical transcript itself readable via `host.readSessionMessages`. Neither is
  invoked by the compacted-context consumer to recover a *capped* omitted fact (the
  re-derivation in the restoration path re-applies the same K cap). Whether a capping
  fallback exists is measured in B04; per the frozen contract the *required-availability*
  property is expected to remain PARTIAL.

## 7. Independent oracle (frozen; hand-checkable)

For fixture records with distinct `(id, subject[, commandCount])` in declared source order,
the independent selector is:
- `Eligible = all fixture records satisfying §4` (in declared order);
- `Kept = Eligible` if `|Eligible| ≤ K`, else the last `K` of `Eligible`;
- `Omitted = Eligible[0 .. |Eligible|-K]` when `|Eligible| > K`, else `[]`;
- `alias(Kept[i]) = "ev-"+i`; published fields derived from the fixture record directly.
Assertions compare **exact** parsed carried records (alias, tool label, status, subject list,
commandCount), not counts. Canonical identities are aligned independently by fixture id map
(distinct payloads/subjects make wrong-member or wrong-payload errors detectable).



