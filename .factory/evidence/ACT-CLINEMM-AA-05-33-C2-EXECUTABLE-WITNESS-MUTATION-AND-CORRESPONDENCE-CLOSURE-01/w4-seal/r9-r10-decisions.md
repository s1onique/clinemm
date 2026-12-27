# R9 / R10 decisions — ACT-CLINEMM-AA-05-33-C2 W4

Raw command receipts for every item below are in `gate-receipts.txt` (same directory).
This file states the classification and the bounded limitations. Nothing here claims a result that
a recorded receipt does not support.

## R9 — scoped lint/format classification, hygiene, typecheck

### R9.1 Scope determination (from the captured root package.json, not assumed)
The captured root `format`/`lint`/`check` scripts explicitly select `sdk/ apps/cli/ apps/cline-hub/ apps/examples/`.
`sdk/` is selected, therefore the frozen core witness
`sdk/packages/core/src/runtime/command-policy/aa0533.cohort-x.composed-shape.witness.test.ts`
IS inside canonical Biome scope and its baseline finding is a real pre-existing residual, not an
out-of-scope claim. `apps/vscode` has its own `biome.jsonc` (the root config refuses to run against it:
"Found a nested root configuration"), so ACT-new apps/vscode files were checked with
`--config-path ./biome.jsonc` from `apps/vscode` — the package's own supported selector.

### R9.2 ACT-owned files — zero diagnostics
Four ACT-new witness files (aa0533c2.f1/f2/f3/f4 …witness.test.ts) were checked with the apps/vscode
config. The first pass reported 6 findings, all on ACT-owned files: formatter (4 files),
`assist/source/organizeImports` (1), `lint/correctness/noUnusedImports` (1). Only ACT-owned files were
normalized (`biome check --write` + manual removal of the genuinely unused `rmSync` import). The rerun
reports `Checked 4 files … No fixes applied` and exits 0 → **scoped zero ACT-owned diagnostics**.
The five additive oracle harnesses are `.dfy` files and the campaign/comparator drivers are `.py`;
neither is in Biome's language scope, so no Biome claim is made for them.

### R9.3 Frozen witness baseline residual — P2 (format-only), not repaired
Root-config scoped check on the frozen core witness exits 1 with exactly one finding: `format`
(the formatter would print differences — quote style / semicolons / line wraps). There is no
`lint/*` finding on it. The file is frozen by the ACT; it was NOT edited and no gate config was changed.
Classification: **pre-existing P2 format-only baseline residual at frozen bytes**, reported honestly,
zero claim of zero pre-existing findings. It does not block any C2 objective.

### R9.4 Hygiene — PASS (fresh)
`factory/scripts/check-repository-hygiene.ts`: PASS — 28869 tracked paths, 0 ephemeral root fixtures,
0 non-portable tracked paths (committed tree blobs=28868, tree entries=33227).

### R9.5 Typecheck — wrapper FAILED at tool resolution; constituent PASS
- Canonical wrapper `bun run check-types` (apps/vscode) exits **127**: its script chain is
  `bun run protos && bunx tsc --noEmit && bun run check-types:compat && bun run check-types:webview`,
  and the shell reports `/run/current-system/sw/bin/bash: line 1: bunx: command not found`.
  The wrapper never reaches `tsc`. **Wrapper PASS is not claimed**; this is a tool-lookup failure,
  not a type verdict. The `protos` step did run and regenerate ignored generated output.
- Constituent `bun x tsc --noEmit` (apps/vscode) exits **0** with no diagnostics → **PASS**.
  (An earlier invocation that reported `File '…/src/generated/…' not found` ran concurrently with the
  wrapper's `protos` regeneration; the standalone rerun after regeneration is the recorded receipt.)
- Limitation recorded: PATH was not mutated and no alternate bypass was invented; the wrapper's
  remaining constituents (`check-types:compat`, `check-types:webview`) could not be reached through the
  wrapper because `bunx` is absent. Only the extension `tsc --noEmit` constituent was renewed here.

## R10 — containment diagnostic occurrence and ownership

### R10.1 Current diagnostic mapping (inspected source)
`apps/vscode/src/sdk/toolchain-readiness-diagnostic.ts` derives an additive, non-authoritative
diagnostic from facts the host already holds: `ToolchainAttemptOutcome` includes `CONTAINMENT_UNAVAILABLE`
(case `terminalState: "containment_failed"`), `ToolchainReportedFailureCategory` is
`REPORTED_COMMAND_NOT_FOUND | OTHER_COMMAND_FAILURE | UNSUPPORTED | NONE`, and `readiness` is
`UNKNOWN` unless already-authoritative context-matched evidence is supplied (production supplies none).
The diagnostic carries no authority and changes no execution authorization or containment semantics.

### R10.2 Fresh W2/W3 receipts — lawful verified executable terminal success, no co-occurring diagnostic
The fresh W2/W3 runs recorded in `w2-mutants/receipts.txt`, `w2-mutants/additive-harness-receipts.txt`
and `w3-correspondence/receipts.txt` hold the verifier/auditor/translation exit summaries
(baseline verify + audit, 9 mutants killed, restore verify, 5 additive harnesses verified/audited,
compiled oracle rows, comparator baseline PASS + 14/14 controls rejected). A scan of the whole C2
evidence directory for the `[toolchain-diagnostic]` marker returns **zero matches** (grep rc 1).
Therefore no containment diagnostic co-occurred with any fresh W2/W3 receipt, and no same-job
containment question arises for them: the runs are unambiguous lawful-route terminal successes.

### R10.3 Diagnostics seen in THIS session — separately qualified, not containment
Diagnostic lines emitted while producing W4 gate receipts (hygiene, biome, vitest, grep,
`bun run check-types`) each carry their own occurrence id and classify an **ordinary command outcome**
(`outcome=EXITED reported=OTHER_COMMAND_FAILURE readiness=UNKNOWN`, and for the wrapper
`reported=REPORTED_COMMAND_NOT_FOUND`). Each is bound to its own command occurrence (the
`occurrence=cmd_…` id printed on that line); none is a containment failure, and none is attached to a
W2/W3 verifier/auditor receipt. They are unrelated/unknown diagnostics and are qualified as such
without implying containment occurred.

### R10.4 Historical (C1) correlation — UNAVAILABLE_FROM_TRACE; native enforcement — UNKNOWN
C1's reported diagnostic alongside verifier/auditor success left no committed raw evidence directory
and no authoritative receipt was recoverable, so the historical wrapper/job/child correlation remains
**UNAVAILABLE_FROM_TRACE**. The historical **native containment enforcement** fact remains **UNKNOWN**.
No native W02 activation, no sandbox/env/policy modification, and no alternative verification route
bypass was performed. The historical C1 green gates are preserved as *reported history only*.

