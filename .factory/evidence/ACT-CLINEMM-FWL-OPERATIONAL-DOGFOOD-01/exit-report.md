# ACT-CLINEMM-FWL-OPERATIONAL-DOGFOOD-01 — exit report

**Exit state: `AWAITING_INDEPENDENT_SESSION_B`**

This is a successful intermediate handoff, not a terminal ACT acceptance. The
operational integration, the actual IECR intake and the Session A checkpoint
are committed; the genuinely independent Session B has not yet executed.

---

## 1. Identities

| Item | Value |
|---|---|
| ENTRY_HEAD | `9267f7dc1f3f4bf9a5583326aa9d7c0eb935a26d` (the accepted historical integration commit itself) |
| Branch | `act/clinemm-fwl-cutover01` |
| Installed Leamas source HEAD | `6af59a597d35a8142103fd4d7da6542c7e8e2875` |
| Installed Leamas SHA-256 | `f89868424698f863856ff323123a12a1001938f25143aed324037696803a93e6` |
| Installed Leamas version | `0.1.1-0.20261128224727-6af59a597d35` (clean build, `vcs.modified=false`) |
| SESSION_A_HEAD | `a43ec8b3a60c1121f10234104960568d5f19784a` |
| SESSION_B_HEAD | NOT EXECUTED |
| Authority mode | `LEGACY_AUTHORITATIVE` |

The installed executable is the **operator-qualified successor**, not the
historical migration consumer (`07a872ffd2125e1ab0b7f59bb8a5171c176a9bff`)
and not a sandbox-local substitute.

### 1a. Handoff ancestry (actual, verifiable)

A file **cannot name the commit that publishes it**: the commit does not exist
until the file is written, and writing the file changes the commit. An earlier
revision of this report tried to name its own publication commit and the name
went stale the moment a later correction commit superseded it. This report
therefore records the **ancestry that is actually observable** and lets the
reader resolve the publication commit from Git.

| Role | Commit | How to resolve it |
|---|---|---|
| Historical integration entry | `9267f7dc1f3f4bf9a5583326aa9d7c0eb935a26d` | `ENTRY_HEAD` — named, stable. |
| Session A handoff commit | `a43ec8b3a60c1121f10234104960568d5f19784a` | `SESSION_A_HEAD` — named, stable. |
| Session A checkpoint commit | `185bac31789b570aff530958e933df33eaed5fd5` | The commit that carried the Session A checkpoint into the ledger. |
| Exit-report publication commit | *(not named here by design)* | `git log --format='%H %s' -- .factory/evidence/ACT-CLINEMM-FWL-OPERATIONAL-DOGFOOD-01/exit-report.md` — the most recent commit that touched this file **is** the publication commit. |
| Terminal handoff commit | *(not named here by design)* | `git log --format='%H %s' -1` on the branch, or `git rev-parse HEAD` at the time of handoff. |

The two unnamed rows are deliberate: naming them here would recreate the
self-reference that made an earlier revision of this report wrong. The
commands in the right-hand column resolve them unambiguously and are
independent of this document's contents.

**Inventory of the handoff surface** — the artifacts a successor session
needs, all tracked in Git:

| Artifact | Purpose |
|---|---|
| `.factory/evidence/ACT-CLINEMM-FWL-OPERATIONAL-DOGFOOD-01/exit-report.md` | This report. |
| `.factory/evidence/ACT-CLINEMM-FWL-OPERATIONAL-DOGFOOD-01/session-a-receipt.json` | The Session A durable handoff receipt (checkpoint, continuation condition, discovery path). |
| `.factory/evidence/ACT-CLINEMM-FWL-OPERATIONAL-DOGFOOD-01/bootstrap-qualification.txt` | The bootstrap qualification transcript. |
| `.factory/evidence/ACT-CLINEMM-FWL-OPERATIONAL-DOGFOOD-01/SHA256SUMS` | Digests of every artifact in this directory. |
| `factory/scripts/fwl/ledger-bootstrap.sh` | The safe bootstrap (never initializes; never invokes a canonical mutation). |
| `factory/scripts/fwl/bootstrap-recover-witness.sh` | The B5 recording CLI witness (zero `recover` invocations, both modes). |
| `.agents/skills/factory-work-ledger/SKILL.md` | The operating contract and verified CLI syntax. |
| `.factory/migration/FWL-INSTALL/rollback.md` | Activation / rollback procedure, preconditions and post-activation criteria separated. |

## 2. Working-tree state

`git status --short` is empty at the handoff commit. Zero deletions across the
whole ACT (`git diff --diff-filter=D 9267f7dc1..HEAD` is empty). The protected
stash branch `recovery/protected-stash-20261117` and its worktree directory
are preserved. No push, no merge, no tag, no history rewrite.

## 3. Canonical inventory and semantic delta

| Family | Installation baseline | Now | Delta |
|---|---|---|---|
| epics | 21 | 22 | +1 (EPIC-CLINEMM-IECR) |
| work items | 54 | 98 | +44 (IECR intake) |
| act records | 316 | 316 | 0 |
| decisions | 14 | 20 | +6 (5 W3 dispositions + W9 handoff) |
| evidence | 4 | 6 | +2 (IECR fixture, Session A receipt) |
| knowledge | 5 | 6 | +1 (CMP-04 recovery) |
| migrations | 22 | 22 | 0 |
| meta | 1 | 1 | 0 |
| **total JSON** | **437** | **489** | **+52** |

The installation manifest is FROZEN installation evidence: it was NOT
regenerated and is NOT compared against the live mutable ledger.

## 4. Operational record correction results

All nine integration-owned work items carry their COMPLETE machine-enforced
acceptance criteria again (the repeatable `--criterion` flag REPLACES the
declared collection, so the complete intended collection was supplied each
time and every record was reloaded to confirm the persisted criteria):

| Item | Criteria before | after |
|---|---|---|
| FWL-AUTHORITATIVE-CUTOVER-APPROVAL | 1 | 9 |
| FWL-AUTHORITATIVE-CUTOVER-APPROVAL-V2 | 1 | 9 |
| FWL-CONSOLIDATED-IECR-INTAKE | 1 | 9 |
| FWL-CROSS-REPOSITORY-DEPLOYMENT | 1 | 4 |
| FWL-FRESH-AGENT-QUALIFICATION | 1 | 8 |
| FWL-GENERATOR-PIPELINE-CLEANUP | 1 | 3 |
| FWL-HISTORICAL-RENDERING-IMPROVEMENT | 1 | 3 |
| FWL-MCP-GUI-INTEGRATION | 1 | 3 |
| FWL-SUPPLEMENTAL-HISTORICAL-INTAKE | 1 | 3 |

- The incorrect structural-evidence association on FWL-FRESH-AGENT-QUALIFICATION
  was withdrawn with its disposition recorded; the evidence identity, artifact
  bytes, artifact digest and historical association are conserved and the
  structural receipt is retained as structural evidence.
- Exactly ONE canonical outstanding cutover obligation remains:
  `FWL-AUTHORITATIVE-CUTOVER-APPROVAL-V2` (acceptance pending). The predecessor
  is SUPERSEDED but discoverable with its 9 criteria and both evidence
  associations intact. Its two erroneous inverted outgoing edges were
  withdrawn with revision-guarded `unlink` before the supersession.
- Native validation PASSED. Exactly 10 canonical records changed in W2 — the 9
  integration-owned items plus the one evidence record whose binding was
  withdrawn. **No imported record was mutated.**

## 5. IECR source accounting and import disposition

| Property | Value |
|---|---|
| Source artifact | `iecr-board-intake-fixture.json`, 21043 bytes, sha256 `bab945991714438fdf66ba5b2efcd7d2a13e484f7d8804a25c7084319bba574c` |
| Preserved at | `.factory/intake/iecr-board-intake-fixture.json` |
| Classification | `CONVERSATIONAL_IMPORT_UNVERIFIED` (board revision 2026-11-26) |
| Source inventory | 44 work items, 8 workstreams, 1 parent epic, 12 exit criteria, 10 CLOSED, 1 CLOSED_INSUFFICIENT, 33 unfinished, 6 blocked — **matches the expected inventory exactly** |
| Importer | `leamas ledger import-original` (the native importer); the historical FWMI migration was NOT re-run |
| Dry run | 0 ambiguities, 0 unresolved references, 0 skipped, 0 quarantined |
| Overlap | ZERO title-overlap against the 54 pre-existing canonical items (max Jaccard 0.34 threshold: 0 matches) |
| Disposition | All 44 identities -> New canonical obligation (no existing obligation represented them) |
| Historical acceptance | NOT promoted: the 10 source-CLOSED items are lifecycle `closed` with acceptance `pending`; the CLOSED_INSUFFICIENT item is lifecycle `open` with acceptance `pending` |
| Native validation | PASSED |
| Exact replay | 44x `unchanged`, **ZERO canonical delta** |

## 6. Scoped context measurements

Full `prime` is ~5.7k estimated tokens and is **not** the ordinary bootstrap.
Scoped projections on the current ledger (98 items, 22 epics), chars/4:

| Scope | Estimated tokens |
|---|---|
| EPIC-CLINEMM-QUALITY-SUBSTRATE | 137 |
| EPIC-CLINEMM-ARCHITECTURE | 189 |
| EPIC-CLINEMM-APPROVAL-PROTECTION | 282 |
| EPIC-CLINEMM-RUNTIME-TASK-PROGRESSION | 406 |
| EPIC-CLINEMM-SAFE-YOLO-SEATBELT | 475 |
| EPIC-CLINEMM-IECR | 1185 |
| EPIC-CLINEMM-FACTORY-INFRASTRUCTURE | 1768 |

All scoped projections are within the 2,000-token target. No overflow. No
token-budget infrastructure was introduced.

## 7. Executed qualification results

| Witness | Result |
|---|---|
| B1 valid installed ledger bootstraps | PASS |
| B2 legitimate native checkpoint, then a bootstrap that does NOT rewrite the installation manifest | PASS |
| B3 missing metadata with existing records fails without initialization or canonical byte change | PASS |
| B4 missing executable fails without a success claim | PASS (exit 2) |
| B5 pending recovery state is not silently discarded or initialized over | PASS (recording CLI witness; ZERO `recover` invocations in ordinary AND verify-only modes) |
| B6 a fresh checkout of the committed integration state bootstraps without losing tracked records | PASS (437 -> 437) |
| B7 verify-only bootstrap leaves canonical bytes unchanged | PASS |

Destructive negative controls ran against a DISPOSABLE ledger, never against
the installed ledger.

### 7a. B5 correction — the bootstrap no longer recovers

The B5 witness was re-run as a **recording CLI witness**
(`factory/scripts/fwl/bootstrap-recover-witness.sh`) after a reproduced defect:
the pending-recovery branch of the bootstrap invoked `leamas ledger recover`
while *reporting* pending recovery state, including in `--verify-only` mode.
`recover` is a canonical mutation operation — it rolls back or restores the
files of an interrupted transaction — so a bootstrap that reports pending state
must not also mutate the ledger it is reporting on.

| Property | Result |
|---|---|
| `recover` invocations, ordinary mode | 0 (was 1) |
| `recover` invocations, verify-only mode | 0 (was 1) |
| Other canonical mutation invocations (`init`, `import`, `import-original`, `import-interchange`, `migrate-board`, `reconcile`) | 0 |
| Pending recovery state | preserved byte-for-byte |
| Canonical record bytes | unchanged |
| Bootstrap exit code, both modes | 1 (fails closed) |

The witness was **proven able to fail**: run against the original defective
bootstrap it detected exactly 2 `recover` invocations and exited 1. A witness
that cannot fail proves nothing. Full transcript in
`b5-recover-witness.txt`; the original defective B5 transcript is retained
verbatim in `bootstrap-qualification.txt` as provenance.

Other gates: `factory:fwl02:test` 73/73 PASS; `verify:repository-hygiene:test`
9/9 PASS; `verify:fwl02-typecheck` clean; `leamas ledger validate` PASSED;
bootstrap exit 0; generated-board drift check in sync; `git diff --check` clean.

## 8. Independent-session evidence classification

| Evidence | Class |
|---|---|
| FWL06-STRUCTURAL-QUALIFICATION-RECEIPT | STRUCTURAL (13/13 CLI checks; its incorrect criterion binding was withdrawn) |
| FWL-DOGFOOD-SESSION-A-RECEIPT | REAL_AGENT_SESSION (Session A only) |
| Session B independent continuity | **NOT_EXECUTED** |

Session A does not simulate Session B. No scripted CLI process, no subagent
with the previous transcript and no same-conversation continuation was used as
a substitute.

## 9. Remaining localized uncertainties

Conservative operational dispositions, recorded as native ledger decisions.
These are safety defaults, not assertions that the underlying questions are
resolved, and they do not block ledger adoption:

| Ambiguity | Disposition |
|---|---|
| Settings-surface parity (CLOSED_V2 vs OPEN/HOLD) | HOLD pending targeted reconciliation; no implementation dispatch from either claim |
| Editor-tool approval friction (NEXT vs HOLD) | WAITING_FOR_LIVE_SPECIMEN; no manufactured reproduction, no speculative repair |
| Missing E7 prerequisite | The explicit blocker on E8 and the E8 -> E9 -> ELMIZATION02 progression are preserved; E7 is not invented |
| Seatbelt R0 incomplete criteria coverage | Coverage preserved; retained as a deferred reconnaissance candidate; no repair dispatch |
| Network-policy hardening | Deferred status and UNKNOWN dependency coverage retained; UNKNOWN does not mean known empty |

No separate engineering ACT was launched for any of them. No historical FWMI
record or source fingerprint was rewritten.

## 10. Remaining cutover blockers

1. Explicit operator cutover approval is not recorded.
2. The authority activation has not been executed and verified.
3. Rollback semantics are qualified against a DISPOSABLE ledger, not yet
   against the real installed ledger in an activated state.
4. Independent agent continuity is NOT_EXECUTED (Session B has not run).
5. The five W2 ambiguity rulings are still outstanding before the affected
   lanes are dispatched (they do not block ledger adoption).

No unresolved cutover-critical P0 was observed during actual use.

## 11. Authority mode

`LEGACY_AUTHORITATIVE`. The legacy Markdown board (44,731 lines, byte-identical
to the frozen historical head, sha256 `2700b1a1…`) remains the authoritative
mutable work state. The generated board is a derived read-only projection.

## 12. Exact operator activation procedure

See `.factory/migration/FWL-INSTALL/rollback.md` §2. The procedure is split
into **preconditions** (checkable BEFORE activation, §2.1) and
**post-activation acceptance criteria** (outcomes of the activation, §2.1a) —
they are no longer conflated in one list.

**Preconditions (§2.1) — all must hold before the activation is performed:**

1. `leamas ledger validate` passes.
2. `factory/scripts/fwl/ledger-bootstrap.sh` exits 0.
3. `factory/scripts/fwl/ledger-render-board.sh --check` reports in-sync.
4. Every open item's lifecycle/acceptance reviewed by the operator.
5. The five W2 ambiguity rulings recorded.
6. `EPIC-CLINEMM-IECR` registered under `FWL-CONSOLIDATED-IECR-INTAKE` (done).
7. The explicit operator cutover approval is **recorded** as a ledger decision
   (an *input* to the activation).

**Activation steps (§2.2):**

7. Record the approval as a ledger decision; point AGENTS.md at the ledger and
   declare the mode `LEDGER_AUTHORITATIVE`; keep the generated board as the
   navigation surface; reconcile the ACT closure hook to `leamas ledger close`;
   replace the legacy board gate with the ledger-native equivalent ONLY once
   ledger-native correctness obligations are established.

**Post-activation acceptance criteria (§2.1a) — verified AFTER the activation,
not before it:**

8. Satisfy all nine acceptance criteria of
   `FWL-AUTHORITATIVE-CUTOVER-APPROVAL-V2`, including the explicit operator
   approval and the executed-and-verified activation.

## 13. Safe rollback procedure

`.factory/migration/FWL-INSTALL/rollback.md` §2.3: freeze work-state
mutations; preserve all canonical records and evidence; record the current
committed ledger identity; revert or suspend the authority declaration;
reconcile post-cutover changes before permitting another mutable authority;
validate the resulting state; resume work only under a single declared
authority. Rollback must never delete `.leamas/ledger`, reinitialize the
ledger, reimport old data over evolved state, discard post-cutover decisions
or evidence, or treat reverting the installation commit as semantic rollback.

Rollback is **path-scoped to the authority-integration paths** (`AGENTS.md`,
`factory/scripts/fwl/`, `.factory/migration/FWL-INSTALL/`,
`.agents/skills/factory-work-ledger/`). It is deliberately NOT a blanket
`git revert` of the integration or cutover commit: such a revert would
indiscriminately revert canonical engineering records — decisions, evidence
associations and checkpoints that the ledger exists to conserve.

Qualified in a disposable ledger: the ledger directory was not deleted, a
post-cutover decision survived, the ledger was not reinitialized, validation
PASSED and the ledger remained usable.

## 14. Original objective

**Yes — demonstrated.**

A fresh agent can discover, recover and continue real ClineMM engineering work
through the native repository ledger without reloading historical conversations
or the enormous historical Markdown board:

- Discovery: `AGENTS.md` -> `factory/scripts/fwl/ledger-bootstrap.sh` (safe,
  non-initializing) -> `leamas ledger prime --epic EPIC-CLINEMM-IECR`
  (~1185 estimated tokens) -> `leamas ledger show 'EPIC-CLINEMM-IECR/CMP-04'`.
- Recovery: the outstanding obligation, the persisted checkpoint, the durable
  knowledge record, the relevant evidence artifact identities and the exact
  continuation condition are all in the canonical ledger and in tracked
  repository files.
- Continuation: the native correction commands (documented with verified
  syntax in the skill) persist the next bounded step.
- The 44,731-line historical board is never loaded: it is preserved and
  discoverable, and the generated board is a derived projection.

The genuinely independent Session B leg remains outstanding and is the reason
this exit state is `AWAITING_INDEPENDENT_SESSION_B` rather than
`READY_FOR_AUTHORITATIVE_CUTOVER`.
