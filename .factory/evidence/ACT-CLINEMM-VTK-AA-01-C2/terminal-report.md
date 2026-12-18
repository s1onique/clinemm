# ACT-CLINEMM-VTK-AA-01-C2 — Terminal Report

## Mandatory terminal decision block

- ACT_ID: ACT-CLINEMM-VTK-AA-01-C2 — Formal Contract Refinement and Adversarial Closure
- ENTRY_HEAD/TREE: `0db3af9cc35615bc3359986ed0696a756d2c7815` / `57bd317611b3060f2a56d89e392d497697f367aa` (branch main, tracked tree clean)
- ACCEPTED_REPAIR_AND_C1_IDENTITY: repair subject `580a3a358f635cdc57b3271344afd6af95946025` (ancestor of entry; `sdk-tool-policies.ts` sha256 `60f5a3656545ac4d47bc5bdb39b723cb4ab8e7e247a31d1b12617a568b284656`, unchanged). C1 declared subject `20e9fec2e3110d336ab33af640f3d2a86be42529` / tree `0f81a64645a3e452932cc2b958ec2426baf75590` and evidence commit `c71e2667516d564c1c6ed48f434d1970c8262af0` exist as objects but are NOT ancestors of entry: **C1 was rebased**; the rebased lineage is `3ec60c675` -> `1559e2cf0` -> `0db3af9cc` (entry). Byte equivalence established: C1 model sha256 = `7019919eb296bfcfc2041d155b853a68664e6184f81e7de823bb2fa8f6b15766` in both; C1 evidence `SHA-256SUMS` verified 11/11 OK against committed bytes; C1 receipts preserved unchanged.
- PREDECESSOR_RECEIPTS_VERIFIED: YES (C1 `SHA-256SUMS` verified; AA-01 evidence dir untouched; repair hash matched)
- QUALIFICATION_SUBJECT_HEAD/TREE: `19c8feda1bae89b82ab785631171404607a76cd5` / `de8f41ca5d89877a56faa43a3f42c5a8cf9f9007` (fresh formal/mutants/typecheck/hygiene/tests receipts bound to this subject; evidence-only commit follows)
- FINAL_HEAD/TREE: same source subject as QUALIFICATION_SUBJECT (evidence-only commit follows; no tracked source drift)
- TERMINAL_DISPOSITION: **C2-D1 AA_FORMAL_CONTRACT_REFINED_SOURCE_QUALIFIED_PRODUCTION_CORRESPONDENCE_PENDING**
- R01_R04_RED_GREEN_MATRIX: SEE `red-green-matrix.md`. Executed REDs on the unchanged C1 model (exit 4): R01 matching-NO, R02 no-ordinary-dispatch, R03 all four (stale admission, re-admit after deny, re-admit after revoke, same-key fingerprint substitution), R04 active-identity transition. Executed GREEN-on-C1 witnesses: R01 foreign-NO inert, R02 exploit trace exists, R04a/c/d/e expressiveness gaps. Repaired GREEN: matching rejection settles (`AA06_MatchingRejectionSettles`), no revival (`AA06_RejectionNotRevivedByLaterApproval`), blocked ordinary YES never dispatches (`AA02_BlockedOrdinaryYesTraceNeverDispatches`), guards refused (`AA04_StaleAdmissionRefused`, `AA04_DuplicateAdmissionNoAuthority`, `AA08_RevokedCannotBeReAdmitted`, `AA07_KeySubstitutionRefused`), bound evidence (`AA01_EvidenceSubstitutionRejected`), `AA08_SwitchIdentityBlocksStalePending`, `AA06_StaleRevisionInert`, `AA07_AtMostOneDispatch`, `AA09_StalePublicationIgnored`.
- REJECTION_SETTLEMENT: PROVEN — matching NO clears pending into terminal `rejected`; no grant; later matching YES inert and not dispatchable; foreign/stale NO does not cancel another pending.
- AUTHORITY_CLASS_CONSERVATION: PROVEN — `Decision = AutoGrant | OrdinaryAsk(reason) | BlockedAsk(reason) | Deny(reason)` retained in `admittedClass`; `Compose` conserves roots/cwd/evidence/rule-class/deny/independent; `AA02_*`; only `SatisfyRequirement` satisfies a blocked obligation; ordinary YES cannot.
- ADMISSION_GUARD_AND_IDENTITY: PROVEN — total guarded `AdmitAndDecide`; stale, duplicate, revoked, rejected, key-substituted admissions are no-ops (`AdmitRefusedIsNoOp`). No unguarded `requires` on the public transition.
- CONTEXT_IDENTITY_CONSERVATION: PROVEN IN MODEL — `Evidence(roots,cwd,operand)` bound + `EvidenceBound`; `AA01_CompositionConserves`, `AA01_EvidenceConserved`, `AA01_EvidenceSubstitutionRejected`, `AA01_NoEvidenceFabrication`. Declared abstraction (real parser/realpath facts) -> C3.
- REACHABILITY_AND_TRACE_INVARIANTS: PROVEN — `Step` over all admitted events (negative events included), `InitSatisfiesValid`, `StepPreservesValid`, `TracePreservesValid` (induction), `TraceFromInitialSatisfiesValid`, trace conservation lemmas.
- FRESHNESS_AND_REBIND: PROVEN — freshness derived from state (`pendingRev`, interaction revision) + owner task/epoch + active identity; `AA06_StaleRevisionInert`, `AA06_StaleBindingInert`, `AA08_SwitchIdentityBlocksStalePending`; assumption A2 (epoch non-reuse) declared for C3.
- DISPATCH_EVENT_CARDINALITY: PROVEN — `dispatchLog: seq<Occurrence>` with distinctness in `Valid`; `AA07_AtMostOneDispatch` (length +1, no duplicate), `AA07_DuplicateAttemptEmitsNoNewEvent`, `TraceDispatchLogAtMostOnePerOccurrence`.
- PROJECTION_SCOPE: PROVEN within admitted model — `Projected` pure owned-pending; `Publish` revision-guarded; `AA09_StalePublicationIgnored`, `AA09_PublicationNeverGrants`, `AA09_ProjectionConfersNoAuthority`; independent pending conserved. UI/committed projection correspondence = C3.
- AA01_AA10_MATRIX: SEE `aa-theorem-matrix.md` — all ten families present and verified; no family dropped; trace-level conservation included.
- NON_VACUITY: 16 verified witnesses (see `aa-theorem-matrix.md`), including matching-rejection-then-YES, foreign NO, blocked-then-ordinary-YES, explicitly satisfied requirement, invalid admission after revocation, stale task switch, equal-text distinct dispatch events, duplicate attempt, evidence substitution prevention, valid independent pending; positive manual, valid ALL and fresh-occurrence-after-rejection reachable.
- PROOF_AUDIT_AND_VERIFY: Dafny 4.11.0 — 1 verify 99 verified / 0 errors / 0 timeouts; audit 0 findings; static no-bypass CLEAN; required roster 70 lemmas + 16 witnesses complete (`aa01-formal-verify-receipt.json`).
- M01_M20_MATRIX: SEE `mutation-matrix.md` — 21/21 KILLED (M01–M20 + M20b fresh-occurrence subcase); baseline PASS; restoration PASS; model sha unchanged (`aa01-proof-mutants-receipt.json`).
- M_CAUSAL_PREDECESSOR_CONSERVATION: C1 M-CAUSAL receipt preserved; repaired production source byte-identical (`sdk-tool-policies.ts` sha256 `60f5a365...`); no fresh production kill claimed in C2.
- LEDGER_EXECUTABLE_OBLIGATIONS: host executable children `repository-hygiene` and `extension-typecheck` settled by executed receipts below; the other C2 scopes (`aa-contract-counterexamples`, `aa-formal-verification`, `aa-proof-mutations`, `aa-source-conservation`, `aa-evidence-integrity`) are covered by the executed producers/receipts in this evidence directory (host exposes only the two executable children — capability gap recorded here).
- SOURCE_GATES: extension typecheck PASS (`cd apps/vscode && bun x tsc --noEmit`, exit 0); repository hygiene PASS (`bun run verify:repository-hygiene`, exit 0, 19144 tracked paths, 0 ephemeral root fixtures); AA tests 51 passed (3 files: AA-01 authority, C1 correspondence, sdk-tool-policies) on the frozen subject. No production source changed (no lint-needed TS runtime delta; producers changed -> covered by typecheck? producers are .ts under tools/, not in apps/vscode tsconfig — they were executed successfully by bun).
- FRESH_RECEIPT_AND_MANIFEST_VERIFICATION: SHA-256SUMS verified against actual bytes (`shasum -a 256 -c SHA-256SUMS` OK) at end of evidence write.
- P01_P16_C3_HANDOFF: NOT absorbed; see `source-to-contract-map.md` section 4 (C3 mapping roster) and the handoff in the final report. P02/P03/P05 remain component partial at effect boundary; P08 mode binding; P14 subset.
- CANONICAL_VTK_STATUS: NOT REGISTERED / NOT RUN (C3 obligation; not mislabelled as canonical qualification).
- PRODUCTION_REPAIR_CONSERVED: YES — no production runtime change in C2; `sdk-tool-policies.ts` unchanged.
- HISTORICAL_INCIDENT_ATTRIBUTION: CAPTURE_INSUFFICIENT (unchanged; `manual-incident-mxroq9wk-1-xu4m39`).
- LIVE_STATUS: NOT LIVE (no packaging/install/live run).
- PROTECTED_STASHES_CONSERVED: YES — `cb839fdfc7e47df720c924c98b9ec6a744b0226d` (stash@{0}) and `7e501263a5a52a1793458e4d273ab29f9622461d` (stash@{1}) verified by object id at entry and preserved.
- WORKTREE_STATUS: source subject committed clean; evidence-only commit follows; protected stashes preserved.
- REOPEN_CONDITION: C2-D1 reached formally. Parent remains D6/production-correspondence-pending; C3: GO.

## Evidence inventory

- `subject.txt` — frozen subject head/tree
- `aa01-formal.log`, `aa01-formal-verify-receipt.json` — Dafny verify/audit/no-bypass/roster receipt
- `aa01-mutants.log`, `aa01-proof-mutants-receipt.json` — M01–M20b mutation campaign
- `aa01-typecheck.log`, `aa01-hygiene.log`, `aa01-tests-aa.log` — source gates
- `probes/` — RED fixtures r01–r04, exact C1 `base.dfy`, `probe-hashes.txt`
- `source-to-contract-map.md`, `red-green-matrix.md`, `aa-theorem-matrix.md`, `mutation-matrix.md`, `gate-receipts.md`
- `SHA-256SUMS` — evidence manifest

## C3 handoff (do not absorb into C2)

C3 must exercise actual controller-selected authorization, real response binding/admission and irreversible executor dispatch (a test-local affirmative coordinator result is NOT dispatch), true UI/committed projection, prior background work, task/epoch switch and cancellation/retry; restore exact P01–P16 and auxiliary controls from C1 (P02/P03/P05 partial at effect boundary, P08 mode binding, P14 subset); establish effect correspondence for independently required operator authority, matching rejection settlement, stale/foreign approvals, duplicate/same-text dispatch counts, root/realpath facts, temporary probe scope, independent pending and stale publication; add production-layer mutation enforcement for the proof-only mutant families; register AA in incumbent VTK and run the exact-subject canonical `qualify.sh --adversarial`; own any newly necessary bounded source repair only upon actual RED + necessity evidence. LQ01–LQ06 remain operator-only after source D2.
