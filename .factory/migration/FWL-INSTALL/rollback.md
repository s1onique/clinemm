# Factory Work Ledger — activation and rollback procedure

**ACT:** `ACT-CLINEMM-FWL-OPERATIONAL-DOGFOOD-01` (procedure),
`ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01` (activation and correction)

**Authority mode: `LEDGER_AUTHORITATIVE`.**

**Current authority state:** the **canonical ledger** (`.leamas/ledger/`) is the
**sole mutable engineering-state authority**. The legacy Markdown board
(`.factory/epic-board.md` + `.factory/epics/*.md`) is the **frozen historical
record**: preserved, discoverable, and no longer mutated.

**The switch HAS been activated**, under the explicit operator approval recorded
in the canonical ledger as the decision `FWL-W8-OPERATOR-CUTOVER-APPROVAL`,
bound to the reviewed preparation HEAD `14263d61722bd20a2a08f246b0a73be2f350337d`
and the qualified pre-activation activation HEAD.

This document is the reversible activation and suspension procedure. The
**operative** suspension procedure is the executable script
`factory/scripts/fwl/authority-suspend.sh` (see §2.3 and W7A below).

---

## 1. What is installed (reversible, no authority switch)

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

Rollback is a **targeted, path-scoped** reversal. It is NOT a blanket
`git revert` of the integration commit: the integration commit also carried
canonical ledger records, registered evidence and the historical ACT
evidence, and reverting it wholesale would **indiscriminately revert canonical
engineering records** — discarding decisions, evidence associations and
checkpoints that the ledger is supposed to conserve.

> **SUPERSEDED — ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01 (W7A).**
>
> The procedure below names the baseline `2830f8ccb`. That baseline PREDATES
> the bootstrap safety correction at `082518c78`, and restoring it RESURRECTS
> the defective bootstrap that invoked `leamas ledger recover` — a CANONICAL
> MUTATION — while reporting pending recovery state.
>
> The **operative** procedure is `factory/scripts/fwl/authority-suspend.sh`.
> It discovers the qualified pre-activation baseline DYNAMICALLY, verifies
> that the baseline's bootstrap honours the accepted safety contract, restores
> ONLY the authority-switch delta, and suspends into `CUTOVER_IN_PROGRESS`
> rather than automatically re-granting `LEGACY_AUTHORITATIVE`.
>
> This section is retained as the HISTORICAL record of the superseded
> procedure. Do not execute it.

Revert only the *authority-integration* paths that are actually in scope for
the suspension, and leave the canonical records alone:

```bash
# SUPERSEDED — see factory/scripts/fwl/authority-suspend.sh above.
#
# The baseline is the KNOWN-GOOD PRE-ACTIVATION AUTHORITY BASELINE, named
# explicitly. It is NOT `HEAD~1`: `HEAD~1` is unstable - it moves with every
# commit and silently names a different baseline after each activation or
# follow-up commit, which is exactly the reference a rollback must not have.
git checkout 2830f8ccb -- \
  AGENTS.md \
  factory/scripts/fwl/ \
  .factory/migration/FWL-INSTALL/ \
  .agents/skills/factory-work-ledger/
```

**Known-good pre-activation authority baseline (SUPERSEDED):**

| Property | Value |
|---|---|
| Commit | `2830f8ccb` (`ACT-CLINEMM-FWL-OPERATIONAL-DOGFOOD-01 (W4/W7): integrate the Factory skill, authority modes and a safe rollback procedure`) |
| Authority mode at that commit | `LEGACY_AUTHORITATIVE` |
| Why it is the baseline | It is the last known-good state in which the authority integration was present AND the authority declaration still read `LEGACY_AUTHORITATIVE`. Reverting the authority-integration paths to it restores the legacy authority declaration without touching any canonical ledger record. |
| **WHY IT IS SUPERSEDED (W7A)** | **It predates the bootstrap safety correction at `082518c78`. Restoring it restores the bootstrap that invoked `leamas ledger recover` while reporting pending recovery state — resurrecting automatic recovery. The accepted bootstrap safety contract MUST survive every authority mode and every rollback.** |
| What it does NOT include | It does not include the canonical ledger records. The ledger is additive and survives the rollback; it is never reverted. |
| How to re-derive it | `git log --oneline -- .agents/skills/factory-work-ledger/ AGENTS.md` — the last commit before the authority declaration was switched to `LEDGER_AUTHORITATIVE`. |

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

### 2.1 Preconditions (checkable BEFORE activation)

Every item below must hold **before** §2.2 is executed. Each is verifiable in
the current state, without performing the activation.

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
- [ ] The explicit operator cutover approval is **recorded** (as a ledger
      decision, per §2.2 step 1). This is a precondition because it is an
      *input* to the activation, not a consequence of it.

### 2.1a Post-activation acceptance criteria (checkable ONLY AFTER activation)

These are **outcomes** of §2.2. They are NOT preconditions and must NOT be
used to gate the decision to activate — listing them as preconditions would be
circular, since the activation cannot be "executed and verified" before it has
been executed. They are satisfied by performing §2.2 and then verifying it.

- [ ] The authority declaration in `AGENTS.md` reads `LEDGER_AUTHORITATIVE`,
      and the legacy board is frozen as the preserved historical record.
- [ ] `leamas ledger validate` still passes after the activation.
- [ ] `factory/scripts/fwl/ledger-render-board.sh --check` still reports
      in-sync after the activation.
- [ ] The ledger-native validators have replaced the legacy board gate
      (§2.2 step 5), and no existing validator has been disabled without its
      replacement being established.
- [ ] The activation is executed and verified: the declared authority mode in
      the repository matches the mode the operator approved, and the generated
      projection is regenerated from the canonical ledger.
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

> **OPERATIVE PROCEDURE — ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01 (W7A).**
>
> The executable procedure is `factory/scripts/fwl/authority-suspend.sh`.
> The manual sequence below is retained for reference; where the two differ,
> the script is authoritative.

```bash
# OPERATIVE: the corrected suspension procedure.
factory/scripts/fwl/authority-suspend.sh

# Discover the qualified pre-activation baseline without suspending.
factory/scripts/fwl/authority-suspend.sh --discover-only
```

What the corrected procedure does, and why it differs from the superseded
sequence:

1. **Discovers the qualified pre-activation baseline DYNAMICALLY.** It is
   never hardcoded and never a relative reference such as `HEAD~1`. The
   candidates are the commits that touched the authority surfaces, newest
   first; the first one that satisfies the qualification is selected.
2. **Qualifies the baseline against the accepted bootstrap safety contract.**
   A candidate is REJECTED when its `ledger-bootstrap.sh` invokes
   `leamas ledger recover`. The discriminator is an actual CLI INVOCATION,
   not a textual mention: the corrected bootstrap deliberately NAMES
   `leamas ledger recover` in prose, to tell the operator how to resolve
   pending recovery state deliberately.
3. **Restores ONLY the authority-switch delta** — the individual authority
   surfaces, one at a time. Whole directories that carry unrelated safety
   corrections are NEVER restored, and the safety-carrying scripts
   (`ledger-bootstrap.sh`, `bootstrap-recover-witness.sh`) are explicitly
   preserved.
4. **Suspends into `CUTOVER_IN_PROGRESS`** instead of automatically
   re-granting `LEGACY_AUTHORITATIVE`. While newer engineering state remains
   exclusively in the canonical ledger, the legacy Markdown board may not
   regain ordinary mutation authority: that would create a SECOND mutable
   authority over state that only exists in the ledger.
5. **Never touches a canonical record.** No deletion, no reinitialization, no
   reimport, no blanket revert, no reset. Post-activation decisions, evidence
   associations and checkpoints are preserved.

The superseded manual sequence, retained for reference:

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
#    SUPERSEDED: this restores the pre-correction bootstrap, which invokes
#    `leamas ledger recover` while reporting pending recovery state.
git checkout 2830f8ccb -- \
  AGENTS.md \
  factory/scripts/fwl/ \
  .factory/migration/FWL-INSTALL/ \
  .agents/skills/factory-work-ledger/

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
- treat reverting the original installation commit as semantic rollback;
- **revert canonical engineering records indiscriminately** — a blanket
  `git revert` of the integration or cutover commit. Rollback is path-scoped to
  the authority-integration paths; canonical records are conserved, never
  reverted as a side effect.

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
