# DEC-01 — CORRECTION-01 (C1) — Source Identity Reconciliation

**Item:** `c1-source-identity`
**Subject under correction:** the DEC-01 delivery actually present in the checkout.
**Recorded at:** the working-tree HEAD observed during this cycle.

---

## 1. The three claimed identity sets

The terminal report of the reviewed cycle claims:

| Label | Commit | Subject | Present in the checkout? |
| --- | --- | --- | --- |
| `ENTRY_HEAD` | `c8afddc065be69b7718a1244e3f7c40d022a2d7f` | FBI-01: integrate the baseline-isolation invariant into the repository-operations skill | yes — an ancestor of HEAD |
| `FINAL_HEAD` | `75c1c09cb763f6b283f75ef3fab7a8d369ea91c2` | ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE (DEC-01): capture the execution-stagnation decision history | yes — a commit object, but **NOT an ancestor of HEAD** |

The supplied digest covers:

| Label | Commit | Subject | Relationship to HEAD |
| --- | --- | --- | --- |
| `BASE` | `a4d4bbe4cbefc3d21f9268380af0be3ff3fe9d05` | FLA-02: terminal test hygiene — characterize the open completion-contract gap as KNOWN_GAP_REPRODUCED | the **immediate parent** of HEAD |
| `HEAD` | `9e414025fa615615c3c4d557c96b75d1f8da9249` | ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE (DEC-01): capture the execution-stagnation decision history | **is** the checkout HEAD |

---

## 2. The observed current HEAD

```
git rev-parse HEAD
9e414025fa615615c3c4d557c96b75d1f8da9249
```

The current HEAD is **exactly the digest's `HEAD`**. The digest therefore
describes the subject that is actually present in the checkout, and its
`BASE` is the direct parent of that subject.

---

## 3. The relationship between the claimed identities and the actual subject

### 3.1 `ENTRY_HEAD` — an ancestor, and the true cycle entry

`c8afddc06` is the parent of `75c1c09cb` and is an ancestor of HEAD. The
committed chain between the claimed entry and the actual HEAD is:

```
c8afddc06  FBI-01: integrate the baseline-isolation invariant …
   └─ 171bf0854  FLA-02: preserve the root acceptance contract across decomposition
      └─ 64716d394  FLA-02 (C1): defer the repair — the incumbent substrate cannot bind …
         └─ a4d4bbe4c  FLA-02: terminal test hygiene … (BASE)
            └─ 9e414025f  ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE (DEC-01) … (HEAD)
```

`ENTRY_HEAD` is therefore a genuine ancestor of the actual subject, and the
three intervening commits (`171bf0854`, `64716d394`, `a4d4bbe4c`) are
**intervening committed work that must be preserved**. This cycle does not
rewrite, reorder, rebase or revert any of them.

### 3.2 `FINAL_HEAD` — a DIVERGENT SIBLING, not the subject under correction

`75c1c09cb` has parent `c8afddc06` — i.e. it branches directly off the claimed
entry, skipping the three FLA-02 commits entirely.

```
git merge-base --is-ancestor 75c1c09cb... 9e414025f...   →  NO
```

`FINAL_HEAD` is **not reachable from the checkout HEAD**, and no branch
contains it. It is an **earlier version of the DEC-01 delivery** that was
produced on a branch cut from the claimed entry, before the FLA-02 work
landed on the mainline.

The tree difference between the two candidate deliveries is exactly the
three FLA-02 test files:

```
git diff --stat 75c1c09cb 9e414025f
 …outcome-preserving-completion01.opc01.correction01.test.ts | 313 +++++++++++
 …r.outcome-preserving-completion01.opc01.test.ts             | 239 +++++
 …preserving-completion01.opc01.witnesses.test.ts             | 518 ++++++++++++++
 3 files changed, 1070 insertions(+)
```

`75c1c09cb` and `9e414025f` carry the **same DEC-01 subject line and the same
DEC-01 implementation**; they differ only by the FLA-02 commits that the
mainline carries and the branch did not. Therefore:

> **The reviewed subject is `9e414025f` — the commit actually present in the
> checkout — not `75c1c09cb`.** The terminal report's `FINAL_HEAD` names a
> superseded sibling of the same delivery. Correcting the subject present in
> the checkout corrects the reviewed subject, because the DEC-01 production
> code is identical between the two candidates.

### 3.3 Summary of the reconciliation

* `ENTRY_HEAD` (`c8afddc06`) — **ancestor** of the subject; the genuine cycle entry point.
* `FINAL_HEAD` (`75c1c09cb`) — **divergent sibling** of the subject; a superseded, branch-local copy of the same DEC-01 delivery, not reachable from HEAD.
* `BASE` (`a4d4bbe4c`) — **immediate parent** of the subject.
* `HEAD` (`9e414025f`) — **the subject under correction**; equals the checkout HEAD.

---

## 4. Baseline-comparison discipline (FBI-01)

* The baseline used for every comparison in this cycle is the **committed
  history** (`git log`, `git merge-base`, `git diff` between commits).
* **No protected stash was used as baseline machinery.** The two stashes
  below were only listed for conservation, never checked out, applied,
  diffed against, or used to synthesize a "before" state.
* The working tree was clean at the start of this cycle, so the committed
  history IS the baseline; no stash-based reconstruction was needed or
  performed.

---

## 5. Working-tree and protected-stash conservation

At the start of this cycle:

```
git status --short      → (empty; no tracked dirt, no untracked residue)
git stash list          → stash@{0}: On main: daf01-wip
                           stash@{1}: WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02: repair the cross-layer type dependency
```

Both stashes are **protected** and are preserved unchanged by this cycle:

| Stash | Commit | Subject |
| --- | --- | --- |
| `stash@{0}` | `cb839fdfc7e47df720c924c98b9ec6a744b0226d` | `On main: daf01-wip` |
| `stash@{1}` | `7e501263a5a52a1793458e4d273ab29f9622461d` | `WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02: repair the cross-layer type dependency` |

**Unexpected tracked dirt:** none observed. The tree was clean before any
edit of this cycle, so no dirt was cleaned up, stashed, or silently discarded.

---

## 6. Consequence for the correction cycle

The defects named by the DEC-01 review were inspected **in the subject that
is actually present** (`9e414025f`), and each was found to be present and
uncorrected there:

* `stagnationTerminalEvaluation` / `stagnationTerminalOutcome` are emitted as
  unconditional literals at the abort-REQUEST boundary
  (`sdk/packages/agents/src/agent-runtime.ts`).
* `recovery_injection` is recorded at the accounting-charge boundary with an
  episode-local attempt counter, and no request-inclusion record exists.
* The nested `stopReason` projection accepts arbitrary strings.
* The causal predecessor references declared on the record type are never
  populated by the runtime.

Because the production code is identical in `75c1c09cb` and `9e414025f`, the
correction applied to `9e414025f` is also the correction of the reviewed
subject. No duplicate fix was applied to a non-present candidate.

The **exact final HEAD** after this cycle's committed delivery is recorded in
the delivery report `.factory/acts/DEC-01-C1-delivery-report.md`.
