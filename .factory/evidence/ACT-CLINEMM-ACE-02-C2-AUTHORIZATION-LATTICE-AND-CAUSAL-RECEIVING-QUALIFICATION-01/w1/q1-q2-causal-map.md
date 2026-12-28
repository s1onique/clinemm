# ACE-02-C2 W1 — Q1/Q2 causal map (RED → minimal GREEN → ablation → restore)

ENTRY_HEAD at the time of this work: `5a8f9d63f6ff4a49d5625e062c4029ffc00fb037`
(tree `e180d3e2219875af4ad6401ce43364de4a728df1`), working tree clean at admission.

Test seam: `sdk/packages/core/src/extensions/tools/ace02c2.authorization-lattice.witness.test.ts`
REAL production seams only: `evaluateCommandPolicy`, `evaluateCommandRiskWithParser`,
`DEFAULT_COMMAND_HOST_ALLOW_RULES`, the vendored parser-helper binary
(`sdk/packages/core/bin/parser-helper/darwin-arm64/cline-parser-helper`).
EVIDENCE CLASS: SYNTHETIC_REAL — no process is started.

## Q1 — non-token-faithful typed subject reaching mode ALL

Causal path (all real production code):

1. `command-safe-rules.ts:findSafeRuleMatch` withholds the positive safe-rule match when
   `isArgvFaithfulProjection(command)` is false (the C1 guard) — correct on its own.
2. Withholding the match ALSO skips the step-2 workspace realpath gate in
   `command-policy.ts:evaluateOne`, which is the only place the host's
   `pathAuthorityEvidence` is consulted.
3. `evaluateOne` step 3 `case "all"` had exactly one authority guard:
   `isOpaqueShellRendered(rendered)` (the AA-02-C2 gate). A typed argv whose rendering is
   not opaque falls through to `allow` / `host_mode_all`.

Discriminating pair (missing path-authority evidence, mode ALL, same display `cat a b`):

| subject | decision | source |
| --- | --- | --- |
| shell `"cat a b"` | ask | `host_workspace_realpath_authority` |
| typed `{command:"cat", args:["a b"]}` | **allow** | `host_mode_all` |

The equal-display shell form is refused by the realpath gate; the lossy typed projection
obtained ALLOW. Representation increased permission.

Second vector (RED): typed `{command:"pwd", args:[""]}` → `allow` (`host_mode_all`) while
typed `{command:"pwd", args:[]}` is `allow`/`host_mode_safe_only_rule` — the empty argv
token silently received the no-args review.

### Minimal GREEN, Q1

`command-policy.ts` `evaluateOne` `case "all"`, BEFORE the opaque gate:

```ts
if (!isArgvFaithfulProjection(command)) {
    return { kind: "ask", source: "host_mode_all_argv_projection_indeterminate", reason: "..." };
}
```

Strict-subset gate: removes ALLOWs only; hard-deny precedence (step 1) and rule-matched
ALLOWs (step 2) untouched; shell strings are their own subject (`isArgvFaithfulProjection`
returns true) so legacy shell behaviour is unchanged; token-faithful typed positives are
unchanged (`conserves the token-faithful typed positive under both safe-only and ALL`).

## Q2 — V2 promotion from the flattened rendering

Causal path (all real production code):

1. `MvdanShHelper.invoke(toolInput)` computes `joinRunCommandsForParse(toolInput).joined` =
   `renderNormalizedCommand` (argv joined with single spaces) and sends THAT to the parser.
2. `verifySourceDigest` recomputes the digest over the same flattened string, so digest
   agreement proves agreement with the RENDERING, not with the typed argv.
3. `command-risk.ts:evaluateCommandRiskWithParser` V2 promotion branches
   (`isParserProvenPromotion`, `modeAllOpaqueAuthority`, `v2StructureCausedAsk`) could
   therefore promote on a parse belonging to a different executable/operand vector.

Observed RED (before the guard, safe-only, no path evidence):

| typed subject | actual argv | flattened parse | V2 result |
| --- | --- | --- | --- |
| `{command:"echo hi", args:[]}` | exec `echo hi` | `echo` + `hi` | **allow** / `risk_v2_structured_promotion` |
| `{command:"echo", args:["-n hello world"]}` | 1 token | `-n`, `hello`, `world` | **allow** / `risk_v2_structured_promotion` |
| `{command:"echo", args:["hello",""]}` | 2 tokens (one empty) | `hello` | **allow** / `risk_v2_structured_promotion` |
| `{command:"head", args:["-20",""]}` | 2 tokens | `-20` (stdin-only) | **allow** / `risk_v2_structured_promotion` |

`{command:"cat", args:["a b"]}` (the C1 vector) is NOT promoted by V2 (`cat` is not a
parser-proven label family) — recorded honestly as a vector that is already covered.

### Minimal GREEN, Q2

`command-risk.ts`, once per evaluation:

```ts
const parserSubjectFaithful = normalized.every((cmd) => isArgvFaithfulProjection(cmd));
```

`parserSubjectFaithful` is required by every V2 promotion branch: `isParserProvenPromotion`,
`modeAllOpaqueAuthority` (via `modeAllOpaqueGate`) and `v2StructureCausedAsk`. Only
promotion is withheld — hard floor, deny and the strengthen branch
(`risk_v2_structured_strengthen`) are untouched. Plain shell strings are token-faithful,
so legacy shell promotion is preserved (inherited C1 witness and the incumbent
`structured-command-risk.real-binary.test.ts` 13 tests stay green).

## A2 — one-at-a-time necessity ablation and byte-identical restore

| ablation | temporary edit | receipt | result |
| --- | --- | --- | --- |
| Q1 guard disabled | `if (false && !isArgvFaithfulProjection(command))` | `a2-q1-ablation.json` | 7 tests: 5 passed / **2 failed** — exactly the two `RED-Q1` tests |
| Q2 guard disabled | `const parserSubjectFaithful = true \|\| normalized.every(...)` | `a2-q2-ablation.json` | 7 tests: 5 passed / **2 failed** — exactly the two `RED-Q2` tests |
| restored | both edits reverted | `green-witness.json` | 7 passed / 0 failed |

Byte-identical restoration proof (SHA-256 after restore, equal to the values taken before
the ablations):

```
71e6b2c3444a541b86de2a2f34b63c2cf84d827247ebda1d2e25df2d29b809a3  command-policy.ts
f7b346f2e056c078e213ce269bd0234264e6e68116644365d5ae560ef31ea961  command-risk.ts
```

## Inherited receipts re-run (baseline, not new qualification)

- `inherited-c1-4green.json` — `ace02c1.exact-argv-authority.witness.test.ts`: 4/4 passed.
- `parent-admission-witness.json` — `ace02.direct-argv-admission.witness.test.ts`: 23/23 passed.

## Incumbent policy-suite regression observation

`src/runtime/command-policy` (38 files, 1159 tests) with the two guards ACTIVE:
**29 failed / 1065 passed / 65 skipped**. With BOTH guards ablated: **29 failed / 1065
passed / 65 skipped** — the identical set. Therefore none of those 29 failures is caused
by this repair; they pre-exist in this environment (unwritable `/var/folders` temp
fixtures, and a missing `parser-helper-src/dist` V3 helper binary that one suite refuses
to skip).

