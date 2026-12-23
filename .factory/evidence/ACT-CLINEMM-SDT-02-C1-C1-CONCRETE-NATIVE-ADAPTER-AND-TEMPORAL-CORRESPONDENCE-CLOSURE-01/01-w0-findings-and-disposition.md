# W0 — recon of the asserted findings at actual HEAD, and disposition

## Disposition

**HALT_PREDECESSOR_SUBJECT_ABSENT**

Basis (one deciding fact, independently cross-checked three ways):

The entire correction subject the ACT authorises — SDT-02-C1's inactive
revision-conditional editor mutation adapter, its test suite, its correspondence
mutation, its Dafny model and harness, its 98-row correspondence denominator and
its evidence root — **does not exist in this repository at actual HEAD**, is not
present on any ref, and the two commits the ACT cites as C1's identities are not
git objects here.

The ACT's dispositions make exactly this a HALT class:

> `HALT_<reason>`: unexpected tracked dirt, unsupported/unsafe authority or
> conditional effect, new P0 or **un-reproduced asserted repair**.

and its own W0 instruction requires:

> If an asserted defect cannot reproduce, mark NOT_REPRODUCED and do not repair
> that hypothesis. If a required outcome cannot be observed, name the precise
> missing observation rather than fabricating a witness.

## Per-finding recon (observed at ENTRY_HEAD)

| ID | Asserted defect | Observed at HEAD | Classification |
| --- | --- | --- | --- |
| T1 | `applyRevisionConditionalEdit` computes `versionMovedAtEffect = host.version !== expectedVersion` after `await applyEdits` | No such function exists. `grep -rn 'applyRevisionConditionalEdit\|RevisionConditionalEditorHost\|revisionConditionalEditorMutation'` over the tree → 0 results in any source, test, model or evidence file. The words "revision-conditional" occur only as *hypothetical filenames* inside the AA-05-25 recon fixture (`aa0525.sdt02-recon-workload.witness.test.ts` and `aa0525.correspondence-harness.dfy`), in synthetic path lists asserting such files are NOT present | **NOT_REPRODUCED — subject absent** |
| T2 | Operation-lifecycle relation not consumed; `operationId` unused; duplicate dispatch possible | No adapter function, no lifecycle relation, no `operationId` field exists in the tree | **NOT_REPRODUCED — subject absent** |
| T3 | Concrete VSCodium host implementation referenced only in comments is not delivered | **Structural fact confirmed, in the stronger form**: no `RevisionConditionalEditorHost`, no synthetic fixture and no concrete host binding exists in this repository. Production (non-test) occurrence count of `.edit(`, `applyEdit(`, `new WorkspaceEdit`, `TextEditorEdit` in `apps/vscode/src` is **0**. The only editor-host adapter, `apps/vscode/src/hosts/vscode/code-intelligence-editor-host.ts`, is read-only (`openTextDocument` + one of a closed set of fixed `executeCommand`s). The only `workspace.applyEdit` occurrences in the tree are two lines in a **test** file (`src/hosts/vscode/hostbridge/window/getVisibleTabs.test.ts`). No formatter seam either: `executeFormatDocumentProvider` / `registerDocumentFormattingEditProvider` / `formatDocument` → 0 production occurrences | **CONFIRMED (structural) — capability absent; no executable RED invented for a nonexistent API** |
| T4 | Proposal validation ignores UTF-16 line lengths; ambiguous equal-position insertions allowed | No proposal validation function exists; nothing validates lines/character offsets for an editor edit | **NOT_REPRODUCED — subject absent** |
| T5 | Adapter hard-codes `acknowledgementAmbiguous: false`; async exception escapes | No adapter, no classifier, no ambiguity witness exists | **NOT_REPRODUCED — subject absent** |
| T6 | No executed Dafny audit receipt in the delivered evidence | Confirmed in stronger form: no `sdt02c1.*.dfy` model, no `sdt02c1.correspondence-*.ts`, and no C1 evidence root to hold a receipt. The only `sdt02c1`-named formal artefact is `tools/formal-verification/verification/aa0525.sdt02-recon-workload.dfy` (AA-05-25 recon cohort model) — a different ACT's model, untouched | **CONFIRMED (structural) — receipt subject absent** |

## Why implementation was not substituted for the missing predecessor

The ACT is a bounded **repair** of a named, already-delivered adapter. Its
required evidence package is bound to that predecessor's artefacts:

* "Preserve C1 model/harness/evidence" — nothing exists to preserve.
* "Run the old valid correspondence controls and conserve the historical 98-row
  denominator with explicit lineage: retain unchanged rows, mark replaced
  semantically wrong rows as successor-corrected" — no 98-row harness, no
  oracle, no rows exist; a denominator cannot be conserved or given lineage
  when it is absent.
* "Do not silently rewrite what historical F1–F7 proved" — no F1–F7 model exists
  to avoid rewriting.

Writing the adapter, its concrete host binding, its lifecycle object, its
validator, a new Dafny successor model and a new correspondence harness from
zero would deliver a **new authority-bearing editor-mutation architecture**, not
repair a delivered one. Both the ACT and the Factory criterion forbid that:

> "Do not expand this into a new editor architecture or another speculative
> review loop."

> "Primary purpose: close the specific semantic and executable gaps in
> SDT-02-C1's inactive revision-conditional editor mutation adapter"

Such a capability would additionally be a newly delivered runtime capability
requiring its own admission and dogfood-profile registration; it cannot be
smuggled in as a repair. The predecessor's frozen reopen conditions (R1/R2 in
`.factory/evidence/ACT-CLINEMM-SDT-02-REVISION-SAFE-FORMATTER-INTEGRATION-01/02-frozen-disposition.md`)
remain the incumbent authority for how this line restarts.

## Toolchain context actually resolved in this context

The executing shell's cold PATH yields `bun: not found` and `node: not found` —
that is `NOT_DETECTED_IN_CONTEXT`, not proof of absence. Resolved through
approved absolute paths:

| Executable | Absolute path | Actual identity |
| --- | --- | --- |
| Bun | `~/.bun/bin/bun` = `/Volumes/UserData/Users/chistyakov/.bun/bin/bun` | `1.4.4` |
| Bun (other install) | `/opt/homebrew/bin/bun` | `1.3.14` |
| Node | `/opt/homebrew/bin/node` | `v26.0.0` |
| Dafny | `/run/current-system/sw/bin/dafny` | `4.11.0` |

`~/.bun/bin/bun` is the 1.4.4 build the ACT reports for the C1 context;
`/opt/homebrew/bin/bun` is a different 1.3.14 build. Each identity was
re-executed in this context; the versions quoted in the ACT
text were treated as historical observations only, never as readiness receipts.

## What was deliberately NOT done

* No production source created or modified: no adapter, host binding, lifecycle
  object, validator, formatter provider, feature flag or dogfood registry entry.
* No Dafny model or correspondence harness authored, and no Dafny verify/audit
  claimed — there is no subject model, and a green proof over a freshly invented
  model would not correspond to any C1 production relation.
* No native extension-host qualification attempted: the ACT forbids substituting
  a surrogate for the actual production host entrypoint, and no actual adapter
  entrypoint exists to qualify through the extension host.
* No test authored against a rewritten reference implementation.
* No push, release, packaging, VSIX build or install; no live operator-file
  mutation; the installed VSCodium bundle was not read or modified.
