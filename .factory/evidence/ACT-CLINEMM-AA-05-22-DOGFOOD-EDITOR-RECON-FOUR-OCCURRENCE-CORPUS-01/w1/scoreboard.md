# W1 — FOUR-ROW SCOREBOARD (AA-05-22, actual observations)

Source domain only. Every value below is an observation produced in THIS ACT
through (`w1/witness.log`, `w1/observed-rows.txt`). The witness is
`apps/vscode/src/sdk/aa0522.editor-recon.coverage.witness.test.ts` (17/17
passed) driving the REAL production composition on a disposable inert fixture
under `os.tmpdir()`: dogfood activation -> `createVscodeExtraTools` -> the REAL
`list_repository_files` tool -> `createVscodeRepositoryInspectionHost` -> the
REAL `.clineignore` authority; and the REAL `deriveToolchainFailureDiagnostic`.

Historical denominator: **60** (AA-05-19 frozen ledger, SHA256SUMS 29/29 OK).
Appended cohort P: **P01..P04** -> denominator **64** (cohort P = 4).

| key | objective domain | original-shell counterfactual (historical, screenshot) | typed/authorized route | actual registration | admission | executor invocation | material result | comparator verdict | terminal status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P01 | repository-local bounded editor-test inventory | pending approval card under displayed task-ALL; decision UNAVAILABLE_FROM_TRACE | `list_repository_files` (directory, nameContains, type, limit) | REGISTERED in dogfood profile alone (no opt-in var) | session read authority + owner + trust (valid on fixture) | 1 (kernel) | COMPLETE bounded inventory of 5 files; status `complete` | MATCHED (p01-complete) | material objective DELIVERED; exact case-insensitive filter NOT expressible (gap proven) |
| P02 | repository-local Vitest/JSON config groups | pending approval card under displayed task-ALL; decision UNAVAILABLE_FROM_TRACE | two separate typed calls (one per group) | REGISTERED | same read authority | 2 (kernel) | two groups preserved separately; over-match of substring vs glob (vitest*.ts -> 3 incl .js; *.json -> 3 incl .jsonc); missing group -> `no_matches`; limit 20 honoured | MATCHED (p02-groups, p02-missing-group, p02-limit20) | material objective DELIVERED at group level; exact glob suffix semantics NOT expressible (gap proven) |
| P03 | external toolchain readiness metadata listing | host reformulation guidance says nothing was executed; no pending card visible; decision UNAVAILABLE_FROM_TRACE | `deriveToolchainFailureDiagnostic` (exit 127 + shell report; PATH display; found-executable name) | readiness seam present (no host readiness producer) | N/A (diagnostic, no authority) | 0 (no probe, no traversal) | readiness `UNKNOWN`; reported `REPORTED_COMMAND_NOT_FOUND`; guidance stage `ACTIVATED_ONLY` | MATCHED (p03-reported-not-found, p03p04-unproven-evidence, p03-guidance-not-completion) | readiness evidence boundary proven; NOT complete; historical/live readiness UNKNOWN |
| P04 | external Nix profile toolchain dir | pending approval card under displayed task-ALL; decision UNAVAILABLE_FROM_TRACE | `deriveToolchainFailureDiagnostic`; plus repository inspection refusal of an external path | REGISTERED (not authority) | external path is OUTSIDE authorized root | 0 (no home-dir probe) | readiness `UNKNOWN`; external path `refused` / `out_of_scope` | MATCHED (p03p04-unproven-evidence, p04-unbound-context, p04-external-scope) | boundary proven; NOT complete; readiness UNKNOWN |

## Honest limits

- Screenshot observations are SCREENSHOT domain only. Request bytes, decisions, owner,
  grant epoch, publication/terminal identities are `UNAVAILABLE_FROM_TRACE`; the footer
  marker `4.1.26-ce3aa0cf1` is a version MARKER, not a verified artifact digest
  (artifact identity UNBOUND). Elapsed labels 00:11 / 01:02 / 02:57 are approximate UI
  observations, not timestamps, waits or publication ids. Distinct committed waits UNKNOWN.
- `nameContains` is a CASE-SENSITIVE plain substring (schema is `.strict()`; a
  `caseInsensitive` field is `unsupported_input`). A glob (`vitest*.ts`, `*.json`) is NOT
  expressible: the substring filter over-matches (`.js`, `.jsonc`). P01/P02 material
  inventory objectives are DELIVERED; the exact shell filter/group semantics are a
  PROVEN GAP, not a coverage repair (no production delta was made for a gap).
- The kernel stops bounded traversal at limit+1, so `matchedCount` is a LOWER BOUND when
  truncated (observed 3 for limit 2 over 5 declared entries); a truncated listing is
  NEVER recorded as complete.
- P03/P04 readiness: a PATH string, a directory listing, exit 127, or a found executable
  are NOT proof of runnable readiness. No context-matched approved receipt was supplied
  to this ACT (receiptSupplied=false), so historical/live readiness is UNKNOWN. No home
  directory, Nix symlink, PATH edit, package install or binary execution was performed.
- The original-shell counterfactual column is the screenshot-visible governing context
  (displayed task-ALL + pending card), NOT a reconstructed live decision and NOT a claim
  that a live shell request was approved.
- No corpus-wide or live friction-reduction claim is made. Card publications were not
  exercised (the fixture calls the registered tool directly).
