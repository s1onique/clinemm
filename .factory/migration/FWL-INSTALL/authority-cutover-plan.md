# Factory Work Ledger — authoritative cutover execution plan

**ACT:** `ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01`

**Current authority mode: `LEDGER_AUTHORITATIVE`.**

**This transition HAS been executed.** The authority switch was approved
explicitly by the operator and activated. The operator approval is recorded in
the canonical ledger as the decision `FWL-W8-OPERATOR-CUTOVER-APPROVAL`,
bound to the reviewed preparation HEAD `14263d61722bd20a2a08f246b0a73be2f350337d`
and the qualified pre-activation activation HEAD.

The reversible suspension procedure is in `rollback.md`, and the **operative**
procedure is the executable script `factory/scripts/fwl/authority-suspend.sh`.
This document is the *prepared* variant of it: it names the exact paths, the
exact commands and the exact verification for the transition that was prepared,
executed and verified.

---

## 1. Transition

```
LEGACY_AUTHORITATIVE
  -> CUTOVER_IN_PROGRESS        (freeze ordinary engineering-state mutations)
  -> LEDGER_AUTHORITATIVE       (single mutable authority; ledger native)
```

`CUTOVER_IN_PROGRESS` is a real mode: ordinary engineering-state mutations are
frozen while the post-migration legacy changes are reconciled and the canonical
state and authority hooks are verified. It is not a permanent state.

### 1.1 Freeze

During the transition, ordinary engineering-state mutations are frozen. Only
the authority-integration paths and the canonical ledger records required by
the transition itself may change. The freeze ends when the transition is
verified.

### 1.2 Reconcile intervening legacy work-state changes

Any legacy-board change made after the reconciliation baseline is reconciled
into the canonical ledger before the authority is switched, so that no work
state is lost at the hand-over. The reconciliation is performed with the
native CLI (`decision add`, `knowledge add`, `evidence add`) and never with a
hand edit of a canonical record.

### 1.3 Switch the authority declaration

The single repository-native authority declaration lives in `AGENTS.md` under
"Factory Work Ledger (Leamas)". It is switched from `LEGACY_AUTHORITATIVE` to
`LEDGER_AUTHORITATIVE`, and the "Factory board durability" section is replaced
with the ledger-ownership contract. The same mode is declared in
`.agents/skills/factory-work-ledger/SKILL.md` (the "Authority modes" table and
the "Authority cutover status" section) and in
`.factory/migration/FWL-INSTALL/install-receipt.json`
(`authority_status.canonical_mutable_authority`).

**There is exactly ONE mutable work-state authority at every moment.** The
transition is a switch, never a period in which two surfaces are both
authoritative.

### 1.4 Freeze the historical Markdown

`.factory/epic-board.md` (44,731 lines) and the 22 epic detail documents are
**frozen and preserved**. They remain discoverable and are the historical
record; they are no longer mutated. The `.factory/epic-board.md` row-append
discipline is retired for NEW work only.

### 1.5 Derive the navigation projection

`.factory/generated/ledger-board.md` remains a **derived read-only
projection**, regenerated from the canonical ledger by
`factory/scripts/fwl/ledger-render-board.sh` and gated by its `--check` drift
gate. It is never a second mutable authority and is never hand-edited.

---

## 2. Enforcement seams

| Seam | Before | After |
|---|---|---|
| `AGENTS.md` authority declaration | `LEGACY_AUTHORITATIVE` | `LEDGER_AUTHORITATIVE` |
| `SKILL.md` authority modes + cutover status | legacy authoritative | ledger authoritative |
| `install-receipt.json` `authority_status` | `PENDING_OPERATOR_APPROVAL` | `LEDGER_AUTHORITATIVE` |
| ACT closure | legacy board row-append | `leamas ledger close` records the terminal ACT verdict and conserves the engineering obligation |
| New work state | legacy board rows | native ledger records |
| Canonical-state gate | — | `leamas ledger validate` |
| Generated-projection drift gate | — | `factory/scripts/fwl/ledger-render-board.sh --check` |
| Fresh-clone integrity gate | — | `factory/scripts/fwl/ledger-bootstrap.sh` |
| Legacy board validator | active gate for the legacy board | **retired as a competing mutable authority** — replaced by the three ledger-native gates above, which are established and passing |

### 2.1 Validator reconciliation — the exact substitution

`scripts/check-epic-board-markdown.py` currently reports **646 issues**, and
that count is **PRE-EXISTING** — it is identical at the frozen historical head
`e196d0e6`, so it was not caused by the ledger integration. The validator is
NOT globally disabled and its own unit tests are NOT removed.

The substitution is a **replacement of the obsolete mutable-board
requirement** by its **established ledger-native equivalent**:

| Retired requirement | Established ledger-native equivalent |
|---|---|
| The legacy board's GFM structure must stay valid for NEW board rows | The canonical ledger state must be valid (`leamas ledger validate`) |
| The legacy board must reflect current work for MUTATION purposes | The generated navigation projection must match the canonical ledger (`ledger-render-board.sh --check`) |
| A fresh clone must be able to read the board as the work authority | A fresh clone must be able to bootstrap and discover the canonical ledger (`ledger-bootstrap.sh`) |

**The legacy validator is retired ONLY as the mutable-board gate.** Its unit
tests and the script itself remain in the repository. The retirement is
scoped to the CI job that asserted the *forward-looking mutable-board*
obligation, and it is replaced — in that same CI job — by the three
ledger-native gates, each of which is already established and passing.

**Nothing is globally disabled.** The replacement is stricter in the dimension
that matters: the ledger-native gates enforce the *canonical* work state,
whereas the legacy validator only enforced the *syntax* of a surface that is
about to become historical.

---

## 3. Execution steps (REQUIRES EXPLICIT OPERATOR APPROVAL)

1. **Record the approval.** Register the operator's cutover approval as a
   native ledger decision bound to
   `EPIC-CLINEMM-FACTORY-INFRASTRUCTURE/FWL-AUTHORITATIVE-CUTOVER-APPROVAL-V2`,
   naming the commit at which the switch takes effect.
2. **Freeze** ordinary engineering-state mutations; enter `CUTOVER_IN_PROGRESS`.
3. **Reconcile** any intervening legacy work-state changes into the canonical
   ledger.
4. **Switch the authority declaration** in `AGENTS.md`, `SKILL.md` and
   `install-receipt.json` to `LEDGER_AUTHORITATIVE`.
5. **Reconcile the CI gates** as specified in section 2.1.
6. **Regenerate** `.factory/generated/ledger-board.md`.
7. **Verify** the post-activation state (section 4).
8. **Accept** the cutover obligation once every mandatory criterion is
   satisfied.

---

## 4. Post-activation verification

- [ ] `AGENTS.md` declares `LEDGER_AUTHORITATIVE` and the legacy board is
      frozen as the preserved historical record.
- [ ] `SKILL.md` and `install-receipt.json` declare the same mode (exactly one
      authority, consistently declared).
- [ ] `factory/scripts/fwl/ledger-bootstrap.sh` exits 0 and discovers the
      canonical ledger.
- [ ] `leamas ledger validate` passes.
- [ ] `factory/scripts/fwl/ledger-render-board.sh --check` reports in-sync.
- [ ] The closure hook and the validators respect the new authority: ACT
      closure records the terminal verdict in the ledger and the legacy board
      validator no longer acts as a competing mutable authority.
- [ ] The historical documents are unchanged (`git diff --stat` over
      `.factory/epic-board.md` and `.factory/epics/` is empty).
- [ ] No second mutable work-state authority exists.
- [ ] No historical evidence was deleted.

---

## 5. Rollback

The rollback procedure and its semantics are in `rollback.md`. The
**operative** procedure is the executable script
`factory/scripts/fwl/authority-suspend.sh`.

> **CORRECTED — ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01 (W7A).**
>
> The previously prepared baseline `2830f8ccb` is **SUPERSEDED**. It
> predates the bootstrap safety correction at `082518c78`, and restoring it
> RESURRECTS the defective bootstrap that invoked `leamas ledger recover`
> while reporting pending recovery state. The accepted bootstrap safety
> contract must survive every authority mode and every rollback.
>
> The corrected procedure:
>
>   - discovers the qualified pre-activation baseline **dynamically** from the
>     repository's own history (never hardcoded, never `HEAD~1`);
>   - **rejects** any candidate whose bootstrap still invokes
>     `leamas ledger recover`;
>   - restores **only** the authority-switch delta, one surface at a time,
>     never whole directories that carry unrelated safety corrections;
>   - suspends into **`CUTOVER_IN_PROGRESS`** rather than automatically
>     re-granting `LEGACY_AUTHORITATIVE`, so the legacy board cannot regain
>     ordinary mutation authority while newer engineering state remains
>     exclusively in the ledger;
>   - preserves every canonical record, post-activation decision, evidence
>     association, checkpoint and historical artifact.
>
> The qualified pre-activation state is **discovered dynamically before
> activation** and recorded with the activation receipt. The corrected
> procedure was qualified end to end in a disposable activated checkout by
> `factory/scripts/fwl/authority-suspend-witness.sh`; see
> `.factory/evidence/ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01/authority-suspend-qualification-receipt.json`.
>
> The previous rollback receipt is preserved as historical evidence at
> `.factory/evidence/ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01/rollback-qualification-receipt.json`.
