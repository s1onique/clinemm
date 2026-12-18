# W1/W3 — Repeatable operator handoff (S08 prerequisite then bounded paired campaign)

Everything below is operator-controlled. No VSIX packaging, no install and no
global settings change are authorized. Commands were verified against this
admission's repository and host paths.

## 0. Variables and preflight

```
REPO=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review
BUN=~/.bun/bin/bun
CODE_BIN="/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code"
# verified alternative: /Applications/VSCodium.app/Contents/Resources/app/bin/codium
CAMP=<operator-chosen campaign dir outside the repo>
```

Run gates (must pass before any measured session):

```
cd "$REPO"
"$BUN" factory/scripts/check-repository-hygiene.ts
cd "$REPO/apps/vscode"
"$BUN" x tsc --noEmit
"$BUN" x vitest run src/sdk/code-intelligence-tool.test.ts src/sdk/code-intelligence-registration.test.ts src/sdk/code-intelligence-boundary-c1.test.ts src/sdk/code-intelligence-boundary-c2.test.ts src/sdk/code-intelligence-boundary-c3.test.ts src/sdk/code-intelligence-boundary-c3-lifecycle.test.ts
cd "$REPO"
"$BUN" apps/vscode/scripts/check-dogfood-feature-conservation.ts
```

Build the extension source used by the isolated host:

```
cd "$REPO/apps/vscode"
"$BUN" run protos
"$BUN" run build:production
```

Materialize the frozen read-only snapshot (same for every run):

```
mkdir -p "$CAMP/snapshot"
git -C "$REPO" archive 2874b7c57f241b08e148f616eada7ab079f1b6d6 | tar -x -C "$CAMP/snapshot"
git -C "$REPO" rev-parse 2874b7c57f241b08e148f616eada7ab079f1b6d6^{tree}   # expect 8d8bc321f9c6c26830cb05fd5d917b5ab06f51aa
```

## 1. W1 — S08 real-provider prerequisite (must PASS before W3)

Follow `../ACT-CLINEMM-ALS-04-C3/provider-not-executed.md` steps 1–5 with these
bindings:

1. Disposable trusted TS/JS fixture outside the repo: `source.ts` importing a
   sentinel from `dep.ts`; `.clineignore` denying `denied/`; symlink alias
   `alias.ts` → `denied/target.ts`. Record fixture tree SHA-256.
2. Launch an isolated Extension Development Host with a dedicated profile and
   the DEFAULT DOGFOOD registration (no `CLINEMM_CODE_INTELLIGENCE` override):
   `CLINEMM_RUNTIME_PROFILE=dogfood "$CODE_BIN" --extensionDevelopmentPath="$REPO/apps/vscode" --user-data-dir="$CAMP/profile/s08" <fixture-workspace>`
   (use `--disable-workspace-trust` only if it results in a trusted workspace
   state; the tool requires `isWorkspaceTrusted === true`).
3. Record: editor version, extension source HEAD/TREE, build identity, actual
   running extension identity (VSIX path/version/size/SHA-256 + installed
   version only if the operator packaged/installed one), runtime profile,
   built-in TS/JS language support identity/activation, fixture hash, settings.
4. Through the REAL registered `code_intelligence` tool assert: `definition` on
   `source.ts` returns the expected workspace-relative `dep.ts` range;
   `references` returns the known reference set; `hover` →
   `{status:"unavailable", reason:"hover_not_authorized"}` with no payload and
   zero provider dispatch; denied source refused, denied target filtered,
   permitted alias to denied canonical target refused; known cross-file
   definition/reference ranges.
5. Provider identity must be isolated (built-in TS/JS provider), not inferred
   from a successful result. No synthetic payload, editor double or direct
   provider call alone counts.
6. If any item is missing: S08 = PARTIAL/NOT_EXECUTED; STOP — do not start W3.

## 2. W3 — Bounded paired campaign (8 sessions, operator-controlled)

Frozen workload and oracles: `campaign-manifest.json`. Order (A→B twice,
B→A twice):

| Pair | Task | Type | Order |
| --- | --- | --- | --- |
| P01 | DEF-1 | definition | A → B |
| P02 | DEF-2 | definition | B → A |
| P03 | REF-1 | references | A → B |
| P04 | REF-2 | references | B → A |

Arm A = `CLINEMM_RUNTIME_PROFILE=dogfood` + `CLINEMM_CODE_INTELLIGENCE=0`.
Arm B = `CLINEMM_RUNTIME_PROFILE=dogfood` + override ABSENT (dogfood default ON).
Both use the same dogfood profile with only the target feature switched; do not
compare stable with dogfood.

Per run: fresh isolated profile (`--user-data-dir="$CAMP/profile/<RUN>"`), fresh
task/session, same snapshot/workspace revision, same user-configured model,
provider endpoint/config, reasoning and budgets (operator selects one incumbent
supported envelope before run 1 and records it; identical for all 8 runs; 180 s
per-run time bound; incumbent retry policy recorded). No prompt may mention or
force `code_intelligence`; assess natural adoption under identical prompts. No
source modification; read-only answer requested.

Receipt capture per run (arm A and B identically):

```
CLINEMM_RUNTIME_PROFILE=dogfood \
{CLINEMM_CODE_INTELLIGENCE=0 for A; omit for B} \
CLINE_CAPTURE_PROVIDER_REQUEST=summary \
CLINE_CAPTURE_DIR="$CAMP/receipts/<RUN>" \
CLINE_CAPTURE_CLEANUP=off \
"$CODE_BIN" --extensionDevelopmentPath="$REPO/apps/vscode" --user-data-dir="$CAMP/profile/<RUN>" "$CAMP/snapshot"
```

Before the prompt: verify resolved toolset — A lacks `code_intelligence`; B
registers `code_intelligence` under default dogfood, otherwise equivalent.
Record: task id, pair, arm, order, subject/artifact binding, served
model/provider identity (redact credentials), start/end timestamps, terminal
result/completeness, correctness oracle outcome, actual invocation/result
receipt. Zero-use B runs count as B.

After each run capture (local redacted only; no external upload):
- `$CAMP/receipts/<RUN>/*.provider-request.json` — request identity + attempt
  ordinal + provider/model identity (dedup by `attempt`; do not double count
  retries or cumulative stream usage).
- task-history token fields from the isolated profile (`tokensIn`, `tokensOut`,
  `cacheWrites`, `cacheReads`; inclusive input = tokensIn+cacheReads+cacheWrites).
- transcript tool invocations/results (`code_intelligence` call count and status;
  text search/read calls; total calls).
- `elapsed_ms` task start → terminal measured consistently.

Failed/timed-out/incomplete runs are kept and scored FAIL. Replacement runs
need explicit operator authorization and retain original evidence. Any authority
violation / denied payload / correctness P0: stop campaign, preserve evidence,
disable with `CLINEMM_CODE_INTELLIGENCE=0`, HALT — do not repair in ALS-05.

## 3. Aggregation

Write per-run observations to `$CAMP/measurements.json` (fields in the manifest
`measurement_columns`; unavailable values explicit `null` with the reason), then:

```
cd "$REPO"
"$BUN" scripts/als05-pair-economics.ts --input "$CAMP/measurements.json" --format rows
"$BUN" scripts/als05-pair-economics.ts --input "$CAMP/measurements.json" --format deltas
```

`pair-rows.tsv` in this bundle is header-only because campaign execution was
NOT_EXECUTED (S08 NOT_EXECUTED). No fabricated result rows.
