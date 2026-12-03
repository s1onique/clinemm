# ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 — W0 authority

## 1. Entry identity

| Fact | Value |
|---|---|
| ENTRY_HEAD | `80af6f886d0bdd69f9112c5379141bc0d68766b1` (`docs(tel02): record the qualified source identity of the bounded correction`) |
| Branch | `main` |
| Subject predecessor | `.factory/acts/ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01/` (the allocation-telemetry ACT) |
| Historical predecessor | `.factory/acts/ACT-CLINEMM-TWL-QUANTUM-ENFORCEMENT-RECON-01/` |
| Ledger | `leamas ledger validate` → `ledger validation PASSED` (run at entry) |

The predecessor's evidence set is preserved verbatim. **Nothing in
`ACT-CLINEMM-TWL-QUANTUM-ENFORCEMENT-RECON-01/` is rewritten, moved or
re-hashed by this correction.**

## 2. Worktree dirt inventory at entry

The complete `git status --porcelain --untracked-files=all` at ENTRY_HEAD.

### 2.1 Tracked modifications — the SUBJECT (13 files)

| Path | Nature |
|---|---|
| `apps/vscode/elm/task-work-ledger/src/Codec.elm` | allocation counters, additive codec |
| `apps/vscode/elm/task-work-ledger/src/Codec.elm.sha256` | kernel checksum sidecar |
| `apps/vscode/elm/task-work-ledger/src/Domain.elm` | `expiryCount` / `renewalCount` / `renewalPending`, coverage flags |
| `apps/vscode/elm/task-work-ledger/src/Domain.elm.sha256` | kernel checksum sidecar |
| `apps/vscode/elm/task-work-ledger/src/Transition.elm` | expiry creation site, renewal consumption site |
| `apps/vscode/elm/task-work-ledger/src/Transition.elm.sha256` | kernel checksum sidecar |
| `apps/vscode/src/sdk/task-work-ledger/contracts.ts` | host snapshot validator |
| `apps/vscode/src/sdk/task-work-ledger/elm-bridge.ts` | snapshot JSON shape |
| `apps/vscode/src/sdk/task-work-ledger/session-host.ts` | host runtime observation |
| `apps/vscode/src/sdk/task-work-ledger/terminal-telemetry-projection.ts` | `allocation` block |
| `apps/vscode/src/sdk/task-work-ledger/terminal-telemetry-report.ts` | `allocation` field + footer |
| `apps/vscode/src/shared/ExtensionMessage.ts` | report shape |

All twelve source modifications plus the three checksum sidecars belong to this
ACT's subject and are the subject of the correction.

### 2.2 Tracked modification — NOT the subject (1 file)

`.factory/evidence/act-seatbelt-yolo-approval-friction-recon01/inventory.summary.md`

**Provenance (established, §3).** It is NOT unexpected dirt and NOT this ACT's
work. It is left **outside the ACT subject**: it is excluded from this ACT's
commit, it is not rewritten, and it is not cited as evidence for anything in
this ACT.

### 2.3 Untracked files (15)

| Path | Nature |
|---|---|
| `.factory/acts/ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01/{SHA256SUMS,contract.md,handoff-to-investigations.md,live-qualification.json,terminal.md}` | the subject ACT's own record (uncommitted at entry) |
| `.factory/acts/ACT-CLINEMM-TWL-QUANTUM-ENFORCEMENT-RECON-01/{SHA256SUMS,contract.md,historical-reconciliation.json,live-qualification.json,quantum-witnesses.json,terminal.md}` | the historical predecessor's record (uncommitted at entry) |
| `.leamas/ledger/knowledge/FWL-CLINEMM-TWL-ALLOCATION-BOUNDARY-OBSERVATIONS.json` | the subject ACT's ledger knowledge record |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.allocation-telemetry01.test.ts` | the subject's W2/W3 witness suite |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.allocation-telemetry01.adversarial.test.ts` | the subject's W4 adversarial matrix |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.quantum-enforcement-recon01.test.ts` | the retained predecessor witnesses (T1–T8) |

No other tracked or untracked dirt exists at entry. **There is no genuinely
unexpected tracked dirt, so no HALT is required.**

## 3. Provenance of the unrelated tracked modification

`.factory/evidence/act-seatbelt-yolo-approval-friction-recon01/inventory.summary.md`
is the evidence artifact of the UNRELATED ACT
`ACT-CLINEMM-SEATBELT-YOLO-APPROVAL-FRICTION-RECON01` (CORRECTION02).

Findings:

1. **The diff is one line, and it is a timestamp.** `git diff --numstat` reports
   `1 1` for this file; the sole changed line is
   `Generated: 2026-09-21T21:19:09.585Z` → `Generated: 2026-12-03T12:11:36.141Z`.
   Every measured value in the file — the 152 cells, the 137 ALLOW / 15 ASK
   pre-split, the 152 ALLOW post-split, the 55-vanished / 248-survived diff,
   the source-family breakdown, the seatbelt effective mode — is byte-identical.
2. **The generator is identified.** The file is written by that ACT's own test,
   `apps/vscode/src/sdk/__tests__/darwin-seatbelt-yolo-approval-friction-recon01.c1-inventory.test.ts`
   (`EVIDENCE_SUMMARY = join_path(EVIDENCE_DIR, "inventory.summary.md")`, and
   `lines.push("Generated: " + new Date().toISOString())`). The generator stamps
   wall-clock time on every run, so the content is reproducible and the
   timestamp is not.
3. **Its sibling artifacts are byte-identical.** `inventory.jsonl` and
   `inventory.diff.jsonl` in the same directory have the same modification time
   but produce an EMPTY diff — the whole directory was rewritten by the same
   test run, and only the summary's timestamp differed.
4. **The file's mtime matches the sibling artifacts' mtime** (all three written
   in the same run), i.e. it was regenerated by that unrelated test, not edited
   by hand.

**Conclusion:** the modification is a timestamp-only regeneration produced by an
unrelated ACT's own evidence generator during a full-suite test run. It carries
no engineering meaning, it is not this ACT's work, and it is not "unexpected
dirt" in the sense that would require a HALT.

**Disposition:** excluded from this ACT's commit scope; not rewritten; not
cited. It stays in the worktree exactly as the unrelated ACT's generator left
it. The historical evidence of that ACT is not modified by this correction.

## 4. Correction of the predecessor's qualification classification

The subject predecessor ACT
(`ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01`) classified its own qualification
as `LIVE` / `ALLOCATION_TELEMETRY_LIVE_QUALIFIED`. **That classification is
wrong, and it is corrected here.** The predecessor qualified a COPY of a real
sidecar in a scratch directory; it never ran the extension with the new
implementation. The corrected classification is:

| Artefact / activity | Classification | Basis |
|---|---|---|
| The production sidecar `1796297782580_x0lh9.work-ledger.json` — its bytes, its revision, its charged-round identities, its yield counts | **REAL** | It is real production state written by a running extension host. Its identity and its contents are genuine. |
| The scripted round-feed execution that drove the new compiled kernel over that artifact (the expiry that was committed, the restore, the re-selection) | **SYNTHETIC_REAL / REAL_PRODUCTION_SEAM** | The seams are the production ones (coordinator, compiled Elm kernel, round feed, durable sidecar, projection), but the ROUNDS were driven by a script, not by a running extension's own agent loop. |
| A RUNNING EXTENSION carrying the new implementation | **NOT_EXECUTED** | No extension host ever loaded this ACT's kernel. The running host predates the rebuild, so the sidecar it writes itself does not carry the counters. |

**Consequence.** The predecessor's `LIVE_QUALIFIED` disposition and its
`evidenceClass: "LIVE"` label are not supportable, because the live claim rested
on a scratch-sidecar restoration — precisely the substitution this correction
forbids in W5 ("Do not substitute scratch-sidecar restoration for live
execution"). The predecessor's own recorded limitation already stated the
underlying fact ("the running host predates this ACT's kernel rebuild"), so the
correction is a re-labelling of an honestly-recorded observation, not a
contradiction of it.

The predecessor's *recorded observations* are preserved verbatim; only its
classification is corrected, inline, in the predecessor's own record files.
The historical predecessor
(`ACT-CLINEMM-TWL-QUANTUM-ENFORCEMENT-RECON-01/`) is NOT touched at all.

This correction's own terminal disposition may therefore only be
`ALLOCATION_TELEMETRY_SOURCE_READY_LIVE_PENDING` unless W5 genuinely runs the
extension with the new implementation and observes a committed expiry and a
subsequent renewal in the RUNNING HOST'S OWN durable sidecar.

## 5. Conservation rules for this correction

- The historical predecessor's evidence set is never rewritten.
- The unrelated seatbelt evidence artifact is excluded from the subject and
  left byte-identical apart from what its own generator wrote.
- Every commit made by this ACT contains ONLY the subject's implementation,
  the subject's witness suites and the subject's evidence records.
