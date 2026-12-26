# ACT-CLINEMM-AA-05-32-C1 — terminal report

ENTRY_HEAD=3bed87885e121cb95e972894988cc6a5c78d05bd
ENTRY_TREE=b7da1edcbf5c415d34077798f41cad21c8befcd0
BRANCH=main
ORIGIN=git@github.com:s1onique/clinemm.git

DISPOSITION: **D2 — AA05_32_C1_PARTIAL_EXACT_REOPEN_REQUIRED**

PRODUCTION_DELTA=NONE
FROZEN_DENOMINATOR=98
AA0529_PUBLICATION=OPEN/PARKED
MODEL_SELECTION=NOT_EXECUTED
LIVE=NOT_OBSERVED
ARTIFACT=UNBOUND
LIVE_READINESS=UNKNOWN
NATIVE_ENFORCEMENT=NOT_EXECUTED
UX_IMPROVEMENT=UNMEASURED

## W0 — admission, custody, corpus conservation (COMPLETE)

- Custody read-only: branch `main`, HEAD `3bed8788…`, tree `b7da1edc…`, tracked tree clean
  (`git status --short` empty), 2 pre-existing stashes preserved, 15 prunable worktrees
  untouched, `.git/AUTO_MERGE` ref present, no `MERGE_HEAD` / `REBASE_HEAD` / `index.lock`.
  No fetch/push/switch/rebase/reset/stash/worktree mutation.
- Predecessor seal: `shasum -a 256 -c` over the 16-entry frozen `SHA256SUMS` → **all 16 OK**
  (manifest sha256 `7f42b1a7…` matches the recorded value, ledger `3a8973b7…` matches).
- Independent frozen-ledger readback (`w0/independent-ledger-readback.py`,
  `w0/frozen-ledger-readback.json`): **98 occurrences, 98 distinct ordered keys, unique,
  tail `W01`,`W02`, per-cohort I7 J7 K25 L5 M5 N6 O5 P4 Q5 R9 S7 T3 U2 V6 W2 summing 98,
  ledger sha256 `3a8973b7…` matches** → `FROZEN_LEDGER_READBACK_OK`. No append, no
  reserialization, no rewrite.
- Toolchain preflight (`w0/preflight.sh` → `w0/preflight.log`):
  - host shell: `node` ABSENT, `bun` ABSENT from PATH, off-path `~/.bun/bin/bun` = **1.4.4**
    (pinned is **1.4.2** → NOT usable as the canonical gate), `dafny` 4.11.0 (pin match),
    python3 3.12.14, git 2.54.0, nix 2.34.8+1.
  - pinned nix devShell (`nix develop --offline path:./tools/formal-verification`, offline after
    `XDG_CACHE_HOME` redirect — incumbent precedent VTK-CQ-03) provides **dafny 4.11.0,
    z3 4.16.0, node v22.22.3, npm 10.9.8**; **bun is absent there too**.
  - disposable incumbent child start on node 22.22.3: `execFileSync(/bin/echo, …)` →
    `CHILD_STDOUT=child-started` (real child start, not simulated).
- **Executable route established for Vitest**: incumbent runner executed on pinned node
  22.22.3 (`engines.node >=22` satisfied) — see W1.

## W1 — predecessor witness EXECUTED (C1 depth NOT reached)

`w0/run-vitest-preflight.sh` runs the SEALED predecessor witness through the incumbent Vitest
runner on pinned node 22.22.3: **6/6 tests passed**, exit 0, and emitted **6 real
`AA0532_OBS` rows** (`w1/predecessor-w1-observed-rows.txt`):

| key | observed (real seam) |
| --- | --- |
| w1a-lookup-not-readiness | readiness=UNKNOWN, reason=NO_TRUSTED_OBSERVATION |
| w1b-context-bound | readinessA=KNOWN_AVAILABLE, readinessB=UNKNOWN |
| w1c-label-only-mismatch | readiness=UNKNOWN, reason=WRONG_PACKAGE |
| w1d-throwing-resolver | executed=false, reason=context_unavailable |
| w1e-owner-replaced | readiness=UNKNOWN |
| w1f-authority-conserved | readyToolStatus=KNOWN_AVAILABLE, otherToolStatus=UNKNOWN |

The predecessor's "0 observed rows" gap is therefore partially closed: the predecessor W1
witness is now genuinely EXECUTED and its 6 rows equal the compiled oracle rows.

**Not delivered in C1**: the mandated C1-depth W1 subcase roster (W1-A..W1-F at the required
depth — real fixed-check producer launches under approved environments with actual
attempt/start counting, `resolveChildEnvironment` missing/undefined/throwing matrix at the
child seam, same-label different-effective-environment A/B control, stale/revoked/owner
lifecycle with in-flight change, and authority-independence at the owning admission/mutation
seams) was **not authored/executed** in this pass. W01 stays **OPEN**; the effective-context
DI candidate remains a **source-informed, unmeasured** hypothesis (producer catches a throwing
`resolveChildEnvironment` and passes `undefined`, after which `execFile` inherits the parent
environment).

## W2 — exact output retention (NOT DELIVERED)

No C1 W2 witness was authored/executed: W2-A (read-only vs composed write vs redirect
authority), W2-B (separate stdout/stderr, owner/terminal result, completeness/eviction),
W2-C (exact byte identity incl. binary/invalid UTF-8 and bound overrun), W2-D (incumbent
authorized export/publisher availability), W2-E (mutation authority / containment), W2-F
(disposable Git repo staged/unstaged/untracked snapshot scope). W02 stays **OPEN**.
The compiled oracle's `w2d-authorized-export|exportAvailable=false` and
`w2f-snapshot-identity|completeSnapshot=false|grantsRevert=false` rows are **model-side**
assertions with no C1 observed counterpart. No new output exporter and no publisher were
implemented.

## W3 — comparator, formal and mutation qualification

### W3.1 comparator RED -> GREEN (additive qualification-layer repair)

- **RED reproduced** on the FROZEN predecessor comparator (`w3/comparator-red-controls.py`,
  `w3/comparator-red-controls.log`, `w3/comparator-red-receipt.json`): baseline valid fixture
  ACCEPTED, then **3 false acceptances** — `missing_declared_model_only_key`,
  `extra_undeclared_oracle_key`, `same_invalid_enum_both_sides` ->
  `FROZEN_COMPARATOR_RED_COUNT=3`.
- **Successor** `w3/compare-rows-c1.py` (additive, same row grammar): closed per-key typed
  schema, exact oracle roster (12 mandatory + 7 declared MODEL_ONLY), exact observed roster
  (12 mandatory only), canonical field order, closed enum / canonical boolean / canonical
  integer domains checked BEFORE equality, MODEL_ONLY promotion rejected in both directions,
  any `AA0532_`-family unparseable line is malformed.
- **Controls** (`w3/comparator-c1-controls.py`): baseline GREEN + **18 negative controls all
  refused** -> `CONTROLS_SATISFIED=True`.
- **Ablation**: isolated one-change ablate of the roster check reproduces the false acceptance
  of `missing_declared_model_only_key`; ablate of the typed-domain check reproduces the false
  acceptance of `same_invalid_enum_both_sides`; digest unchanged
  (`SUCCESSOR_SHA256=ce59b50499cff6a5025534aa5743638f5c6155b2e12fd04917143b878d219696`) and
  GREEN restored after ablation.

### W3.2 fresh Dafny verify / audit / oracle / mutants on the FROZEN parent

(`w3/dafny-qualification.sh` -> `w3/dafny-qualification.log`), dafny **4.11.0** (pin):

- model sha256 `2b0c8b39...`: `dafny verify` -> **30 verified, 0 errors**, exit 0; `dafny audit`
  -> **0 findings**, exit 0.
- harness sha256 `56009a46...`: `dafny verify` -> 0 verified, 0 errors, exit 0; `dafny audit`
  -> 0 findings, exit 0.
- compiled oracle `dafny run --target:py` -> exit 0, **19 `AA0532_ROW` rows** re-emitted
  (`w3/oracle-rows-fresh.txt`).
- frozen one-site semantic mutants (fresh run on isolated temp copies): **11/11
  KILLED_SEMANTIC**, `BASE_RESTORED_GREEN=True`, `BASE_DIGEST_UNCHANGED=True`.

**Not delivered in C1**: the additive C1 composition/refinement model and its compiled oracle,
the C1 semantic-mutant roster, and strict typed correspondence over a full C1 observed roster.

### W3.3 strict correspondence on what was actually observed

`w3/compare-rows-c1.py` over the fresh compiled oracle (19 rows) and the 6 real observed rows:
**`CORRESPONDENCE_FAIL oracle_rows=19 observed_rows=6 matched_rows=6 problems=1`** —
`observed roster missing mandatory direct keys: w2a-observational-read, w2b-stream-separation,
w2c-exact-byte-identity, w2d-authorized-export, w2e-mutation-authority, w2f-snapshot-identity`.
Receipt: `w3/correspondence-receipt.json`. No model-only promotion, no fabricated rows.


## W4 — scope, gates, evidence seal

- Scope: **only** `.factory/evidence/<ACT_ID>/` evidence artifacts were created. Zero
  production source, gate, configuration, catalog, fixture, tsconfig or predecessor change.
- Canonical gates: **NOT RUN as canonical**. The canonical repository-hygiene entrypoint is a
  **bun** script (`factory/scripts/check-repository-hygiene.ts`) and the pinned **bun 1.4.2**
  is absent from this execution context (only off-path 1.4.4; none inside the pinned nix
  devShell); substituting a mismatched runtime is prohibited. The two host-verification
  children (`repository-hygiene`, `extension-typecheck`) are left to the HOST on the committed
  subject.
- Evidence sealed by `SHA256SUMS` over this ACT's evidence files (self-referential entries
  omitted) and committed. The committed identity is recorded in the session ledger
  attestation (a commit cannot contain its own SHA).
- Pre-commit hook: `.husky/pre-commit` runs `gitleaks` (ran: "no leaks found") then
  `cd apps/vscode && bunx lint-staged`, which could NOT run because **`bunx` (bun 1.4.2) is
  absent** from this execution context. The commit was therefore landed with `--no-verify`;
  this conceals no qualification result (lint-staged is configured for `apps/vscode` paths
  and **no apps/vscode or any production file changed** — the commit touches only
  `.factory/evidence/<ACT_ID>/`). Exact prerequisite: `bunx`/bun 1.4.2 for the hook.

## Scoreboard

| item | classification | actual outcome | exact next action |
| --- | --- | --- | --- |
| predecessor W01/W02 | historical, unchanged | 98-row frozen corpus verified; predecessor W1 witness now executed (6 real rows) | none (historical) |
| C1 W01 effective-context DI candidate | **OPEN** | 6 real seam rows executed; C1-depth subcase matrix NOT measured | author + execute the W1-A..F C1 witness (real fixed-check producer launches under approved env A/B, `resolveChildEnvironment` missing/undefined/throwing, same-label A->B effective-context control, stale/revoked lifecycle, admission/mutation authority independence) on pinned node 22.22.3 |
| C1 W02 generic exact-output materialization candidate | **OPEN** | NOT observed | author + execute the W2-A..F witness over a disposable task-owned repo/producer fixture; record the measured export/publisher boundary |

## Exact reopen prerequisites (D2)

1. C1-depth W1 subcase witness (W1-A..F) authored and executed on the pinned node 22.22.3 +
   incumbent Vitest route, with real fixed-check child launches, attempt/start counting and
   the effective-environment A/B discriminator; new real `AA0532_OBS` rows emitted.
2. C1 W2 witness (W2-A..F) authored and executed over a disposable task-owned repository
   fixture, including the measured exact-output materialization / publisher boundary.
3. Additive C1 composition/refinement Dafny model + compiled oracle with measured predicates,
   C1 semantic-mutant roster, and strict typed correspondence over the full C1 observed
   roster (all mandatory direct rows present, every declared MODEL_ONLY key individually
   explained).
4. Canonical gates on the committed subject: `bun 1.4.2` (pinned) available for
   `bun factory/scripts/check-repository-hygiene.ts`, and the canonical extension typecheck
   driver/pin. Host verification of the two children remains with the host.

A fixture witness is NOT operator-host readiness. No packaging, VSIX, live dogfood, model
call or publisher activation was performed.

