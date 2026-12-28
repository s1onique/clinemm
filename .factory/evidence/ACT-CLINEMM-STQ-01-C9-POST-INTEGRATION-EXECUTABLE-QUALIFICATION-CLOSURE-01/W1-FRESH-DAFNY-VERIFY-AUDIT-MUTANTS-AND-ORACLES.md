# ACT-CLINEMM-STQ-01-C9 — W1 FRESH DAFNY VERIFY / AUDIT / MUTANTS / ORACLE GENERATION

ACT: `ACT-CLINEMM-STQ-01-C9-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-CLOSURE-01`
Track: TWL completion control / STQ-01. Predecessor: STQ-01-C8, D2.
`PRODUCTION_DELTA = NONE`. `FORMAL_MODEL_DELTA = NONE`.
Qualification subject (W0): `QUALIFYING_HEAD = 14fbc4322a978728d0e4cc2e497871bbaf327371`,
tree `9461f7a8f42c6729db7e8765687aa8b1cdb62e24` (clean integrated `main` = `origin/main`).

## 1. Toolchain identity (observed)

| Tool | Observed identity | Source |
| --- | --- | --- |
| Dafny | `dafny --version` → **4.11.0** | fresh command |
| Bun | `~/.bun/bin/bun --version` → **1.4.4** (HOME `/Volumes/UserData/Users/chistyakov`) | fresh command |
| `node`/`npm`/`npx` | not on PATH (`command -v bun` exits 1 in a bare shell; bun reached by absolute path) | fresh command |

All runs below executed on the clean integrated subject above. No model, harness,
comparator, config or production file was modified by this ACT.

## 2. W1.1 — `dafny verify` (fresh, per file)

| Model | Observed result | Exit |
| --- | --- | --- |
| `stq01c1.stale-terminal-qualification.dfy` | `Dafny program verifier finished with 24 verified, 0 errors` | 0 |
| `stq01c3.completion-commit-eligibility.dfy` | `Dafny program verifier finished with 12 verified, 0 errors` | 0 |
| `stq01c5.e31-entitlement-conservation.dfy` | `Dafny program verifier finished with 22 verified, 0 errors` | 0 |
| `stq01c5.c4-epilogue-conservation.dfy` | `Dafny program verifier finished with 20 verified, 0 errors` | 0 |

Counts reproduce the C6/C7/C8 observations exactly (24 / 12 / 22 / 20). Zero proof
errors. No `assume`, axiom or disabled-verification edit was introduced.

## 3. W1.1 — `dafny audit` (fresh, separately per file)

| Model | Observed result |
| --- | --- |
| `stq01c1.stale-terminal-qualification.dfy` | `Dafny auditor completed with 0 findings` |
| `stq01c3.completion-commit-eligibility.dfy` | `Dafny auditor completed with 0 findings` |
| `stq01c5.e31-entitlement-conservation.dfy` | `Dafny auditor completed with 0 findings` |
| `stq01c5.c4-epilogue-conservation.dfy` | `Dafny auditor completed with 0 findings` |

Run one file per invocation (no multi-file invocation, so no Spec member
collisions). Zero unapproved audit findings.

## 4. W1.2 — incumbent semantic mutants (fresh, no rewrites)

| File | Observed result | Exit | Reading |
| --- | --- | --- | --- |
| `stq01c1.semantic-mutants.dfy` | `8 verified, 0 errors` | 0 | M1–M6 split semantic rejection cases proved |
| `stq01c3.semantic-mutants.dfy` | `0 verified, 10 errors` | 4 | N1–N6 expected semantic postcondition failures |

C3 differentiation (honest classification): every one of the 10 errors is a
**postcondition could not be proved** error on a mutant lemma
(`DecideN1` 24, `ReleaseN2` 40, `DecideN3` 52, `ReleaseN3` 63, `DecideN4a` 76,
`DecideN4b` 89/90 → two errors, `DecideN5` 104, `DecideN5b` 118, `StepN6` 143).
No syntax error, no dependency error, no timeout and no resource-limit error was
reported — the mutants are killed by the verifier's semantic counterexample, not
by a malformed program. Exit 4 is the documented expected failure.

C5 inline rejection lemmas: the E3.1 mutant-rejection lemmas and the epilogue
five semantic-rejection lemmas are verified inside the §2 declaration counts
(22 and 20 verified respectively); their proofs were re-executed as part of
those fresh `dafny verify` runs. No new mutation family was created and no
hand-coded proof receipt was produced.

## 5. W1.3 — freshly generated and executed executable oracle rows

Route (incumbent, discovered in tool output): `dafny translate js
--include-runtime --output /tmp/c9-oracles/<id> <harness>.dfy`, then the
incumbent capture helper
`tools/formal-verification/verification/stq01c5.oracle-capture.ts <artifact>.js
<out-file.txt>` executed with `~/.bun/bin/bun` and
`NODE_PATH=<repo>/node_modules/.bun/bignumber.js@9.3.1/node_modules`.

`bignumber.js` resolution was satisfied by pointing `NODE_PATH` at the existing
bun-store path (no install, no manifest change, no dependency added).

No prior `.js`, no handcrafted translation and no manually assembled row was
reused: each artifact was compiled from the harness source in this session and
each row file is the verbatim stdout of that artifact.

### 5.1 Stream inventory

| # | Oracle harness | Row file (this ACT) | Rows | Distinct keys | BEGIN/END | Declared total |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `stq01c1.oracle-harness.dfy` | `rows/stq01c1.oracle-rows.c9.txt` | 54 | 54 | 1 / 1 | `STQ01C1_TOTAL=54` |
| 2 | `stq01c3.oracle-harness.dfy` | `rows/stq01c3.oracle-rows.c9.txt` | 54 | 54 | 1 / 1 | `STQ01C3_TOTAL=54` (`DECISIONS=36`, `RELEASES=18`) |
| 3 | `stq01c5.e31-entitlement-conservation.oracle-harness.dfy` | `rows/stq01c5.e31.oracle-rows.c9.txt` | 512 | 512 | 1 / 1 | `STQ01C5_E31_TOTAL=512` |
| 4 | `stq01c5.e31-entitlement-conservation.c7-realization-harness.dfy` | `rows/stq01c5.e31.c7-realized-rows.c9.txt` | 512 | 512 | 0 / 0 (harness emits none) | `STQ01C7_E31_REALIZED_TOTAL=512` |
| 5 | `stq01c5.e31-entitlement-conservation.c7-composed-harness.dfy` | `rows/stq01c5.e31.c7-composed-rows.c9.txt` | 512 | 512 | 0 / 0 (harness emits none) | `STQ01C7_E31_COMPOSED_TOTAL=512` |
| 6 | `stq01c5.c4-epilogue-conservation.oracle-harness.dfy` | `rows/stq01c5.c4-epilogue-rows.c9.txt` | 12 | 12 | 1 / 1 | `STQ01C5_C4_TOTAL=12` |

### 5.2 Observed partitions (derived from the fresh row bytes)

- C1 (54 rows): `incumbent` **27**, `incumbent_hold` **25**, `defer_to_drain`
  **1**, `terminate` **1** → partition 27/25/1/1, as required.
- C3 (54 abstract rows): decisions `commit_success` 10, `deny_unqualified` 10,
  `hold_deferred` 10, `withhold_resumable` 6; releases `no_marker` 12,
  `commit` 5, `withhold` 1 = **18 release rows**. The 21-row production
  projection domain is the comparator's concern (W2) and is not claimed here.
- E3.1 original (512 rows): `admit` **6**, `deny_stale` **344**,
  `deny_entitlement` **128**, `deny_empty_held` **4**, `deny_guard` **30**
  (sum 512) — the required inventory exactly.
- E3.1 C7 realized (512 rows): key-field partition `capEnt=positive` 256 /
  `capEnt=absent` 256; declared outcome totals ADMIT=6, DENY_STALE=344,
  DENY_ENTITLEMENT=128, DENY_EMPTY_HELD=4, DENY_GUARD=30.
- E3.1 C7 composed (512 rows): key-field partition `nowHeldNonEmpty=true` 256 /
  `nowHeldNonEmpty=false` 256; the same declared totals.
- Epilogue (12 rows): 12 distinct keys, six effect fields per row.

### 5.3 Hashes (SHA-256)

Fresh row files:

| File | SHA-256 |
| --- | --- |
| `rows/stq01c1.oracle-rows.c9.txt` | `76ffe98770b53bd4e0d68b862c6b90cee2b68775698a93fcd88c534d9822ee5f` |
| `rows/stq01c3.oracle-rows.c9.txt` | `8a38fb97b4ff912645be938e58407c85acd4aed8b4bfca2a9ee96c67ab17bd42` |
| `rows/stq01c5.e31.oracle-rows.c9.txt` | `4d1e7c8eaf51bb4c4b9fe54291b7f250b9bf8dcb15fae29094f61e2c9d3eb092` |
| `rows/stq01c5.e31.c7-realized-rows.c9.txt` | `1426f110d3d7db53d4ebf61f2d2ed5e05b29f42529636043b1ea1a23bf68c366` |
| `rows/stq01c5.e31.c7-composed-rows.c9.txt` | `7f73e190883f0e9c7ec4f4fa3a72169ee5fbd491534d7ec1465bd1d8cb20d9c9` |
| `rows/stq01c5.c4-epilogue-rows.c9.txt` | `1fee52bd32412f773b58ee28d9037ddcd6dc1b152919a65ba3f703903c2b7f2e` |

Generated artifacts (scratch, deleted after capture — identity recorded only):

| Artifact | SHA-256 |
| --- | --- |
| `/tmp/c9-oracles/c1.js` | `85021955146cda096c8734634deab8b9853bf902c79ce4869ed30ccb0707e9bd` |
| `/tmp/c9-oracles/c3.js` | `57266cd73a5558fcdbec500abcba70278877a1fd8a795f16520ff15144a53a48` |
| `/tmp/c9-oracles/e31.js` | `94fff3efed84481a53b07aa31703a99ba571a982e06058974f70bb449c5344ba` |
| `/tmp/c9-oracles/c7real.js` | `0d5d2b2e4099d8f55ba3bf22bf95ccadfe35394c46eee7a9a1d58004129c300d` |
| `/tmp/c9-oracles/c7comp.js` | `7aab5e76eb7b39a046f949bbc1a373331bfe02cbabc18843af27de1a82f78d1f` |
| `/tmp/c9-oracles/epi.js` | `2b93aff54c1a3ab8467942755bfe643c87cc16bc773f62bc8f11c1396e006db4` |

Harness sources (the compiled inputs):

| Harness | SHA-256 |
| --- | --- |
| `stq01c1.oracle-harness.dfy` | `d4d51568289d1b7d95118c83c7ebcdff1c5100c9d81b602a03db1529ea2dbf72` |
| `stq01c3.oracle-harness.dfy` | `18155d3ea30615ec3ff52ebad34df14dfa65ec033d44ea92dbe162ea3ffdcaed` |
| `stq01c5.e31-entitlement-conservation.oracle-harness.dfy` | `5d84e680a10988a802b363684cc82184e37d9c61a05ee17ab5840b6c7bb47240` |
| `stq01c5.e31-entitlement-conservation.c7-realization-harness.dfy` | `b7168b80f0ae135453f402f3da70c375b620a44a7c885ade5b2ef7be547d0ebd` |
| `stq01c5.e31-entitlement-conservation.c7-composed-harness.dfy` | `038584efb7a84bd430cdfa137bfb1291dc4a8b7ad6ead89a5047d2f5111fcb51` |
| `stq01c5.c4-epilogue-conservation.oracle-harness.dfy` | `db8d28692816d3f6809af5b076b42bf318f354117c945f94f4b41f750d723757` |

## 6. Evidence classification (honest)

- Proof/audit/mutant results: **actual native toolchain execution** on the clean
  integrated subject (Dafny 4.11.0), captured in this session.
- Oracle rows: **actual compiled-oracle execution** (Dafny→JS, executed by Bun
  1.4.4); the row files are verbatim captured stdout, not assembled by hand.
- No production seam, formal model, comparator or config was changed:
  `PRODUCTION_DELTA = NONE`, `FORMAL_MODEL_DELTA = NONE`.
- Scope: this record covers W1 only. Direct fresh-row comparator binding (C1/C3
  `correspondence-check.ts`), the C7 512-key and C8 12×6/DP/R3 witnesses,
  regressions and gates are recorded under W2/W3.
- Environment note: the shell batch (composed) form is refused by host policy, so
  every command above was issued as a single uncomposed command; `run_commands`
  additionally reported a `CONTAINMENT_UNAVAILABLE` diagnostic beside several
  commands that nevertheless returned their own exit code (0) and the Dafny
  result line quoted above. The quoted result lines, not the diagnostic, are the
  evidence.
