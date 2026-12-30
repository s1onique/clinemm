# ALM-02-C2 — terminal report

ACT: ACT-CLINEMM-ALM-02-C2-LIVE-DOGFOOD-APPROVAL-FRICTION-RECOVERY-AND-EXECUTABLE-QUALIFICATION-01
Date: 2026-12-30
Decision: **D2 — ALM02_C2_BOUNDED_FRICTION_OR_EXECUTABLE_QUALIFICATION_RESIDUAL**

## Identities

| Point | HEAD | Tree |
| --- | --- | --- |
| ENTRY | 62b4a688481bf8e7511224f895b2bf9aa57277fa | 42b255f4cf9b4dbeb7a217dff61e72dda21e8e1c |
| QUALIFYING | 23ae6d70ca081a59035418191cf2b3b71d0616df | c16bf43d709f7e40dde3d171115e05da9304828f |
| FINAL | evidence-only commit on top of QUALIFYING (no source/formal delta) | see `SHA256SUMS` |

QUALIFYING commit: 9 files, 2771 insertions, 3 deletions —
2 production files (W2 repair), 2 witness tests (W1/W3), 5 additive formal/tool files.
No corpus path, no frozen ALM-01/ALM-02/C1 formal byte was touched.

## Production delta (W2)

- `sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts`
  sha256 `1ce650d1a001d850f784732b5672a46438eb3ab84d1c2ddcea32e0436b715ba0`
- `sdk/packages/core/src/runtime/command-policy/path-authority-evidence-builder.ts`
  sha256 `04060195944c1e553514c75df108e7f39bb1185cac2e8580aab91e5251fe903e`

Both committed blobs equal the W2-attested hashes (re-verified after the husky/biome hook).

## Work items

| Item | State | Key evidence |
| --- | --- | --- |
| W1 dogfood discriminator | attested | `apps/vscode/src/sdk/__tests__/alm02c2.w1.dogfood-discriminator.test.ts`, 8/8 passed on committed bytes (`cmd_mya4u6qk2ugssg41`) |
| W2 minimal repair | attested | RED→GREEN on real seam, per-site necessity ablation restored byte-identically |
| W3 paired panel | attested | 13 rows/arm; F01 1→1→0 cards, F07b 1→0; sum A 10→8; `EFFECTIVENESS=MEASURED_STRICT_REDUCTION` (SYNTHETIC_REAL only) |
| W4a formal + mutants | attested | Dafny 4.11.0: contract 37 verified/0 errors, harness 23/0, audit 0 findings, 11/11 intended mutant kills |
| W4b executable correspondence | attested | `w4/correspondence-receipt.json` on committed HEAD: `exact_match`, 13 declared rows (8 E-roster + 5 runtime-only), 32 E comparisons, 143 T validations, 10/10 intended-cause controls, guard-necessity ablation survived and restored |
| c2-gate-repository-hygiene | **blocked** | host `request_verification` → `verdict=unavailable`, receipt `host:c2-gate-repository-hygiene:semantic_claim:2aecb9b85d64c8c2c17dbba7:1` |
| c2-gate-extension-typecheck | **blocked** | host `request_verification` → `verdict=unavailable`, receipt `host:c2-gate-extension-typecheck:semantic_claim:6a274ad3d8d640d16c978c5d:1` |
| W5 final qualification | blocked by the two gates | local evidence written; W5 not attested |

## L01–L07 classification

| Row | Classification | Measured outcome |
| --- | --- | --- |
| L01 | avoidable (repaired) | F01 `cd <ws>; pwd` cards 1→0, `risk_v2_structured_promotion`, starts 1, delivered |
| L02 | admitted, unchanged | F02 `learn_admitted`, 0 cards both arms, starts 1 |
| L03 | protected residual | F03 cards 1, 0 starts, `path-authority-unbound` |
| L04 | protected residual | F04 cards 1, 0 starts, `path-authority-unbound` + composition leaf refusal |
| L05 | hard floor protected | F05 `risk_hard_floor` 1 card, 0 starts |
| L06 | protected residual | F06 cards 1, 0 starts (unbound operand + cwd-composition-ineligible) |
| L07 | mixed | F07b `cd <REPO_ROOT>; ls biome.json` avoidable → 0 cards, `learn_admitted`, delivered; F07.exact protected (biome.json absent); F07g.glob protected (unresolvable glob) |

## Mandatory report axes

- SOURCE_QUALIFICATION: **PARTIAL** — local source qualification closed (RED→GREEN, W3 strict reduction, W4a verify/audit/mutants, W4b exact correspondence on committed bytes); the two canonical host executable gates are unverified.
- EFFECTIVENESS: **MEASURED_STRICT_REDUCTION** (SYNTHETIC_REAL panel only).
- LIVE=NOT_OBSERVED for the repaired subject.
- MODEL_ADOPTION=NOT_OBSERVED.
- OS_STARTS=NOT_OBSERVED (fixture-only panel).
- WAIT_REDUCTION=NOT_MEASURED.
- LIVE_RESTART=NOT_OBSERVED.
- INSTALLED_ARTIFACT=UNBOUND.
- CONTAINMENT=existing policy plus measured receiving obligations only; no kernel claim.
- CORPUS_DELTA=NONE (no corpus path in the qualifying commit).
- EXISTING_FORMAL_MODEL_DELTA=NONE (ALM-01, ALM-02/C1 formal bytes untouched; C2 formal files additive).
- Host gates: 0 verified, 0 attested, 2 blocked.
- Ledger: 5 work items attested, 2 gates blocked, W5 pending.

## Residual and nearest lawful operator action

Both canonical executable host gates require host-granted qualification admission that this
session does not have: `request_verification` returned `verdict=unavailable` for both
semantic gate conditions. The exact operator prerequisite is:

1. Provision `CLINEMM_TWL_LOCAL_QUALIFICATION=repository-hygiene,extension-typecheck` in the
   extension-host environment **before** the task launches.
2. Re-run host verification of both gates on committed qualifying subject
   `23ae6d70ca081a59035418191cf2b3b71d0616df` (local exits are supporting evidence only).
3. Then renew W5 (c2-final-qualification) on that subject.

Separately, and only with its own authorization: build/install the dogfood VSIX from the
qualified HEAD, bind installed artifact identity, select global Learn once before a task,
run the comparable live workload and capture full dump/human-wait coverage.
