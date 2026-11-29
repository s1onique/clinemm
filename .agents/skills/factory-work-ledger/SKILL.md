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
   non-destructive and it NEVER initializes a ledger either.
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

## CLI contract (verified against leamas 0.1.1-0.20261128224727-6af59a597d35)

The installed executable is the operator-qualified successor binary:

| Property | Value |
|---|---|
| Path | `/usr/local/bin/leamas` |
| Version | `0.1.1-0.20261128224727-6af59a597d35` (`0.1.0+dev.6af59a597d35.20261128T224743Z`) |
| Source commit | `6af59a597d35a8142103fd4d7da6542c7e8e2875` |
| Build | clean (`vcs.modified=false`), `go1.26.6`, darwin/arm64 |
| SHA-256 | `f89868424698f863856ff323123a12a1001938f25143aed324037696803a93e6` |

This is **not** the historical migration consumer (`07a872ffd2125e1ab0b7f59bb8a5171c176a9bff`).
The successor adds the operational safety corrections this skill documents:
repeatable acceptance criteria, revision-guarded relationship withdrawal,
revision-guarded evidence-association withdrawal, deferral, supersession,
reopening and archival.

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
| `unlink` | Withdraw an erroneous relationship (conserved in history). `--from`, `--to`, `--kind`, `--actor`, `--expect-revision`. |
| `defer` | Explicitly defer work WITHOUT granting acceptance. `--id`, `--actor`, `--expect-revision`, `--note`. |
| `supersede` | Supersede a duplicate obligation, conserving its identity. `--id`, `--by`, `--actor`, `--expect-revision`, `--note`. |
| `evidence add` | Register evidence. `--id`, `--title` required; `--item`, `--expect-revision`, `--relative-path`, `--sha256`, `--byte-size`, `--class`, `--quality`, `--criterion`. |
| `evidence withdraw` | Withdraw an INCORRECT evidence-to-criterion association. `--id`, `--item`, `--actor`, `--expect-revision`, `--note`. |
| `checkpoint` | Record a durable semantic checkpoint. `--id`, `--summary`, `--expect-revision`. |
| `close` | Record a terminal ACT verdict. `--act` required; `--item`, `--verdict`, `--note`. |
| `accept` | Record an explicit engineering acceptance. `--id`, `--accepted-by`, `--expect-revision` all required. |
| `transfer` | Transfer ownership. `--id`, `--from`, `--owner`, `--expect-revision`. |
| `reopen` | Explicitly reopen a work item. `--id`, `--expect-revision`. |
| `decision add` / `decision show` | Register / look up a durable decision. |
| `knowledge add` / `knowledge show` | Register / look up a knowledge reference. |
| `archive` / `restore` | Archive an eligible item / restore it. |
| `import` / `import-original` | Import a source board (dry-run by default; `--apply` to apply). |
| `import-interchange` | Import an FWMI v1 interchange package (dry-run by default). |
| `migrate-board` | Migrate the actual historical board (dry-run by default). |
| `recover` | Repair an interrupted transaction. |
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
be archived (`unfinished obligation may not be archived`). The `--transfer-to`
flag exists, but for an unfinished record the CLI **rejects** it
(`unfinished-work archival transfers are disabled in this release`), so it is
NOT a usable workaround for an unaccepted item. An unfinished obligation is
conserved by leaving it open, or by `supersede --by <survivor>`, which keeps
the obsolete record discoverable with its criteria and evidence intact.

## Workflow

### Session entry

```bash
factory/scripts/fwl/ledger-bootstrap.sh          # safe bootstrap + identity
leamas ledger stats --root .leamas/ledger         # ledger identity
leamas ledger render --root .leamas/ledger --view ready
```

The bootstrap is **safe and repeatable**: it never initializes a ledger, it
fails closed on missing metadata, a missing qualified executable, pending
recovery state or a validation failure, and it does not compare the live
mutable ledger against the frozen installation manifest. It prints the
authority-mode-relevant inventory without touching a canonical byte.

It also invokes **no canonical mutation operation** — in particular it NEVER
runs `leamas ledger recover`, which rolls back or restores the files of an
interrupted transaction. Pending recovery state is **reported and preserved**;
resolving it is a separate, operator-authorized action. The recording CLI
witness `factory/scripts/fwl/bootstrap-recover-witness.sh` proves zero
`recover` invocations in both ordinary and `--verify-only` mode.

Discover the repository and ledger identity, then read a **compact**
projection. Full historical Markdown ingestion is forbidden as the ordinary
bootstrap. Load detailed work-item criteria only when you actually need that
record — use `show` on demand rather than loading the 44,731-line historical
board.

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

## Correction commands (verified operational syntax)

These are the **only** supported ways to repair a canonical record. **Never
hand-edit JSON under `.leamas/ledger/`** to repair a rejected mutation: a
manual edit breaks the revision counter and the optimistic-concurrency guard,
and the CLI's evidence authority will treat the record as tampered.

### Reload the current revision before EVERY mutation

```bash
leamas ledger show --root .leamas/ledger --json "EPIC/ITEM" | jq -r .item.revision
```

Every mutation that touches an existing record requires `--expect-revision`.
A stale revision is refused:

```bash
leamas ledger update --id EPIC-…/ITEM --expect-revision 3 --priority P0
# ERROR: stale revision: expected revision 99, stored revision is 1
```

A **semantic no-op does not increment the revision**, so `--expect-revision`
is safe to pass on every call.

### Repeatable acceptance criteria

`--criterion` is repeatable, and it **REPLACES the declared criteria
collection**. It does not append. To add one condition you must therefore
supply the **complete intended collection**, not merely the new entry:

```bash
leamas ledger update \
  --id "$ITEM" \
  --expect-revision "$REV" \
  --criterion "first mandatory condition" \
  --criterion "second mandatory condition"
```

Reload the record afterwards and compare the persisted criteria against the
intended contract. A condition that appears only in summary prose is **not**
machine-enforced and does not satisfy an acceptance criterion.

### Relationship withdrawal

In the Leamas link contract **`link --from A --to B` makes A the DEPENDENT**
(A depends on B), for both `--kind blocks` and `--kind requires`. Get the
direction right before linking, and withdraw the wrong edge explicitly:

```bash
leamas ledger unlink \
  --from "$DEPENDENT" \
  --to "$PREREQUISITE" \
  --kind blocks \
  --actor "$AUTHORIZED_ACTOR" \
  --expect-revision "$REV"
```

The withdrawal is conserved in history; it is not a silent deletion.

### Evidence withdrawal

When an evidence artifact is bound to a criterion it does not actually
establish, withdraw the **association**, never the artifact:

```bash
leamas ledger evidence withdraw \
  --id "$EVIDENCE_ID" \
  --item "$ITEM" \
  --actor "$AUTHORIZED_ACTOR" \
  --expect-revision "$REV" \
  --note "why this association is incorrect"
```

Evidence identity, artifact bytes, artifact digest and the historical
association are conserved; the record gains a `withdrawn_criterion` field
naming the binding that was withdrawn. Register genuine agent-session
evidence only after the relevant sessions actually execute.

### Deferral

`defer` records an explicit deferral **without granting acceptance**:

```bash
leamas ledger defer --id "$ITEM" --actor "$AUTHORIZED_ACTOR" \
  --expect-revision "$REV" --note "why this is not-now"
```

### Supersession

`supersede` resolves a duplicate obligation while **conserving the
historical identity** of the obsolete record:

```bash
leamas ledger supersede \
  --id "$OBSOLETE" \
  --by "$SURVIVOR" \
  --actor "$AUTHORIZED_ACTOR" \
  --expect-revision "$REV" \
  --note "why $SURVIVOR is the intended survivor"
```

Before superseding:

1. Recover **every** mandatory criterion of both records.
2. Ensure the survivor conserves all required criteria and qualification
   requirements.
3. Reconcile erroneous outgoing prerequisites explicitly (withdraw them).
4. Discover incoming prerequisite references.
5. Establish the intended replacement references **before** withdrawing
   obsolete ones, so no obligation becomes executable by accident.
6. Verify that no obligation becomes executable by accident.

Supersession **preserves historical identity** — the obsolete record remains
discoverable, with its criteria and evidence associations intact. It does
**not implicitly grant downstream authority**: items that required the
obsolete record still require the survivor, and the survivor is not accepted
by the supersession.

Do not bypass a supersession refusal.

### Reopening

```bash
leamas ledger reopen --id "$ITEM" --expect-revision "$REV"
```

### Archival

Archive **only genuinely retired obligations**. An item whose acceptance is
not `accepted` cannot be archived (`unfinished obligation may not be
archived`).

`--transfer-to` is **not** the way to retire an unfinished obligation. The flag
exists, but the CLI refuses it for a record whose acceptance is not `accepted`:
`unfinished-work archival transfers are disabled in this release`. To conserve
the obligation of an unfinished record, either leave it open, or use
`supersede --by <survivor>` (see "Supersession" above), which keeps the
obsolete record discoverable with its criteria and evidence associations
intact.

```bash
leamas ledger archive --id "$ITEM" --expect-revision "$REV" \
  --reopen-condition "the condition that brings it back"
leamas ledger restore --id "$ITEM" --expect-revision "$REV"
```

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

The full ledger `prime` is **~5.7k estimated tokens** against a 2.0k target.
`--max-tokens` **does not truncate** — it emits the full content and appends
an overflow notice.

**Use the scoped `--epic` projection.** It is the only projection that
reliably fits the budget. Measured on the current ledger (98 work items,
22 epics) with the chars/4 heuristic:

```bash
leamas ledger prime --epic EPIC-CLINEMM-QUALITY-SUBSTRATE       #  137 est tokens
leamas ledger prime --epic EPIC-CLINEMM-ARCHITECTURE            #  189 est tokens
leamas ledger prime --epic EPIC-CLINEMM-APPROVAL-PROTECTION     #  282 est tokens
leamas ledger prime --epic EPIC-CLINEMM-RUNTIME-TASK-PROGRESSION #  406 est tokens
leamas ledger prime --epic EPIC-CLINEMM-SAFE-YOLO-SEATBELT      #  475 est tokens
leamas ledger prime --epic EPIC-CLINEMM-IECR                    # 1185 est tokens
leamas ledger prime --epic EPIC-CLINEMM-FACTORY-INFRASTRUCTURE  # 1768 est tokens
```

All scoped projections fit the 2,000-token target. `--max-items` alone is
**not** a reliable budget control: the per-item blocked lines are long, so the
item *count* barely moves the size; the *scope* does. Combine `--epic` with
`--max-items` for a tighter bound.

If a complete scoped record does not fit the budget, **report the overflow**
and preserve access to the omitted detail (load it with `show` on demand).
Never silently truncate a mandatory obligation.

## Authority modes

The authority mode is a **single repository-native declaration**, not a
daemon and not a lifecycle subsystem. The current mode is recorded in
`AGENTS.md` under "Factory Work Ledger (Leamas)" and in
`.factory/migration/FWL-INSTALL/install-receipt.json`.

| Mode | Meaning |
|---|---|
| `LEGACY_AUTHORITATIVE` | The legacy Markdown board (`.factory/epic-board.md` + `.factory/epics/*.md`) is the authoritative mutable work state. Ledger mutations are limited to migration, intake and operational integration. There is no indefinite dual-write workflow. **Not the current mode.** |
| `CUTOVER_IN_PROGRESS` | Ordinary engineering-state mutations are frozen. Post-migration legacy changes are reconciled, then canonical state and authority hooks are verified. **Not the current mode.** |
| `LEDGER_AUTHORITATIVE` | **Current.** The ledger is the sole mutable work-state authority; the historical Markdown is frozen; generated Markdown is derived; ACT closure hooks use the ledger; the legacy board validation no longer acts as a competing mutable authority. |

Activating `LEDGER_AUTHORITATIVE` requires **explicit operator approval** and
is executed by the procedure in `.factory/migration/FWL-INSTALL/rollback.md`.
It is never activated as a side effect of ordinary engineering work.

The generated board (`.factory/generated/ledger-board.md`) is a **read-only
projection** in every mode. It is never a second mutable authority and must
never be hand-edited.

## Authority cutover status

**Authority mode: `LEDGER_AUTHORITATIVE`.**

**The canonical ledger is the sole mutable engineering-state authority.** The
legacy Markdown board (`.factory/epic-board.md`, `.factory/epics/*.md`) is the
**cold historical archive in Git history**: the working-tree documents are
retired and are recovered from the frozen historical commit on demand.

The authority switch was executed and verified under explicit operator
approval, recorded in the canonical ledger as the decision
`FWL-W8-OPERATOR-CUTOVER-APPROVAL`, bound to the reviewed preparation HEAD
`14263d61722bd20a2a08f246b0a73be2f350337d` and the qualified pre-activation
activation HEAD.

Consequently:

- **Ordinary engineering-state mutations go to the canonical ledger.** Use
  `leamas ledger close` to record a terminal ACT verdict; it conserves the
  engineering obligation by design. The legacy board's row-append discipline
  is **retired entirely**.
- **Do not** restore, add rows to, or rewrite `.factory/epic-board.md` or the
  epic detail documents. They are the cold historical archive; the historical
  recoverability gate rejects their reintroduction.
- **Historical recovery goes through Git objects**, never through a
  working-tree copy: `git show <SOURCE_HEAD>:<path>` with SOURCE_HEAD =
  `e196d0e6243f40ebfd76d2cf0db7bda74e97d6d6`, or the ledger's historical index
  and its exact source references (`leamas ledger interchange-history`).
- The generated board (`leamas ledger render --view board`) is a **read-only
  projection** for navigation and cross-checking. It is not a second mutable
  authority, and it must never be hand-edited.
- The original 44.7k-line board and all 22 historical epic detail documents
  remain recoverable byte-exactly from Git. Nothing was rewritten and no
  canonical record was deleted.
- The canonical-state gate is `leamas ledger validate`; the generated-projection
  drift gate is `factory/scripts/fwl/ledger-render-board.sh --check`; the
  fresh-clone integrity gate is `factory/scripts/fwl/ledger-bootstrap.sh`; the
  historical recoverability gate is
  `scripts/check-fwl-historical-integrity.py`.

The canonical outstanding cutover obligation is
`EPIC-CLINEMM-FACTORY-INFRASTRUCTURE/FWL-AUTHORITATIVE-CUTOVER-APPROVAL-V2`.
Its predecessor `FWL-AUTHORITATIVE-CUTOVER-APPROVAL` is **superseded** but
remains discoverable with its criteria and evidence associations conserved.

See `.factory/migration/FWL-INSTALL/install-receipt.json` for the installed
ledger identity and `.factory/migration/FWL-INSTALL/rollback.md` for the
reversible activation and rollback procedure.
