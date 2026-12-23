# W1 — TWO-ROW SUCCESSOR MATERIAL SCOREBOARD (P01 / P02)

Source domain only. Every cell is an observation produced in THIS ACT through the
REAL production composition on a disposable inert fixture under os.tmpdir():
dogfood activation -> `createVscodeExtraTools` (registration) ->
`createVscodeRepositoryInspectionHost` -> incumbent `.clineignore`
(ClineIgnoreController) -> the REAL `list_repository_files` kernel.
Witness: `apps/vscode/src/sdk/aa0522c1.bounded-filename-matching.witness.test.ts`
(13/13 passed; `w1/witness.log`; observed rows `w1/observed-rows.txt`).
Predecessor witness `aa0522.editor-recon.coverage.witness.test.ts` still 17/17.

Immutable keys P01/P02 are unchanged; the frozen 64-row denominator is unchanged
(60 predecessor + cohort P = P01..P04). P03/P04 remain UNCHANGED_UNKNOWN.

| immutable key | objective domain | typed registration | authorization / admission | invocation | terminal status | independent expected/observed equality | limits | error distinctions |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **P01** | repository-local bounded editor-test inventory, case-insensitive | `list_repository_files` REGISTERED in dogfood profile alone (no opt-in var); inspect_git also registered; stable absent; explicit disable wins (`dogfood-registration`/`stable-absent`/`explicit-disable`) | session owner + trust + valid read authority required; revoked/untrusted/ownerless/out-of-scope refuse with no disclosure (`controls-authority`) | 1 real kernel call per request (`nameCaseInsensitive:true`, `nameContains:"editor"`, `type:file`) | `complete` at limit 60; `truncated` at limit 2; legacy case-sensitive preserved; `no_matches`/`not_found`/`unsupported_input`/`refused` distinct | observed order == declared P01_CI_EXPECTED = [EDITOR-three, EditorApp, EditorOne, editor-service, editorTwo] (byte-order, deterministic); legacy lower==[editor-service,editorTwo], upper==[EditorApp,EditorOne] | limit 60 complete (5); limit 2 truncated: returned=2, matchedLowerBound=3 (LOWER BOUND < declared 5, never complete) | `nameContains` w/ `nameCaseInsensitive` builds; caseInsensitive still `unsupported_input` (strict schema preserved); malformed/bounds refuse |
| **P02** | repository-local Vitest/JSON config groups, exact filename-pattern | `list_repository_files` REGISTERED (dogfood default ON) | same read authority (owner/trust/valid); protected `secret.txt` never disclosed even by `namePattern:"*.txt"` (`controls-protected`) | one separately-authorized typed call per group (`namePattern`) | each group `complete`; absent group `no_matches`; groups kept distinct | observed == declared: `vitest*.ts`=[vitest.cloud.config.ts,vitest.config.ts]; `vitest*.mts`=[vitest.e2e.config.mts]; `*.json`=[package.json,tsconfig.json]; NO over-match (.js/.jsonc/.mts/.tsx/wrong-prefix excluded) | limit 20 on `*.json` -> complete, returned=2; kernel budgets unchanged | invalid syntax (`vitest*.*.ts`, `vitest?.ts`, `[a-z]*.ts`, 129-char) -> `unsupported_input`; both modes / ci+pattern -> `unsupported_input`; `absent` vs `refused`/`cancelled` distinct |

## Necessity (RED -> GREEN) and authority conservation

- The predecessor AA-05-22 REDs are the demonstrated missing expressivity: case-insensitive
  filter not expressible (`caseInsensitive` -> unsupported_input, substring filter case-sensitive);
  exact glob group not expressible (substring over-matches `.js`/`.jsonc`). This repair adds the two
  minimal declarative predicates and keeps the legacy over-match controls observable.
- Ablation: each newly required behaviour is independently necessary — removing ASCII folding breaks
  the CI material test; removing whole-basename prefix/suffix matching breaks the pattern test (proven
  by the Dafny semantic mutants F1..F7, `w2/mutants.log`).
- Authority conservation: the new predicates are pure data tests over the ALREADY-authorized
  directory inventory; they never add traversal, roots, execution or shell authority. Protected/ignored,
  revoked, untrusted, ownerless and out-of-scope targets are refused/excluded exactly as before.
- Dogfood default activation for both list_repository_files and inspect_git is CONSERVED unchanged
  (classification DOGFOOD_DEFAULT_ON_QUALIFIED, stableDefault false, explicit disable wins; registration
  remains independent of read admission). No profile / shell-approval / editor-write setting changed.

Historical shell cards remain historical (screenshot domain, UNAVAILABLE_FROM_TRACE); distinct
committed waits remain UNKNOWN absent occurrence identity. No native/live UX inferred; no original
shell command replayed.
