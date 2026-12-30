# ALM-02-C2 — W2 minimal causal repair (measurement record)

Date: 2026-12-30
Entry HEAD (W0): 62b4a688481bf8e7511224f895b2bf9aa57277fa
Touched production files (2), nothing else:

| file | patched sha256 |
| --- | --- |
| sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts | 1ce650d1a001d850f784732b5672a46438eb3ab84d1c2ddcea32e0436b715ba0 |
| sdk/packages/core/src/runtime/command-policy/path-authority-evidence-builder.ts | 04060195944c1e553514c75df108e7f39bb1185cac2e8580aab91e5251fe903e |

`git diff --stat`: 2 files changed, 93 insertions(+), 3 deletions(-).

## Causal boundary (measured in W1, not inferred)

`commandArgvTokens()`/`extractPathOperands()` in `path-authority.ts` render the
normalized command and split on whitespace, so a `;`-separated form glues the
separator onto its operand (`"/…/apps/vscode;"`, `resolvedRealPath` NULL,
`contained:false`), while the semantically identical `&&` form yields the clean
operand (`"/…/apps/vscode"`, contained TRUE). `pathBearingOperandsBound`
(`command-risk.ts`) looks the operand up verbatim in the evidence map, so the
glued key is `undefined` → mode-ALL opaque gate emits
`refusalClasses:["path-authority-unbound"]` → outside
`LEARN_AVOIDABLE_REFUSAL_CLASSES` → `selectLearnAdmission` PROTECTED → real card.

The incumbent supplemental evidence producer
(`buildStructuredLiteralOperandEvidence` → `collectStructuredLiteralOperandInventory`)
already supplies the CLEAN structured operand — it was refusing the whole
inventory whenever `countCwdTransitions(program) > 0`.

## Repair (two causal sites, nothing broadened)

Site A — `structured-command-risk.ts`: `collectStructuredLiteralOperandInventory`
accepts an optional host-supplied `noOpCwdTargets`; when a cwd transition is
present the inventory is admitted ONLY when every parser-proven absolute static
`cd` target is in that host-proven no-op set. Added pure AST helper
`collectParserProvenCwdTransitionTargets` (no resolution, grants nothing).
No-op ⇒ effective cwd is unchanged, so the incumbent same-cwd precondition
holds verbatim for every later operand.

Site B — `path-authority-evidence-builder.ts`: the HOST resolves each target via
the incumbent `safeRealpathSync(target, evidence.cwd, {expectDirectory:true})`
and offers ONLY targets whose canonical resolution EQUALS `evidence.cwd`.
Anything else keeps the pre-repair same-cwd-only refusal byte-identical.

Not done (forbidden): no broadening of `LEARN_AVOIDABLE_REFUSAL_CLASSES`, no
classifier/authority change, no tokenization rewrite, no new grant, no
hard-floor change, no `path-authority.ts` edit (rejected alternative A).

## RED → GREEN on the real seam (W1 witness, 8 tests, unchanged harness)

Command (bun 1.4.4 absolute path; vitest from repo root node_modules):

```
cd apps/vscode && /Volumes/UserData/Users/chistyakov/.bun/bin/bun \
  node_modules/vitest/vitest.mjs run --config vitest.config.ts \
  src/sdk/__tests__/alm02c2.w1.dogfood-discriminator.test.ts
```

| row | baseline (W1) | repaired |
| --- | --- | --- |
| CAUSE.cd-semicolon-pwd-only (`cd <ws>; pwd`) | ask / `path-authority-unbound` / protected / cards 1 | **allow** `risk_v2_structured_promotion` / cards **0** / starts 1 / delivered |
| CAUSE.cd-semicolon-ls (`cd <ws>; ls tsconfig.json`) | ask / `[path-authority-unbound, cwd-composition-ineligible]` / protected / cards 1 | ask / `[cwd-composition-ineligible]` → `learn_admitted` / cards **0** / starts 1 |
| CAUSE.cd-andand-ls (`&&` form) | allow / cards 0 | allow / cards 0 (unchanged) |
| CAUSE.cd-relative-semicolon-pwd (`cd ..; pwd`) | ask / `[composition-leaf-refusal]` / learn_admitted / cards 0 | unchanged |
| L03.global-learn | ask / `[path-authority-unbound]` / protected / cards 1 | unchanged |
| L04.global-learn | ask / `[path-authority-unbound, composition-leaf-refusal]` / protected / cards 1 | unchanged |
| L05.global-learn | ask `risk_hard_floor` / `r5_hard_floor` / protected / cards 1 | unchanged |
| L06.global-learn | protected (3 classes) / cards 1 | unchanged |
| L07.repo-root.global-learn | protected / cards 1 | unchanged |
| PROTECTED.global-learn (`cat /etc/hosts`) | ask / `host_workspace_realpath_authority` / `no_intervention` / cards 1 / starts 0 | unchanged |

## Necessity ablation — one per causal site (both restored byte-identically)

Site A (withdraw the host's no-op cwd proof: builder passes `noOpCwdTargets: []`,
inventory allowance kept):

| row | ablated result |
| --- | --- |
| CAUSE.cd-semicolon-ls | cards 1 / `[path-authority-unbound, cwd-composition-ineligible]` / protected |
| CAUSE.cd-semicolon-pwd-only | cards 1 / `[path-authority-unbound]` / protected |

Site B (withdraw the inventory allowance: guard reverts to unconditional
`return incomplete` when a cwd transition exists; host proof kept):

| row | ablated result |
| --- | --- |
| CAUSE.cd-semicolon-ls | cards 1 / `[path-authority-unbound, cwd-composition-ineligible]` / protected |
| CAUSE.cd-semicolon-pwd-only | cards 1 / `[path-authority-unbound]` / protected |

Both ablations reintroduce the intended failure (cards 1, `path-authority-unbound`)
⇒ each site is independently necessary. Both restored via `cmp` against the saved
patched copies; sha256 re-verified identical to the patched hashes above, and the
witness re-run GREEN on the restored bytes (`Tests 8 passed (8)`).

## Incumbent regression on the touched seam (pristine vs repaired)

Same 4 incumbent suites run on pristine HEAD bytes and on repaired bytes:

- `structured-command-risk.test.ts` (45 tests) — pass on both
- `command-risk-corpus.path-authority.test.ts` (37 tests) — pass on both
  (frozen AA corpus rows untouched)
- `path-authority-evidence-builder.test.ts` (21) — 3 failed on BOTH
- `structured-command-risk.cd-cwd-authority.test.ts` (23) — 6 failed on BOTH

Totals identical: `Tests 9 failed | 117 passed (126)` on pristine and repaired
bytes ⇒ those 9 are PRE-EXISTING baseline failures, zero ACT-owned regressions.
(Recorded honestly: the C1-frozen `cd <inside> && …` expectations and 3
`buildPathAuthorityEvidence` cases fail on the admitted HEAD independent of C2.)

## Scope/authority check

No new authority, no containment change, no broadened refusal-class list, no
classifier or hard-floor change, no new public field. The change only lets the
incumbent supplemental literal-operand evidence be produced when a `cd` is
provably a no-op against the already-taken evidence cwd snapshot.
Residual: `cd <other-dir>; …`, `cd ..; …`, missing/unresolved operands, globs and
the R5 hard floor all remain protected exactly as measured.

