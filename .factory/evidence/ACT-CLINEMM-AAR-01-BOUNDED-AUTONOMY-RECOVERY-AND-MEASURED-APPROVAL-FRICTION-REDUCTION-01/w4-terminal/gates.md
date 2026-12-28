# AAR-01 W4 — gate receipts (committed subject)

Qualifying (evidence-only) subject: `5fe283cda` (main).
No production source byte was modified; there is no production delta to gate.

| Gate | Command actually run | Observed result |
| --- | --- | --- |
| repository-hygiene | `~/.bun/bin/bun run verify:repository-hygiene` | PASS — `repository-root hygiene gate PASS: 29495 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths (committed tree blobs=29494, tree entries=33996)` |
| extension-typecheck | `~/.bun/bin/bunx tsc --noEmit -p apps/vscode/tsconfig.json` | exit 0, no diagnostics emitted |

Notes (honest reporting):

- The first attempt at the extension typecheck used the composed form
  `cd apps/vscode && ~/.bun/bin/bunx tsc --noEmit -p tsconfig.json`; the LIVE
  host policy refused it with the AA-05-15 composition-reformulation prose
  ("a composed form cannot establish the workspace resource authority for its
  members. Nothing was executed."). That refusal is the live manifestation of
  the AA-02-C2 mode-ALL opaque gate recorded in `../admission.md`; it is NOT a
  gate failure. The gate was re-issued as a single non-composed command above.
- Wrapper vs constituent exit: both commands were issued directly through the
  selected `~/.bun/bin/bun` route; no wrapper/containment success is claimed.

Focused incumbent regression roster: **not re-run**, because no production or
test byte was changed by this ACT (evidence-only delta). No skip/failure is
claimed or hidden — the roster is simply out of scope for a zero-delta change.

Frozen corpus / predecessor formal/evidence: unchanged (`CORPUS_DELTA=NONE`).

Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL for the probes;
LIVE=NOT_OBSERVED; installed artifact UNBOUND; WAIT_REDUCTION=NOT_MEASURED.
