# W2 executed correspondence and workflow comparison (ACT-CLINEMM-AA-05-11)

EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL on INERT fixtures. NOT LIVE.
No recorded incident command was executed.

## Executed oracle correspondence (reuse of AA-05-10 comparator)
- oracle rows: JS-translated `aa0510.correspondence-harness.dfy` (`dafny translate js --include-runtime`) executed by node; 14 rows (w2/oracle-rows.txt).
- observed rows: real production `runStructuredDataInspection` / tool entry point via aa0510.correspondence-observe.ts; 14 rows (w2/observed-rows.json).
- comparator: aa0510.correspondence-check.ts -> receipt.json (w2/correspondence-receipt.json)
  - required_keys 14; missing []; extra []; duplicates []; mismatch_count 0
  - sensitivity controls 6/6 DETECTED (status flip, truthfulness flip, oracle conflation, disclosure-bound breach, roster gap, duplicate occurrence)
  - verdict AA0510_CORRESPONDENCE=PASS
- Proof about a model is not proof of the OS or unmeasured runtime; these are synthetic production-seam observations, not kernel enforcement.

## Pairwise workflow status (honest; no measured NEW strict decrease this ACT)
Reuse (AA-05-10) already established, for the structured-data sub-intent over
already-held authorized JSON, a 1 -> 0 manual approval publication with
equivalent output and unchanged authority. This ACT did NOT re-run the composed
coordinator/runtime paired interaction campaign (P1-P4, N1-N10), so it claims NO
fresh measured strict decrease and does not assert a zero count for K01-K07.

| K | eligible already-authorized sub-intent | status |
|---|---|---|
| K01 | in-workspace pwd/git status/ls/AGENTS.md read | ALREADY_SUPPORTED (incumbent read-class) ; external ~/Downloads = GENUINE_CONSENT_REQUIRED |
| K02 | in-workspace ls evidence/formal-verification ; roster.json | ALREADY_SUPPORTED ; external Downloads = GENUINE_CONSENT_REQUIRED |
| K03 | (external discovery) | GENUINE_CONSENT_REQUIRED |
| K04 | (archive import / write) | GENUINE_CONSENT_REQUIRED + CAPABILITY_UNAVAILABLE |
| K05 | in-workspace wc -l / git log | ALREADY_SUPPORTED (git log already ALLOW) ; external /tmp = GENUINE_CONSENT_REQUIRED |
| K06 | transform of already-held authorized JSON | ALREADY_SUPPORTED via inspect_json reuse ; external /tmp content custody = GENUINE_CONSENT_REQUIRED |
| K07 | git metadata queries | GENUINE_CONSENT_REQUIRED (no typed op; no shell-policy change) |

## Remaining interactions and why
All 24 ASK occurrences remain ASK: they either touch external resources outside
the approved workspace scope (~/Downloads, /tmp), perform a write/archive import,
or run git metadata commands not in the safe allowlist. None is auto-approved.
