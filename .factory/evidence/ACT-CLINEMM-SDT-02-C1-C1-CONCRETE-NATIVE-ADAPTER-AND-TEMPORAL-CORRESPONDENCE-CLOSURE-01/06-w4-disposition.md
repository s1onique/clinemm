# 06 — W4 GREEN, native-host admission, and disposition

ACT: `ACT-CLINEMM-SDT-02-C1-C1-CONCRETE-NATIVE-ADAPTER-AND-TEMPORAL-CORRESPONDENCE-CLOSURE-01`

## GREEN evidence actually executed

| Suite | Command (absolute Bun) | Result |
| --- | --- | --- |
| corrected production adapter suite | `bun x vitest run --config vitest.config.ts src/sdk/revision-conditional-editor-mutation.test.ts` (in `apps/vscode`) | **24/24 passed** |
| Dafny verify | `/run/current-system/sw/bin/dafny verify .../sdt02c1c1.revision-conditional-lifecycle.dfy` | 75 verified, 0 errors, exit 0 |
| Dafny audit | `/run/current-system/sw/bin/dafny audit .../sdt02c1c1.revision-conditional-lifecycle.dfy` | 0 findings, exit 0 |
| correspondence | `python3 compare-rows.py --selftest ...` | CORRESPONDENCE_PASS 117/117, lineage 34 retained / 64 superseded |
| isolated negative controls | two `*.mutation.ts` runs | exit 1 each, discriminating |
| extension typecheck | `bun x tsc --noEmit -p tsconfig.json` (in `apps/vscode`) | clean |
| repository hygiene | `bun run verify:repository-hygiene` | PASS, exit 0 |

## Native extension-host qualification — ADMISSIBLE TESTBED ABSENT

The ACT requires the concrete host binding to be exercised "through the native
extension host" and permits: *"If no admissible native testbed exists, report D2
and exact reopen; the old simulated guard is not native evidence."*

Observed facts at this context:

* `apps/vscode/.vscode-test` does **not** exist (no cached VS Code/VSCodium test
  download, `ls: cannot access ... No such file or directory`);
* `apps/vscode/test-workspace` does **not** exist;
* the repository's configured runner is `@vscode/test-cli` resolved through
  `vscode-test` with `VSCODE_TEST_VERSION ?? "stable"`, i.e. it would DOWNLOAD a
  host — and this ACT forbids install/download: "No install/download, user
  project edit, installed extension replacement, remote calls or modification of
  the installed host bundle";
* the installed `/Applications/VSCodium.app` is a GUI application bundle; running
  it as an extension-development test host would require building the extension
  into `out/` and launching a GUI on the operator's machine, which is not an
  ACT-owned disposable testbed provisioned by incumbent infrastructure;
* the previous C1 run recorded the same absence (`NATIVE extension-host
  testbed NOT_EXECUTED`), and the ACT explicitly refuses to treat that simulated
  guard as native evidence.

**Therefore the native receiving-side last-boundary witness is NOT established,
and the ACT terminates `D2 SDT02_C1_C1_CLOSURE_PARTIAL`.**

## What IS established, and what is NOT

| Dimension | Class | Status |
| --- | --- | --- |
| temporal contract (baseline / dispatch / guard / acknowledgement / later readback) | production code + Dafny + correspondence | established |
| at-most-once lifecycle, dispatch cardinality, identity reuse refusal | production code + 24 tests + Dafny + 19 correspondence traces + negative control | established |
| exact negotiation of line-length / overlap / same-position / EOL validation | production code + tests + Dafny ValidPlan lemmas | established |
| concrete VS Code host binding present and typed | production source + typecheck | established (compiled, not natively executed) |
| receiving-side version guard in the INSTALLED host | source-qualified premise from C1 (installed bundle inspection), NOT a native executable witness | premise only |
| actual native current-version commit, native stale-effect rejection at the last boundary, real same-URI reopen, real authority denial through incumbent scope | NATIVE | **NOT EXECUTED** |
| buffer vs disk, no implicit save, no formatter/tool registered | production source + Dafny F7 + test `diskSaves===0` | established |
| live operator-file mutation | — | NOT EXECUTED (by design) |

## Exact reopen (mandatory premise that remains unresolved)

> Provision an **admissible native extension host testbed** — an ACT-owned
> disposable workspace plus an already-installed, launchable VSCodium/VS Code
> extension development host with a cached test runner (or an incumbent script
> that launches `/Applications/VSCodium.app/Contents/MacOS/VSCodium
> --extensionDevelopmentPath=<built extension> --extensionTestsPath=<validator>`
> against a temp user-data dir and a temp workspace) — then through that host
> exercise `applyRevisionConditionalVscodeEdit` / `createVscodeRevisionConditionalEditorHost`
> and record: (1) a native current-version commit with independently observed
> buffer effect and one dispatch, no save and no other-document effect;
> (2) a native stale-before-dispatch rejection and a native receiving-side
> stale-effect rejection with the version movement observed between capture and
> guarded effect (not between invocation and later readback);
> (3) real same-URI reopen/incarnation mismatch, authority denial through
> `evaluateEditMutationScope`, multi-byte UTF-16 offsets and multi-edit ordering;
> (4) production lifecycle traces at the real entrypoint.
> Until that predicate is satisfied, `SDT-02` formatter activation stays **HOLD**
> and no C2 consumer may be admitted on this adapter.

## Non-claims

No throughput, quality, economic or live-operator claim. No push, release,
packaging, VSIX, live trial or install. No formatter feature or CHP row promoted.
