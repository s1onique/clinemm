# Terminal report — ACT-CLINEMM-IWAD-01-C7

**Disposition: D2 — IWAD01_C7_BOUNDED_RESIDUAL_QUALIFICATION_GAP**

Bounded qualification-only closure. PRODUCTION_DELTA = NONE.

## Repository identities
- ENTRY_HEAD `e81bac8c7856cef3f245c4667192eabb72758ae0`, ENTRY_TREE `6b2d266fc16bbc3f5e14334d7cd1c0f0065c8d2a`, branch `main`, origin `git@github.com:s1onique/clinemm.git`.
- Entry working tree clean; protected stash `stash@{0}` SEP01-baseline-vscode preserved untouched.
- All eleven frozen predecessor SHA-256 values re-measured byte-identical at ENTRY_HEAD (see W0-custody.md). C6 frozen subject intact; C6 commit object `25aa4e6` preserved (tree `22cfce33`).

## W1 — supplemental roster admission RED → GREEN (EXECUTED)
Predecessor C6 comparator (`iwad01c6.correspondence-comparator.ts`, untouched, sha 7390980f…) reproduced false-GREEN with isolated copies (bun 1.4.4):
- BASELINE (15 measured + 10 supplemental) → GREEN exit 0.
- A paired delete SYN-foreign → exit 0 false-GREEN (suppRowCount 9).
- A2 paired delete SYN-tampered-session → exit 0 false-GREEN (9).
- B both supplemental args omitted → exit 0 false-GREEN (0).
- C only --supplemental → exit 0 false-GREEN; C2 only --supplemental-oracle → exit 0 false-GREEN.
- D jointly empty → exit 0 false-GREEN (0).
- E paired reorder → exit 0 false-GREEN (10).
- F matching extra id SYN-extra-matching → exit 0 false-GREEN (11).
- G paired duplicate → exit 1 RED (duplicate oracle row).

Successor `iwad01c7.correspondence-admission.ts` (independent frozen MEASURED_ROSTER 15 + SUPPLEMENTAL_ROSTER 10; mandatory --supplemental/--supplemental-oracle; typed schema; distinct-id + cross-population dup; strict oracle parser rejecting trailing/malformed; optional provenance sha256; failure classes missing-input/schema/identity/semantic/provenance):
- S-BASELINE GREEN; S-BASELINE-PROVENANCE GREEN.
- S-A / S-A2 paired delete → RED [semantic]; S-B absent args → RED [missing-input]; S-C / S-C2 one missing → RED [missing-input]; S-D empty → RED [semantic]; S-E reorder → RED [semantic]; S-F extra id → RED [semantic]; S-G duplicate → RED [identity, semantic]; S-H wrong provenance → RED [provenance].
- ABLATE-roster ⇒ paired delete falsely GREEN; ABLATE-mandatory ⇒ absent args falsely GREEN (necessity of both fixes).
- allOk = true (14/14).

## W2 — F4 commit identity + formal successor + mutants (EXECUTED)
- C7 formal model `iwad01c7.commit-identity-binding.dfy` (module Iwad01C7CommitBinding, includes C6 module byte-identically). `EnsureInitialC7` reads the ACTUAL outcome owner (`r.outcomeOwner`) and credits only when proposed == selected and `BoundAndMatching(r, expected)`.
- `dafny verify` (4.11.0): exit 0 — **22 verified, 0 errors**. `dafny audit`: **0 findings**. No assume / axiom / verify false. C6 retained verify exit 0.
- C7 mutants M7a (substitute proposed for owner), M7b (credit refusal), M7c (ignore identity bind): **ALL_KILLED 3/3**, positive intact (`iwad01c7.mutant-analysis.ts`). Discriminators: M7a → F4C-OUTCOME-MISMATCH/READBACK/FOREIGN-BIND/STALE; M7b → F4B-REFUSED + mismatches; M7c → F4C-FOREIGN-BIND/STALE-ACTIVATION.
- Compiled F4 oracle (10 rows): F4A-MATCH credits owner:root admits=true; F4B-REFUSED / F4B-DUPLICATE / F4C-FOREIGN-BIND / F4C-STALE-ACTIVATION / F4C-OUTCOME-MISMATCH / F4C-READBACK-MISMATCH / F4C-REVISION-MISMATCH / F4C-WRONG-CANDIDATE all credited=none admits=false; F4D-ALREADY-OWNED credited=owner:root.

## Gates executed
- `verify:repository-hygiene` → **PASS** (28559 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths).
- Extension `check-types` (protos + tsc + compat + webview) → **exit 0**.

## Remaining precise gap (NOT executed) — why D2, not D1
- W3 residual Q03–Q12 runtime controls: not re-executed in this ACT (incumbent C4 31/31 & C5 histories retained; Q03–Q12 closing receipts not captured here).
- W4 canonical formal/CQ registration (`tools/formal-verification/gate/`) — IWAD successor not registered/executed.
- Full canonical source gates (`lint`, full `test:vitest`) not executed.
- F4 real receiving-evidence rows (independent live kernel observation of committed owner) not captured; the F4 oracle rows are model-level (qualified by `BoundAndMatching` trusted premise), not a live production receiving capture.

## Qualification class
SOURCE class only, subset above. No artifact build/package/install, no extension launch, no live dogfood. Historical attribution remains UNAVAILABLE_FROM_TRACE.
