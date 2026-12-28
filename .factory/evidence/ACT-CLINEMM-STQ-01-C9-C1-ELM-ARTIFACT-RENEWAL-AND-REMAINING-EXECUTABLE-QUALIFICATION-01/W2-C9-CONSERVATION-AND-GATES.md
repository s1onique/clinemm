# W2 — C9 RECEIPT CONSERVATION, MANIFEST AND HOST GATES

ACT: `ACT-CLINEMM-STQ-01-C9-C1-ELM-ARTIFACT-RENEWAL-AND-REMAINING-EXECUTABLE-QUALIFICATION-01`

## 1. Input-conservation proof (why the C9 formal/receipt work is carried forward)

Between C9's reported qualifying subject `14fbc4322a978728d0e4cc2e497871bbaf327371`
and this ACT's qualifying subject, the following scoped diff was observed:

```
git --no-pager diff --stat 14fbc4322a978728d0e4cc2e497871bbaf327371 HEAD -- \
  apps/vscode/elm apps/vscode/src/sdk apps/vscode/vitest.config.stq01c3.ts tools/formal-verification
```

Observed changed paths (10 files, +1498 / −70):

| Path | STQ relevance |
| --- | --- |
| `apps/vscode/src/sdk/__tests__/…ical-evidence-conservation01.iebc01-c2.test.ts` | IEBC-01-C2 test only |
| `apps/vscode/src/sdk/automatic-incident-{capture,export,persistence}.ts` | IEBC-01-C2 incident budget/export |
| `apps/vscode/src/sdk/incident-budget-policy.ts` | IEBC-01-C2 (new) |
| `apps/vscode/src/sdk/manual-incident-capture.ts` | IEBC-01-C2 |
| `tools/formal-verification/verification/mps02.*` | MPS-02 (skill catalogue) |
| `tools/formal-verification/verification/rct01c2c1.affected-references.dfy` | RCT-01 (new) |

A path-scoped diff over **every STQ qualification input** returned **empty**:

```
git --no-pager diff --name-only 14fbc4…371 HEAD -- \
  apps/vscode/elm \
  apps/vscode/src/sdk/task-work-ledger \
  apps/vscode/src/sdk/deferred-completion-barrier-elm.ts \
  apps/vscode/src/sdk/background-notify-coordinator.ts \
  apps/vscode/src/sdk/sdk-session-event-coordinator.ts \
  apps/vscode/src/sdk/background-notify-authority-elm.ts \
  apps/vscode/src/sdk/completion-authority-elm-authority-runtime.ts \
  apps/vscode/src/test/cline-core-vitest-stub.stq01c3.ts
→ (no output)
```

`vitest.config.stq01c3.ts`, the C1/C3/C5/C7/C8 comparators, oracle inputs, harnesses,
fixtures and expected rows are therefore **byte-identical** to the C9 subject. The integration
advanced only unrelated IEBC-01-C2 / MPS-02 / RCT-01 work.

Consequence: **no C9 receipt is invalidated**. The incumbent C9 mandatory formal activity is
carried forward by explicit unchanged-input conservation, not by repeating prose.

## 2. C9 evidence identity (bound, not rewritten)

Historical C9 evidence directory — preserved verbatim, **not** rewritten by this continuation:
`.factory/evidence/ACT-CLINEMM-STQ-01-C9-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-CLOSURE-01/`

| C9 evidence artifact | SHA-256 |
| --- | --- |
| `FINAL-RECEIPTS.md` | `0592dcf6698ca47eabc5caed71f25154deabbc2cc94c7f87f4ed971069cf9c36` |
| `W1-FRESH-DAFNY-VERIFY-AUDIT-MUTANTS-AND-ORACLES.md` | `526461a42806282d04f7b234f63cf71d12b1988ae9125db6bdc1d3bfa5d9f1cf` |
| `W2-CORRESPONDENCE-AND-CONNECTED-WITNESSES.md` | `d1649f914f111e47335092d53775f0a7c6eec2bd9833762f9e392eecd7256bd2` |
| `W3-GATES-MANIFEST-AND-SEAL.md` | `7c7263c3dfea8311e4d84c1e13397815289f7ab5dd1942af44ea0a585cc6ead3` |
| `W4-REGRESSION-RECEIPTS.md` | `c522cc8951d94c28d50d79c5fd1557657dcb35d11974cac5c4a3c1dd0168be6b` |
| `stq01c1.correspondence-receipt.c9.json` | `98a222c0a435483b7b75ca17d8185ae97cb9ef2aa3fad7ecc87bd140902f5b73` |
| `stq01c3.correspondence-receipt.c9.json` | `fb21e6c477baee3ec6815a032c3bea8f9d6df1da9389bfba71d9d52f6cb122d9` |

C9's own D2 report (bounded environment prerequisite = Elm 0.19.2 rebuild) is preserved; this
continuation adds a **successor** receipt, it does not rewrite C9's disposition.

### C9 mandatory formal activity conserved (unchanged input proof above)

| C9 activity | Conserved status | Basis |
| --- | --- | --- |
| Dafny verification | conserved — counts 24 / 12 / 22 / 20 | no STQ model/harness byte changed |
| Per-file audit | conserved — 0 findings | unchanged inputs |
| Semantic mutants | conserved — C1 eight verified mutant-rejection lemmas; C3 ten expected semantic failures; C5 inline rejections | unchanged comparator/model inputs |
| Six fresh generated oracle streams | conserved — byte-identical to consumed files (C1 `76ffe987…22ee5f`, C3 `8a38fb97…17bd42`, E3.1 original `4d1e7c8e…d3eb092`) | unchanged generators and inputs |
| C1 comparator | conserved — 54 rows, zero mismatch, partition `{incumbent 27, incumbent_hold 25, terminate 1, defer_to_drain 1}`, negative control detected | unchanged |
| C3 comparator | conserved — 54 total (36 decisions / 18 releases), 21 production rows compared, zero mismatch, negative control detected | unchanged |
| C1/C3 fresh-row SHA equality binding | conserved | unchanged |

No new formal axis, no redundant new witness, no proof expansion was introduced.

## 3. Host gates on the qualifying subject

| Gate | Command | Result |
| --- | --- | --- |
| Repository hygiene | `/opt/homebrew/bin/bun factory/scripts/check-repository-hygiene.ts` | **PASS** — `29668 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths (committed tree blobs=29667, tree entries=34191)` |
| Extension typecheck | `/opt/homebrew/bin/bun run --cwd apps/vscode check-types` | **exit 0** — `protos` regenerated, `biome format` reported "Fixed 1 file", `tsc --noEmit`, `tsc --project tsconfig.vscode-compat.json --noEmit`, webview `tsc -p tsconfig.app.json` and `tsc -p tsconfig.node.json` all clean; **no TypeScript diagnostic** |

The typecheck's `protos` + biome `--write` step left **no tracked dirt**:
`git status --short` was empty immediately afterwards. No unrelated MPS source, no global
gate policy, no governance file was touched.

Evidence-only scoped Biome: **NOT_APPLICABLE** — this ACT commits only `.factory/evidence/**`
Markdown receipts; no linted source file changes.

No VSIX, no installation, no packaging, no live dogfood, no push.

## 4. Qualifying manifest at the qualifying subject

| Item | Value |
| --- | --- |
| `QUALIFYING_HEAD` | `f0692f58f8f407d795175e303b2b6994efed7065` |
| `QUALIFYING_HEAD^{tree}` | `5ce8728168c846d7bebb9e58b52ee260e7a2cc4c` |
| Tracked production/model/config/test delta in this ACT | **NONE** |
| Ignored rebuilt E3.1 artifact | `apps/vscode/elm/deferred-completion-barrier/vendor/deferred-completion-barrier.js` = `7ad88bd8e62c452bd423762542caf7356b1aaf6d33409149581253cad101ff13` |
| Rebuild compiler | `/opt/homebrew/bin/elm` 0.19.2, sha256 `3e65ac3e2817b89530775fc6664bc20fd7e7c5cd041bbb09eba5722a1037dc8b` |
| Elm sources (unchanged, sidecars match) | Main `00322b80…551918`, Policy `ab79f6dd…1e77ff`, Domain `d9b1099d…1ec0f68d`, Codec `db0d01f8…6a20aa`, elm.json `95275f90…695f15e` |

## 5. Ledger status at receipt time

- Root obligation and the two mandatory executable gates (`repository-hygiene`,
  `extension-typecheck`) are the outstanding ledger items; both gates executed and passed on the
  qualifying subject and are handed to host verification.
- No successor ACT, no new work item, no C10 implementation obligation was created.
