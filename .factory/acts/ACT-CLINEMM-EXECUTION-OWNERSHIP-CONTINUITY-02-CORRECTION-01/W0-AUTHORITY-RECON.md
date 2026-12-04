# W0 — AUTHORITY AND EVIDENCE CONSERVATION (CORRECTION-01)

ACT: `ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02-CORRECTION-01`
Role: bounded correction — lifecycle qualification of the newly admitted unattributable-job
deferred ownership state, plus exact-head artifact provenance.

This work-order disclaims any repeat of predecessor W0–W3. No production seam was
re-localized, no RED was re-derived, no repair was re-justified. What follows only fixes
**which tree, which branch, which HEAD, and which delta** this correction operates on.

---

## A. Implementation repository identity

| Property | Value |
|---|---|
| Repository (toplevel) | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-second` |
| Branch | `main` |
| `ENTRY_HEAD` | `b0a59c771354b67d53a877803c1e2d9ccb8e1e79` |
| HEAD subject | `fix(sandbox): reject cache symlink redirection outside authorized roots (F1 corrected)` |

## B. Worktrees

| Path | HEAD | Branch | Disposition |
|---|---|---|---|
| `clinemm-second` | `b0a59c771` | `main` | this ACT's tree |
| `clinemm-second/.worktrees/act-pr-p0-01` | `3bbe576d2` | `act/provider-reasoning-continuity-p0-01` | **preserved, untouched** — unrelated branch |

## C. Stashes

`git stash list` → empty at entry. Nothing to preserve, nothing withdrawn. The predecessor
ACT already recorded that its two baseline stashes were popped.

## D. Authorized entry dirt (exactly this, nothing else)

`git status --short`:

```
 M apps/vscode/src/sdk/sdk-session-event-coordinator.ts
?? .factory/acts/ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02/
?? apps/vscode/src/sdk/__tests__/execution-ownership-continuity02.eoc02-synthetic-real.test.ts
```

| Delta | Identity | Verified as intended incoming change |
|---|---|---|
| The EOC02 repair | `sdk-session-event-coordinator.ts`, `+49 / −1`, SHA-256 `0edc722e73e09f86ee9b893f32bc8cefdaa00ac8b8df0e08ffbd6f33a1a5bc07` | Yes — the diff adds `unattributableRunningJob` (`state === "running" && ownerSessionId == null`) to `outstandingAutonomousWork` at the LHOWA01 `done` boundary, and reuses one `activeJobOwnershipSnapshot` for the BOCOR record. Matches predecessor §D exactly. |
| The witness | `execution-ownership-continuity02.eoc02-synthetic-real.test.ts`, 380 lines, SHA-256 `01ee06f2643b6e44e094c34c6ee920025718ce2456f69eec23ec94e7aee779b7` | Yes — 4 witnesses (RED-OC1, C12, C05, C01) driving real `CommandJobManager` + real coordinator `done` handler. |
| The receipts | `.factory/acts/ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02/` — **7** files | Yes — `W0-PRODUCTION-RECON.md`, `W1-RED-RECEIPT.md`, `W2-CAUSAL-DISCRIMINATION.md`, `W3-REPAIR-RECEIPT.md`, `W4-CONSERVATION-RECEIPT.md`, `W5-ARTIFACT-RECEIPT.md`, `TERMINAL-REPORT.md` |

No unexpected tracked dirt exists ⇒ no `HALT_REPOSITORY_AUTHORITY`. These three items are
declared **authorized entry dirt** for this correction.

## E. Predecessor results carried forward verbatim (not re-derived)

| Result | Preserved value |
|---|---|
| EOC02 RED | `1 failed | 3 passed` — `EOC02-RED-OC1` on unmodified source |
| EOC02 GREEN | `4 passed (4)` on the repaired tree |
| Predecessor typecheck | `TSC_EXIT=0`, direct `tsc --noEmit` |
| Historical incident classification | `ORIGINAL_INCIDENT_MECHANISM_CONSISTENT_BUT_UNPROVEN` |

Nothing above is re-run or reinterpreted in this WO; §E is a conservation statement, not
new evidence.

## F. Incident repository ↔ implementation repository reconciliation

The original incident was captured in `clinemm-third`; the repair lives in
`clinemm-second`. This WO does **not** treat the directory-name difference as a defect.
Reconciliation uses existing repository authority only:

| Check | Evidence |
|---|---|
| `clinemm-third` exists, same parent directory | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-third`, branch `main`, HEAD `5ed580c00a343ccb36619010ca34f89ad9dab69e` |
| Incident source HEAD is a real commit | `4f8faba0d50946927539e09d9aa124fef32233cf` = `docs(output-limit-recovery-correction01): name the code commit the exact-head artifact observed` |
| Incident HEAD is an ancestor of `clinemm-third` HEAD | `git merge-base --is-ancestor 4f8faba0… HEAD` → exit 0 |
| The same object exists in `clinemm-second` | `git cat-file -t 4f8faba0…` → `commit` |
| Incident HEAD is an ancestor of `clinemm-second` HEAD | `git merge-base --is-ancestor 4f8faba0… HEAD` → exit 0; distance `4f8faba0…..HEAD` = **20** commits |

**Conclusion.** Both directories are checkouts of the *same* lineage: the incident commit is
an ancestor of **both** HEADs, and the implementation HEAD is 20 commits of ordinary
progress ahead of the incident commit. "Incident captured in `clinemm-third`, repaired in
`clinemm-second`" is therefore a consecutive-checkout statement, not a repository
divergence. No build authority or repository authority is contradicted.

**Conservation of the other tree.** `clinemm-third` carries its own unrelated working-tree
dirt (`TaskHeaderTwlProgress.tsx` + its two test files, all `M`). It is **not touched** by
this ACT: no checkout, no stash, no reset, no clean.

## G. What this WO deliberately did not do

- Did not re-derive the incident seam, the RED, the causal discrimination or the repair
  justification (predecessor W0–W3).
- Did not modify, delete or regenerate any predecessor ACT document, evidence file or
  ledger projection.
- Did not create a parallel Factory directory (`factory/acts/` remains forbidden).
- Did not push, tag or create any commit.

## H. Next

W1 — deferred ownership lifecycle qualification against the entry dirt preserved here.
