# W1 — P0-A external dependency content commitment (bounded repair)

RED (defect against incumbent C1 code): C1 reported COMPLETE_WHOLE_FILE while binding only committed repo files. The campaign's writableElmHomeSource() copied the whole untrusted ELM_HOME cache; external Elm package bytes (elm/core..elm-explorations/test) were never content-pinned, so a changed/substituted package would silently change the artifact while the descriptor looked complete.

GREEN (repair, committed):
- apps/vscode/elm/task-work-ledger/elm-external-packages.commitment.json (schema cq05c2-elm-external-package-content-commitment-v1; 8 packages; sorted-path content digests over elm.json+src/**; declared exclusions).
- tools/formal-verification/status/external-dependency-commitment.ts (strict parser, material digests, set fingerprint, resolver correspondence, content verification detecting MISSING/CONTENT_MISMATCH/UNEXPECTED_VERSION/resolver drift).
- registrations.ts VTK10_CANONICAL_BUILD_INPUTS now includes the commitment path (role external-dependency-commitment) so a change triggers the incumbent freshness authority.
- campaign verifies the committed commitment + elm.json resolver correspondence and materializes exactly the committed package set (fail-closed).
- external-dependency-commitment.test.ts: 5 synthetic discriminators PASS.

Decisive probes: minimal ELM_HOME (8 packages + registry.dat + lock) reproduces canonical artifact 3df8edf8... (230399 B); without registry.dat elm attempts network fetch and produces no artifact. Digests identical across /tmp/elm-home and ~/.elm (ALL_MATCH=true).

NOT closed: read-only freshness binding of the commitment into the descriptor/parser and preflight; P0-B; P0-C.
