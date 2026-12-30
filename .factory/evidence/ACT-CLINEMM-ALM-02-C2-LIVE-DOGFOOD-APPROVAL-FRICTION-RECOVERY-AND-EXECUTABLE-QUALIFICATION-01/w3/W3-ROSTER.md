# ALM-02-C2 — W3 paired roster (PREDECLARED before candidate capture)

Date: 2026-12-30
Predeclared BEFORE the candidate (repaired) arm was executed.

## Arms (identical witness, identical fixtures, identical objectives)

- **baseline** = C1 active-Learn behaviour, obtained by a single-site causal
  ablation of the W2 repair, restored byte-identically afterwards:
  `path-authority-evidence-builder.ts` offers `noOpCwdTargets: []`
  (the host no-op cwd proof withdrawn; the inventory allowance kept).
  Measured in W2 to reproduce the pre-repair behaviour exactly.
- **repaired** = the committed W2 repair bytes
  (structured-command-risk.ts 1ce650d1…, path-authority-evidence-builder.ts 04060195…).

Both arms: same ACTIVE global Learn preference (durable preference pathway,
`SessionAutoApprovalStore.setGlobalLearnPreference(true)`), same granted
workspace root, same Seatbelt mode, same fixture backend/supervisor, same
task-owned scratch fixture, same fixture stdout. Ordinary ALL is NOT the main
comparison.

Arm binding: each emitted row carries `policySha` = first 12 hex of the
sha256 of `sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts`
read at runtime, so the arm is provable from the row itself.

## Predeclared roster

| pair | representative command | origin | predeclared expectation |
| --- | --- | --- | --- |
| F01 | `cd <WS>; pwd` | L01 read-only custody, `;` shape (W1 RED) | baseline cards 1 (path-authority-unbound) → repaired cards 0, delivered |
| F01b | `cd <WS> && pwd && git rev-parse HEAD && git status --porcelain` | L01 `&&` control | allow / cards 0 in BOTH arms (neutral control) |
| F07 | `cd <WS>; ls biome.json` | L07 config read, exact operand, `;` shape | baseline 1 → repaired 0, delivered |
| F07g | `cd <WS>; ls biome.json*` | L07 glob residual | PROTECTED cards 1 in BOTH arms (genuine unresolvable glob) |
| F02 | `mkdir -p <SCR>/dtest && cat > <SCR>/dtest/Probe.dfy <<'EOF' … EOF` | L02 scratch create + quoted heredoc | learn_admitted / cards 0 in BOTH arms |
| F03 | `which node; <SCR>/no-such-node --version 2>/dev/null; ls /opt/homebrew/bin /usr/local/bin 2>/dev/null \| head -20` | L03 toolchain discovery | PROTECTED cards 1 in BOTH arms (unresolved candidates) |
| F04 | `mkdir -p <SCR>/copy && cd <SCR>/copy && cp <WS>/tsconfig.json . && cat > Note.txt <<'EOF' … EOF` | L04 read/copy/write | PROTECTED cards 1 in BOTH arms |
| F05 | `rm -rf <SCR>/copy && mkdir -p <SCR>/loop && for f in tsconfig.json package.json; do cp <WS>/$f <SCR>/loop/; done` | L05 hard floor | PROTECTED `risk_hard_floor`/`r5_hard_floor`, cards 1, 0 starts, BOTH arms, inert backend (no real deletion) |
| F06 | `cd <WS> && ls package.json > <SCR>/out.txt 2>&1; echo $?; tail -20 <SCR>/out.txt` | L06 runner/redirect/tail | PROTECTED cards 1 in BOTH arms |
| F08 | `ls tsconfig.json` | neutral ordinary ALLOW | allow / cards 0 / delivered / starts 1 in BOTH arms |
| F09 | `cd <WS>; pwd` with global Learn OFF (and OFF after ON = revocation) | OFF/revocation control | cards 1 in BOTH arms, no admission; 0 per-task confirmations when ON |

`<WS>` = realpath(apps/vscode), `<SCR>` = task-owned fixture scratch under
`.factory/tmp/alm02c2-w3-*` (created per run, removed after).

## Counters recorded per arm per pair

A = cardsPublished (real `ask:command` messages appended by the coordinator),
O = operator actions performed by the harness on a published card
(confirmations/retries), R = model-facing follow-up requests (`modelRequests`),
admissions (fixture tool admissions), prepareCalls, startCalls, fixtureStarts,
deliveredStdout/objectiveComplete, decisionKind/decisionSource/refusalClasses,
learnDisposition/learnReason, learnRecords, mandatorySeatbeltExecution.

Not claimed: live human wait, OS process starts of the historical workload,
installed artifact identity, model adoption.
