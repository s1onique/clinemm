# AAR-01 — admission (W0)

ACT: ACT-CLINEMM-AAR-01-BOUNDED-AUTONOMY-RECOVERY-AND-MEASURED-APPROVAL-FRICTION-REDUCTION-01
Date: 2026-12-28
Disposition of this run: **D2 — NOT_REPRODUCED / already covered** (see w4-terminal/report.md)

## Custody observed

| Fact | Observed value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Branch | `main` |
| HEAD | `16940b18ec2177883fcd591aa2f669bafa03c190` |
| Preparation-source reference | `5f377a64f0b898852394e5e4d149445c817bbf0a` — drift accepted (the ACT states it is a reference, not an admission floor) |
| Tracked working tree | clean |
| Untracked (foreign, preserved) | `apps/vscode/src/sdk/__tests__/opd01c9c2c16.p-minus-decision-terminal-correspondence.test.ts`, `apps/vscode/vitest.config.opd01c9c2c16.ts` |
| Stashes | none |
| Worktrees | one (this checkout) |
| In-progress git operations | none (`AUTO_MERGE` marker present from an earlier merge; no `MERGE_HEAD`/rebase state observed via `git status` — tree clean) |

## Tool routes (actual, observed)

| Tool | Route | Observed |
| --- | --- | --- |
| Bun | `~/.bun/bin/bun` | `1.4.4` |
| Test runner | `cd apps/vscode && ~/.bun/bin/bunx vitest run --config vitest.config.ts <file>` | exit 0 |
| Dafny | `/run/current-system/sw/bin/dafny` | `4.11.0` |

The Dafny route was confirmed AVAILABLE but was NOT consumed: the formal arm is
conditional on a reproduced gap (W1 failed to reproduce one), so no successor
model, mutants or correspondence harness were authored. Not claiming otherwise.

## Scope actually exercised

Reuse only. No production source byte was modified. No new dependency, no PATH
or environment change, no package install, no network effect, no VSIX/packaging,
no push. The only writes are this evidence directory plus one scratch probe test
that was removed before the commit (see w4-terminal/report.md).

## Frozen evidence

The 108-row frozen ledger and the predecessor formal/evidence files were NOT
read, reconstructed, appended to or modified. `CORPUS_DELTA=NONE` is conserved:
this run produced no corpus row.

## Live host refusal observed at admission (real, not a probe)

Two composed shell requests issued by this session were refused by the live host
policy with the AA-05-15 composition-reformulation prose:

```
Host policy could not auto-approve this composed shell request under task-scope
ALL: a composed form cannot establish the workspace resource authority for its
members. Nothing was executed. ...
```

This is the observable live manifestation of the AA-02-C2 mode-ALL opaque gate in
the `AVOIDABLE` class (prose guidance, NO approval card). It is the first real
piece of evidence bearing on W1a and it was followed up with the executable
probes in `w1-recovery/`.
