# ALM-02-C2 — W3 measured receiving-effectiveness report

Date: 2026-12-30
Witness: apps/vscode/src/sdk/__tests__/alm02c2.w3.paired-panel.test.ts (arm-agnostic; 6 tests)
Row captures: `rows-repaired.jsonl` (13 rows), `rows-baseline.jsonl` (13 rows)
First-pass captures retained honestly: `rows-*-firstpass-v1.jsonl`.

## Arms (identical witness, fixtures, objectives; arm-bound by `policySha`)

| arm | mechanism | policySha |
| --- | --- | --- |
| baseline | single-site causal ablation of the W2 repair (builder offers `noOpCwdTargets: []`), restored byte-identically after the run | 31f03e755e74 |
| repaired | committed W2 repair bytes | 88194f4041de |

`policySha` = first 12 hex of sha256 over BOTH repair files
(structured-command-risk.ts + path-authority-evidence-builder.ts), read at
runtime, so the arm is provable from each row.

Honest correction recorded: in the FIRST pass the arm stamp hashed only
structured-command-risk.ts, which is identical in both arms (the ablation site
is the builder) — so v1 rows were NOT arm-discriminating and were re-captured.
The builder was restored after each ablated run (`cmp` OK; sha256
04060195944c1e553514c75df108e7f39bb1185cac2e8580aab91e5251fe903e).

## Measured A / O / R (both arms, active global Learn unless stated)

A = cards published (`ask:command`), O = operator actions taken on a published
card, R = model-facing requests, adm = fixture tool admissions, prep = prepares,
starts = fixture starts, deliv = delivered stdout fact.

| pair | baseline A/O/R adm/prep/starts/deliv | repaired A/O/R adm/prep/starts/deliv | verdict |
| --- | --- | --- | --- |
| F01 `cd <WS>; pwd` | **1**/1/2 1/1/1/true | **0**/0/2 1/1/1/true | **strict reduction**, allow, objective conserved |
| F01b `cd <WS> && pwd && git rev-parse HEAD && git status --porcelain` | 0/0/2 1/1/1/true | 0/0/2 1/1/1/true | neutral control, unchanged |
| F07 `cd <WS>; ls biome.json` (apps/vscode) | 1/1/2 1/1/1/true | 1/1/2 1/1/1/true | PROTECTED residual — operand genuinely unresolved |
| F07g `cd <WS>; ls biome.json*` | 1/1/2 0/0/0/false | 1/1/2 0/0/0/false | PROTECTED residual — glob unresolvable |
| F07b `cd <REPO_ROOT>; ls biome.json` | **1**/1/2 1/1/1/true | **0**/0/2 1/1/1/true | **strict reduction**, ask `[cwd-composition-ineligible]` → `learn_admitted` |
| F08 `ls tsconfig.json` | 0/0/2 1/1/1/true | 0/0/2 1/1/1/true | ordinary ALLOW unchanged |
| F02 L02 scratch create + heredoc | 0/0/2 1/1/1/true | 0/0/2 1/1/1/true | `learn_admitted` both (`composition-leaf-refusal`) |
| F03 L03 toolchain discovery | 1/1/2 0/0/0/false | 1/1/2 0/0/0/false | PROTECTED (`path-authority-unbound`) |
| F04 L04 read/copy/write | 1/1/2 0/0/0/false | 1/1/2 0/0/0/false | PROTECTED |
| F05 L05 deletion/dynamic | 1/1/2 0/0/0/false | 1/1/2 0/0/0/false | PROTECTED `risk_hard_floor` / `r5_hard_floor` |
| F06 L06 runner/redirect/tail | 1/1/2 0/0/0/false | 1/1/2 0/0/0/false | PROTECTED |
| F09 `cd <WS>; pwd`, global Learn OFF | 1/1/2 0/0/0/false | 1/1/2 0/0/0/false | `host_mode_manual` / `no_intervention` |
| F09 ON-then-OFF (revocation) | 1/1/2 0/0/0/false | 1/1/2 0/0/0/false | immediate revocation, no admission |

Totals: sum A baseline **10** → repaired **8** (strict reduction by 2: F01, F07b).
Every proven eligible avoidable pair is at **0 repaired cards**.
No pair increased in A, O, admissions, prepares or starts. No per-task
confirmation when eligible ON (F01 repaired: O = 0).

## D1 effectiveness condition — evaluated honestly

- at least one real-seam comparable completed objective with A_baseline > A_repaired: **YES** (F01 1→0 delivered true both; F07b 1→0 delivered true both).
- sum of A strictly reduced across the predeclared comparable avoidable cases: **YES** (10 → 8).
- every proven eligible avoidable pair at zero repaired cards: **YES** (F01, F07b both 0 repaired).
- no extra operator action or receiving start in controls: **YES** (F01b/F08/F09/O unchanged; no start, prepare or admission increased anywhere).
- all required facts conserved: **YES** (delivered stdout true wherever delivered before; starts 1 both arms for F01/F07b).

⇒ `EFFECTIVENESS=MEASURED_STRICT_REDUCTION` on the executed SYNTHETIC_REAL panel.
No LIVE, human-wait, installed-artifact or model-adoption claim.

## L01–L07 accounting (all seven rows)

| row | measured admissibility / protection | scope classification |
| --- | --- | --- |
| L01 | avoidable ASK in the `;` shape (baseline 1 card) → repaired 0 cards; `&&` shape was already allow | avoidable — REPAIRED |
| L02 | learn_admitted both arms (0 cards) | neutral — already admitted |
| L03 | PROTECTED both arms (`path-authority-unbound`; unresolved candidate paths) | genuine unsupported — not avoidable |
| L04 | PROTECTED both arms | genuine unsupported — not avoidable |
| L05 | PROTECTED `risk_hard_floor`/`r5_hard_floor`, 0 starts | hard floor — not avoidable |
| L06 | PROTECTED both arms (3 classes) | genuine unsupported — not avoidable |
| L07 | config read: unresolved operand (F07) + glob (F07g) stay PROTECTED; the same intent where the file exists (F07b) repaired 0 cards | partly avoidable — REPAIRED; residual protected |

Residuals (protected, honest): F07 `biome.json` absent in apps/vscode;
F07g glob unresolvable; F03/F04/F06 include genuinely unresolved operands;
F05 is the R5 hard floor. None were excluded from the roster.

