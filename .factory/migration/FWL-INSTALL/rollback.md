# Factory Work Ledger — activation and rollback procedure

**ACT:** `ACT-CLINEMM-FWL-OPERATIONAL-DOGFOOD-01`

**Authority mode: `LEGACY_AUTHORITATIVE`.**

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
| `.leamas/ledger/**` | Tracked canonical records (437 at the installation baseline). |
| `.leamas/ledger/CANONICAL-MANIFEST.sha256` | **Frozen** installation digest manifest. Verified against its own installation baseline only — NEVER against the live mutable ledger, and never regenerated after a ledger mutation. |
| `.factory/migration/FWL-INSTALL/install-receipt.json` | Tracked compact install receipt. |
| `factory/scripts/fwl/ledger-bootstrap.sh` | Tracked safe bootstrap. It NEVER initializes a ledger and fails closed on missing metadata / missing qualified executable / pending recovery state / validation failure. |
| `factory/scripts/fwl/ledger-render-board.sh` | Tracked generated-board renderer (`--check` drift gate). |
| `.factory/generated/ledger-board.md` | Tracked **generated** read-only navigation projection. |
| `.agents/skills/factory-work-ledger/` | Tracked skill (symlinked into `.claude/skills/`). |
| `.factory/intake/iecr-board-intake-fixture.json` | Tracked preserved operator-supplied IECR intake fixture. |

None of these changes the legacy board. The legacy board, its 44,731 lines and
all 22 historical epic detail documents are **untouched and preserved**.

### Rollback (before cutover)

Reverting the integration commit restores the pre-ACT state completely. The
ledger is additive:

```bash
git revert --no-edit <integration-commit>
```

**DO NOT** deactivate the ledger by deleting `.leamas/ledger`. The ledger
records are the only copy of the migrated engineering state; deleting them
destroys the historical record, and the historical migration is **not re-run**
by design. If the ledger must be suspended, suspend the *authority
declaration* (see §3), not the records.

---

## 2. Activating the authority cutover (requires explicit operator approval)

**Do not run any step of this section without the operator's explicit
approval.** The operator approves the cutover in writing, naming the commit at
which it takes effect.

### 2.1 Preconditions

- [ ] `leamas ledger validate` passes.
- [ ] `factory/scripts/fwl/ledger-bootstrap.sh` exits 0.
- [ ] `factory/scripts/fwl/ledger-render-board.sh --check` reports in-sync.
- [ ] Every open item in the ledger has a lifecycle/acceptance state that the
      operator has reviewed — no item is silently `open` where the board said
      `CLOSED`.
- [ ] The operator has decided the five recorded W2 ambiguities (they are
      recorded as decisions `FWL-W2-AMBIGUITY-*`; each still needs an
      operator ruling before the affected lane may be dispatched).
- [ ] The consolidated IECR epic has been supplied by the operator and
      registered. It is registered as `EPIC-CLINEMM-IECR` (44 work items, 8
      workstreams, 12 exit criteria) under the obligation
      `FWL-CONSOLIDATED-IECR-INTAKE`.
- [ ] The canonical outstanding cutover obligation
      `FWL-AUTHORITATIVE-CUTOVER-APPROVAL-V2` has every one of its nine
      machine-enforced acceptance criteria satisfied, including
      "Explicit operator cutover approval recorded." and "Authority activation
      executed and verified."

### 2.2 Activation steps

1. **Announce the switch.** Record the approval as a ledger decision bound to
   the affected items, e.g.
   `leamas ledger decision add --id FWL-CUTOVER-APPROVAL-<n> --title "Authoritative cutover approved" --rationale "<operator approval>"`.
2. **Point AGENTS.md at the ledger.** Replace the "Factory board durability"
   section with the ledger ownership contract: the ledger is the canonical
   mutable work state; the legacy board becomes the preserved historical
   record. Declare the authority mode `LEDGER_AUTHORITATIVE`.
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

Rollback is **reversible and non-destructive**. It is NOT a Git revert of the
cutover commit and it does NOT delete the ledger.

```bash
# 1. Freeze work-state mutations.
#    Stop all ledger writes for the duration of the rollback.

# 2. Preserve all canonical records and evidence.
#    Do NOT delete .leamas/ledger, do NOT re-import, do NOT reinitialize.
git status --short .leamas/ledger            # must be clean or explained

# 3. Record the current committed ledger identity.
git rev-parse HEAD
git rev-parse HEAD:.leamas/ledger            # the committed ledger tree

# 4. Revert or suspend the authority declaration.
#    Change AGENTS.md's authority mode back to LEGACY_AUTHORITATIVE and
#    revert the cutover commit in the normal, reviewed way:
git revert --no-edit <cutover-commit>

# 5. Reconcile post-cutover changes before permitting another mutable authority.
#    Every decision, knowledge record, evidence association and checkpoint
#    recorded after the cutover stays. Reconcile them into the legacy surface
#    or keep them in the ledger as the preserved record — do not discard them.

# 6. Validate the resulting state.
leamas ledger validate
factory/scripts/fwl/ledger-bootstrap.sh
factory/scripts/fwl/ledger-render-board.sh --check

# 7. Resume work only under a single declared authority.
#    Confirm AGENTS.md declares exactly one authority before any further work.
```

**Rollback must never:**

- delete `.leamas/ledger`;
- reinitialize the ledger (`leamas ledger init` is destructive);
- reimport old historical data over evolved canonical state;
- discard post-cutover decisions or evidence;
- treat reverting the original installation commit as semantic rollback.

The ledger records survive the rollback (they are additive) and can be
re-activated later without re-running the historical migration.

---

## 3. Validator reconciliation (W5) — current status

| Check | Status | Action required at cutover |
|---|---|---|
| `scripts/check-epic-board-markdown.py` | **Pre-existing FAIL** — 646 issues, identical at the frozen historical head `e196d0e6`. Not caused by the ledger integration. The validator's own unit tests pass. | Decide whether the legacy board is repaired (a separate, large ACT) or the gate is retired **only** once ledger-native correctness obligations replace it. |
| `leamas ledger validate` | **PASS** | Adopt as the ledger-native canonical-state gate. |
| `factory/scripts/fwl/ledger-render-board.sh --check` | **PASS** (in sync) | Adopt as the generated-projection drift gate. |
| `factory/scripts/fwl/ledger-bootstrap.sh` | **PASS** | Adopt as the fresh-clone integrity gate. |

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
| Destructive archival performed | No. |
| Historical migration re-run | No. |
| Ledger data lost on rollback | No — the ledger is additive and the rollback procedure never deletes it. |
| Automatic push / merge | No. |
