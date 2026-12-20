# ACT-CLINEMM-VTK-CFP-06 — TERMINAL REPORT

**ACT_ID:** ACT-CLINEMM-VTK-CFP-06 — Required Fact Availability Authority
**Disposition:** **D4 — CFP06_REQUIRED_CONSUMER_AUTHORITY_UNAVAILABLE**
**Classification:** NEW_CORRECTNESS_CAPABILITY
**Date:** 2026-12-20
**Epic:** VTK-CFP — Compaction Fact Preservation
**Parent:** ACT-CLINEMM-VTK-CFP-05 / D2 CFP05_BOUNDED_SELECTION_QUALIFIED_REQUIRED_AVAILABILITY_PARTIAL

## Custody and Git identity

- Repository root `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`; origin
  `git@github.com:s1onique/clinemm.git`; branch `main`; clean tracked/staged state; no active Git
  operation; no protected stashes; no foreign worktree contents.
- **ENTRY_HEAD** `a0bcd36f4207f69a002bbdbc1c938d650e4896a0` / **ENTRY_TREE** `13f5688bca892b93aac730f6c0d7fcd372f1aa88`.
- **SUBJECT_HEAD/TREE:** none — production source changes **NONE** (D4: no orphan implementation).
- **FINAL_HEAD/TREE:** this evidence-only commit (the commit containing this file).
- Parent manifests re-verified byte-for-byte at entry (`shasum -a 256 -c SHA256SUMS`): CFP-01/02/03/04/05 all OK. No parent evidence edited.
- Parent custody hints reconciled against discoverable history (CFP-01 `78a2e579d`, CFP-02 `27dfd0612`/`c0035a53b`,
  CFP-03 `d61b9abc6`/`a9e8d6e88`, CFP-04 `71b34b342`/`4b9e13cdf`, CFP-05 `4872518a3`/`5dbde20db`); the
  actual ENTRY_HEAD is a descendant with no CFP-domain production delta.

## W0 admission gate — selected consumer determination (D4)

The ACT's W0.6 gate authorizes a bounded required-fact availability contract ONLY at a genuine production
consumer with an authoritative, non-model, typed required-set demand over exact prior verified-tool-outcome
evidence consumed at a deterministic admission boundary. Otherwise the ACT must preserve minimal evidence and
terminate D4 without an orphan implementation.

Exhaustive production-source survey at ENTRY (see `CFP06-REQUIRED-AVAILABILITY-CONTRACT.md`,
`W0-CONSUMER-SURVEY.json`) found **no** production symbol expressing a typed required-set demand over
verified tool outcomes. Candidate consumers and verdicts:

- `projectSessionCompactionState` / `applyVerifiedEvidenceToCompactedMessages` (`evidence-continuity.ts:2751`,
  call sites `compaction.ts:3061/3267/3389`) — pure projection/carry-forward; no required-set input; CFP-05
  established `Required(T,consumer)` UNDEFINED.
- `adjudication-continuity` (`resolveAdjudicationCandidate`, `deriveAcceptedAdjudications`) — has explicit
  evidence references (`evidence_tool_use_ids`) but the set originates in a strictly-parsed **model-authored**
  envelope (PROVISIONAL) ⇒ excluded by the ACT's model/narrative-demand prohibition.
- `task-conditioned-evidence-selection` — relevance policy (excluded).
- `bounded-evidence-contract`, `source-bound-evidence` (default OFF), `precompaction-knowledge-checkpoint`
  (default OFF), `knowledge-loss-discriminator` (diagnostic) — no deterministic required-set demand.

No runtime-authored ("authorized upstream runtime event") typed demand for a specific prior verified outcome
was found. Determination: **D4 CFP06_REQUIRED_CONSUMER_AUTHORITY_UNAVAILABLE**.

## Baseline discrepancy / scope

No production change; no baseline discriminator, connected witness campaign (A01–A08), or formal K16–K19
extension was executed because no consumer authority exists to qualify. CFP-05's D2 (bounded selection
qualified, `Required` undefined, `OVERFLOW_REPRESENTATION = STRUCTURAL_ABSENCE`, canonical source
recoverability ESTABLISHED_BOUNDED) is preserved unchanged.

## Original FP-01..FP-10 dual status (unchanged from parent; verbatim obligations in reconciliation)

| FP | Abstract | Production |
| --- | --- | --- |
| FP-01 bounded fact conservation | VERIFIED (CFP-02; K11/K14) | ESTABLISHED_BOUNDED (within K=12) |
| FP-02 canonical identity/provenance | NOT_EXECUTED (not in carried text) | PARTIAL (aliases publication-local) |
| FP-03 exact carried facts | VERIFIED (K12) | ESTABLISHED_BOUNDED |
| FP-04 unrelated stores | NOT_EXECUTED | OUT_OF_SCOPE |
| FP-05 stale/cancel/failure non-overwrite | VERIFIED | ESTABLISHED_BOUNDED (G1 described) |
| FP-06 TWL/terminal lifecycle | NOT_EXECUTED | NOT_ESTABLISHED |
| FP-07 ordered event replay | VERIFIED (CFP-04; K14) | ESTABLISHED_BOUNDED |
| FP-08 recovery correspondence | VERIFIED | ESTABLISHED_BOUNDED |
| FP-09 consumer availability | PARTIAL (K15 conditional) | PARTIAL (required set undefined) |
| FP-10 capacity/overflow + required availability | bounded selection VERIFIED (K11–K14); availability CONDITIONAL (K15) | UNCHANGED — required availability OPEN (no consumer authority); canonical recoverability ESTABLISHED_BOUNDED |

No required-availability claim is made. D4 preserves the parent's FP-09/FP-10 PARTIAL status; CFP-06 adds
no abstract/production status change.

## Commands / gates and observed exits (local deterministic gate receipts)

| Gate | Command | Result |
| --- | --- | --- |
| Repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | exit 0, PASS (21,768 tracked paths, 0 ephemeral root fixtures) — `gate-repository-hygiene.txt` |
| Extension typecheck | `cd apps/vscode && bun run check-types` | exit 0 (protos + tsc + compat + webview) — `gate-extension-typecheck.txt` |

Bun used: 1.3.14 (at `/opt/homebrew/bin/bun`; not on the sandbox PATH by default). Dafny present at
`/run/current-system/sw/bin/dafny` but NOT invoked (no formal extension in D4).

## Evidence root and manifest

`.factory/acts/ACT-CLINEMM-VTK-CFP-06/` — `CFP06-PARENT-RECONCILIATION.md`,
`CFP06-REQUIRED-AVAILABILITY-CONTRACT.md`, `W0-CONSUMER-SURVEY.json`, `gate-repository-hygiene.txt`,
`gate-extension-typecheck.txt`, `terminal.md`, `SHA256SUMS`. No raw secrets; source/fixture evidence only.

## Required markers

- PRODUCTION_ENFORCEMENT = NONE (D4; no genuine consumer authority, no production change)
- REQUIRED_SET_AUTHORITY = UNAVAILABLE
- CONSUMER_ADMISSION_BOUNDARY = UNAVAILABLE (no deterministic required-admission decision exists)
- FP10_REQUIRED_AVAILABILITY = UNCHANGED_OPEN (no consumer authority; parent PARTIAL preserved)
- OVERFLOW_REPRESENTATION = STRUCTURAL_ABSENCE (unchanged from CFP-05)
- CANONICAL_SOURCE_RECOVERABILITY = ESTABLISHED_BOUNDED (unchanged from CFP-05)
- EXACT_REQUIRED_FACT_RECOVERY = NOT_ESTABLISHED
- BUDGET_EXHAUSTION = NOT_APPLICABLE (no selected consumer; no required-set budget semantics)
- CANONICAL_PROVENANCE_IN_CARRIED_TEXT = ABSENT (aliases publication-local, not canonical IDs)
- G1_STALE_GUARD_CORRESPONDENCE = NOT_CHANGED (parent OBSERVED_BOUNDED preserved)
- NON_LOCAL_HOST_LINEARIZATION = OUT_OF_SCOPE
- POWER_LOSS_CRASH_DURABILITY = NOT_CLAIMED
- ARBITRARY_NARRATIVE_SEMANTIC_PRESERVATION = NOT_CLAIMED
- LIVE_QUALIFICATION = PENDING_OPERATOR
- VSIX_PACKAGING = NOT_AUTHORIZED / NOT_EXECUTED

## Ledger and successor

Ledger obligations settled: child gates host-verified; root attested; outstanding count 0.

**One successor recommendation:** only if a source-supported, runtime-authored (non-model) typed demand
producer for a specific canonical verified-tool-outcome fact at a named deterministic consumer and admission
boundary is established or authorized as a new cross-cutting feature (with documented authority basis and
finite budget), reopen CFP-06 at that single seam. Until then, do not implement a required-set authority.
No automatic successor, packaging, or live activity.

