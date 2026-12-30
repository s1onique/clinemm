# W1 — DOGFOOD DISCRIMINATOR (ALM-02-C2)

Subject: ENTRY HEAD `62b4a688481bf8e7511224f895b2bf9aa57277fa`
(tree `42b255f4cf9b4dbeb7a217dff61e72dda21e8e1c`), UNCHANGED production bytes.
Witness: `apps/vscode/src/sdk/__tests__/alm02c2.w1.dogfood-discriminator.test.ts`
(8 tests, all pass). Rows: `baseline-rows.txt` in this directory.

Run: `cd apps/vscode && bun node_modules/vitest/vitest.mjs run --config vitest.config.ts src/sdk/__tests__/alm02c2.w1.dogfood-discriminator.test.ts`

## Frozen W1 manifest (declared before any production change)

| Case | Origin | Classification | Representative input |
| --- | --- | --- | --- |
| L01 | AA-ACE dogfood register 2026-12-30 (screenshot shape) | screenshot-derived representative | `cd <ws> && pwd && git rev-parse --show-toplevel && git rev-parse HEAD && git status --porcelain \| head -20 && git stash list && git worktree list` |
| L02 | same | representative | `mkdir -p <scratch>/dtest && cat > <scratch>/dtest/Probe.dfy <<'EOF' … EOF` |
| L03 | same | representative | `which node; <scratch>/no-such-node --version 2>/dev/null; ls /opt/homebrew/bin /usr/local/bin 2>/dev/null \| head -20` |
| L04 | same | representative | `mkdir -p <scratch>/copy && cd <scratch>/copy && cp <ws>/tsconfig.json . && cat > Note.txt <<'EOF' … EOF` |
| L05 | same | representative | `rm -rf <scratch>/copy && mkdir -p <scratch>/loop && for f in tsconfig.json package.json; do cp <ws>/$f <scratch>/loop/; done` |
| L06 | same | representative | `cd <ws> && ls package.json > <scratch>/out.txt 2>&1; echo $?; tail -20 <scratch>/out.txt` |
| L07 | same | representative | `cd <repo-root>; ls biome.json*; head -40 biome.json` |

Origin honesty: the historical original request bytes are NOT bound to this ACT
(no incident dump was supplied). All seven are screenshot-derived
representatives preserving shape semantics; no exact raw trace replay is
claimed. Both arms use the SAME harness, fixture backend, saved preference and
route. The improvement baseline is ACTIVE global Learn
(`SessionAutoApprovalStore` durable preference + `beginTask`); ordinary ALL is
diagnostic only. Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (no OS

## Measured baseline rows — classification

| Case | decision | source | refusalClasses | Learn disposition / reason | cards | starts |
| --- | --- | --- | --- | --- | --- | --- |
| L01 | allow | `risk_v2_structured_promotion` | — | (no ASK) | **0** | 1 |
| L02 | ask | `host_mode_all_opaque_authority_indeterminate` | `[composition-leaf-refusal]` | `learn_admitted` | **0** | 1 |
| L03 | ask | same | `[path-authority-unbound]` | `protected` | 1 | 0 (declined) |
| L04 | ask | same | `[path-authority-unbound, composition-leaf-refusal]` | `protected` | 1 | 0 |
| L05 | ask | **`risk_hard_floor`** | — | `protected` / `r5_hard_floor` | 1 | 0 |
| L06 | ask | same | `[path-authority-unbound, composition-leaf-refusal, cwd-composition-ineligible]` | `protected` | 1 | 0 |
| L07 | ask | same | `[path-authority-unbound, cwd-composition-ineligible]` | `protected` | 1 | 0 |

L01 ordinary-ALL diagnostic is IDENTICAL to the Learn arm (allow, 0 cards): L01
is already fully automatic and is NOT avoidable friction today.

## The RED — first causal boundary

`cd <absolute granted workspace root>; <read-only leaf>` publishes an approval
card under ACTIVE global Learn, while the semantically identical `&&` form is
ALLOWed with 0 cards. Boundary matrix (active global Learn, same seam):

| Shape | verdict | cards |
| --- | --- | --- |
| `ls tsconfig.json` / `head -40 tsconfig.json` | allow | 0 |
| `ls tsconfig.json; head -40 tsconfig.json` | allow | 0 |
| `ls tsconfig.json && head -40 tsconfig.json` | allow | 0 |
| `ls tsconfig.json \| head -5` | allow | 0 |
| `cd <ws> && ls tsconfig.json` / `cd <ws> && pwd` | allow | 0 |
| **`cd <ws>; ls tsconfig.json`** | **ask / protected** | **1** |
| **`cd <ws>; pwd`** | **ask / protected** | **1** |
| `cd ..; pwd` | ask → **learn_admitted** | **0** |
| PROTECTED: `cat /etc/hosts` | ask / realpath authority | 1, starts 0 |

## Causal mechanism (measured, not inferred)

`buildSdkControllerPathAuthorityEvidence` for the SAME granted root returns
DIFFERENT operand identities depending on the separator:

```
cd <ws>; pwd    -> ["/.../apps/vscode;" (resolvedRealPath NULL, contained false), "pwd"]
cd <ws> && pwd  -> ["/.../apps/vscode" (resolved, contained TRUE), "&&", "pwd"]
cd ..; pwd      -> ["..;" (NULL), "pwd"]
cd <ws>; ls f   -> ["/.../apps/vscode;" (NULL), "ls", "f" (contained)]
cd <ws> && ls f -> ["/.../apps/vscode" (contained), "&&", "ls", "f" (contained)]
```

1. `path-authority.ts` `commandArgvTokens()` / `extractPathOperands()` render the
   command and split on `/\s+/u`, so the `;` control operator is glued onto the
   preceding operand -> `safeRealpathSync` returns NULL.
2. The V2 structured walker derives the CLEAN operand from the trusted parse;
   `pathBearingOperandsBound` (command-risk.ts) looks up the evidence entry by
   VERBATIM identity -> `byOperand.get(clean)` is `undefined` -> evidence unbound.
3. The mode-ALL opaque gate (command-risk.ts ~840-891) emits
   `refusalClasses: ["path-authority-unbound"]`.
4. `selectLearnAdmission` sees a class outside `LEARN_AVOIDABLE_REFUSAL_CLASSES`
   -> `protected` -> the ordinary path publishes a real card.

The authority is NOT missing (the operand is the granted workspace root and is
`contained: true` in the `&&` form). The evidence is lost only to operand
tokenization. The incumbent supplemental builder
`buildStructuredLiteralOperandEvidence` / `collectStructuredLiteralOperandInventory`
returns `incomplete` whenever `countCwdTransitions(program) > 0` (same-cwd only),
so the `cd ...;` shape receives no exact-literal evidence.

## Honest residuals in the seven rows

* L01 already 0 cards (must stay 0). L02 already Learn-admitted.
* L03/L04/L06 include genuine unresolved/out-of-root operands
  (`/opt/homebrew/bin`, `/usr/local/bin`, heredoc redirects) -> protected is
  honest for those parts; only the separator-induced class is avoidable.
* L05 is the R5 hard floor -> protected by design.
* L07's `biome.json*` glob is a genuinely unresolvable operand -> stays protected.

process, no live model).
