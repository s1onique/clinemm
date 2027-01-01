# ACT-CLINEMM-ALM-05-C5 — W3a Elm compiled-asset conservation and ALM-03 roster

Date: 2027-01-01
Subject when observed: `71cca2018c8616089a8fc0792f8d93b771c5556a` (W1 delivered)
Classification: REAL_PRODUCTION_SEAM (real compiled Elm kernel, real receiving gate).
No source or generated-asset replacement was performed.

## 1. Compiled Elm authority asset — unchanged identity

| Fact | Observed |
| --- | --- |
| tracked asset | `apps/vscode/elm/learn-decision-authority/vendor/learn-decision-authority.js` |
| actual SHA-256 | `5097059dd7827f1a8353c8fa6fd23865b861d89cf47dd0983267f748e9b412e1` |
| companion `.sha256` | `5097059dd7827f1a8353c8fa6fd23865b861d89cf47dd0983267f748e9b412e1` — **exact match** |
| last commit touching it | `10806811a614f1244dce963829e35f8baa10d483` (ALM-03-C1 W2a) — predates C4 and C5 |

The asset is the SAME tracked compiled artifact C4 identified (`5097059d…`). It was
neither rebuilt nor replaced by this ACT, and no ALM-03 source repair was attempted
(the C4-P1-style hypothesis stays refuted).

## 2. Correct-cwd ALM-03 roster — full incumbent denominator

Run from `apps/vscode` (the cwd the production loader resolves the asset from;
C4 already established that the historical `kernel_unavailable` was a cwd-relative
resolution artifact, not an asset defect):

`../../node_modules/.bin/vitest run --config vitest.config.ts alm03`

Observed (job `cmd_myd629lbzmu3sc0z`): **Test Files 11 passed (11) — Tests 83 passed (83)**

The 11 original ALM-03 files, all present and all passing, none skipped:
`alm03.w2.learn-decision-kernel`, `alm03c1.w2.discriminators`,
`alm03c3.w2b.fact-projection`, `alm03c3.w2b.receiving-gate`,
`alm03c3.w3.publication-fence`, `alm03c3.w3.receiver-controls`,
`alm03c3.w3.telemetry-and-scope`, `alm03c3.w3.telemetry-dump`,
`alm03c3.w3.telemetry-footer`, `alm03c3.w3.transitions`, `alm03c4.w1.transitions`.

Production-seam loader evidence observed in the run's own output:
- `alm03c3.w2b.fact-projection` — "the ORIGINAL compiled Elm asset invocation is GREEN
  after the substitution control (byte-identical restore)" (real kernel invocation);
- `alm03c3.w2b.receiving-gate` — OFF conservation
  `ALM03C3_W5_OFF_CONSERVATION {"selected":false,"consumed":false,"override":"none"}`;
- `alm03c3.w2b.receiving-gate` — P1 exact direct-argv under selected Learn reached the
  fixture receiver with zero cards/pending/asks/prepare/starts;
- `alm03c3.w3.receiver-controls` — the substituted-asset timeout control still refuses
  `kernel_unavailable` with zero prepare and zero start (i.e. the timeout control is a
  control, not a regression); the genuine asset path is the one that passes.

## 3. Affected ALM-04 slice (observational, non-interference)

Run from `apps/vscode`: `vitest run --config vitest.config.ts src/sdk/__tests__/alm04`
Observed (job `cmd_myd637tl1bo542s7`): **Test Files 4 passed (4) — Tests 30 passed (30)**
(`alm04.c1.p0-repair` 8, `alm04.c2.residual-repair` 5,
`alm04.w0.host-learn-section.red` 1, `alm04.w1.learn-corpus-telemetry` 16).

The frozen workload corpus was not read, mutated or re-candidated by this item; its
pin is recorded in `w0/ADMISSION.md` and is re-verified before the final subject.

## 4. Explicitly NOT claimed

- No resolution of the ALM-03-C6 delivered direct-argv or LIVE residual.
- No ALM-03 repair: the asset and its sources are byte-unchanged.
- No LIVE behavior observation; these are host-seam executable witnesses.
