# Factory Work Ledger — activation and rollback procedure

**ACT:** `ACT-CLINEMM-FWL-CUTOVER-AND-OPERATIONAL-INTEGRATION-01`

**Current authority state:** the **legacy Markdown board**
(`.factory/epic-board.md` + `.factory/epics/*.md`) is still the authoritative
mutable work state. The ledger is installed, verified and usable as a
**read/record** authority, but the authority switch has **NOT** been activated.

This document is the reversible activation procedure. It is deliberately not
executed by this ACT.

---

## 1. What is installed today (reversible, no authority switch)

| Artifact | State |
|---|---|
| `.leamas/ledger/**` | Tracked canonical records (405 files + manifest). |
| `.leamas/ledger/CANONICAL-MANIFEST.sha256` | Tracked digest manifest of every canonical record. |
| `.factory/migration/FWL-INSTALL/install-receipt.json` | Tracked compact install receipt. |
| `factory/scripts/fwl/ledger-bootstrap.sh` | Tracked non-destructive bootstrap/verify. |
| `factory/scripts/fwl/ledger-render-board.sh` | Tracked generated-board renderer (`--check` drift gate). |
| `.factory/generated/ledger-board.md` | Tracked **generated** read-only navigation projection. |
| `.agents/skills/factory-work-ledger/` | Tracked skill (symlinked into `.claude/skills/`). |

None of these changes the legacy board. The legacy board, its 44,731 lines and
all 22 historical epic detail documents are **untouched and preserved**.

### Rollback (before cutover)

Reverting the integration commit restores the pre-ACT state completely. The
ledger is additive:

```bash
git revert --no-edit <integration-commit>
```

To deactivate the ledger without reverting the commit:

```bash
rm -rf .leamas/ledger            # legacy board remains authoritative
rm -rf .factory/generated         # generated projection only
```

There is **no** data loss risk in either direction: the ledger records are
regenerated from the historical source by the (not re-run) migration, and the
legacy board is never written by the ledger.

---

## 2. Activating the authority cutover (requires explicit operator approval)

**Do not run any step of this section without the operator's explicit
approval.** The operator approves the cutover in writing, naming the commit at
which it takes effect.

### 2.1 Preconditions

- [ ] `leamas ledger validate` passes.
- [ ] `factory/scripts/fwl/ledger-bootstrap.sh` reports the manifest OK.
- [ ] `factory/scripts/fwl/ledger-render-board.sh --check` reports in-sync.
- [ ] Every open item in the ledger has a lifecycle/acceptance state that the
      operator has reviewed — no item is silently `open` where the board said
      `CLOSED`.
- [ ] The operator has decided the five recorded W2 ambiguities (they are
      recorded as decisions `FWL-W2-AMBIGUITY-*`; each still needs an
      operator ruling before the affected lane may be dispatched).
- [ ] The consolidated IECR epic has been supplied by the operator and
      registered (`MIGRATION-FWMI-0bd53afd23f9e830` records that it was
      absent from the frozen source and was deliberately NOT invented).

### 2.2 Activation steps

1. **Announce the switch.** Record the approval as a ledger decision bound to
   the affected items, e.g.
   `leamas ledger decision add --id FWL-CUTOVER-APPROVAL-<n> --title "Authoritative cutover approved" --rationale "<operator approval>"`.
2. **Point AGENTS.md at the ledger.** Replace the "Factory board durability"
   section with the ledger ownership contract: the ledger is the canonical
   mutable work state; the legacy board becomes the preserved historical
   record.
3. **Make the generated board the navigation surface.** Keep
   `.factory/generated/ledger-board.md` as the read-only projection and wire
   `factory/scripts/fwl/ledger-render-board.sh --check` into CI so drift is
   caught.
4. **Reconcile the ACT closure hook.** `leamas ledger close` becomes the
   terminal-ACT recorder; it conserves the engineering obligation by design.
   The existing `.factory/epic-board.md` row-append discipline is retired for
   NEW work only.
5. **Reconcile the board validators.** `scripts/check-epic-board-markdown.py`
   validates the *legacy* board's GFM structure. Once the legacy board is
   frozen, that gate has no forward-looking obligation to enforce. Replace it
   with the ledger-native equivalent — `leamas ledger validate` plus the
   generated-board drift check — **only after** the ledger-native correctness
   obligations are established (see §3). Do **not** simply delete or disable
   the existing gate without establishing its replacement.

### 2.3 Rollback of an activated cutover

```bash
# 1. Restore the legacy board as the authoritative mutable surface.
#    (git revert the cutover commit)
git revert --no-edit <cutover-commit>

# 2. Verify the legacy board is intact and the ledger is still consistent.
python3 scripts/check-epic-board-markdown.py   # legacy GFM gate (currently
                                                # pre-existing-FAIL: 646 issues)
leamas ledger validate
```

The ledger records survive the rollback (they are additive) and can be
re-activated later without re-running the historical migration.

---

## 3. Validator reconciliation (W5) — current status

| Check | Status | Action required at cutover |
|---|---|---|
| `scripts/check-epic-board-markdown.py` | **Pre-existing FAIL** — 646 issues, identical at the frozen historical head `e196d0e6`. Not caused by this ACT. The validator's own unit tests pass. | Decide whether the legacy board is repaired (a separate, large ACT) or the gate is retired **only** once ledger-native correctness obligations replace it. |
| `leamas ledger validate` | **PASS** | Adopt as the ledger-native canonical-state gate. |
| `factory/scripts/fwl/ledger-render-board.sh --check` | **PASS** (in sync) | Adopt as the generated-projection drift gate. |
| `factory/scripts/fwl/ledger-bootstrap.sh` | **PASS** (405 digests) | Adopt as the fresh-clone integrity gate. |

**This ACT does not disable, bypass or weaken any existing validator.** The
legacy board remains the authoritative mutable surface, so its validator remains
the correct gate for it — and it is reported here honestly as pre-existing-FAIL
rather than being masked.

---

## 4. Reversibility summary

| Property | Status |
|---|---|
| Historical Markdown board preserved and discoverable | Yes — 44,731 lines, 22 epic detail documents, untouched. |
| Historical evidence deleted | No. |
| Destructive archival performed | No — the only archive in qualification was an isolated fixture probe that was restored. |
| Historical migration re-run | No. |
| Ledger data lost on rollback | No — the ledger is additive. |
| Automatic push / merge | No. |
