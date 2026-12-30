# ACT-CLINEMM-PAG-01-DETERMINISTIC-PROMPT-ADMISSION-01 — final manifest

Status: **PAG01_DETERMINISTIC_PRE_TWL_ADMISSION_SOURCE_QUALIFIED (D1)**
Scope: LOCAL fresh-task ingress only (VS Code extension `SdkTaskStartCoordinator.initTask`
primary check + common local host-start boundary `VscodeSessionHost.prepareStartSessionInput`).
Cloud/remote/headless paths are explicitly out of scope and untouched. `PUSH=NONE`.

## Custody (observed)

- Repository: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- Branch `main`, origin `git@github.com:s1onique/clinemm.git`
- ENTRY HEAD `de5f985fe9037d04194af5cef5a0d0fe3a3cd03c`, ENTRY TREE `c9256cbeadbdfa01c2e5df30675c9b281c5f0e5b`
- Protected `stash@{0}` (`SEP01-baseline-vscode`) conserved, untouched
- QUALIFYING/FINAL HEAD/TREE: the commit that carries this manifest (recorded in the
  final report; a manifest cannot contain its own commit id)

## Source identity (non-self-referential hashes)

- N01 fixture `apps/vscode/src/sdk/__tests__/fixtures/pag01/n01-incident-act.md`
  — 13824 bytes, sha256 `f8595403aa2aa3e8d7bd6ab5ab62ca3db61ed67418970539ebefb76cba3b39b0` (byte-exact vs operator copy)
- Elm kernel `apps/vscode/elm/prompt-work-scope-admission/src/{Domain,Codec,Policy,Main}.elm`
  — compiled artifact `vendor/prompt-work-scope-admission.js` sha256
  `b58b605d373ea470aabb267710c5964ab4ed88b40b19f1c4f27970e61eae74cb`
  — `check-elm-policy-kernels` reports the same sha for `prompt-work-scope-admission` (7 kernels OK)
- TS bridge `apps/vscode/src/sdk/prompt-work-scope-admission.ts`,
  binding `prompt-work-scope-admission-binding.ts`,
  tests `prompt-work-scope-admission.test.ts`
- Wiring: `sdk-task-start-coordinator.ts` (primary), `vscode-session-host.ts` (boundary),
  `extension.ts` (kernel path pin), `check-elm-policy-kernels.ts`, `scripts/build_dogfood_vsix_lib.py`
- Dafny: `tools/formal-verification/verification/pag01.prompt-work-scope-admission.dfy`,
  `pag01.correspondence-harness.dfy`,
  `pag01.correspondence-check.ts`, `pag01.perf-probe.ts`

## Executed results (this session, actual)

- Dafny verify model: 16 verified / 0 errors (exit 0) — `dafny-verify-model.txt`
- Dafny audit model: 0 findings (exit 0) — `dafny-audit-model.txt`
- Dafny verify harness: 1 verified / 0 errors (exit 0) — `dafny-verify-harness.txt`
- Dafny audit harness: 0 findings (exit 0) — `dafny-audit-harness.txt`
- Semantic mutants M1–M6 (isolated /tmp copies): all killed by genuine solver rejection
  (15/1, 15/1, 15/1, 16/1, 15/1, 14/2) — `mutant-M1..M6.txt`
- Compiled-oracle correspondence: 2061 oracle rows; 18 roster comparisons; 0 mismatches;
  controls C1–C5 all detected; `ok=true` — `correspondence-receipt.json`
- W1 RED witness: with only the primary admission call bypassed, the raw N01 ACT is admitted
  (session id allocated) and the connected witness fails; restored = 12/12 green — `w1-red-witness.txt`
- N01 effect cardinality: REJECT_OVERSCOPED / `overscoped_formal_campaign`; 0 provider turns,
  0 TWL init/decomposition, 0 verification-child injections, 0 commands, 0 lifecycle effects,
  1 bounded user message — `n01-effect-cardinality.json`
- Performance (warm, 50 samples/input, bun 1.4.4 darwin-arm64): N01 warm p95 1.164 ms
  (cold 9.355 ms); P01 warm p95 0.281 ms; P03 warm p95 1.005 ms; oversized input terminates
  as REJECT_INVALID_ACT / `invalid_input_too_large` — `perf-receipt.json`
- Gates: `apps/vscode` `tsc --noEmit` exit 0; scoped Biome clean; `check-elm-policy-kernels` OK;
  `check-dogfood-feature-conservation` OK; repository-hygiene PASS;
  focused cohort `sdk-task-start-coordinator.test.ts` + `prompt-work-scope-admission.test.ts` 36/36.

## Supported grammar (bounded, documented)

Closed Markdown ACT envelope: first non-empty line `# ACT-…`; top-level `**Field:** value`
declarations (Purpose, Target disposition D1/D2/D3, Production delta, Formal-model delta,
New commits, Push); mandatory obligation sections (`## …` headings + `| … |` rows) with a
closed obligation vocabulary (Git identity/cleanliness, targeted check, broad build/cohort,
Dafny/audit/mutation/correspondence, unknown). Quoted/fenced examples, negation-advisory
language and prose never become obligations. Duplicate/conflicting/unknown/missing/oversized
structured input → REJECT_INVALID_ACT. Unstructured prose is never classified as atomic.

## Limitations (bounded)

- Deterministic local gate only: no provider/LLM, no network, no semantic judgement of
  arbitrary natural language; unsupported prose stays ADMIT_INCUMBENT.
- Effect verification uses the real ingress with existing fake provider/command adapters at
  the external edges; no live provider call or actual Git ref move was executed.
- One pre-existing failure in `vscode-session-host.test.ts` ("applies remote config before
  appending VS Code extra tools") reproduces on the unmodified baseline and is unrelated.
