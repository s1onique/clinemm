# c4-final-current — sealed exact-subject manifest

ACT-CLINEMM-TWL-TAC-01-C4 — sealed source/test/model/harness subject, renewed
gates, renewed formal and correspondence evidence on FINAL, byte custody.

## Subject chain

| Stage | HEAD | TREE |
| --- | --- | --- |
| ENTRY (C3 final, per ACT §1.1) | `bd4a83b883c8abf0e1dcb7f0b6306111399466db` | `d09077a4ff5bec593365c0c99da09f629c1f369a` |
| QUALIFYING (gates, formal, mutants, correspondence, cohorts executed here) | `c75772e002ab62776538312968c6bef7a3d86e27` | `83e11bf6bf64ee8096c7a19f99ae1be90dd37c96` |
| FINAL (evidence-only delta: the renewed correspondence identity receipt) | `376541fc7285fa1a11342ec724f29ac331e95af3` | `c7dda5a4ff698eb54ca09b10adc3f841b5821635` |

Qualified-input byte identity (FINAL bytes, `shasum -a 256`, `cmd_my8qbsbwv4l0d0mj`)
matches the correspondence receipt identity exactly:

| Artifact | SHA-256 |
| --- | --- |
| `twl-tac01.task-applicability-and-conversational-completion.dfy` (model) | `8a3abac6b8e65b547ac9f986302907acd03608fa455d68cca9c3eb77dffd19e4` |
| `…harness.dfy` | `308fd7b9a9f569c7f7926b473e6d4b23c2f10306759da38cc7c4a171dad909ba` |
| `twl-tac01.correspondence-oracle.dfy` | `04eb648f76bd599836d2b45b512fd0c72ad8f9c146682e174d453d48a16a1a28` |
| `twl-tac01.correspondence-collector.ts` | `f30af8331136688bf84f36564fa1c19611011e2d3afe3f5dcf7c192cac7ffb54` |
| `twl-tac01.correspondence.ts` (comparator) | `b6cb11e7a99e194d8a517f893514b0fe0dc873fa8fb2a70ac46a3597aad0ccfc` |
| `twl-tac01.correspondence-roster.json` | `958bc2b0027660995a37065adcffc0116dc240695e643d36664338dcc2a20286` |
| `opd01c1.pause-occurrence-authority.dfy` (incumbent) | `79ec39aa5437335ef612e7b95e10d7d9469ad83541b865084ea0d17da879163b` |

Bounded ACT diff: **62 paths** — 1 proto, 15 production TS modules (incl.
`newTask.ts`, `SdkController.ts`, `sdk-task-start-coordinator.ts`, 9
`task-work-ledger/*.ts`, `vscode-session-host.ts`, `canonical-event-subscription.ts`,
`dogfood-feature-profile.ts`), 11 test files, 7 formal-verification artifacts,
28 evidence files (`git diff --name-only bd4a83b88..376541fc7`). No Elm source
changed in the ACT range; R03 production delta NONE.

## Toolchain (observed on FINAL)

`bun 1.4.4` (`cmd_my8qncaiubkb3kz9`), `dafny 4.11.0` (`cmd_my8qncbv5z3ql9qr`).

## Gates on FINAL bytes

| Gate | Result | Receipt |
| --- | --- | --- |
| root `bun run build:sdk` | EXIT 0 | `cmd_my8pvzcuws9vsvm1` |
| `apps/vscode` `bun run check-types` (proto + TS + compat + webview) | EXIT 0 | `cmd_my8q2063jvzxpemg` |
| root `bun run verify:repository-hygiene` | PASS — 29947 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths | `cmd_my8qi6vry4jp8nwg` |
| dogfood source feature-conservation | OK — 11 runtime capability switches inventoried | `cmd_my8qn26ggozg96i5` |

## Formal evidence on FINAL model bytes

* `dafny verify` — model **21 verified / 0 errors**, executable harness
  **3 verified / 0 errors**, correspondence oracle **4 verified / 0 errors**,
  incumbent `opd01c1.pause-occurrence-authority.dfy` **34 verified / 0 errors**.
* `dafny audit` — **0 findings** on all four artifacts.
* Executable harness `dafny run --target:py` — 43 oracle rows
  (`.factory/evidence/twl-tac01-c4/dafny-oracle-rows.txt`).
* Mutant campaign (`mutants-receipt.json`, FINAL model digest `8a3abac6…`):
  baseline 21/0, **17/17 TAC mutants killed as intended**, **3/3 incumbent OPD
  controls rejected**, 0 survived / invalid / not-run.

## Compiled correspondence on FINAL bytes

`bun run tools/formal-verification/verification/twl-tac01.correspondence.ts`
(`cmd_my8qje7pnjqh0r3w`) → `ok=true`, roster 34 = oracleRows 34 =
producerRows 34, oracle exit 0, producer exit 0, verdictViolations 0,
controlsPass true, identityControls true; **16 controls** (N01a/N01b, N02, N03,
N04a/N04b/N04c, N05a/N05b, N07a–N07d, N08a–N08c) each rejected at the intended
predicate; N06 stale/swapped identity rejected. Receipt:
`.factory/evidence/twl-tac01-c4/correspondence/correspondence-receipt.json`
(identity `head=c75772e00`, `tree=83e11bf6`).

## Affected cohorts executed on FINAL bytes

| Cohort | Files | Tests | Receipt |
| --- | --- | --- | --- |
| C4 W1/W2 witnesses + migrated C2/C3 7-case + pause-reason | 11 | **89 passed** | `cmd_my8qawu7iw91a8se` |
| OPD01 pause occurrence / application / propagation / stagnation / reinit / rh-resume | 7 | **47 passed** | `cmd_my8pjtwnwicmodg0` |
| QAS01 + LQRA C1 A1 + VP01/VP03 packs + truthful/stale qualification termination | 6 | **83 passed** | `cmd_my8pno3wl80n4roy` |
| C9/C10 publication, terminal completion publication, telemetry non-interference, RER01 (sandbox off) | 8 | **80 passed** | `cmd_my8ps9c0aogw7vm8` |
| verification-liveness correction01, stale-terminal c3 capture, TaskHeader live-activity/projection/selector, persistence-recovery, BCB01 | 8 | 85 passed, 2 pre-existing failures (BCB01, below) | `cmd_my8q7zuend0fqk50` |
| RER01 conservation matrix under break-glass sandbox | 1 | **9 passed** | `cmd_my8pozt9v0pgr0u3` |

## Preexisting unrelated failures (named, classified, not waived)

1. **RER01 matrix / rer01 `spawn_failed`** under the default environment —
   darwin Seatbelt sandbox fail-closed; the incumbent
   `command-job-manager.async-observation-authority.aol01.test.ts` documents the
   break-glass `CLINEMM_EXPERIMENTAL_SANDBOX=off`, under which the matrix passes
   9/9 (`cmd_my8pozt9v0pgr0u3`) and `rer01.test.ts` passes in
   `cmd_my8ps9c0aogw7vm8`. Not an ACT regression.
2. **`task-work-ledger.semantic-completion.test.ts` — predecessor v2 snapshot
   upgrade** refused by the Elm kernel guard ("the snapshot declares
   item-authority coverage but assuranceRequirement is absent",
   `apps/vscode/elm/task-work-ledger/src/Codec.elm:982`). The guard was
   introduced by `636275933` (2026-12-14), before the C4 range; no Elm file
   changed in `bd4a83b88..376541fc7`; the test file was last touched `7f273bb4a`
   (2026-12-23). Preexisting, outside C4 scope.
3. **`dogfood-feature-profile.test.ts` W6/W9** — the expected lists omit
   registry entries added by other ACTs (`skill-exposure-observation`,
   `haa0403-context-economics-attribution-capture`, `format-document`,
   `control-seam-fleet-discovery`, `twl-baseline-relative-admission`,
   `structured-data-inspection`, `repository-inspection`), all already present
   at `bd4a83b88`. The C4 registration `twl-operator-task-scope` is
   `EXPLICIT_OPT_IN` / `dogfoodDefault: false` and appears in neither list.
4. **`…deca01.test.ts` W3** — expects `executableQualification.source ===
   "disabled_default"`; the dogfood default of `twl-executable-qualification`
   (VEDD-01) was already in place at `bd4a83b88`.
5. **`background-completion-barrier01.bcb01.test.ts` BCB-INT-01/02** — the real
   `run_commands` background result text is not the JSON envelope the test
   parses. The imported modules (`vscode-run-commands-tool.ts`,
   `command-job-manager.ts`, `background-notify-coordinator.ts`,
   `command-status-tool.ts`) were last touched `28c037a69` (2026-12-29 00:46),
   before the C4 entry `bd4a83b88` (01:37), and no C4 path is in that import set.

## Canonical CURRENT admission on FINAL

The incumbent native freshness roster
(`tools/formal-verification/status/freshness-status.ts`, `cmd_my8qofxi9ds0g7ya`,
evaluated at `commit=376541fc7… tree=c7dda5a4…`) reports **26 subjects, none of
them TWL-TAC-01**: the native CQ roster registers `vtk-kernel.*`,
`vtk-target.*`, `vtk10.*`, `espc02.*`, `sdt02.*`, `sdt05.*`, `iwad01.*`,
`vtk05.*`, `vtk01.*`, `vtk-family.*` only. No native CURRENT subject exists for
this ACT's artifacts, so no CQ receipt can be produced without inventing a new
registration (fabrication). The native admission used for this subject is the
ACT-owned exact-subject predicate: the correspondence comparator recomputes the
identity (head, tree, six file digests) from CURRENT bytes and rejects any stale
or swapped claim (`verifyIdentity`, N06 controls), and the ledger records the
same subject with evidence references.

## Custody

Tracked status clean at FINAL; protected stashes preserved; no push, package,
install or launch.
