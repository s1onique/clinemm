# Counts, coverage delta and precise reopens

## Mechanical counts (reconciled from the JSON, not forced)
| Metric | C7 reported/baseline | after W0 | after C8 | expected hypothesis |
| --- | --- | --- | --- | --- |
| canonical IDs | 97 | 97 | 97 | 97 |
| UNQUALIFIED | 12 | 12 | 1 | 12 after correction; 1 after adjudication |
| PARTIAL_OVERLAP | 69 | 72 | 80 | 72 after correction |
| CLINEMM_ONLY | 6 | 6 | 8 | 6 after correction |
| OPENCODE_ONLY | 10 | 7 | 8 | 7 after correction |
| KEEP intent | 75 | 75 | 84 | derived |
| UNREVIEWED intent | 11 | 11 | 0 | derived |
| ADAPT intent | 6 | 6 | 6 | derived |
| ADOPT intent | 5 | 5 | 7 | derived |
| coverage rows | 22 | 22 | 22 | 22 |

After W0: three UX rows OPENCODE_ONLY -> PARTIAL_OVERLAP (72/7/12/6), intent unchanged (notifications ADOPT,
dictation ADAPT, workspace.picker ADOPT).
After C8 adjudication: 8 rows -> PARTIAL_OVERLAP; policy.provider -> OPENCODE_ONLY; cm.sandbox and
cm.capture.provider -> CLINEMM_ONLY. Intents: policy.managed and policy.provider ADOPT; the other nine KEEP.
cm.verification.baseline conserved UNQUALIFIED / KEEP.
UNQUALIFIED 12 -> 1 is catalogue classification progress only: not complete source content coverage, not parity
and not runtime qualification.

## Coverage delta
coverage.json act_id set to ACT-CLINEMM-CHP-02-C8. Notes extended on authority.clinemm, authority.opencode,
observability.clinemm, observability.opencode, economics.clinemm, economics.opencode (cm.instructions.provenance).
All 22 rows remain status PARTIAL; statuses unchanged; leaf accounting is distinct from content examined.

## Precise reopens (unresolved dimensions at the present pins)
1. code.policy.managed (ClineMM): no centrally authoritative managed-policy/administrator authority located; hosted
   remote-config is not equivalent. Reopen in CHP-04 with an installed/pinned ClineMM comparison pin; witness needs
   disposable configuration fixtures.
2. policy.provider (ClineMM): provider availability authority absent within the declared scope; adoption candidate.
   Reopen after an implementation or pin change with a pin-bound authority path.
3. policy.directory: only edit-target containment vs external-directory permission; no confinement/security
   effectiveness claim. Reopen needs a safe isolated testbed (CHP-03), not static inference.
4. policy.config: precedence evidence static only; reopen with disposable configuration fixtures (CHP-03).
5. policy.enterprise: enterprise federation / external gateway control-plane behavior not qualified; reopen with a
   pinned installed integration path, never with live accounts/IdP.
6. obs.logs / obs.trace: emission and bounded capture are static; capture completeness, retention bounds, redaction
   correctness and readback are unverified; reopen with privacy-preserving isolated-event witnesses (CHP-03).
7. cm.sandbox: static selector design only (secure-by-default darwin per module doc; dogfood profile records an
   explicit classification). Installed-default and platform activation need a pinned installed path; no escape or
   isolation test.
8. cm.capture.provider: gate/default and installed activation need a pinned installed path; no real provider data
   may be collected.
9. cm.capture.incident: automatic trigger/owner and bounded contents are static; diagnostic bundle is not complete
   incident causal evidence. Reopen with isolated non-sensitive events.
10. cm.instructions.provenance: emitted provenance metadata vs observed provider payload correspondence is unverified;
   reopen with a benign controlled request witness (CHP-03).
11. cm.verification.baseline: UNQUALIFIED / KEEP conserved. Newer BRQ production admission/settlement mechanism is a
    CHP-04 refresh lead only and was NOT used as authority at 20a7e051. Reopen in CHP-04 with an independently bound
    successor ClineMM comparison pin and the authoritative admission/settlement production path.
12. Host-specific scope: the three corrected UX rows are present in the beta desktop host; primary VS Code/CLI/hub
    exposure remains an adoption/adaptation candidate. Reopen per host if a primary-surface implementation appears.

## Non-claims
No parity percentage; no overall superiority, security effectiveness, cost savings, safety, productivity or
reliability claim. STATIC_PRODUCTION_PATH is not REAL_PRODUCTION_SEAM, TEST_EXECUTED or LIVE.
