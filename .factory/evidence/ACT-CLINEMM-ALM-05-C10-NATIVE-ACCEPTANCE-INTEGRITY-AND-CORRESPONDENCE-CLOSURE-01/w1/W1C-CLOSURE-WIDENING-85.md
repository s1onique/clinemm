# W1c — canonical source closure widened 76 → 85 (C9-P0-03 residual closed)

ACT: `ACT-CLINEMM-ALM-05-C10-NATIVE-ACCEPTANCE-INTEGRITY-AND-CORRESPONDENCE-CLOSURE-01`
Repair commit: `a1199a31f0f424b6e01e0bb23c75cab10be5c8f8`
Subject at repair: HEAD `67e224048` (pre-repair) → `a1199a31f` (post-repair)

## 1. The defect found in this session

The C10/R1 closure repair (`6fc284ee9`) had widened the canonical declaration from
55 to **76** paths, and its own 42-test control suite was GREEN. But the C10 W2
chain committed *after* that repair added new load-bearing witnesses and
fixtures, and none of them were bound.

`grep -n 'c10\.' tools/formal-verification/verification/alm05.source.closure.ts`
returned **nothing**, while the repository on disk carried:

- `apps/vscode/src/sdk/__tests__/alm05c10.w2b.q06b-c.witness.test.ts`
- `apps/vscode/src/sdk/__tests__/alm05c10.w2e.q14-admitted-unknown-exec.witness.test.ts`
- `apps/vscode/src/sdk/__tests__/alm05c10.w2f.q15-refusal-renderer.witness.test.ts`
- `apps/vscode/webview-ui/src/components/chat/__tests__/alm05c10.w2f.refused-command-renderer.test.tsx`
- `apps/vscode/webview-ui/src/components/chat/__tests__/alm05c10.w2f.refused-command-row.run_commands.json`
- `apps/vscode/webview-ui/src/components/chat/__tests__/alm05c10.w2f.refused-command-row.execute_command.json`
- `tools/formal-verification/status/alm05c10.e-q05.witness.test.ts`

and, independently probed as **MISSING**:

- `tools/formal-verification/verification/alm05.observation.producer.ts` (the W1d producer)
- `tools/formal-verification/status/alm05.observation.producer.test.ts` (its controls)

The W2f evidence file had itself declared this residual (`w2/W2F-R-Q15.md` §5:
the new witness/artifact paths were deferred to W5). This item closes it rather
than deferring it, because these are the very producers the joined
correspondence run consumes: a closure that omits them cannot bind the evidence
it is supposed to qualify.

## 2. The repair (qualification code only)

`tools/formal-verification/verification/alm05.source.closure.ts` — one new
section appended to the single canonical declaration, 9 entries with explicit
roles:

| path | role |
| --- | --- |
| `tools/formal-verification/verification/alm05.observation.producer.ts` | `observation-producer` |
| `tools/formal-verification/status/alm05.observation.producer.test.ts` | `observation-producer-controls` |
| `tools/formal-verification/status/alm05c10.e-q05.witness.test.ts` | `qualification-witness:c10-e-q05` |
| `apps/vscode/src/sdk/__tests__/alm05c10.w2b.q06b-c.witness.test.ts` | `qualification-witness:c10-r-q06b-q06c` |
| `apps/vscode/src/sdk/__tests__/alm05c10.w2e.q14-admitted-unknown-exec.witness.test.ts` | `qualification-witness:c10-r-q14` |
| `apps/vscode/src/sdk/__tests__/alm05c10.w2f.q15-refusal-renderer.witness.test.ts` | `qualification-witness:c10-r-q15` |
| `apps/vscode/webview-ui/src/components/chat/__tests__/alm05c10.w2f.refused-command-renderer.test.tsx` | `renderer-witness:c10-r-q15` |
| `apps/vscode/webview-ui/src/components/chat/__tests__/alm05c10.w2f.refused-command-row.run_commands.json` | `renderer-fixture:c10-r-q15-run-commands` |
| `apps/vscode/webview-ui/src/components/chat/__tests__/alm05c10.w2f.refused-command-row.execute_command.json` | `renderer-fixture:c10-r-q15-execute-command` |

`tools/formal-verification/status/alm05.source.closure.test.ts` — the pinned
population assertions updated in step with the declaration (`76 -> 85`,
`alm05AddedSinceC8ComposedRoster 41 -> 50`,
`alm05AddedSinceC8CorrespondenceRoster 70 -> 79`). No threshold was relaxed: the
counts remain EXACT equalities, so a future omission fails the suite again.

Both correspondence and native qualification read this ONE canonical ordered
declaration (`ALM05_SOURCE_CLOSURE_PATHS`); no second divergent roster was
introduced.

## 3. Executed evidence

| observation | command | result |
| --- | --- | --- |
| closure declared population | `bun -e` import of `ALM05_SOURCE_CLOSURE_PATHS` | `declared=85 unique=85` |
| all nine new paths bound | same probe over the nine paths | `IN` for all nine |
| closure control suite | `bun test tools/formal-verification/status/alm05.source.closure.test.ts` | **42 pass / 0 fail**, 387 expect() calls (was 369) |
| completeness sweep | `Bun.Glob('**/alm05*')` vs the declaration | `onDisk=63 declared=85`; the ONLY two files outside are `alm05.typed-policy-refusal.oracle.cs` and `.csproj` |

The two outside files are **generated build artifacts** emitted by the failed
C# backend attempt (see W4) and are explicitly exempt: untracked, not staged,
not hashed, not load-bearing.

## 4. Refusals retained, not weakened

Still GREEN after the widening, on the 85-path closure: 17 parameterised
**drift** discriminators (mutating each C10-added load-bearing input rejects the
canonical closure and restoring accepts) covering the previously-omitted classes;
`a MISSING C10-added load-bearing file is refused by the fingerprint`
(`MISSING_CLOSURE_MEMBER:<path>`); uniqueness of every declared path
(`Set.size === length`) so duplicate or conflicting declarations refuse; and
order stability (a shuffled member map yields the same fingerprint, because the
fingerprint is taken in CLOSURE order, never caller order).

## 5. Honest scope

This closes the *declaration completeness* obligation. It does not make the
joined correspondence run pass: the seven W2 cells remain declared
`capture_insufficient` in the manifest and no cell is promoted here. It also
does not substitute for W6 native qualification, which remains owed.
`PRODUCTION_DELTA=NONE`; model, oracle, corpus and Elm assets untouched.

