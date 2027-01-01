# W1 — bounded host fixture correction and canonical T02/T04 GREEN

Test-only. No production byte, no formal model, no schema, no generated code,
no lockfile/manifest, no registration, no CQ policy, no assertion, token,
expected decision, command string, `requires_approval`, authority state,
occurrence id, admission count or canonical case name was changed.

## 1. Reproduced RED (before)

`head = 5dc3a6637dfe76c72bc3e04593a7f87c77b355c5`, `tree = 21151964f6d5fafcc46d4f6bafc9be1915b8e254`

```
cd apps/vscode
PATH=/opt/homebrew/bin:$PATH ./node_modules/.bin/vitest run \
  src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts -t T04
```

`Tests 3 failed | 2 passed | 46 skipped` — the `-t T04` filter also matched the
describe title `… T01-T04 temporary external roots`. Failures exactly:

| Case | Site | Observed |
| --- | --- | --- |
| T01 | `runExpectingAutoDispatch` @1721 | `UNEXPECTED_MANUAL_PENDING: … host evidence operand count (0) does not match command operand count (1)` |
| T03 | `runExpectingAutoDispatch` @1795 | same |
| T04 | `runExpectingAutoDispatch` @1847 | same — **T04 never reached its snapshot assertions** |

T01b and T02 passed because they assert **ASK**.

## 2. Causal discriminator (production source, no edit)

The supported `run_commands` wire contract is `{ commands: string[] }` **only**:

* `sdk/packages/core/src/extensions/tools/schemas.ts:161-183` —
  `RunCommandsInputSchema = z.object({ commands: z.array(CommandInputSchema).min(1),
  notifyOnCompletion: z.boolean().optional() }).strict()`. Because of
  `.strict()`, a singular `command` key is rejected; `helpers.ts:349` records
  the exact observed rejection `✖ Unrecognized key: "command"`.
* `normalizeRunCommandsInput` (`helpers.ts:302`) validates through
  `RunCommandsInputUnionSchema`, so it also rejects the singular key.
* `normalizeForEvidence`
  (`path-authority-evidence-builder.ts:269-292`) has an **unguarded fast path**
  that accepts any object carrying a string `command` (plus optional `args`)
  as a `NormalizedCommand` **without schema validation**. A stale singular
  fixture therefore still produced evidence — but with **0 operands**, because
  no canonical safe rule matches the un-normalized object.
* `command-policy.ts:360-428` then extracts 1 operand from the normalized
  command (`extractR0PathOperands(command, match.source)`) and fails the
  per-command cardinality check
  (`perCommandOperands.length !== expectedOperands.length`) → ASK with
  `host_workspace_realpath_authority`.

**Conclusion: confirmed stale fixture drift, NOT a production defect.**
Therefore `HALT_NEW_P0` is not triggered and the repair stays test-only.

## 3. Corrections (nine reproduced cases, canonical wire shape only)

`schema drift → canonical`: singular `command: X` becomes `commands: [X]`, with
`X`, `requires_approval`, toolCallId, ALL override and every assertion
byte-preserved.

| Case | Fixture site |
| --- | --- |
| X14-1 | `insideInput` |
| X14-2 | `negative.command` |
| X14-2b | `toolInput` (`cd` operand) |
| X14-2c | literal `/./` alias positive |
| X14-4a | shared `realEvidenceFor` helper |
| X14-4d | inside + outside forged-fields arms |
| T01 | first occurrence |
| T03 | first + second occurrence |
| T04 | pre-await snapshot occurrence + next occurrence |

Deliberately **unchanged**: T01b and T02 (already GREEN by asserting ASK),
X14-1b, X14-4b/4c policy-call inputs, and every adverse / malformed
negative-control fixture elsewhere in the file.

### 3.1 The residual X14-4a cause

After the first ten edits the file measured **50 passed / 1 failed** with only
X14-4a outstanding, on a *different* assertion than the operand-count message:

```
AssertionError: expected undefined to be '/…/.factory/tmp/aa01c3c3c5-F1sUHm/package.json'
  at expect(evidenceA.operands[0]?.operand).toBe(pkgPath)   // line 1559
```

`realEvidenceFor` built its evidence from the same stale singular shape, so the
fast path emitted **zero** operands. Correcting that one shared helper fixed
X14-4a and left X14-4b/4c asserting their intended root-scope / cwd bindings.

## 4. Before → after

| Measurement | Result |
| --- | --- |
| host file, before | 3 failed / 2 passed / 46 skipped |
| host file, mid-correction | 50 passed / 1 failed |
| host file, after (node-shebang vitest) | **51 passed / 51** |
| host file, after (bun incumbent runner) | **51 passed / 51** |
| host + c1 + c3 + c4 decisive (bun runner) | **4 files, 75 passed / 75** |

Canonical `T02` (`RP18_INACTIVE_ROOT_MUST_NOT_AUTO_ADMIT`) and canonical `T04`
(`RP18_DECISION_USES_PRE_AWAIT_SNAPSHOT` + `RP18_COHERENT_SNAPSHOT_ALLOWS`) both
**GREEN**, reaching their final decision/admission and every snapshot
assertion. No mandatory case is hidden behind a baseline exclusion.

## 5. Committed qualifying input

```
QUALIFYING_INPUT_HEAD = cacb9d6208f40b6c8a49060c67a84b9c616c4e52
QUALIFYING_INPUT_TREE = 4dc103d88d6bc302705b918eee698956c301603b
```

Delta: exactly one test file,
`apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts`
(30 insertions / 13 deletions). The husky/lint-staged hook rewrote the staged
file with `biome check --write`; the committed bytes were **re-measured** and
remain 51 passed / 51.

## 6. Evidence class

`REAL_PRODUCTION_SEAM` + `SYNTHETIC_REAL` fixtures. No installed-extension,
live, OS power-loss or in-flight-revocation claim.
