# W0 disposition — FROZEN

## Disposition

**HALT_SCOPE_OR_AUTHORITY_UNAVAILABLE**

Basis (two independent, simultaneously absent mandatory prerequisites):

1. **No admissible provider route.** There is no formatter abstraction, no
   user-selected formatter seam, no host formatting-provider invocation and no
   formatting edit-proposal type anywhere in the tree (0 results for
   `executeFormatDocumentProvider`, `formatDocument`, `executeFormat`;
   `documentFormattingEditProvider` only in a stub shim). The proposal half of
   the contract has no incumbent building block.
2. **No actual revision-conditional commit seam.** The only model-facing editor
   mutation is a disk write (`fs.writeFile`) preceded by a preflight digest
   comparison. There is no `TextDocument` mutation path at all (`WorkspaceEdit`,
   `applyEdit`, `editor.edit`, `document.version` produce no production
   mutation site), so no version-conditional commit boundary exists to compose
   with.

The ACT's own Commit requirement disqualifies the incumbent shape:

> Revalidate actual document identity, exact baseline revision and effective
> mutation authority at the real conditional commit boundary. ... A preflight
> followed by an unguarded asynchronous apply does not satisfy this contract.

and W2 requires:

> If native host APIs cannot enforce the guard through the actual mutation, do
> not claim atomicity or enable auto-apply. Stop at partial recon/proposal
> evidence, with activation HOLD.

## Why the other dispositions are excluded

| Candidate | Excluded because |
| --- | --- |
| REUSE_EXISTING | No native formatting capability exists to qualify. |
| REUSE_WITH_BOUNDED_ADAPTATION | There is no trusted formatting proposal seam to adapt, and no guarded editor mutation seam to adapt to. |
| IMPLEMENT_MINIMAL | The composition's inputs are both missing: neither a trusted native proposal route nor an actual guarded editor seam exists. Implementing either would be building a formatter subsystem and a new editor-mutation authority, both explicitly out of scope. |

## Scope discipline preserved

- No production source was modified. No shell-based formatter was added. No
  direct filesystem write path was invented as a substitute (explicitly
  forbidden: "no alternative direct filesystem/shell write").
- No authority was broadened. No grant was altered. No dependency or tool was
  installed.
- The incumbent revision/write authority (HAA-03 `expected_revision`,
  `evaluateEditMutationScope`) was NOT changed to make this ACT pass.

## Activation

HOLD. No capability was delivered; nothing to activate in the dogfood profile.

## Exact reopen conditions

Reopen this ACT when BOTH become true (each is separately verifiable):

- **R1 — a trusted native formatting proposal seam exists.** Concretely: a
  host-authorized path invokes the configured editor formatting provider for one
  named document and yields a typed, validated edit proposal (the VS Code shape
  is `vscode.executeFormatDocumentProvider` returning `TextEdit[]`). Availability
  must be established through an incumbent observation, not from installed
  extensions or declarative settings.
- **R2 — an actual conditional commit boundary exists for a document.** The
  incumbent editor transaction must be able to commit that proposal against the
  exact document revision without an intervening stale-write window — i.e. a
  `TextDocument`-version-conditional apply, not a preflight followed by an
  unguarded `fs.writeFile`. If the chosen route remains disk-backed, R2 cannot
  be satisfied by a preflight check (the ACT says so explicitly).

Recommended smallest next step (not part of this ACT, no successor created
automatically): qualify whether the primary VS Code host can expose a
`TextDocument.edit`/`WorkspaceEdit` commit path guarded by `TextDocument.version`
as its own bounded ACT. Until then SDT-02 remains HALT with activation HOLD.
