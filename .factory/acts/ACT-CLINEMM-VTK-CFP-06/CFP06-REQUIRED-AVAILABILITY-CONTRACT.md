# ACT-CLINEMM-VTK-CFP-06 — Required Fact Availability Authority: W0 Admission Gate

Date: 2026-12-20
ENTRY_HEAD `a0bcd36f4207f69a002bbdbc1c938d650e4896a0` / TREE `13f5688bca892b93aac730f6c0d7fcd372f1aa88`.
Production source changes: **NONE**.
Evidence class: SOURCE_RECON (read + deterministic greps; no live run, no test executed for this gate).

## 1. What this gate decides

Per the ACT's W0.6 admission gate, this ACT may implement a bounded required-fact availability
authority ONLY at a genuine local production consumer that (a) has an authoritative, non-model-authored,
typed required-set demand over exact prior verified-tool-outcome evidence, and (b) deterministically
consumes that evidence at an admission boundary. If no such consumer exists without a new cross-cutting
feature or an arbitrary relevance policy, the ACT must preserve minimal evidence and terminate
`D4 CFP06_REQUIRED_CONSUMER_AUTHORITY_UNAVAILABLE` — and must NOT implement an orphaned library.

## 2. Required gate fields → observed source

| Gate field | Determination | Source anchor (ENTRY) |
| --- | --- | --- |
| SELECTED_CONSUMER | UNAVAILABLE | no production operation consumes a required set of verified outcomes |
| REQUIRED_SET_AUTHORITY | UNAVAILABLE | no typed authoritative producer of a required set |
| CANONICAL_READ_AUTHORITY | present (canonical transcript) but no required consumer binds it | `session-compaction.ts` `canonicalSourceMessages` (54) |
| EXACT_FACT_DOMAIN | `EvidenceAndVerification` verified tool-outcome records (`VerifiedToolOutcome`) | `evidence-continuity.ts:261` |
| ADMISSION_LINEARIZATION_POINT | UNAVAILABLE (no required-admission decision exists) | — |
| BUDGET_AUTHORITY | K=12 (`MAX_CARRIED_OUTCOMES`, 201), 240 chars (211), 4 subjects (939) — selection only, not required-set | `evidence-continuity.ts` |

## 3. Verified source facts (ENTRY_HEAD)

- Cap `MAX_CARRIED_OUTCOMES = 12` at `evidence-continuity.ts:201`.
- Eligibility + selection: `extractVerifiedToolOutcomes` (`evidence-continuity.ts:1736`).
  The K cap is applied **inside** this function to the extracted eligible list: sort by call
  `sourceIndex` ascending, then `splice(0, length - K)` — keep the last K, drop the oldest.
- Carried text uses per-publication aliases `ev-N` (`EVIDENCE_REFERENCE_ALIAS_PREFIX = "ev"`, 2070);
  canonical `toolUseId` is NOT in the carried text.
- Carried section renderer: `renderEvidenceSection` (2186). Application to compacted messages:
  `applyVerifiedEvidenceToCompactedMessages` (2751), called by the compaction seam at
  `compaction.ts:3061` (re-compaction), `:3267` (restore), `:3389` (first compaction). None of these
  accepts a required set; each derives the carried section from the canonical prefix by boundary count.
- Canonical projection: `session-compaction.ts` — `canonicalSourceMessages` (54),
  `createSessionCompactionState` (201), `projectSessionCompactionState` (229).

## 4. Consumer survey (exhaustive production grep at ENTRY)

Deterministic greps over `sdk/packages/core/src` and `apps/vscode/src` (excluding `*.test.ts`) for
`requiredFact|requiredEvidence|requiredOutcome|requiredIds|requiredToolUse|evidence_ids|required_set|requiredSet|demand|mustCarry|mustInclude`
returned **no production symbol** that expresses a typed required-set demand over verified tool outcomes.
Candidate consumer modules examined and their verdicts are recorded in `W0-CONSUMER-SURVEY.json`.
Summary:

1. `projectSessionCompactionState` / `applyVerifiedEvidenceToCompactedMessages` — pure projection /
   carry-forward over the canonical prefix. No required-set input; consumer is the model (arbitrary
   narrative cognition, explicitly out of scope). CFP-05 established `Required(T,consumer)` UNDEFINED.
2. `adjudication-continuity` (`resolveAdjudicationCandidate`, `deriveAcceptedAdjudications`) — has
   explicit evidence references (`evidence_tool_use_ids`), but the reference set originates in a
   strictly-parsed **model-authored** assistant-text envelope (authority PROVISIONAL). The ACT
   prohibits model/narrative-authored demand authority ("User/model/narrative proposals alone cannot
   register or authorize evidence"; "Do not model, prompt, or infer importance to establish authority").
3. `task-conditioned-evidence-selection` — relevance-scored selection. An arbitrary relevance policy,
   explicitly excluded by the ACT.
4. `bounded-evidence-contract`, `source-bound-evidence` (default OFF), `precompaction-knowledge-checkpoint`
   (default OFF) — no deterministic required-set demand.
5. `knowledge-loss-discriminator` extracts the verified-outcome section — an observability/diagnostic
   consumer, not a production decision boundary.

No runtime-authored ("authorized upstream runtime event") typed demand for a specific prior verified
outcome was found in production source.

## 5. Determination

`D4 CFP06_REQUIRED_CONSUMER_AUTHORITY_UNAVAILABLE`. The incumbent source supports bounded selection,
conservation and canonical recoverability (CFP-05), but there is no genuine production operation that
produces and consumes an authoritative, bounded required set of exact prior verified-tool-outcome facts
at a deterministic admission boundary without a new cross-cutting feature or an arbitrary relevance
policy. Per the ACT, no orphan implementation is produced (no production change, no formal K16–K19
extension, no connected witness campaign).

## 6. Minimum reopen condition

A source-supported, runtime-authored (non-model) typed demand producer for a specific canonical
verified-tool-outcome fact at a named deterministic consumer and admission boundary must exist (or be
authorized as a new cross-cutting feature), with a documented authoritative basis and finite budget.
Until then CFP-06 stays D4 and no production enforcement is claimed.
