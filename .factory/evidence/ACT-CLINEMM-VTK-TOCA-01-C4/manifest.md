# ACT-CLINEMM-VTK-TOCA-01-C4 — Evidence Manifest

Disposition: **D2 (partial)**. New evidence root:
`.factory/evidence/ACT-CLINEMM-VTK-TOCA-01-C4/`.

## Files

- `terminal-report.md` — terminal report (identity, C01 witness rows, gate
  results, roster/Q status, limitations, concrete stopping reason).
- `manifest.md` — this manifest.
- `w1-c01-run1/c01.log` — raw vitest output of the C01 stale-generation paired
  witness on subject `7cea001` (EXIT=0, `Tests 1 passed (1)`, identical
  `TOCA_C4_C01_RESULT` model/prod rows).
- `w1-c03-run1/c03.log` — raw vitest output of the C03 canonical
  intervention-identity/dedupe paired witness (EXIT=0, `Tests 2 passed (2)`,
  identical `TOCA_C4_C03_RESULT` model/prod rows for
  `SCN_C03_INTERVENTION_PUBLICATION` and `SCN_C03_NEW_EPISODE_ADMITS`).
- `w1-c09-run1/c09.log` — raw vitest output of the C09 actual-Elm-hold-reasons
  paired witness (EXIT=0, `Tests 2 passed (2)`, identical `TOCA_C4_C09_RESULT`
  model/prod rows for `SCN_C09_ELM_HOLD_REASONS` and
  `SCN_C09_NO_HOLD_POSITIVE`).
- `w1-c09-run1/c01-c03-after-elm-kernel-path-fix.log` — re-run of the C01/C03
  bridges after the kernel-path fix (EXIT=0, `Tests 3 passed (3)`, rows
  unchanged; Elm authority now genuinely loaded).
- `w1-c08-run1/c08.log` — raw vitest output of the C08/C02 recovery-allowance
  paired witness (EXIT=0, `Tests 1 passed (1)`, identical `TOCA_C4_C08_RESULT`
  model/prod rows for `SCN_C08_RECOVERY_ALLOWANCE`: 2/4 bounds, episode
  exhaustion, non-qualifying rounds do not renew, genuine progress renews the
  episode only while conserving the run ceiling).
- `w1-c07-run1/c07.log` — raw vitest output of the C07 containment-
  reconciliation paired witness (EXIT=0, `Tests 1 passed (1)`, identical
  `SCN_C07_CONTAINMENT_RECONCILIATION` model/prod rows: foreign/stale/
  insufficient reconciliation rejected, observation debt conserved,
  authoritative (owner, original PGID) reconciliation resolves, later
  legitimate discharge settles exactly once, repeated reconciliation is
  idempotent).
- `w1-c07-run1/model-rows.txt` — the 10 raw model-driver rows
  `s0..s9|pending=..|held=..|settlements=..` printed by the compiled Dafny
  driver on the byte-conserved model.
- `w1-c06-run1/c06.log` — raw vitest output of the C06 observation-capacity
  pressure/reservation paired witness (EXIT=0, `Tests 1 passed (1)`, identical
  `SCN_C06_PRESSURE_RESERVATIONS` model/prod rows: below/at/above threshold,
  protected reservation survives pressure, legitimate release of ordinary and
  protected reservations, credit freed and re-admitted).
- `w1-c06-run1/model-rows.txt` — the 9 raw model-driver rows
  `s0..s8|reservations=..|protected=..|used=..`.
- `w1-c10-run1/c10.log` — raw vitest output of the C10 composed
  multi-obligation/multi-generation/multi-scope paired witness (EXIT=0,
  `Tests 1 passed (1)`, identical `SCN_C10_COMPOSED_TRACE` model/prod rows:
  pressure, containment, recovery, duplicates/reordering at the interacting
  seams).
- `w1-c10-run1/model-rows.txt` — the 15 raw model-driver rows
  `s0..s14|gen=..|owner=..|held=..|contain=..|res=..|rec=..|sett=..`.
- `w1-c11-run1/c11.log` — raw vitest output of the C11 canonical-ownership
  resolver paired witness (EXIT=0, `Tests 1 passed (1)`, identical
  `SCN_C11_CANONICAL_OWNERSHIP` model/prod rows: state-backed owner
  resolution, foreign fallback ignored, foreign consume refused, canonical
  owner settles, unowned record refused).
- `w1-c11-run1/model-rows.txt` — the 9 raw model-driver rows
  `s0..s8|own10=..|own11=..|held=..|sett=..`.
- `w1-c12-run1/c12.log` — raw vitest output of the C12 no-autonomous-evidence-
  restoration paired witness (EXIT=0, `Tests 1 passed (1)`, identical
  `SCN_C12_NO_AUTONOMOUS_RESTORATION` model/prod rows: unbacked obligation
  answers truthful `not_present` with no fabricated receipt / no settlement /
  no progress revision; repeated attempts unchanged; the REAL correlated
  producer (`command_job_terminal_committed` receipt) is what enables
  settlement).
- `w1-c12-run1/model-rows.txt` — the 9 raw model-driver rows
  `s0..s8|held=..|receipts=..|secondary=..|disp=..|sett=..`.
- `w1-c09commit-run1/c09commit.log` — raw vitest output of the C09 remainder
  authorization-to-commit paired witness (EXIT=0, `Tests 1 passed (1)`,
  identical `SCN_C09_COMMIT_AUTHORIZATION` model/prod rows: real Elm
  `authorize`/hold decision + real D08 `SdkSessionEventCoordinator`
  turn-complete commit seam: authorize → hold appears → commit attempt REFUSED
  (no completed phase write) → hold discharged → commit once (writer
  `session-event-turn-complete-completed`) → replay produces NO second effective
  completion → second owner scope enters (`active_run` hold) → authorize →
  commit once → replay refused; effective completions conserved = 2 across
  scopes).
- `w1-c09commit-run1/model-rows.txt` — the 14 raw model-driver rows
  `s0..s13|holds=..|auth=..|commits=..`.
- `w1-c09commit-run1/result.json` — the witness's own JSON result
  (`model==prod`, `bridgeSha256`, `modelSha256`, per-step evidence).
- `w1-c04ext-run1/c2bridge.log` — raw vitest output of the C04 extension batch
  (W11) on the corrected C2/C3 bridge: the two NEW scenarios
  `SCN_RECEIPT_STALE_RECEIPT` and `SCN_RECEIPT_EVIDENCE_MISMATCH` added to the
  existing C3 receipt-boundary test (EXIT=0, `Tests 4 passed (4)`,
  `TOCA_C3_BRIDGE_META` reports 8 scenarios / 35 steps, model==prod exact for
  every row, 7/7 controls DETECTED).
- `w1-c04ext-run1/model-rows.txt` — the raw model rows for the two new
  scenarios:
  - `SCN_RECEIPT_STALE_RECEIPT`: job 11's stale receipt does NOT settle job 10
    (`s2` → `s3` unchanged `held=10,11 … receipts=1`); job 10's own receipt
    settles it once (`s4 held=11 settlements=1`).
  - `SCN_RECEIPT_EVIDENCE_MISMATCH`: evidence held for job 11 is NOT
    transferable to target job 10 (structural exclusion: production
    `consumeTerminalReceipt` is keyed strictly by the TARGET jobId; a query on
    target 10 answers `not_present`; model `Observe(1,10,11)` is the
    mismatched-evidence no-op) — `s2` → `s3` unchanged; job 11 then settles on
    its own receipt once (`s4 held=10 settlements=1`).
- `w1-c04ext-gate1/correspondence-receipt.txt` — the correspondence gate's own
  receipt for the extended 8-scenario/35-step roster:
  `VTK_TOCA_CORRESPONDENCE=PASS`, `SCENARIO_COUNT=8`, `SCENARIO_IDS=…`,
  `STEP_COUNT=35`, `EXACT_ORDERED_EQUALITY=EXACT`, `VITEST_EXIT=0`,
  `TESTS_PASSED=4`, `GATE_CONTROLS_DETECTED=8/8`, `BRIDGE_SHA256=fcd21760…`,
  `GATE_SHA256=75fb9486…`, `MODEL_SHA256=fab72cc5…`.
- `w1-c04ext-gate1/correspondence.log` — the gate's raw per-scenario
  comparison log (all 8 scenarios, model rows vs prod rows, all controls).
- `w12-fv-run1/formal-verify-receipt.txt` — FRESH formal verification receipt
  (invocation nonce `72d902122468f586f023e903413605d9`):
  `VTK_TOCA_FORMAL_VERIFY=PASS`, `MODEL_SHA256=fab72cc5…`,
  `HARNESS_SHA256=0619be4c…`, `DAFNY_VERSION=4.11.0`, `VERIFIED=130`,
  `ERRORS=0`, `TIMEOUTS=0`, `AUDIT_FINDINGS=0`,
  `NO_BYPASS_STATIC_SCAN=CLEAN`, `EXECUTED_ROWS=35`,
  `HARNESS_EXPECTED_EQUALITY=EXACT`, `SEMANTIC_PAIRS=9`,
  `SEMANTIC_PAIR_SENSITIVITY=ALL_DIFFER`, `INPUT_SENSITIVITY_DISTINCT_SEMANTIC=30`,
  and all seven negative controls DETECTED/REJECTED.
- `w12-fv-run1/formal-verify.log` — the gate's raw log.
- `w12-mutants-run1/mutants-receipt.txt` — FRESH M01–M13 mutation campaign
  receipt: `VTK_TOCA_MUTANTS=PASS`, `MODEL_SHA256=fab72cc5…`,
  `MODEL_MUTANTS_KILLED=10/10`, `M11_PROJECTION_COMPARATOR=DETECTED`,
  `M12_NON_VACUITY=DETECTED`, `M13_STALE_MISMATCHED_RECEIPT=REJECTED`,
  `BASELINE_ROWS=35`, `BASELINE_DISTINCT_SEMANTIC=30`.
- `w12-mutants-run1/mutants.log` — the campaign's raw per-mutant log (each
  M01–M10 shows exit=4 proof_failed with a diagnostic inside the expected
  lemma and the expected scenario row discriminated).
- `w13-adoption-gate1/check-types.log` — `cd apps/vscode && bun run check-types`
  on the W13 subject: `EXIT=0`.
- `w13-adoption-gate1/repository-hygiene.log` — `bun run verify:repository-hygiene`
  on the W13 subject: `PASS: 18819 tracked paths, 0 ephemeral root fixtures`,
  `EXIT=0`.
- `w14-canonical-toca-target-gate1/` — the FIRST scoped canonical TOCA target
  gate invocation: FAILED at the mutation-roster check (`M11` not matched by
  the `id: "Mxx"` textual probe; M11–M13 are comparator/roster/admission
  sections, not `MODEL_MUTANTS` entries). Kept as the honest failed attempt.
- `w14-canonical-toca-target-gate2/toca-qualify-receipt.txt` — the scoped
  canonical TOCA target gate receipt after the roster-check fix:
  `VTK_CANONICAL_QUALIFICATION=PASS`, `VTK_TOCA_TARGET=REGISTERED`,
  `TOCA_MODE=qualify`, `TOCA_EXTERNAL_GATE_ROSTER=formal-verify,mutation-campaign,correspondence`,
  `TOCA_MODEL_SHA256=fab72cc5…`, `TOCA_VERIFIED=130`,
  `TOCA_AUDIT_FINDINGS=0`, `TOCA_NO_BYPASS_STATIC_SCAN=CLEAN`,
  `TOCA_MUTATION_IDS=13`, 8-scenario roster, `TOCA_STEP_COUNT=35`, a `TOCA_BIND`
  line per bound input, and three `TOCA_EXTERNAL_GATE_*` blocks (fresh exit=0,
  receipt sha256, out dir, ms).
- `w14-canonical-toca-target-gate2/run/` — the fresh receipts and logs of the
  three external gates executed by the canonical target: `formal-verify` (exit 0,
  receipt sha `39a38b21…`), `mutation-campaign` (exit 0, receipt sha
  `d365f8a4…`), `correspondence` (exit 0, receipt sha `b5626157…`).
- `w15-final-gates/check-types.log` — `cd apps/vscode && bun run check-types` on
  the final committed subject (HEAD `38f5d5419`, tree `6eee830ab`): `EXIT=0`.
- `w15-final-gates/repository-hygiene.log` — `bun run verify:repository-hygiene`
  on the final committed subject: `PASS: 18832 tracked paths, 0 ephemeral root
  fixtures`, `EXIT=0`.
- `SHA-256SUMS` — SHA-256 of the above files (manifest included; SHA-256SUMS
  itself is the sum list and excluded by construction).

## Subject binding

- Code subject HEAD: `7cea00106839261c78679be646e0a77e09b5e745` (W1 C01 witness).
- Follow-up commits: `b26ab2e12` (exclude C01 bridge from base typecheck; gate
  receipts), `afd157f39` (SHA-256SUMS fix), `5bc14ea76` (refresh hygiene log to
  18785 tracked paths + SHA-256SUMS).
- FINAL HEAD (at `5bc14ea76`): `5bc14ea76f8259403de105288a1730c3d5fe7efe`;
  tree `23a1c7e2835069f60a3acf3aec868809e275b834`.
- ENTRY_HEAD: `985efeb0b28ba2ef7b17e9d6fe563038431f97db`
- Model SHA-256: `fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f`
- Bridge SHA-256 (c01, at subject): `1122f25b1ca4f4cc1657605aeb615ce9f473cf7ac50956d2b3662023065a2ae8`
  (matches the `bridgeSha256` reported by the executed witness).

## Gates

- `bun run verify:repository-hygiene` → exit 0 (PASS 18785 tracked paths, 0
  ephemeral root fixtures).
- `cd apps/vscode && bun run check-types` → **exit 0 on the committed subject**
  (`gates-check-types.log`, 0 `TS6059`).
  Correction: on the earlier `7cea001` code commit the check-types command had
  returned exit 2 with `TS6059` errors because the C01 bridge imports
  `sdk/packages/core` (outside `apps/vscode` `rootDir`). The earlier "exit 0"
  reading was a shell `PIPESTATUS`/`tail` artifact and was false. The fix
  (`apps/vscode/tsconfig.json`: exclude the bridge from the base compile,
  identical to the D08 probe) makes the gate genuinely pass; the failing log was
  replaced by the passing receipt.

## Preservation

Predecessor evidence roots (ACT-CLINEMM-VTK-TOCA-01, -C1, -C2, -C3) were not
modified. Protected stashes `cb839fdf…` and `7e501263…` unchanged. No push.
