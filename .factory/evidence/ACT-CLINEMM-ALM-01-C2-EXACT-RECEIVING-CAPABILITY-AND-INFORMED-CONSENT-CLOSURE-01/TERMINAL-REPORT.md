# ACT-CLINEMM-ALM-01-C2 — TERMINAL REPORT

Date: 2026-12-29
Source subject (qualifying commit): `635ce25d09ac67b8bc00914e134e36b6f6b585fb`
(tree `512520c10921f60d1e9826019eca6d27863a8e80`)

## Terminal decision: D2 — ALM01_C2_BOUNDED_RECEIVING_CONSENT_OR_QUALIFICATION_RESIDUAL

P0-A and P0-B are closed at their real seams with RED→GREEN witnesses, single-site
ablations, and byte-identical restoration. The formal contract is verified and
audited with all nine predeclared semantic mutants killed. The **formal
correspondence (W3b) is NOT closed**: the E1–E11 *runtime* witness, the C2
comparator + runner and its guard-necessity ablation were not executed, so
`c2-formal-correspondence` is not attested and `root` cannot settle D1.

## Closed in this ACT

| Item | Result |
| --- | --- |
| c2-receiving (W1, P0-A) | ATTESTED — RED 4 failed/1 passed on unchanged C1 bytes; repair (canonical receiving projection + pre-prepare conservation + post-prepare final synchronous guard, `LearnReceivingBinding` slot through shared→agents→coordinator→controller); GREEN 5/5; two independent single-site ablations with byte-identical restore (SdkController-era file sha `92838efd…`); C1 conservation green |
| c2-consent (W2, P0-B) | ATTESTED — RED 2 failed/1 passed; host-issued non-authorizing `LearnEnvelopeProposal` + explicit confirmation (`learnProposalId`) revalidated after awaits then consumed; new `previewSessionLearnEnvelope` RPC; webview preview → disclosure → separate confirm; GREEN host 8/8, webview 5/5; ablation 6 failed/2 passed with byte-identical restore (`848dc97d…`) and post-restore GREEN |
| extension-typecheck | canonical `bun run check-types` exits 0 on the committed subject (4 real type errors found and fixed first) |
| repository-hygiene | canonical gate PASS (30481 tracked paths, 0 ephemeral, 0 non-portable) |
| scoped lint | PASS — biome lint on the 12 changed source files, no fixes |
| commit | delta committed with real hooks (gitleaks clean, biome check --write), clean tree |
| evidence seal | non-self-referential `SHA256SUMS` over this evidence directory |

## Formal (W3a) — complete; W3b — residual

- `tools/formal-verification/verification/alm01c2.receiving-consent.dfy` — thin
  versioned C2 contract (includes frozen C1 `alm01c1.learn-admission.dfy`;
  C1 bytes untouched). `dafny verify`: **35 verified, 0 errors** (dafny 4.11.0);
  `dafny audit`: **0 findings**.
- Nine predeclared semantic mutants M01–M09, each killed at its intended lemma
  (`w3/mutants-receipt.json`): PreviewNoAuthority, MismatchedProposalNeverBinds
  (+ConfirmedEnvelopeConserved), StaleProposalNeverBinds,
  StartRequiresExactReceivingCapability, ReceivingCapabilityNonexpansionRequired,
  UnavailableBackendOrFailedPrepareNeverStarts, RevocationDuringPreparePreventsStart,
  PreparedDriftDuringPreparePreventsStart, InvalidationClearsBinding. All restored
  byte-identically; post-restore verify+audit green.
- `tools/formal-verification/verification/alm01c2.correspondence-harness.dfy`
  compiles and runs (`dafny run --target:py`) emitting all 21 predeclared
  `ALM01C2_ROW` oracle rows (`w3/oracle-rows.txt`).
- **Residual**: the runtime E1–E11 witness emitting `[alm01c2-w3-<tag>]` rows at
  the real consent+receiving seams, the C2 comparator + runner (E equality, V
  relations, T constraints, controls) and the V3 guard-necessity ablation are not
  written/executed; no correspondence receipt exists. Nearest lawful reopening
  step: implement that runtime witness + comparator, run the correspondence on
  the committed subject, then attest `c2-formal-correspondence` and settle `root`.

## Reporting status (required vocabulary)

- Source-qualified candidate only; not installed behaviour.
- C1 paired friction measurement retained on the unchanged C1 subject (P01 1→0 cards);
  not re-measured in C2; explicit consent-setup cost is separate (preview + confirm).
- LIVE=NOT_OBSERVED · MODEL_ADOPTION=NOT_OBSERVED · OS_STARTS=NOT_OBSERVED ·
  WAIT_REDUCTION=NOT_MEASURED · INSTALLED_ARTIFACT=UNBOUND
- CONTAINMENT = existing policy + observed receiver obligation only (no Seatbelt
  weakening, no new grant, no unsandboxed fallback).
- CORPUS_DELTA=NONE. Existing formal-model delta: C1 model bytes unchanged; new C2
  contract + harness added.
- No VSIX built/installed, no push, no successor initiated.
