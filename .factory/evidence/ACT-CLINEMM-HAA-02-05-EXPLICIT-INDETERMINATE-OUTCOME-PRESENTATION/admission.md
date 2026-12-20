# ACT-CLINEMM-HAA-02-05 — Admission (W0)

## Repository identity (observed)
- git root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- sanitized origin: `s1onique/clinemm` (`git@github.com:s1onique/clinemm.git`)
- branch: `main`
- `ENTRY_HEAD=5dbde20dba1745bf0143f5eebff046fa8d57ec82`
- `ENTRY_TREE=5820f0f3914a5a094e09e1bca5b6a21e0ad61959`
- tracked/staged dirt at entry: NONE (`git status --short` empty)
- active Git operation: NONE (no MERGE_HEAD / REBASE_HEAD / CHERRY_PICK_HEAD / rebase-merge / rebase-apply)
- evidence-root collision: NONE (no pre-existing `ACT-CLINEMM-HAA-02-05*` root)
- receipt: `raw/00-entry-custody.txt`

## Protected/foreign custody
- protected stash conserved: `stash@{0}=2419b000f533af247bce3457bbfa29118e96eb35` ("On main: SEP01-baseline-vscode")
- foreign worktrees listed but their paths do not exist, untouched: `/private/tmp/acos-base-0f9` (prunable), `/private/tmp/wt-bjcc04c1` (prunable)
- pre-existing untracked evidence roots (`ACT-CLINEMM-HAA-02-01..04`, HAA-01, etc.) untouched.
- the commit hook's own temporary safety stash was created and cleaned by the hook; the only surviving stash entry is the protected one above.

## Predecessor evidence conservation (observed, unmodified)
- `ACT-CLINEMM-HAA-02-01-DURABLE-ADMISSION-AND-EFFECT-RECOVERY-PRODUCTION-RECON/` present, untouched
- `ACT-CLINEMM-HAA-02-02-PERSISTED-TRANSCRIPT-READBACK-CORRESPONDENCE/` present, untouched
- `ACT-CLINEMM-HAA-02-03-RUNTIME-PRODUCED-TRANSCRIPT-PERSISTENCE-CORRESPONDENCE/` present, untouched
- `ACT-CLINEMM-HAA-02-04-INDETERMINATE-EFFECT-EVIDENCE-AND-CONTAINMENT-CONTRACT/` present, untouched
- ancestry limitation (honest): the HAA-02-04 reported `FINAL_HEAD 9e007e1581496dd15aab2daa3f9ecb9a572debfa` is not present in this object store (`fatal: bad object`); the HAA-02-04 evidence and commit `d187174d4` ARE present. Corresponding selected source blobs are byte-identical to the HAA-02-04 anchors:
  - `apps/vscode/src/sdk/message-translator.ts` = `3ebe2162427248a8558a5e87ba05f11b2650f6c3`
  - `apps/vscode/src/sdk/sdk-task-history.ts` = `c897d540460ee55f90d671c88bd7c9541e861bce`
  - No fetch/recreate/backfill was performed.

## Artifact prerequisites (re-derived at this ACT)
- Extension-side witness (`apps/vscode/src/sdk/__tests__/...`): executed through the incumbent SDK-AFV launcher
  `bun factory/scripts/run-sdk-qualified-witness.ts --test <path> --expect-passed <n>` at the COMMITTED subject.
  - host projection witness: exit 0, `outcome=FRESH_AFTER_REBUILD`, `observedPassed=8`, `receiptDigest=3aa6782b5d98ac3210f0025eed1d4b6e2bd5ea71490ac6cd85fa35bc71678347`, `postRunReverificationMismatch=null`, subject bound `subjectHead=6e3c341b0f0f1eb3b3ac69c18e02bf6f7c3e123b`, `subjectTree=6adb61618fbd04437b7f4c2b3a75135fff2c5315`
  - parent HAA-02-02 nine-witness re-run: exit 0, `FRESH_AFTER_REBUILD`, `observedPassed=9`, `receiptDigest=1a12b49f312837be36070ac0b65598d294c7498ade13b1f243fdef13d6b53139`, `postRunReverificationMismatch=null`, same subject binding
  - receipts: `raw/01-host-projection-witness.json`, `raw/02-parent-haa0202-witness.json`
- Webview-side witnesses (`apps/vscode/webview-ui/...`): source-direct incumbent Vitest + jsdom harness (no compiled SDK dist is consumed by these component suites); exact commands recorded in `raw/05`, `raw/06`, `raw/07`.
- No AFV production change was made.

## Authorization boundary observed
- No commands were dispatched through agent tools, no live tool effects, no external provider/system interaction, no credentials, no real user sessions, no runtime recovery behaviour, no replay/retry, no deployment/release/VSIX, no push, no live dogfood.
- Fixtures are inert synthetic persisted messages in test-created disposable directories/form.
