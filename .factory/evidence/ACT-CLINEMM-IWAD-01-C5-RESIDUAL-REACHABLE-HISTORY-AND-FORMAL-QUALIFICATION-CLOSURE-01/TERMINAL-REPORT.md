# Terminal report — ACT-CLINEMM-IWAD-01-C5

**Disposition: D2 — IWAD01_C5_BOUNDED_RESIDUAL_QUALIFICATION_GAP**

W0 and W1 are executed and GREEN. W2 (Dafny F1–F5), W3 (M1–M7 mutants +
compiled-oracle correspondence + canonical CQ route) and W4 (full canonical
source gates) remain unclosed. No production change was made.

## Repository identities

- ENTRY_HEAD `d8658a1aa9d78d3c2823aad3c65483b887e622e5` (== C4 HEAD), TREE
  `fd06964b6bdae3e6e7edcfff476f8e00ce692e9d`, branch `main`, origin
  `git@github.com:s1onique/clinemm.git`.
- Entry working tree clean; protected stash `SEP01-baseline-vscode` preserved.
- All six frozen SHA-256 values re-measured and MATCH (see W0-CUSTODY.md),
  before and after W1 execution.
- PRODUCTION_DELTA = NONE. Only a new qualification-only test file and this
  evidence directory were added; no frozen production byte changed.

## Current focused receipts

- New W1 driver: 19/19 PASS (real kernel rows R1–R8d + 5 SYNTHETIC controls).
- C4 focused baseline rebind on current subject: 31/31 PASS (23 helper + 8 composed).
  Q01/Q02 causal evidence inherited from C4 at the same predecessor subject and
  re-confirmed GREEN here (owner committed before dispatch, 1 host commit,
  0 model selects, 0 ownerless rounds; N1/N2 fail-closed with 0 executor entries).

## W1 status — EXECUTED

Real reachable Elm histories generated through
`TaskWorkLedgerCoordinator.open` → compiled Elm kernel → durable sidecar, with the
actual C4 classifier and selector invoked. See W1-REACHABLE-HISTORY.md and
w1-observed-rows.json. Strongest controls: fresh initialize ACCEPTED; restore at
revision 1 REFUSED; resumed/released zero-charge ownerless states REFUSED.

## Remaining precise gap (NOT executed)

- W2: no Dafny refinement/lemma subject written, no `dafny verify`, no audit;
  F1–F5 unproven/unverified.
- W3: no M1–M7 semantic mutant receipts; no compiled Dafny oracle; no
  independent correspondence comparator; canonical formal/CQ route not executed.
- W4: canonical gates NOT run in this pass — full extension `check-types`
  (protos + tsc + compat + webview), `lint`, full `test:vitest`, Elm/formal/CQ
  routes. (The two host-verified child obligations `repository-hygiene` and
  `extension-typecheck` are governed by the host verifier on the committed copy.)

## Qualification class

SOURCE class only, and only the subset above. No artifact build/package/install,
no extension launch, no live dogfood. Historical incident attribution remains
separately unavailable (UNAVAILABLE_FROM_TRACE) and was not investigated.
