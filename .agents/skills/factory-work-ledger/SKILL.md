---
name: factory-work-ledger
description: Use when working on ClineMM Factory engineering work items — reading current work state, selecting the next obligation, recording checkpoints, registering evidence, or closing an ACT. Covers the native Leamas Factory Work Ledger (.leamas/ledger), its CLI, and the ownership contract that makes it the canonical mutable work-state authority. Not for the legacy Markdown epic board, which stays authoritative until the operator approves the cutover.
metadata:
   references: ledger
---

# Factory Work Ledger

The Factory Work Ledger is ClineMM's repository-native engineering work-management
authority. It is operated by the `leamas` CLI (single binary, `leamas ledger …`).

Canonical records live in `.leamas/ledger/` and are **tracked in Git**:

| Family | Meaning |
|---|---|
| `epics/` | Epic-level workstreams (21 in the baseline). |
| `items/` | Engineering obligations — the things that actually get done (45). |
| `acts/` | Historical ACT execution records, incl. the imported archive (316). |
| `migrations/` | Import reconciliation records that preserve ambiguity (22). |
| `decisions/` | Durable decisions. |
| `evidence/` | Registered evidence references. |
| `knowledge/` | Durable knowledge references. |

`.leamas/ledger/.lock` is a **runtime** file and is not tracked.

## Operating rules

These are hard rules. They are not stylistic preferences.

1. **Never run `leamas ledger init` against a populated ledger.** It rewrites the
   ledger root and discards every canonical record (verified: 405 → 1) and then
   still reports `ledger validation PASSED`, because an empty ledger is trivially
   valid. Use `factory/scripts/fwl/ledger-bootstrap.sh` instead — it is
   non-destructive.
2. **Never hand-edit files under `.leamas/ledger/`.** Every mutation goes through
   the CLI, so revision counters and optimistic-concurrency guards stay honest.
3. **Never treat `leamas ledger next` as an authorization.** It is advisory
   selection. See "Work selection" below.
4. **Never promote an imported historical claim into engineering acceptance.**
   Imported `source_*` fields describe what the historical source said. They are
   not acceptance.
5. **Never rewrite an imported `source_fingerprint` or `source_refs`.** When the
   import got something wrong, record supplemental provenance with
   `decision add` / `knowledge add` and leave the import artefact intact.
6. **Never load the full historical Markdown board as routine bootstrap.** It is
   ~44.7k lines. Use the ledger projections.

## CLI contract (verified against leamas 0.1.0+dev.07a872ffd212)

The CLI uses Go's `flag` package, which **stops parsing flags at the first
non-flag argument**. This matters:

```bash
# CORRECT — positional id AFTER the flags
leamas ledger show --root .leamas/ledger "EPIC-CLINEMM-APPROVAL-PROTECTION/CLASSIC-PROTECTION-RECON01"

# WRONG — id before the flags
leamas ledger show "EPIC-…/CLASSIC-…" --root .leamas/ledger   # ERROR: show requires exactly one work item id
```

`show` takes **no** `--id` flag. Its argument is positional and must come after
the flags.

### Commands

| Command | Purpose |
|---|---|
| `init` | Initialize. **Destructive** — see rule 1. |
| `prime` | Minimal agent bootstrap context. `--epic`, `--max-items`, `--max-tokens`. |
| `list` | List work items. `--epic`, `--owner`, `--archived`. |
| `show <id>` | One work item (positional id, after flags). |
| `next` | Next ready work item. `--epic`, `--owner`, `--limit`, `--include-live-gate`. |
| `create` | Create a work item. `--epic`, `--item`, `--title` (required). |
| `update` | Mutate a work item. `--id` required, `--expect-revision` for conditionality. |
| `claim` | Take ownership. `--id`, `--owner` (required), `--expect-revision`. |
| `link` | Link two items. `--from`, `--to`, `--kind` (blocks/requires/relates). |
| `evidence add` | Register evidence. `--id`, `--title` required; `--item`, `--expect-revision`, `--relative-path`, `--sha256`, `--byte-size`, `--class`, `--quality`. |
| `checkpoint` | Record a durable semantic checkpoint. `--id`, `--summary`, `--expect-revision`. |
| `close` | Record a terminal ACT verdict. `--act` required; `--item`, `--verdict`, `--note`. |
| `accept` | Record an explicit engineering acceptance. `--id`, `--accepted-by`, `--expect-revision` all required. |
| `transfer` | Transfer ownership. `--id`, `--from`, `--owner`, `--expect-revision`. |
| `reopen` | Explicitly reopen a work item. `--id`, `--expect-revision`. |
| `decision add` / `decision show` | Register / look up a durable decision. |
| `knowledge add` / `knowledge show` | Register / look up a knowledge reference. |
| `archive` / `restore` | Archive an eligible item / restore it. |
| `render` | Derived views: `board`, `epic`, `workstream`, `ready`, `blockers`, `history`, `authority`, `stats`. |
| `validate` | Validate canonical ledger state. |
| `stats` | Ledger statistics. |
| `interchange-history --id <ACT>` | Look up an indexed historical ACT execution. |
| `reconcile --source <path>` | Import conservation receipt. |

### Concurrency

Every mutation that touches an existing record requires `--expect-revision`:

```bash
leamas ledger update --id EPIC-…/ITEM --expect-revision 3 --priority P0
# ERROR: stale revision: expected revision 99, stored revision is 1
```

A **semantic no-op does not increment the revision** — re-writing a field to its
current value leaves `revision` unchanged. That is what makes
`--expect-revision` safe to pass on every call.

### Evidence authority

`evidence add` **verifies the artifact** — it recomputes the digest and the byte
size and refuses a mismatch. It also refuses to accept evidence whose artifact
later changes: a stale evidence record blocks `accept`. Consequences:

- Bind evidence to an **immutable artifact** (a committed file, a receipt), never
  to a record inside `.leamas/ledger/` that your own next mutation will change.
- Pass **both** `--sha256` and `--byte-size`.

`accept` is fail-closed: it requires at least one bound, non-stale evidence
record, otherwise it errors with `insufficient or inadmissible evidence`.

`archive` is fail-closed too: an item whose `acceptance` is not `accepted` cannot
be archived (`unfinished obligation may not be archived`). Use
`archive --transfer-to <item>` to conserve the obligation of an unfinished record.

## Workflow

### Session entry

```bash
factory/scripts/fwl/ledger-bootstrap.sh          # verify + report identity
leamas ledger stats --root .leamas/ledger         # ledger identity
leamas ledger render --root .leamas/ledger --view ready
```

Discover the repository and ledger identity, then read a **compact** projection.
Full historical Markdown ingestion is forbidden as the ordinary bootstrap.

### Before execution

1. Identify the canonical scoped work-item ID (`EPIC/ITEM`). `list` and `next`
   print that form.
2. Read it: `leamas ledger show --root .leamas/ledger "<EPIC/ITEM>"`.
3. Check **blockers, dependencies, lifecycle, acceptance and evidence state**.
   - `blocker:` lines and `source_blockers` are real constraints.
   - `dependencies[]` with `kind: requires` are hard prerequisites.
   - `lifecycle: deferred` means intentionally not-now.
   - `acceptance: deferred` means not accepted, and possibly not dispatchable.
4. **Distinguish the engineering obligation from the ACT execution.**
   - The **item** (`EPIC/ITEM`) is the engineering obligation. It outlives any
     single ACT.
   - The **ACT** (`ACT-…`) is one execution attempt against it. An ACT closes; an
     obligation may remain open.
5. **Require explicit implementation authority.** Ready or next suggestions never
   authorize execution on their own. Proceed only when the operator has asked for
   that specific item.

### During execution

- Update the ledger at **meaningful semantic checkpoints** — when the work state
  actually changes.
- **Persist every turn that changes the engineering work state.**
- **Do not create ledger mutations for conversational turns or semantic no-ops.**
  A no-op mutation still costs a write and adds noise; skip it.
- Use **conditional revisions** (`--expect-revision`) and the **existing ownership
  authority** (`claim` / `transfer`).
- Record findings, blockers, decisions, evidence and retained obligations through
  the native CLI (`decision add`, `knowledge add`, `evidence add`, `checkpoint`).

`checkpoint --summary` **overwrites the item's `summary` field**; it does not
append a checkpoint list. If the imported summary is part of the provenance you
need, capture it elsewhere first (e.g. `knowledge add`).

### At completion

1. Record the ACT terminal outcome:
   `leamas ledger close --act ACT-… --item EPIC/ITEM --verdict closed --note "…"`.
   Closing an ACT creates the ACT record and **does not** retire the obligation.
2. **Do not automatically retire the engineering obligation.** Promoting
   `acceptance` to `accepted` requires `leamas ledger accept`, which requires
   explicit operator judgement plus admissible bound evidence.
3. **Distinguish source, structural and live qualification.** `evidence add
   --class` takes `structural`, `live_qualification` or `review`. Say which one
   you actually have; a structural result is not a live one.
4. Register evidence through the existing authority contract
   (`evidence add` → `accept`), preserving the digest and byte size.
5. **Preserve remaining obligations and reopen conditions.** `close` conserves
   them. Do not close an obligation just because one ACT finished.
6. **Archive only genuinely retired work**: accept first, then
   `archive --reopen-condition "…"`. `restore` reverses it.

### Historical recovery

```bash
leamas ledger interchange-history --root .leamas/ledger --id ACT-CLINEMM-…
```

Returns the archived ACT, its verdict, original verdict and the source line
range. Load historical evidence **on demand**; do not inject the whole archive
into regular agent context.

Historical lookup only resolves ACTs that actually **executed and closed**. An
imported obligation whose ACT was still open at the frozen source head has no
historical execution to find — that is correct conservation, not a lookup bug.

## Work selection

`leamas ledger next` sorts **lexicographically by scoped id**, not by priority.
The first result is therefore usually not the highest-priority item. That is
**not** a scheduling defect.

Selection is advisory. Classify a candidate before acting:

| Class | Meaning |
|---|---|
| Actionable execution | Ready, unblocked, and explicitly authorized by the operator. |
| Standing defect trigger | Ready, but fires only when a specific defect is observed (e.g. `R5-MANUAL-APPROVAL-LANE`). |
| Awaited live evidence | Blocked on an operator-driven live capture. |
| Already active work | `lifecycle: in_progress` and owned. |
| Deferred work | `lifecycle`/`acceptance: deferred` — intentionally not-now. |
| Operator-authorized next ACT | The operator picked it. This is the only authorizing case. |

Use `render --view blockers` and `render --view ready` to see the whole picture,
and `next --include-live-gate` when a live-gated item is in scope.

## Context budget

The full ledger `prime` is **~3.7k estimated tokens** against a 2.0k target
(it was ~2.9k at the 45-item qualified baseline; it grew with the 9 work items
this integration added). `--max-tokens` **does not truncate** — it emits the full
content and appends an overflow notice.

**Use the scoped `--epic` projection.** It is the only projection that reliably
fits the budget:

```bash
leamas ledger prime --epic EPIC-CLINEMM-APPROVAL-PROTECTION    #  282 est tokens
leamas ledger prime --epic EPIC-CLINEMM-QUALITY-SUBSTRATE      #  138 est tokens
leamas ledger prime --epic EPIC-CLINEMM-SAFE-YOLO-SEATBELT     #  476 est tokens
leamas ledger prime --epic EPIC-CLINEMM-RUNTIME-TASK-PROGRESSION # 406 est tokens
leamas ledger prime --epic EPIC-CLINEMM-FACTORY-INFRASTRUCTURE #  965 est tokens
```

`--max-items` alone is **not** a reliable budget control: the per-item blocked
lines are long, so `--max-items 3` still measured ~2062 estimated tokens
(full 3718 → 2062 at 3 items, 2071 at 5, 2271 at 10). The item *count* barely
moves the size; the *scope* does. Combine `--epic` with `--max-items` for a
tighter bound.

If a complete scoped record does not fit the budget, **report the overflow** and
preserve access to the omitted detail (load it with `show` on demand). Never
silently truncate a mandatory obligation.

## Authority cutover status

**The legacy Markdown board (`.factory/epic-board.md`, `.factory/epics/*.md`) is
still the authoritative mutable work state.** The ledger is installed, verified
and usable, but the authority switch has NOT been activated.

Until the operator explicitly approves the cutover:

- The legacy board remains authoritative.
- The generated board (`leamas ledger render --view board`) is a **read-only
  projection** for navigation and cross-checking. It is not a second mutable
  authority, and it must never be hand-edited.
- The original 44.7k-line board and all historical epic detail documents remain
  preserved and discoverable. Nothing was deleted.

See `.factory/migration/FWL-INSTALL/install-receipt.json` for the installed
ledger identity and `.factory/migration/FWL-INSTALL/rollback.md` for the
reversible activation procedure.
