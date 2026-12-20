# ACT-CLINEMM-VTK-CFP-06 — Parent Evidence Reconciliation (W1)

Date: 2026-12-20
Domain: `EvidenceAndVerification` verified-tool-outcome records only.
Evidence class: SOURCE_RECON (source read + deterministic greps; no live run).

## 1. Custody at entry

- Repository root `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`;
  origin `git@github.com:s1onique/clinemm.git`; branch `main`.
- ENTRY_HEAD `a0bcd36f4207f69a002bbdbc1c938d650e4896a0`
  ENTRY_TREE `13f5688bca892b93aac730f6c0d7fcd372f1aa88`.
- Tracked and staged state clean; no active Git operation; no stashes; no foreign worktree contents.
- Parent manifests re-verified byte-for-byte at entry (`shasum -a 256 -c SHA256SUMS`, tail): CFP-01 OK,
  CFP-02 OK, CFP-03 OK, CFP-04 OK, CFP-05 OK. No parent evidence was modified.

## 2. Parent custody hints vs discoverable ancestry

Parent CFP-05 reported (as custody hints, not new ancestry floors):
ENTRY `c9a64fac267a670267c0751d99fabc0d38c0bf10` / `fab759acb494e8fb94f757d5114cea2a84c8ff20`;
SUBJECT `bd0ed6a0ee22c5ed45113a600d79e619f1645ca4` / `870630eb9d34c0ea06cc01643f41c6cc7db54d58`;
FINAL `768af5ecae00ff17e3b85d6d8875b042f23610fb` / `bf7b80d3e04727d6309eddd627aac884bb26eb24`.

Actual discoverable history at entry (`git log --oneline`): CFP-01 `78a2e579d`, CFP-02 `27dfd0612`/`c0035a53b`,
CFP-03 `d61b9abc6`/`a9e8d6e88`, CFP-04 `71b34b342`/`4b9e13cdf`, CFP-05 `4872518a3`/`5dbde20db`.
CFP-05's ENTRY (`c9a64fac2`) is an ancestor in this history. The ACTUAL entry head above is a
descendant whose production source for the CFP domain is unchanged relative to the parent
qualification (no production delta since CFP-05, which reported production changes NONE).

## 3. Original FP-01..FP-10 obligations (restored verbatim from CFP-01)

Restored from `.factory/acts/ACT-CLINEMM-VTK-CFP-01/CFP-FORMAL-CONTRACT.md` §3 (table rows verbatim;
abstract obligation column and production/consumer column kept separate):

| ID | Original obligation (verbatim) | Class at CFP-01 |
| --- | --- | --- |
| FP-01 | Conservation: every in-scope required active fact preserved; no silent drop | READY_FOR_PROOF |
| FP-02 | Integrity: equality includes canonical value, scope, identity, status, not mere cardinality | READY_FOR_PROOF |
| FP-03 | Provenance: preserved evidence identity + recoverable reference; storage/authenticity assumptions explicit | PARTIAL |
| FP-04 | Non-fabrication: compaction alone cannot register/settle/supersede/elevate a narrative claim | READY_FOR_PROOF |
| FP-05 | Supersession: legitimate order/status transitions preserved; stale values not resurrected | READY_FOR_PROOF |
| FP-06 | Obligation conservation: typed pending/settled and observed/consumed preserved exactly absent an authoritative transition | PARTIAL |
| FP-07 | Compositionality: induction over finite successful compactions; interleaved event replay equivalence | READY_FOR_PROOF |
| FP-08 | Atomicity: reject/stale/cancel/failure preserves committed authority; persistence/recovery linearization identified | PARTIAL |
| FP-09 | Availability: each fact required by a named deterministic consumer available in canonical form when it acts (≠ prompting/comprehension) | PARTIAL |
| FP-10 | Boundedness/totality: fixed context capacity cannot force dropping required authority; overflow explicitly represented / safe fallback exists | PARTIAL |

Note on FP-03: the historical publication-local aliases (`ev-N`) lack durable canonical identity, so the
provenance column stays PARTIAL (canonical `toolUseId` is NOT in the carried text; aliases are per-render).
Note on FP-04: non-fabrication over narrative summary prose is the original obligation.
Note on FP-05: supersession original obligation unchanged.
Note on FP-08: atomicity original obligation unchanged (non-local host linearization out of scope).

## 4. G1 stale-guard correspondence (unchanged)

CFP-05 exercised a real installation guard with a constructed re-split persisted transcript: a shorter
later prefix was accepted (28→25) when the prior state could not project over the incoming view; a
same-source count-dominant control refused. This is NOT a naturally observed runtime resplit, NOT a
proof of fact loss, and NOT universal correspondence. A canonical tail may carry a result for a call
located before the boundary (split pair); a result id alone is not proof of complete consumer
availability. G1 model correspondence stays PARTIAL. No stale policy is changed in this ACT.

## 5. Preserved evidence classifications

- CFP-05 B01–B06 connected witnesses: SYNTHETIC_REAL_PRODUCTION_SEAM (deterministic summarizer double,
  disposable store, real LocalRuntimeHost/FileSessionService). NOT LIVE.
- Formal model schedules are labelled SYNTHETIC unless actually derived from bound trace rows; the
  existing corrected evidence classifications are preserved.

## 6. Parent D2 status at entry

CFP-05 terminal disposition D2 `CFP05_BOUNDED_SELECTION_QUALIFIED_REQUIRED_AVAILABILITY_PARTIAL`:
bounded selection (K=12) qualified; `Required(T,consumer)` UNDEFINED in current source (contract gap);
`OVERFLOW_REPRESENTATION = STRUCTURAL_ABSENCE`; canonical source recoverability ESTABLISHED_BOUNDED.
This ACT (CFP-06) was opened to turn the conditional K15 result into a source-enforced required-fact
availability contract at one genuine local production consumer — subject to the W0 consumer-authority
admission gate.
