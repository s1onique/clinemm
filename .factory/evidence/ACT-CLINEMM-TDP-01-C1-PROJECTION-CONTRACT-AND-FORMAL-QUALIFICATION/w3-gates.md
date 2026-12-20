# ACT-CLINEMM-TDP-01-C1 — W3 executable gates

Commands were run from `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` with Bun/Node on PATH.

| Gate | Command | Result |
| --- | --- | --- |
| Focused TDP-01 + C1 tests | `cd apps/vscode && ../../node_modules/.bin/vitest run --config vitest.config.ts src/sdk/task-work-ledger/committed-decomposition.test.ts src/sdk/task-work-ledger/committed-decomposition.tdp01-c1.test.ts src/sdk/__tests__/flight-recorder-tdp01-committed-decomposition.test.ts` | PASS — 3 files, 40 tests |
| Affected TEL-03 / incident exporter / reader compatibility suites | `cd apps/vscode && ../../node_modules/.bin/vitest run --config vitest.config.ts src/sdk/__tests__/flight-recorder-consolidation01.tel03-w1-twl-allocation.test.ts src/sdk/__tests__/flight-recorder-consolidation01.tel03-f1-availability-integrity.test.ts src/sdk/__tests__/flight-recorder-consolidation01.tel03-f2-automatic-incident-witness.test.ts src/sdk/__tests__/automatic-incident-capture-export01.aice01.test.ts src/sdk/__tests__/automatic-incident-export01.aice01.test.ts src/sdk/__tests__/automatic-incident-export-gap01.aice01.test.ts src/sdk/__tests__/incident-evidence-export-fidelity01.ieef01.test.ts` | PASS — 7 files, 60 tests |
| Q01–Q10 source-bound correspondence | `~/.bun/bin/bun tools/formal-verification/verification/tdp01c1.formal-verify.ts` | PASS — all Q01–Q10 rows PASS; Dafny 4.11.0, 42 verified, 0 errors |
| Dafny abstract contract | `/run/current-system/sw/bin/dafny verify tools/formal-verification/verification/tdp01c1.projection-contract.dfy` | PASS — 42 verified, 0 errors |
| Repository hygiene | `bun run verify:repository-hygiene` | PASS — 22931 tracked paths, 0 ephemeral root fixtures |
| Extension typecheck (direct core) | `cd apps/vscode && bunx tsc --noEmit` | PASS — exit 0 |
| Extension typecheck (compat) | `cd apps/vscode && bun run check-types:compat` | PASS — exit 0 |
| Extension typecheck (webview) | `cd apps/vscode && bun run check-types:webview` | PASS — exit 0 |
| Extension typecheck entrypoint | `cd apps/vscode && bun run check-types` | BLOCKED at pre-step `bun run protos`: EPERM unlink of `src/shared/proto/index.cline.ts` in the shell sandbox; no code-level type error. No proto source changed. |
| Diff hygiene | `git diff --check` | PASS — clean |

## W4 delivery on the committed subject

The first session's `git add` failed with `Operation not permitted` on `.git/index.lock`; the delivery session had `.git` writable and delivered the exact ACT-owned set.

Subject (source/tests/proof): `c10afcb9aa4a59135a0827974776f7889e663f30`, tree `9aad88ae2ee9fb09bc53cd4e0737b405dc573b84`.
Delivery base: `dbd649458ecb53c5a018ae42f92d78e7f8b9ce22`, tree `e113e412de4c518ed67d97440e730df528ee34fa`.

Gates re-run by the delivery session on the subject above, receipts under `raw/`:

| Gate | Receipt | Result |
| --- | --- | --- |
| Focused TDP-01 + C1 tests | `raw/02-focused-tdp01-c1.txt` | PASS — 3 files, 40 tests |
| Affected TEL-03 / incident suites | `raw/03-affected-tel03-incident.txt` | PASS — 7 files, 60 tests |
| Dafny abstract contract | `raw/04-dafny-verify.txt` | PASS — 42 verified, 0 errors (Dafny 4.11.0) |
| Q01–Q10 formal correspondence | `raw/05-correspondence-q01-q10.json` | PASS — all rows PASS, `overall: PASS` |
| Repository hygiene | `raw/06-repository-hygiene.txt` | PASS — 22934 tracked paths, 0 ephemeral root fixtures |
| Extension typecheck (core) | `raw/07-extension-typecheck-core.txt` | PASS — exit 0 |
| Extension typecheck (compat) | `raw/08-extension-typecheck-compat.txt` | PASS — exit 0 |
| Extension typecheck (webview) | `raw/09-extension-typecheck-webview.txt` | PASS — exit 0 |
| Diff hygiene | `git diff --check` | PASS — clean |

The full `bun run check-types` entrypoint was also executed end-to-end in the delivery session: `bun run protos` regenerated protobuf output with no source change (git status unchanged for generated paths), then core/compat/webview typechecks each exited 0. The earlier session's `protos` EPERM blocker is therefore resolved by the delivery environment, not by any source change.

Nothing was pushed, packaged, installed or launched; `LIVE_QUALIFICATION=PENDING_OPERATOR`.
