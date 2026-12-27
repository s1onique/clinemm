# AA-05-34-C5 — W1 INDEPENDENT 47-KEY D/N/E RUNTIME PANEL CAPTURE

ACT: ACT-CLINEMM-AA-05-34-C5-CAPTURE-FIRST-CORRESPONDENCE-AND-FINAL-QUALIFICATION-01

QUALIFICATION-ONLY. `PRODUCTION_DELTA=NONE`, `CORPUS_DELTA=NONE`,
`EXISTING_FORMAL_MODEL_DELTA=NONE`. Evidence class `SYNTHETIC_REAL` (inert
fixtures under os.tmpdir() driving the REAL production seams). NOT LIVE.

## Admission (W0)

- ENTRY_HEAD `38ec2005b8ca2808d697d7b036899e64b42f37f4`, tree
  `0450dc593ddb83993a9655bc81963ba26960b271`, clean tracked/staged/untracked,
  no stashes, single worktree on `main`.
- Frozen ledger 108 digest `bfe3fb99…` (196249 bytes) and predecessor 103
  digest `ab9b04c2…` both MATCH.
- Bun `1.4.4` (`~/.bun/bin/bun`), Dafny `4.11.0` (`/run/current-system/sw/bin/dafny`).
- All six C4 subject digests match admitted paths; C4 model/harness/comparator/
  campaign diags untouched.

## Capture fixtures (additive; no production edit)

- `apps/vscode/src/sdk/aa0534c5.capture-context.ts` — capture context resolver
  (OFF by default; exclusive `wx` write; validated manifest; robust repo-root
  resolution).
- `apps/vscode/src/sdk/aa0534c5.runtime-panel-capture.test.ts` — drives the REAL
  seams: `TOOLCHAIN_VERIFICATION_CATALOG`, host-minted operator authorization →
  producer → host observation provider → execution-context provider →
  `createVscodeExtraTools` → `AgentRuntime` outgoing `run_commands` tool
  definition, plus the native terminal receiving path (`run_commands.execute`).
  The capture never imports oracle output and never maps an expected reason into
  an observed field.

## Runs

- `manifest.json` / `envelope-aa0534c5-w1-dne-run-2026-12-28t01.json` — INITIAL
  raw capture, **disclosed fixture defect**: the `nix` fixture emitted
  `nix (Nix) 2.36.0` unquoted, so the shell treated `(Nix)` as a subshell and the
  fixed check failed → D05 `launch_allowed=false` was a fixture bug, not a
  production value. Also N08 carried an extra `intake_accepted` field. Retained
  as raw history; SUPERSEDED by t02.
- `manifest-t02.json` / `envelope-aa0534c5-w1-dne-run-2026-12-28t02.json` —
  CANONICAL capture (fixture quoted `echo "nix (Nix) 2.36.0"`; N08 extra field
  removed). Vitest 1/1 PASS, command job `cmd_my6ecuhv6g1e3ndz`.

## Row counts (actual)

`rowCount = 47`. Families: D=7 (D01–D07), N=25 (N01–N16 with enumerated
subkeys), E=15 (E01, E01_BASELINE, E02, E03, E03b, E04a/b, E05a/b/c, E06a/b,
E07, E08, E09). Key set is unique (47 distinct keys).

## Observed runtime discriminators (recorded BEFORE any oracle correction)

Genuine agreement with the C4 oracle predictions: D01–D06 catalogued/argv/shell/
launch_allowed; D07 roster booleans; N01/N02/N04 start refusals; N03; N05a–e;
N09a; N12; N13; N14; N15; N16; N11/N10/N09 readiness status + attempts/starts.

Genuine CORRESPONDENCE GAPS against the C4 model (recorded, not coerced):

| Key(s) | C4 oracle (model) | Observed runtime | Class |
| --- | --- | --- | --- |
| E01, E07, E09 | readiness token, reason=`NONE` | reason=`TRUSTED_OBSERVATION_OBSERVED_AVAILABLE/UNAVAILABLE` | positive/negative provenance |
| E01_BASELINE | `UNKNOWN/EFFECTIVE_CONTEXT_UNESTABLISHED` | `UNKNOWN/WRONG_EFFECTIVE_CONTEXT` | label-only vs unestablished (Q2) |
| E02, N10b | `EFFECTIVE_BINDING_MISMATCH` | `WRONG_EFFECTIVE_CONTEXT` | naming |
| E04a/b, E05a/b, E06b, N10a, N11a/b/c | `OBSERVATION_NOT_PRESENTABLE` | `NO_TRUSTED_OBSERVATION` | provider filters before consumer |
| E05c | `STALE_OBSERVATION` | `NO_TRUSTED_OBSERVATION` | freshness filtered at provider |
| E06a, N08 | `OBSERVATION_NOT_ACCEPTED` | `NO_TRUSTED_OBSERVATION` | acceptance vs absence |
| N09b | `CONTEXT_MISMATCH` | `WRONG_ENVIRONMENT` | label context naming |
| N06 | `VERIFICATION_FAILED/NONE` | `VERIFICATION_FAILED/invocation_failed` | outcome reason |
| N07a | `VERIFICATION_INCONCLUSIVE/ambiguous` | `…/invocation_timed_out` | outcome reason |
| N07b | `OBSERVED_UNAVAILABLE/NONE` | `OBSERVED_UNAVAILABLE/identity_absent` | outcome reason |
| D06, D07 | `catalog_size`/`roster_size` = `2+` (NatToken saturation) | `6` | cardinality saturation (Q5) |
| E08 | `UNKNOWN/EFFECTIVE_CONTEXT_UNESTABLISHED` | diagnostic WITHHELD (typed absence: `readiness=ABSENT`, `reason=ABSENT`) | native path emits no line |

These are formal-model↔production correspondence gaps (W3 scope), NOT
production defects. No production file was modified and no runtime value was
edited to match the oracle.

## Limitations

- Evidence is SYNTHETIC_REAL fixture instrumentation; NOT LIVE, no installed
  artifact, no GUI/dogfood, no live model adoption.
- `D01–D05` `shell=false` and `N04` `nonfixed_argv_allowed`/`shell_allowed` are
  observed boundary facts (the producer launch exposes no caller argv/shell/path
  and executes `shell:false`); recorded false accordingly.
- `attempts` on projection rows is recorded `0` (the early projection is a pure
  read; measured zero producer attempts via fixture-invocation deltas on a
  counting fixture where present).
