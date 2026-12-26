# ACT-CLINEMM-ESPC-03-C1-C6-EXACT-MODEL-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01

Disposition: **D2 — ESPC03_C1_C6_BOUNDED_PARTIAL_QUALIFICATION_GAP**

## Subject identity

| Item | Value |
| --- | --- |
| repository | s1onique/clinemm (`git@github.com:s1onique/clinemm.git`) |
| branch | `main` |
| ENTRY_HEAD / tree | `23cb7ad613b8a772cd69ecc4f92e5012872ff3bf` / `aa376ded69f3040732563bded427e4e58eb62367` |
| QUALIFYING_HEAD / tree | `a8fa918e844515abd74e2e951e9d79a80efec6f7` / `e9736a1926508a67bdb0a2860b1eb3601c959d77` |
| custody | clean tree before and after; no active git operation; protected stash `SEP01-baseline-vscode` and four foreign prunable worktrees preserved |
| PRODUCTION_DELTA | **NONE** — every changed path is under `tools/formal-verification/verification/` |

Commit chain from ENTRY:
- `549bba05e` — amend the ESPC-03 formal closure (3 `.dfy` models + 2 `.ts` correspondence harnesses; 783 insertions / 73 deletions)
- `3a9a8b89a` — adapt the composed campaign (model counts, parent row population) and the mutant suites
- `a8fa918e8` — campaign expects the two new F01/F02 model-regression mutant ids

## Environment (pinned, admitted before the long work)

Pinned offline shell: `nix develop --offline --no-write-lock-file path:./tools/formal-verification`
with an authorized invocation-local writable cache (`XDG_CACHE_HOME`/`NIX_CACHE_HOME`).

| tool | version | identity |
| --- | --- | --- |
| dafny | 4.11.0 | `/nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny` |
| z3 | 4.16.0 | `/nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3` |
| node | v22.22.3 | `/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node` |
| bun | 1.4.4 | `~/.bun/bin/bun` (registered version; NOT the flake-pinned one — the flake pins only dafny/node/z3) |

The campaign's own `probeToolchain` pin checks passed (no `EFFECTIVE_TOOL_*` failure).

## Load-bearing formal corrections (W1)

Executable REDs first, on the REAL production seam `sdk/packages/shared/src/agents/execution-stagnation.ts`:

- **F01** `decideExecutionStagnationTermination`, policy 5/2/4, productivity `inspected`,
  `unproductiveRounds` 0, `authorizedInterventionReachable` true, charges 0,
  `exhaustedContinuationRounds` 5:
  `actionable=false` → `terminate / execution_stagnation_reconnaissance_continuation_exhausted`;
  `actionable=true` → `continue`; `actionable` omitted → same as `false`.
  The stale model `Terminates` required `streak >= threshold`, i.e. it claimed below-threshold
  termination impossible. **The model was wrong, production is the reference.**
- **F02** `applyExecutionStagnationDecision(inject)` on `exhaustedContinuationRounds=3` →
  `exhaustedContinuationRounds = 0`, `noveltyAdvances` conserved. The stale model `Inject`
  PRESERVED `overBound`.
- **F03** the F02 child model used ALL-INCOMING-UNSEEN novelty; production returns on the FIRST
  identity absent from the union of both retained buffers (a NON-EMPTY DIFFERENCE).

Model amendments (all verified and audited with the pinned 4.11.0 / z3 4.16.0):

| model | verified | errors | audit findings |
| --- | --- | --- | --- |
| `espc02.epistemic-progress-authority.dfy` (parent) | 69 | 0 | 0 |
| `espc02c1.bounded-observation-history.dfy` (F02 child) | 58 | 0 | 0 |
| `espc02c1.terminal-absorption.dfy` (F08 child) | 47 | 0 | 0 |

Command: `dafny verify <model> --verification-time-limit 30` and `dafny audit <model>`.
No `assume` / `axiom` / `extern` / `{:verify false}`; no disabled verification.
The counts are CURRENT observed values, not acceptance targets (43 / 55 / 42 were the superseded).

## Independent executable correspondence (W2)

| harness | result |
| --- | --- |
| `espc02.parent-correspondence.ts` | 16/16 rows MATCH, `ok=true` (Q01–Q13 + QF01/QF02/QF03 discriminators) |
| `espc02c1.f02-correspondence.ts` | H1–H5 all MATCH, `allMatch=true` |
| `espc02c1.t-correspondence.current.ts` | T1–T4 all MATCH (inside F08_CORRESPONDENCE) |

The oracles are independent re-derivations of the model text; the superseded equations are
retained ONLY as `staleAllUnseenNovelty` / `staleOrdinaryOnlyTerminates` negative controls, so
each discriminator row shows BOTH the amended-oracle agreement AND the superseded contradiction.
Stale hard-coded row expectations were corrected with the superseded value documented in place.

## Nine-phase canonical campaign (W3)

```
env -u FORCE_COLOR -u NO_COLOR bun \
  tools/formal-verification/verification/espc02.composed.campaign.ts \
  --ref a8fa918e844515abd74e2e951e9d79a80efec6f7 \
  --out-dir .factory/evidence/ACT-CLINEMM-ESPC-03-C1-C6-EXACT-MODEL-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01/campaign-run-3
```

| # | phase | state |
| --- | --- | --- |
| 1 | PARENT_MODEL | PASS |
| 2 | F02_MODEL | PASS |
| 3 | F08_MODEL | PASS |
| 4 | PARENT_CORRESPONDENCE | PASS |
| 5 | F02_CORRESPONDENCE | PASS |
| 6 | SHARED_WITNESSES | PASS |
| 7 | F08_CORRESPONDENCE | PASS |
| 8 | PARENT_ADVERSE | PASS |
| 9 | CHILD_ADVERSE | PASS |

`final=PASS`, `verdict=COMPOSED_PASS`, `reasons=0`, exit 0.
Adverse phases execute 8 parent mutants (M1–M6 + MF01 independent-cause-removed + MF02
inject-preserves-overbound) and the F02/F08 child mutants; each is rejected by its NAMED lemma
with the deterministic Dafny verification-error exit and a semantic (not parse/type) failure.

## Host gates (W4, partial)

| gate | command | result |
| --- | --- | --- |
| repository-hygiene | `bun factory/scripts/check-repository-hygiene.ts` | PASS — 28183 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths |
| extension-typecheck | `cd apps/vscode && bun run check-types` | exit 0 (protos, tsc, compat, webview) |

## NOT ESTABLISHED — exact remaining obligations (this is why the disposition is D2)

1. **R23 host probe** (the only conditional production exception): NOT EXECUTED. No probe at
   `apps/vscode/src/sdk/vscode-run-commands-tool.ts` producer → trusted observation receiver was
   run, so R23 is neither NOT_REPRODUCED nor repaired. Producer-to-consumer non-removal of the
   production exception is UNPROVEN.
2. **Remaining R/G witnesses** — R21a/b, R22a/b, R24/Q07, R04 and G01–G08 were NOT individually
   re-executed with expected/observed rows and an explicit P01–P07 / M1–M7 crosswalk. The
   SHARED_WITNESSES and F08_CORRESPONDENCE phases PASS, but that is aggregate phase evidence, not
   the required per-witness crosswalk.
3. **M1–M7 mapping** — the mutant suite is M1–M6 + MF01/MF02 (parent) and three child mutants; the
   ACT's seven P-clause mutation categories were not demonstrated as a complete M1–M7 table.
4. **Canonical CQ acceptance** — no CURRENT canonical receipt was renewed for
   `espc02.epistemic-progress-authority` through the incumbent selective-acceptance route. The
   composed campaign receipt is a qualification artifact, not an accepted canonical CQ receipt.
   Before/after CURRENT status was not obtained.
5. **Evidence seal** — this directory is sealed by `SHA256SUMS` (below), but the evidence was only
   now committed; the exact-input closure proof between QUALIFYING and FINAL and the final
   CURRENT recheck were not performed after publication.
6. **Ledger root** — left BLOCKED/unattested by design: the ACT forbids root attestation until
   every mandatory condition is established, and it is not.

## Preserved invariants

```
LIVE_CAUSAL_ATTRIBUTION=CAPTURE_INSUFFICIENT
VSIX_BUILD=NOT_EXECUTED
INSTALL=NOT_EXECUTED
LIVE_DOGFOOD=OPERATOR_PENDING
```

No VSIX build, no installation, no GUI dogfood, no push.
